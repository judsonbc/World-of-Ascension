package main

// v5_664 PET ARENA: a pet-only free-for-all on the World 0 (Arena) map. The last pet standing wins.
// It shares the pet race lobby (petrace.go): create with {"t":"prc","w":1,"i":1}; join / leave / start / invite are the race's ops.
// The server runs the whole fight; clients only draw. Owners' characters take no part.
// Positions are relative to the middle of the map.

import (
	"math"
	"math/rand"
)

const (
	paRadius  = 420.0 // the pets never leave this circle (inside the ring of ruins at 820)
	paStart   = 330.0 // starting circle
	paRush    = 30.0  // seconds, then every hit grows stronger so a fight always ends
	paLimit   = 75.0  // seconds, then the pet with the most HP (share) wins
	paPetGap  = 52.0  // pets do not stand inside each other
	paHit     = 0     // event kinds (keep equal to the client)
	paCrit    = 1
	paBurn    = 2
	paHeal    = 3
	paDodge   = 4
	paSkill   = 5 // [caster, target, species, paSkill]
	paSkillCD = 6.0
	paSpecies = 6
)

type paKind struct {
	hp, atk, iv, reach, speed, feast float64 // feast = share of max HP won back on a knockout
}

// by species: Chicken, Dragon, Fairy, Phoenix, Tiger, Wolf (tuned with TestPetArenaBalance)
var paKinds = [paSpecies]paKind{
	{0.80, 0.70, 1.2, 62, 150, 0},
	{1.05, 1.62, 2.0, 120, 120, 0},   // fire breath, scorches pets near the target
	{0.90, 0.74, 1.4, 100, 135, 0},   // heals itself
	{1.02, 1.03, 1.5, 90, 145, 0.3},  // burns
	{0.97, 0.86, 1.1, 62, 175, 0.55}, // critical hits
	{1.15, 1.08, 1.1, 62, 170, 0.5},  // life steal
}

type paFighter struct {
	sp, cls       int
	x, y          float64
	hp, max, atk  float64
	cd            float64
	foe           int // index of the target, -1 = none
	burn, burnT   float64
	burnN, burnBy int
	skill         float64 // seconds until the signature skill is ready
	stun, rage    float64 // seconds left stunned / powered up by Howl
	dash, dashCD  float64
	spin          float64 // +1 / -1: which way it circles
	back          float64 // seconds left springing away after a strike
}

// paNew builds a fighter from the pet key "s:c" and the growth strength 0..100 the client reports (level, evolution, bond, gear).
func paNew(pet string, boost float64) *paFighter {
	sp, cls := 0, 0
	if cleanPet(pet) != "" {
		sp, cls = int(pet[0]-'0'), int(pet[2]-'0')
	}
	k := paKinds[sp]
	pow := (1 + 0.15*float64(cls)) * (1 + math.Max(0, math.Min(boost, 1)))
	f := &paFighter{sp: sp, cls: cls, foe: -1, max: math.Round(300 * k.hp * pow), atk: 20 * k.atk * pow}
	f.hp = f.max
	f.spin = 1
	return f
}

func (m *petRoom) arenaStart() {
	n := len(m.r)
	turn := rand.Float64() * 2 * math.Pi // random seats
	seat := rand.Perm(n)                 // random seats and neighbours
	for i, q := range m.r {
		f := paNew(q.pet, q.boost*10) // q.boost is strength/1000, so this is 0..1
		a := turn + float64(seat[i])*2*math.Pi/float64(n)
		f.x, f.y = math.Cos(a)*paStart, math.Sin(a)*paStart
		f.cd = 0.3 + rand.Float64()*0.5
		f.skill = 3 + rand.Float64()*3
		if rand.Intn(2) == 0 {
			f.spin = -1
		}
		q.f, q.place = f, 0
	}
	m.done, m.ev = 0, nil
}

func (m *petRoom) alive() int {
	n := 0
	for _, q := range m.r {
		if q.f.hp > 0 {
			n++
		}
	}
	return n
}

// harm takes HP from pet t; by = the pet that did it.
func (m *petRoom) harm(by, t int, dmg float64, kind int) {
	q := m.r[t]
	if q.f.hp <= 0 {
		return
	}
	dmg = math.Max(1, math.Round(dmg))
	q.f.hp -= dmg
	m.ev = append(m.ev, [4]int{by, t, int(dmg), kind})
	if q.f.hp <= 0 {
		q.f.hp = 0
		q.place = m.alive() + 1
		if h := paKinds[m.r[by].f.sp].feast; h > 0 && by != t {
			m.heal(by, m.r[by].f.max*h) // hunters recover on a knockout, which counts in a crowd
		}
	}
}

func (m *petRoom) heal(i int, hp float64) {
	f := m.r[i].f
	if f.hp <= 0 || f.hp >= f.max {
		return
	}
	hp = math.Round(math.Min(hp, f.max-f.hp))
	f.hp += hp
	m.ev = append(m.ev, [4]int{i, i, int(hp), paHeal})
}

// chance to sidestep a direct hit, by species
var paEva = [paSpecies]float64{0.10, 0.07, 0.15, 0.11, 0.15, 0.13}

// hit is a direct blow that the target may dodge. It reports whether it landed.
func (m *petRoom) hit(by, t int, dmg float64, kind int) bool {
	a, g := m.r[by].f, m.r[t].f
	if g.hp <= 0 {
		return false
	}
	if g.stun <= 0 && rand.Float64() < paEva[g.sp] {
		m.ev = append(m.ev, [4]int{by, t, 0, paDodge})
		dx, dy := g.x-a.x, g.y-a.y
		d := math.Max(1, math.Hypot(dx, dy))
		g.x, g.y = g.x+dx/d*55, g.y+dy/d*55 // hop back
		return false
	}
	if a.rage > 0 {
		dmg *= 1.35
	}
	m.harm(by, t, dmg, kind)
	return true
}

// around calls fn for every other standing pet within r of (x, y).
func (m *petRoom) around(i int, x, y, r float64, fn func(j int, f *paFighter)) {
	for j, q := range m.r {
		if j != i && q.f.hp > 0 && math.Hypot(q.f.x-x, q.f.y-y) < r {
			fn(j, q.f)
		}
	}
}

func paPush(f *paFighter, x, y, by float64) {
	dx, dy := f.x-x, f.y-y
	d := math.Max(1, math.Hypot(dx, dy))
	f.x, f.y = f.x+dx/d*by, f.y+dy/d*by
}

// skill is each species' signature move against its target t.
func (m *petRoom) skill(i, t int, rush float64) {
	f, g := m.r[i].f, m.r[t].f
	dmg := f.atk * rush
	m.ev = append(m.ev, [4]int{i, t, f.sp, paSkill})
	switch f.sp {
	case 0: // Chicken, Frantic Peck: three quick pecks
		for k := 0; k < 3; k++ {
			m.hit(i, t, dmg*0.6, paHit)
		}
	case 1: // Dragon, Inferno: a blast around the target
		m.around(i, g.x, g.y, 120, func(j int, o *paFighter) {
			if m.hit(i, j, dmg*0.75, paCrit) {
				paPush(o, f.x, f.y, 40)
			}
		})
	case 2: // Fairy, Blessing: heals herself and blows nearby pets away
		m.heal(i, f.max*0.11)
		m.around(i, f.x, f.y, 130, func(j int, o *paFighter) {
			paPush(o, f.x, f.y, 90)
			m.hit(i, j, dmg*0.35, paHit)
		})
	case 3: // Phoenix, Flame Dive: swoops in and sets everything there alight
		f.x, f.y = g.x-(g.x-f.x)*0.2, g.y-(g.y-f.y)*0.2
		m.around(i, g.x, g.y, 110, func(j int, o *paFighter) {
			if m.hit(i, j, dmg*1.3, paHit) {
				o.burn, o.burnN, o.burnT, o.burnBy = dmg*0.3, 3, 0.6, i
			}
		})
	case 4: // Tiger, Pounce: leaps on the target and stuns it
		dx, dy := g.x-f.x, g.y-f.y
		d := math.Max(1, math.Hypot(dx, dy))
		f.x, f.y = g.x-dx/d*paPetGap, g.y-dy/d*paPetGap
		if m.hit(i, t, dmg*2.0, paCrit) {
			g.stun = 1.2
		}
	case 5: // Wolf, Howl: stronger and faster for a while
		f.rage = 4
	}
}

func (m *petRoom) strike(i, t int, rush float64) {
	f, g := m.r[i].f, m.r[t].f
	dmg, kind := f.atk*rush*(0.85+0.3*rand.Float64()), paHit
	if f.sp == 4 && rand.Float64() < 0.2 { // Tiger
		dmg, kind = dmg*1.8, paCrit
	}
	if !m.hit(i, t, dmg, kind) {
		return
	}
	switch f.sp {
	case 1: // Dragon: the fire also scorches pets close to the target
		m.around(i, g.x, g.y, 70, func(j int, _ *paFighter) {
			if j != t {
				m.harm(i, j, dmg*0.35, paHit)
			}
		})
	case 2: // Fairy
		m.heal(i, f.max*0.035)
	case 3: // Phoenix: 3 burn ticks
		g.burn, g.burnN, g.burnT, g.burnBy = dmg*0.18, 3, 0.8, i
	case 5: // Wolf
		m.heal(i, dmg*0.2)
	}
}

// act is the skill, attack and footwork of pet i against its target.
func (m *petRoom) act(i int, dt, rush float64) {
	f := m.r[i].f
	f.rage, f.dash, f.dashCD = f.rage-dt, f.dash-dt, f.dashCD-dt
	if f.stun > 0 {
		f.stun -= dt
		return
	}
	g, k := m.r[f.foe].f, paKinds[f.sp]
	dx, dy := g.x-f.x, g.y-f.y
	d := math.Max(0.01, math.Hypot(dx, dy))
	ux, uy := dx/d, dy/d
	f.cd -= dt
	f.skill -= dt
	if f.skill <= 0 && d < 250 {
		f.skill, f.cd = paSkillCD, math.Max(f.cd, 0.6)
		m.skill(i, f.foe, rush)
		return
	}
	speed := k.speed * 1.6
	if f.rage > 0 {
		speed *= 1.3
	}
	if rand.Float64() < 0.1*dt {
		f.spin = -f.spin
	}
	if f.back > 0 { // spring away from the opponent after striking
		f.back -= dt
		s := speed * 1.5 * dt
		f.x, f.y = f.x-ux*s, f.y-uy*s
		return
	}
	if d > k.reach { // close in, weaving, with a burst of speed now and then
		if d > 150 && f.dashCD <= 0 {
			f.dash, f.dashCD = 0.3, 2.5+2*rand.Float64()
		}
		if f.dash > 0 {
			speed *= 2.2
		}
		s := math.Min(speed*dt, d-k.reach+1)
		w := speed * dt * 0.12 * f.spin
		f.x, f.y = f.x+ux*s-uy*w, f.y+uy*s+ux*w
		return
	}
	if f.cd <= 0 {
		f.cd = k.iv
		m.strike(i, f.foe, rush)
		f.back = 0.3
	}
	s := speed * dt * 0.3 * f.spin // prowl round the target
	back := 0.0
	if k.reach > 80 && d < k.reach*0.7 {
		back = speed * dt // ranged pets keep their distance
	}
	f.x, f.y = f.x-uy*s-ux*back, f.y+ux*s-uy*back
}

// arena moves the fight one tick and reports whether it is over.
func (m *petRoom) arena(dt float64) bool {
	now := float64(m.tick) * dt
	rush := 1 + math.Max(0, now-paRush)/8
	order := rand.Perm(len(m.r)) // nobody always strikes first
	for _, i := range order {
		f := m.r[i].f
		if f.hp <= 0 || m.alive() < 2 {
			continue
		}
		if f.burnN > 0 {
			if f.burnT -= dt; f.burnT <= 0 {
				f.burnN, f.burnT = f.burnN-1, 0.8
				m.harm(f.burnBy, i, f.burn*rush, paBurn)
				if f.hp <= 0 {
					continue
				}
			}
		}
		// keep the target; change now and then if another pet is much closer
		near, nd := -1, 1e9
		for j, q := range m.r {
			if j != i && q.f.hp > 0 {
				if d := math.Hypot(q.f.x-f.x, q.f.y-f.y); d < nd {
					near, nd = j, d
				}
			}
		}
		if near < 0 {
			continue
		}
		if f.foe < 0 || m.r[f.foe].f.hp <= 0 || nd < 0.6*math.Hypot(m.r[f.foe].f.x-f.x, m.r[f.foe].f.y-f.y) {
			f.foe = near
		}
		m.act(i, dt, rush)
	}
	// push apart and keep inside the circle
	for i, a := range m.r {
		for _, b := range m.r[i+1:] {
			if a.f.hp <= 0 || b.f.hp <= 0 {
				continue
			}
			dx, dy := b.f.x-a.f.x, b.f.y-a.f.y
			if d := math.Hypot(dx, dy); d < paPetGap {
				if d < 0.01 {
					dx, dy, d = 1, 0, 1
				}
				s := (paPetGap - d) / 2
				a.f.x, a.f.y = a.f.x-dx/d*s, a.f.y-dy/d*s
				b.f.x, b.f.y = b.f.x+dx/d*s, b.f.y+dy/d*s
			}
		}
	}
	for _, q := range m.r {
		if d := math.Hypot(q.f.x, q.f.y); d > paRadius {
			q.f.x, q.f.y = q.f.x/d*paRadius, q.f.y/d*paRadius
		}
	}
	if m.alive() > 1 && now < paLimit {
		return false
	}
	// rank whoever is still standing by share of HP left
	for n := m.alive(); n > 0; n-- {
		low := -1
		for i, q := range m.r {
			if q.f.hp > 0 && q.place == 0 && (low < 0 || q.f.hp/q.f.max < m.r[low].f.hp/m.r[low].f.max) {
				low = i
			}
		}
		m.r[low].place = n
	}
	return true
}
