package main

// v5_588 RAID BOSS SKILLS (Rift + Dungeon).
//
// The boss of a Rift run, the boss of a Dungeon run and the medium boss of a Dungeon fight with SKILLS on top of their melee hit.
// Every skill is an AoE that is announced first: the server sends the ground areas (circles) and the wind-up time, the client draws a
// "gear ring" marker there (violet floor, amber fill that grows to the edge, two toothed rings turning in opposite directions - clearly
// different from the red flashing area of a PLAYER skill). When the wind-up is over the server hits everybody who still stands inside a circle.
// Step out of the ring in time = no damage. A boss stands still (does not chase) while its skill winds up.
//
//   Rift boss          2 skills: Gear Slam, Grinding Nova
//   Medium boss        the same 2 skills, a little weaker and slower (Dungeon only)
//   Dungeon boss       5 skills: Gear Slam, Grinding Nova, Triple Crush, Cog Rain, Overdrive Crush (the last one only below 30% HP)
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
	bskFinal                      // a huge circle around the boss, only below bskFinalHP
)

const (
	bskSlack   = 14.0 // a player counts as inside when his centre is within r + this of the ring centre
	bskFirstCd = 4.0  // seconds after the fight starts until the first skill
	bskFinalHP = 0.30 // Overdrive Crush is only used below this share of the boss HP
	bskMaxZone = 8    // most circles of one cast (the client draws at most 8)
)

type bossSkillDef struct {
	kind bossSkillKind
	name string
	wind float64 // seconds the rings show before the hit
	r    float64 // circle radius
	mul  float64 // damage = boss ATK x mul (then the player's DEF and the level gap, like a melee hit)
}

type bossSkillSet struct {
	skills []bossSkillDef
	gapLo  float64 // pause between two skills (after the hit), random between gapLo and gapHi
	gapHi  float64
}

var (
	riftBossSkills = bossSkillSet{[]bossSkillDef{
		{bskSlam, "Gear Slam", 1.8, 130, 1.8},
		{bskNova, "Grinding Nova", 2.2, 240, 2.2},
	}, 6.0, 8.5}
	midBossSkills = bossSkillSet{[]bossSkillDef{
		{bskSlam, "Gear Slam", 2.0, 120, 1.6},
		{bskNova, "Grinding Nova", 2.4, 220, 2.0},
	}, 8.0, 10.0}
	dgBossSkills = bossSkillSet{[]bossSkillDef{
		{bskSlam, "Gear Slam", 1.6, 150, 2.0},
		{bskNova, "Grinding Nova", 2.0, 290, 2.4},
		{bskCrush, "Triple Crush", 1.8, 125, 1.8},
		{bskRain, "Cog Rain", 2.2, 105, 1.4},
		{bskFinal, "Overdrive Crush", 3.2, 360, 3.6},
	}, 4.5, 6.5}
)

type bossZone struct{ x, y, r float64 }

type bossCast struct {
	id    int
	name  string
	left  float64
	mul   float64
	zones []bossZone
}

var bossCastSeq int

// bossSkillsOf: the skills of this boss (nil = it has none).
func (r *Realm) bossSkillsOf(m *Mon) *bossSkillSet {
	if r.rift == nil {
		return nil
	}
	switch {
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
		if p.joined && !p.gone && p.hunted() {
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
		if d.kind == bskFinal && m.hp > m.maxhp*bskFinalHP {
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
	if len(set.skills) > 1 && m.hp <= m.maxhp*bskFinalHP { // low HP: the Overdrive Crush comes often
		for _, i := range pool {
			if set.skills[i].kind == bskFinal && rand.Intn(2) == 0 {
				pick = i
			}
		}
	}
	d := set.skills[pick]
	m.skLast = pick
	var zs []bossZone
	switch d.kind {
	case bskSlam:
		zs = append(zs, bossZone{tg[0].x, tg[0].y, d.r})
	case bskNova, bskFinal:
		zs = append(zs, bossZone{m.x, m.y, d.r})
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
	m.casts = append(m.casts, c)
	m.skCd = set.gapLo + rand.Float64()*(set.gapHi-set.gapLo)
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
	}
}

// bossCastsClear drops every running skill of m and tells the clients to remove the rings (the boss died, the run is over).
func (r *Realm) bossCastsClear(m *Mon) {
	if len(m.casts) == 0 {
		return
	}
	m.casts = nil
	r.sendAll([]byte(`{"t":"bskc"}`), nil)
}
