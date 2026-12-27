package main

// ENDLESS TOWER: a Rift whose boss returns after every kill, one floor higher and hitting harder, until the timer ends.
// The reward grows with the floors beaten (up to towerPayCap). v5_648: the best floor and the milestone bonus (every towerStep floors) are
// per account, per tower and per WEEK (Monday 00:00 UTC, like the leaderboards), and each tower has its own weekly floor board.

import "time"

const (
	towerAtk     = 1.15 // boss attack multiplier per floor
	towerPayCap  = 5    // coins and ore stop growing after this many floors
	towerDur     = 5 * 60 // seconds for a whole Tower run, the 5 monster groups included (v5_703: was riftDur, 30 minutes)
	towerStep    = 10   // every towerStep floors pay a milestone bonus, once a week per tower
	towerEggs    = 5    // Pet Eggs in one milestone bonus
	towerLvlStep = 100  // one Tower for every 100 boss levels that has a monster world (not 1000: the Arena band)
)

// towerLevels: 100, 200 ... up to the highest world.
func towerLevels() []int {
	var out []int
	for lvl := towerLvlStep; lvl <= worldDefs[len(worldDefs)-1].hi; lvl += towerLvlStep {
		if riftWorldFor(lvl) >= 0 {
			out = append(out, lvl)
		}
	}
	return out
}

// towerDefs builds the Tower entries from the Rift of the same level, so they share their balance.
// main() adds them to riftDefs (not a package initialiser: the Rift and Dungeon tests expect their own list).
func towerDefs() []riftDef {
	var out []riftDef
	for _, lvl := range towerLevels() {
		for _, d := range riftDefs {
			if d.lvl != lvl || d.dg || d.tower {
				continue
			}
			d.tower = true
			d.name = "Endless Tower Lv " + itoa(lvl)
			d.desc = "The boss returns stronger after every kill. How many floors can you beat before time runs out? Every " + itoa(towerStep) + " floors pays a bonus once a week."
			out = append(out, d)
			break
		}
	}
	return out
}

// towerWeek drops last week's bests and paid milestones.
func (t *riftTicket) towerWeek(now time.Time) {
	if ws := lbWeekStart(now); t.TwW != ws || t.TwB == nil || t.TwM == nil {
		t.TwW, t.TwB, t.TwM = ws, map[int]int{}, map[int]int{}
	}
}

// towerFloor handles a beaten floor: the boss stands up again (from phase 0, a little stronger) and the floor goes on the board
// for everybody inside who has damaged it, so somebody who leaves later keeps the place.
func (h *Hub) towerFloor(r *Realm, m *Mon) {
	run := r.rift
	run.floor++
	run.won = run.floor
	if run.won > towerPayCap {
		run.won = towerPayCap
	}
	for _, p := range r.players {
		if e := run.dmg[p.id]; e != nil && e.d > 0 {
			lbs.addTower(p, run.def.lvl, run.floor)
		}
	}
	riftRevive(m)
	m.atk *= towerAtk
	h.riftNote(r, "ENDLESS TOWER: floor "+itoa(run.floor)+" beaten! Next floor.", "#ffd24a")
}

// riftRevive puts a beaten raid boss back at its spot with full health and its skill phases reset (Tower and Boss Rush).
func riftRevive(m *Mon) {
	m.dead, m.hp, m.state, m.target, m.dmgBy = false, m.maxhp, 0, nil, nil
	m.x, m.y = m.hx, m.hy
	m.phase, m.skInit, m.casts = 0, false, nil
}

// towerDue: how many milestones the run has reached that this account has not been paid for this week.
func towerDue(t *riftTicket, run *riftRun) int {
	if !run.def.tower {
		return 0
	}
	t.towerWeek(time.Now())
	if n := run.floor/towerStep - t.TwM[run.def.lvl]; n > 0 {
		return n
	}
	return 0
}

// towerPay records the best floor of the week and adds the due milestone bonuses to rw. It returns how many it added.
// Each is a top-tier individual reward in coins and ore, towerEggs eggs and a gear piece (Epic for the first, then Legendary).
func towerPay(t *riftTicket, run *riftRun, rw *wbRew) int {
	n := towerDue(t, run)
	lvl := run.def.lvl
	if run.floor > t.TwB[lvl] {
		t.TwB[lvl] = run.floor
	}
	for i := 0; i < n; i++ {
		base := riftRewardForD(false, run.def.wi, 3, 0, false, true, false)
		rw.C += base.C
		rw.O += base.O
		rw.E += towerEggs
		floor := 2
		if t.TwM[lvl] > 0 {
			floor = 3
		}
		rw.GL = append(rw.GL, floor)
		rw.G = -1
		t.TwM[lvl]++
	}
	return n
}
