package main

// v5_588 RAID BOSS SKILLS (Rift + Dungeon).
//
// The boss of a Rift run, the boss of a Dungeon run and the medium boss of a Dungeon fight with SKILLS on top of their melee hit.
// Every skill is an AoE that is announced first: the server sends the ground areas (circles) and the wind-up time, the client draws a
// "gear ring" marker there (violet floor, amber fill that grows to the edge, two toothed rings turning in opposite directions - clearly
// different from the red flashing area of a PLAYER skill). When the wind-up is over the server hits everybody who still stands inside a circle.
// Step out of the ring in time = no damage. A boss stands still (does not chase) while its skill winds up.
//
//   Rift boss          4 skills: Gear Slam, Grinding Nova, Cog Rain (phase 2), Chain Link (phase 3)
//   Medium boss        2 skills: Gear Slam, Grinding Nova (a little weaker and slower, Dungeon only, no phases)
//   Dungeon boss       7 skills: Gear Slam, Grinding Nova, Triple Crush + Chain Link (phase 1), Cog Rain + Gear Storm (phase 2), Overdrive Crush (phase 3)
//   World Boss         6 skills: Gear Slam, Grinding Nova, Cog Rain + Chain Link (phase 1), Gear Storm (phase 2), Overdrive Crush (phase 3)
// v5_592 PHASES: a Rift boss, a Dungeon boss and the World Boss go through 3 phases as their HP falls (below 70%, 40% and 15%). Each phase unlocks skills (the "phase" of a skill), makes the
//   boss cast sooner (pause -12% per phase), wind up faster (-6% per phase) and hit harder (+8% per phase), and the next skill comes within ~1 s. Clients get {"t":"bph","i":bossId,"p":phase,"n":text} (a banner + effect).
//
// Messages (server -> client):
//   {"t":"bsk","i":bossMonId,"id":castId,"n":"Gear Slam","w":windSeconds,"z":[[x,y,r],..]}   a skill starts: draw the rings
//   {"t":"bhit","i":bossMonId,"id":castId,"d":damage,"n":"Gear Slam"}                          you stood inside when it landed
//   {"t":"bskc"}                                                                               all rings vanish (boss died / run over)
// Tune everything in the tables and constants below.

import (
	"math"
	"math/rand"
)

type bossSkillKind int

const (
	bskSlam  bossSkillKind = iota // one circle on one random player
	bskNova                       // a circle around the boss
	bskCrush                      // circles on several different players at once
	bskRain                       // many circles scattered around the players
	bskFinal                      // a huge circle around the boss
	bskStorm                      // a ring of 8 small circles round the boss (safe: the middle, or far away)
	bskChain                      // v5_593 a ring on one player; after it lands it JUMPS to the nearest player that was not hit yet (a gold line links the rings), again and again
)

const (
	bskSlack   = 14.0 // a player counts as inside when his centre is within r + this of the ring centre
	bskFirstCd = 4.0  // seconds after the fight starts until the first skill
	bskMaxZone = 8    // most circles of one cast (the client draws at most 8)
)

type bossSkillDef struct {
	kind bossSkillKind
	name string
	wind float64 // seconds the rings show before the hit
	r    float64 // circle radius
	mul  float64 // damage = boss ATK x mul (then the player's DEF and the level gap, like a melee hit)
	ph   int     // v5_592 the boss phase (0-3) from which this skill is used
	ch   int     // v5_593 Chain Link: how many times the ring jumps on after the first one (+1 in phase 3)
}

type bossSkillSet struct {
	skills []bossSkillDef
	gapLo  float64 // pause between two skills (after the hit), random between gapLo and gapHi
	gapHi  float64
	phased bool // v5_592 the boss goes through the HP phases
}

var (
	riftBossSkills = bossSkillSet{[]bossSkillDef{
		{bskSlam, "Gear Slam", 1.8, 130, 1.8, 0, 0},
		{bskNova, "Grinding Nova", 2.2, 240, 2.2, 0, 0},
		{bskRain, "Cog Rain", 2.2, 95, 1.2, 2, 0},
		{bskChain, "Chain Link", 1.7, 105, 1.4, 3, 2},
	}, 6.0, 8.5, true}
	midBossSkills = bossSkillSet{[]bossSkillDef{
		{bskSlam, "Gear Slam", 2.0, 120, 1.6, 0, 0},
		{bskNova, "Grinding Nova", 2.4, 220, 2.0, 0, 0},
	}, 8.0, 10.0, false}
	dgBossSkills = bossSkillSet{[]bossSkillDef{
		{bskSlam, "Gear Slam", 1.6, 150, 2.0, 0, 0},
		{bskNova, "Grinding Nova", 2.0, 290, 2.4, 0, 0},
		{bskCrush, "Triple Crush", 1.8, 125, 1.8, 1, 0},
		{bskRain, "Cog Rain", 2.2, 105, 1.4, 2, 0},
		{bskStorm, "Gear Storm", 2.4, 90, 1.6, 2, 0},
		{bskChain, "Chain Link", 1.6, 110, 1.5, 1, 3},
		{bskFinal, "Overdrive Crush", 3.2, 360, 3.6, 3, 0},
	}, 4.5, 6.5, true}
	// v5_592 the World Boss (worldboss.go): the same rings, in the open world; only players within bskWbRange of it are targeted
	wbBossSkills = bossSkillSet{[]bossSkillDef{
		{bskSlam, "Gear Slam", 1.8, 150, 1.2, 0, 0},
		{bskNova, "Grinding Nova", 2.4, 280, 1.5, 0, 0},
		{bskRain, "Cog Rain", 2.2, 100, 1.0, 1, 0},
		{bskStorm, "Gear Storm", 2.4, 90, 1.1, 2, 0},
		{bskChain, "Chain Link", 1.7, 115, 1.0, 1, 3},
		{bskFinal, "Overdrive Crush", 3.4, 380, 2.4, 3, 0},
	}, 7.0, 10.0, true}
)

// bskPhaseHP: the HP shares below which phase 1, 2 and 3 begin. bskPhaseName: the banner of each phase.
var (
	bskPhaseHP   = [3]float64{.70, .40, .15}
	bskPhaseName = [4]string{"", "Phase 2: the gears begin to turn", "Phase 3: the gears grind faster", "FINAL PHASE: OVERDRIVE"}
)

const (
	bskWbRange    = 1100.0 // World Boss: players farther than this from the boss are not targeted
	bskChainRange = 700.0  // v5_593 Chain Link: a ring only jumps to a player this close to the ring that just landed
	bskChainWind  = 1.1    // v5_593 wind-up of every jump (before the phase speed-up)
	bskChainDecay = 0.9    // v5_593 every jump hits 10% weaker than the one before
)

// bskPhaseMods: how a phase changes the pauses, the wind-up and the damage.
func bskPhaseMods(ph int) (gap, wind, dmg float64) {
	f := float64(ph)
	return 1 - .12*f, 1 - .06*f, 1 + .08*f
}

type bossZone struct{ x, y, r float64 }

type bossCast struct {
	id    int
	name  string
	left  float64
	mul   float64
	zones []bossZone
	chain int          // v5_593 jumps still to come after this ring lands
	wind  float64      // v5_593 wind-up of the next jump
	hit   map[int]bool // v5_593 players hit by this chain so far (a ring never jumps to them again)
}

var bossCastSeq int

// bossSkillsOf: the skills of this boss (nil = it has none).
func (r *Realm) bossSkillsOf(m *Mon) *bossSkillSet {
	switch {
	case m.wb:
		return &wbBossSkills
	case r.rift == nil:
		return nil
	case m.mid:
		return &midBossSkills
	case m.rift && r.rift.def.dg:
		return &dgBossSkills
	case m.rift:
		return &riftBossSkills
	}
	return nil
}

// bossCasting: a skill of this boss is winding up (it stands still).
func (m *Mon) bossCasting() bool { return len(m.casts) > 0 }

// bossSkillStep runs every simulation step for the bosses of a raid: it lands the skills whose wind-up is over and starts a new one when it is time.
func (r *Realm) bossSkillStep(m *Mon, dt float64) {
	set := r.bossSkillsOf(m)
	if set == nil {
		return
	}
	for i := len(m.casts) - 1; i >= 0; i-- {
		c := m.casts[i]
		c.left -= dt
		if c.left > 0 {
			continue
		}
		r.bossCastLand(m, c)
		m.casts = append(m.casts[:i], m.casts[i+1:]...)
	}
	if set.phased && m.maxhp > 0 { // v5_592 HP phases
		ph := 0
		for i, t := range bskPhaseHP {
			if m.hp <= m.maxhp*t {
				ph = i + 1
			}
		}
		if ph > m.phase {
			m.phase = ph
			if m.skCd > 1.2 {
				m.skCd = 1.2
			}
			r.sendAll(jsonBytes(map[string]interface{}{"t": "bph", "i": m.id, "p": ph, "n": bskPhaseName[ph]}), nil)
		}
	}
	if m.state != 1 || m.bossCasting() {
		return
	}
	if !m.skInit {
		m.skInit = true
		m.skLast = -1
		m.skCd = bskFirstCd
	}
	m.skCd -= dt
	if m.skCd <= 0 {
		r.bossCastStart(m, set)
	}
}

// bossCastStart picks a skill and shows its rings.
func (r *Realm) bossCastStart(m *Mon, set *bossSkillSet) {
	var tg []*Player
	for _, p := range r.players {
		if p.joined && !p.gone && p.hunted() && (!m.wb || dist(p.x, p.y, m.x, m.y) < bskWbRange) {
			tg = append(tg, p)
		}
	}
	if len(tg) == 0 {
		m.skCd = 1
		return
	}
	rand.Shuffle(len(tg), func(i, j int) { tg[i], tg[j] = tg[j], tg[i] })
	var pool []int
	for i, d := range set.skills {
		if d.ph > m.phase { // v5_592 not unlocked yet
			continue
		}
		if i == m.skLast && len(set.skills) > 1 {
			continue
		}
		pool = append(pool, i)
	}
	if len(pool) == 0 {
		m.skCd = 1
		return
	}
	pick := pool[rand.Intn(len(pool))]
	if m.phase >= 3 { // the last phase: the Overdrive Crush comes often
		for _, i := range pool {
			if set.skills[i].kind == bskFinal && rand.Intn(2) == 0 {
				pick = i
			}
		}
	}
	d := set.skills[pick]
	gapM, windM, dmgM := bskPhaseMods(m.phase)
	d.wind *= windM
	d.mul *= dmgM
	m.skLast = pick
	var zs []bossZone
	switch d.kind {
	case bskSlam:
		zs = append(zs, bossZone{tg[0].x, tg[0].y, d.r})
	case bskNova, bskFinal:
		zs = append(zs, bossZone{m.x, m.y, d.r})
	case bskChain:
		zs = append(zs, bossZone{tg[0].x, tg[0].y, d.r})
	case bskStorm:
		for i := 0; i < 8; i++ {
			a := float64(i) / 8 * 2 * math.Pi
			zs = append(zs, bossZone{m.x + math.Cos(a)*200, m.y + math.Sin(a)*200, d.r})
		}
	case bskCrush:
		n := 2 + len(tg)/5
		if n > 5 {
			n = 5
		}
		if n > len(tg) {
			n = len(tg)
		}
		for i := 0; i < n; i++ {
			zs = append(zs, bossZone{tg[i].x, tg[i].y, d.r})
		}
	case bskRain:
		n := 4 + len(tg)/4
		if n > 7 {
			n = 7
		}
		for i := 0; i < n; i++ {
			p := tg[i%len(tg)]
			zs = append(zs, bossZone{p.x + (rand.Float64()-.5)*240, p.y + (rand.Float64()-.5)*240, d.r})
		}
	}
	if len(zs) > bskMaxZone {
		zs = zs[:bskMaxZone]
	}
	if len(zs) == 0 {
		m.skCd = 1
		return
	}
	bossCastSeq++
	c := &bossCast{id: bossCastSeq, name: d.name, left: d.wind, mul: d.mul, zones: zs}
	if d.kind == bskChain {
		c.chain, c.wind, c.hit = d.ch, bskChainWind*windM, map[int]bool{}
		if m.phase >= 3 {
			c.chain++
		}
	}
	m.casts = append(m.casts, c)
	m.skCd = (set.gapLo + rand.Float64()*(set.gapHi-set.gapLo)) * gapM
	z := make([][]float64, 0, len(zs))
	for _, q := range zs {
		z = append(z, []float64{math.Round(q.x), math.Round(q.y), math.Round(q.r)})
	}
	r.sendAll(jsonBytes(map[string]interface{}{"t": "bsk", "i": m.id, "id": c.id, "n": c.name, "w": d.wind, "z": z}), nil)
}

// bossCastLand: the wind-up is over, everybody who is still inside a ring takes the hit (once per cast, however many rings cover him).
func (r *Realm) bossCastLand(m *Mon, c *bossCast) {
	if r.rift != nil && r.rift.done {
		return
	}
	for _, p := range r.players {
		if !p.joined || p.gone || !p.hunted() {
			continue
		}
		inside := false
		for _, z := range c.zones {
			if dist(p.x, p.y, z.x, z.y) < z.r+bskSlack {
				inside = true
				break
			}
		}
		if !inside {
			continue
		}
		dmg := math.Max(1, math.Round(m.atk*c.mul*(.9+rand.Float64()*.2)*(1-defRed(float64(p.def), m.lvl))*monGap(m.lvl, p.lv)))
		p.send(jsonBytes(map[string]interface{}{"t": "bhit", "i": m.id, "id": c.id, "d": dmg, "n": c.name}))
		if c.hit != nil {
			c.hit[p.id] = true
		}
	}
	if c.chain > 0 && len(c.zones) > 0 {
		r.bossChainNext(m, c)
	}
}

// bossChainNext (v5_593): the ring of c has landed; it jumps to the nearest player (within bskChainRange) that this chain has not hit yet and shows a new ring on him, linked to the old one by a line.
// The chain ends when nobody is left in range or after c.chain jumps. The boss stands still while casts are running, so no other skill starts in between.
func (r *Realm) bossChainNext(m *Mon, c *bossCast) {
	last := c.zones[0]
	var best *Player
	bd := bskChainRange
	for _, p := range r.players {
		if !p.joined || p.gone || !p.hunted() || c.hit[p.id] {
			continue
		}
		if d := dist(p.x, p.y, last.x, last.y); d < bd {
			best, bd = p, d
		}
	}
	if best == nil {
		return
	}
	bossCastSeq++
	n := &bossCast{id: bossCastSeq, name: c.name, left: c.wind, mul: c.mul * bskChainDecay, zones: []bossZone{{best.x, best.y, last.r}}, chain: c.chain - 1, wind: c.wind, hit: c.hit}
	m.casts = append(m.casts, n)
	r.sendAll(jsonBytes(map[string]interface{}{"t": "bsk", "i": m.id, "id": n.id, "n": n.name, "w": n.wind,
		"z": [][]float64{{math.Round(best.x), math.Round(best.y), math.Round(last.r)}}, "f": []float64{math.Round(last.x), math.Round(last.y)}}), nil)
}

// bossCastsClear drops every running skill of m and tells the clients to remove the rings (the boss died, the run is over).
func (r *Realm) bossCastsClear(m *Mon) {
	if len(m.casts) == 0 {
		return
	}
	m.casts = nil
	r.sendAll([]byte(`{"t":"bskc"}`), nil)
}
