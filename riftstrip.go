package main

// Rift STRIP MAP (v5_575). A Rift run used to be played on the ordinary round world with the boss 600 units north of the arrival point.
// Now every Rift run has its own map: a long STRIP, not a circle.
//
//   start pad  ->  group 1  ->  group 2  ->  group 3  ->  group 4  ->  group 5  ->  boss arena (wider room)
//
//   - 5 monster GROUPS along the corridor, riftGroupSize (24) monsters each (8 packs of 3, see groupMons). The level climbs from a low level in group 1
//     to nearly the boss level in group 5 (riftGroupFrac x the boss level). Group monsters do not respawn: a cleared group stays cleared.
//   - Monster DEF and boss DEF are raised so a full team of 5 is needed: x(1 + riftMonDefPerHead*(n-1)) / x(1 + riftBossDefPerHead*(n-1)), n = team size (1..5).
//   - BOSS HP: a normal boss x riftHpBase (rift.go) x (1 + riftHpPerHead per extra player), the way the World Boss has a big HP pool, but far smaller (World Boss = x60).
//   - BOSS FIGHT: while the boss is fighting, MINIONS keep appearing in a ring around it (every riftMinionEvery seconds, up to riftMinionCap(n) alive at once).
//     They come out of riftMinionSlots pre-made dead slots of the realm (monster ids are fixed, the client has them from the start) and are announced with {"t":"ms","b":[entry..]}.
//
// Geometry (distance NORTH of the hub centre, the hub itself is never drawn in a run): the corridor runs from riftStripY0 to riftStripY1 (half width riftStripW1),
// the boss arena from riftStripY1 to riftStripY2 (half width riftStripW2). The server pulls every player back inside (riftStripClamp), the client draws and clamps the same shape
// (it gets it in the "world" message: "strip", see riftStripShape).

import (
	"math"
	"math/rand"
	"time"
)

const (
	riftGroups     = 5
	riftGroupSize  = 24 // monsters per group (the request: 20 or more)
	riftMinionSlot = 30 // minion slots in the realm (the most that can ever be alive)

	riftStripW1 = 900.0   // corridor half width
	riftStripW2 = 1500.0  // boss arena half width
	riftStripY0 = 2500.0  // start edge: this far north of the hub centre (the hub is out of sight and out of the way from here)
	riftStripY1 = 12000.0 // corridor ends / arena begins
	riftStripY2 = 14500.0 // far wall of the arena (stays inside the world radius)

	riftGroupFirst = 4400.0 // centre of group 1
	riftGroupGap   = 1700.0 // distance between two groups
	riftGroupDepth = 450.0  // a group stands inside +- this along the corridor
	riftBossY      = 13300.0
	riftGateMargin = 600.0 // v5_577 the GATE of a group stands this far north of its centre (its depth 450 + 150): nobody walks past it until the group is wiped out

	riftMinionEvery = 8 // seconds between minion waves
	riftMinionDelay = 3 // seconds after the boss starts fighting until the first wave

	riftMonDefPerHead  = 0.25 // monster DEF x (1 + this per extra player): 5 players = x2.0
	riftBossDefPerHead = 0.35 // boss DEF x (1 + this per extra player): 5 players = x2.4
)

// riftGroupFrac: the level of group k as a share of the boss level (low at the start, high at the last group before the boss).
var riftGroupFrac = [riftGroups]float64{0.40, 0.55, 0.70, 0.85, 0.97}

func riftGroupLvl(bossLvl, g int) int {
	return maxI(1, int(math.Round(float64(bossLvl)*riftGroupFrac[clampI(g, 0, riftGroups-1)])))
}

func riftGroupY(g int) float64 { return worldCentre - (riftGroupFirst + float64(g)*riftGroupGap) }

func riftStripStart() (float64, float64) {
	return worldCentre + (rand.Float64()*2-1)*250, worldCentre - riftStripY0 - 110
}

// riftStripClamp pulls (x, y) back inside the strip.
func riftStripClamp(x, y float64) (float64, float64) {
	yy := clampF(y, worldCentre-riftStripY2, worldCentre-riftStripY0)
	w := riftStripW1
	if yy < worldCentre-riftStripY1 {
		w = riftStripW2
	}
	return clampF(x, worldCentre-w, worldCentre+w), yy
}

// riftGateY (v5_577): the northmost y a player may stand at right now. The groups must be cleared IN ORDER: while group g is the first one that still has monsters,
// the way north of its gate (riftGroupY(g) - riftGateMargin) is closed. ok is false once all 5 groups are down (the way to the boss is open). The client mirrors this
// (stripGateY in 04_rift.js, from the cleared-group count RF.gs).
func riftGateY(run *riftRun) (float64, bool) {
	if g := riftFirstOpen(run); g < riftGroups {
		return riftGroupY(g) - riftGateMargin, true
	}
	return 0, false
}

// riftFirstOpen: index (0..4) of the first group that still has monsters, riftGroups (5) when every group is down. Sent to the clients as "gg" in the rfd message.
func riftFirstOpen(run *riftRun) int {
	if run == nil {
		return riftGroups
	}
	for g := 0; g < riftGroups; g++ {
		if !run.cleared[g] {
			return g
		}
	}
	return riftGroups
}

// riftPlayerClamp: the strip walls plus the gate of the first group that is not cleared yet.
func riftPlayerClamp(run *riftRun, x, y float64) (float64, float64) {
	x, y = riftStripClamp(x, y)
	if gy, ok := riftGateY(run); ok && y < gy {
		y = gy
	}
	return x, y
}

// riftStripShape: what the client needs to draw and clamp the strip (all distances are offsets from the hub centre; y offsets are "north").
func riftStripShape() map[string]interface{} {
	gy := make([]float64, riftGroups)
	for g := range gy {
		gy[g] = worldCentre - riftGroupY(g)
	}
	return map[string]interface{}{"w1": riftStripW1, "w2": riftStripW2, "y0": riftStripY0, "y1": riftStripY1, "y2": riftStripY2, "g": gy, "by": riftBossY, "gm": riftGateMargin}
}

// riftDefMul: the DEF multiplier of a team of n (1..5) for monsters or the boss.
func riftDefMul(n int, boss bool) float64 {
	per := riftMonDefPerHead
	if boss {
		per = riftBossDefPerHead
	}
	return 1 + per*float64(clampI(n, 1, riftMaxLobby)-1)
}

func riftBoostDef(m *Mon, mul float64) {
	m.def = int(math.Round(float64(m.def) * mul))
}

// riftMinionCap: how many minions can be alive at once around the boss; riftMinionBatch: how many come per wave.
func riftMinionCap(n int) int   { return 6 + 3*clampI(n, 1, riftMaxLobby) }
func riftMinionBatch(n int) int { return 2 + clampI(n, 1, riftMaxLobby) }

// riftStripMons builds every monster of a run: index 0 = the boss (rift.go relies on that), then the 5 groups, then the minion slots (dead until the boss fight).
func riftStripMons(d *riftDef, n int) []*Mon {
	boss := newMon(d.wi, 0, worldCentre, worldCentre-riftBossY, d.bi, d.lvl)
	boss.maxhp = math.Round(boss.maxhp * riftHpBase * (1 + riftHpPerHead*float64(n-1)))
	boss.hp = boss.maxhp
	boss.life = 1e9
	boss.aggro = 650
	boss.rift = true
	riftBoostDef(boss, riftDefMul(n, true))
	mons := []*Mon{boss}
	dm := riftDefMul(n, false)
	for g := 0; g < riftGroups; g++ {
		lv := riftGroupLvl(boss.lvl, g)
		first := len(mons)
		cy := riftGroupY(g)
		for i := 0; i < riftGroupSize; i++ {
			x := worldCentre + (rand.Float64()*2-1)*(riftStripW1-220)
			y := cy + (rand.Float64()*2-1)*riftGroupDepth
			m := newMonLv(d.wi, len(mons), x, y, -1, 0, lv)
			m.rg, m.noresp = g+1, true
			riftBoostDef(m, dm)
			mons = append(mons, m)
		}
		groupMons(mons[first:])
	}
	lv5 := riftGroupLvl(boss.lvl, riftGroups-1)
	for i := 0; i < riftMinionSlot; i++ {
		m := newMonLv(d.wi, len(mons), boss.hx, boss.hy, -1, 0, lv5)
		m.dead, m.noresp, m.minion = true, true, true
		riftBoostDef(m, dm)
		mons = append(mons, m)
	}
	return mons
}

// riftMonDown: a monster of the strip fell (called from the hit handler). A group that is wiped out is announced.
func (h *Hub) riftMonDown(r *Realm, m *Mon) {
	run := r.rift
	if run == nil || run.done || m.rg < 1 || m.rg > riftGroups || run.cleared[m.rg-1] {
		return
	}
	for _, o := range r.mons {
		if o.rg == m.rg && !o.dead {
			return
		}
	}
	run.cleared[m.rg-1] = true
	run.stage++
	if len(r.mons) > 0 && r.mons[0] != nil {
		h.riftDamageMsgs(r, r.mons[0]) // v5_577 the clients learn about the opened gate at once (auto-hunt moves on to the next group)
	}
	if run.stage >= riftGroups {
		h.riftNote(r, "All 5 groups are down! The way to the boss is open.", "#ffd24a")
	} else {
		h.riftNote(r, "Group "+itoa(m.rg)+" cleared ("+itoa(run.stage)+"/"+itoa(riftGroups)+").", "#8ff0c4")
	}
}

// riftStripTick, once a second while the run is on: once the boss is fighting, minions keep appearing around it.
func (h *Hub) riftStripTick(r *Realm, boss *Mon) {
	run := r.rift
	if run.done || (boss.state != 1 && boss.hp >= boss.maxhp) {
		return
	}
	now := time.Now()
	if !run.minOn {
		run.minOn = true
		run.minAt = now.Add(riftMinionDelay * time.Second)
		h.riftNote(r, "The boss calls its minions!", "#ff9a6a")
	}
	if now.Before(run.minAt) {
		return
	}
	run.minAt = now.Add(riftMinionEvery * time.Second)
	h.riftSpawnMinions(r, boss)
}

// riftSpawnMinions brings up to a wave of minions in a ring round the boss (never more than riftMinionCap alive).
func (h *Hub) riftSpawnMinions(r *Realm, boss *Mon) []*Mon {
	crew := len(r.rift.back)
	alive := 0
	for _, m := range r.mons {
		if m.minion && !m.dead {
			alive++
		}
	}
	need := minI(riftMinionBatch(crew), riftMinionCap(crew)-alive)
	if need <= 0 {
		return nil
	}
	lv := riftGroupLvl(boss.lvl, riftGroups-1)
	dm := riftDefMul(crew, false)
	var out []interface{}
	var spawned []*Mon
	for _, s := range r.mons {
		if need <= 0 {
			break
		}
		if !s.minion || !s.dead {
			continue
		}
		a := rand.Float64() * math.Pi * 2
		d := 280 + rand.Float64()*260
		x, y := riftStripClamp(boss.x+math.Cos(a)*d, boss.y+math.Sin(a)*d)
		id := s.id
		*s = *newMonLv(r.wi, id, x, y, -1, 0, lv)
		s.noresp, s.minion = true, true
		s.aggro = 900
		riftBoostDef(s, dm)
		var best *Player
		bd := math.MaxFloat64
		for _, p := range r.players {
			if p.hunted() {
				if dd := dist(p.x, p.y, s.x, s.y); dd < bd {
					bd, best = dd, p
				}
			}
		}
		if best != nil {
			s.state, s.target = 1, best
		}
		out = append(out, s.entry())
		spawned = append(spawned, s)
		need--
	}
	if len(out) > 0 {
		r.sendAll(jsonBytes(map[string]interface{}{"t": "ms", "b": out}), nil)
	}
	return spawned
}

// riftFreeze (run over): every monster that is still alive besides the boss drops silently; the client removes them with one {"t":"rcl"}.
func (h *Hub) riftClearField(r *Realm) {
	for _, m := range r.mons {
		if !m.boss && !m.dead {
			m.dead, m.state, m.target, m.dmgBy = true, 0, nil, nil
		}
	}
	r.sendAll([]byte(`{"t":"rcl"}`), nil)
}

func maxI(a, b int) int {
	if a > b {
		return a
	}
	return b
}

func minI(a, b int) int {
	if a < b {
		return a
	}
	return b
}
