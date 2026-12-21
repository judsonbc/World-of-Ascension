package main

import (
	"strings"
	"testing"
	"time"
)

// v5_588 a Rift Ticket and a Dungeon Ticket are two separate counters: 3 and 1 a day
func TestDungeonTicketSeparate(t *testing.T) {
	riftTix = map[string]*riftTicket{}
	p := &Player{id: 1, email: "tix@x"}
	tk := riftGet(p)
	if tk.N != riftTicketMax || tk.DN != dungeonTicketMax || riftTicketMax != 3 || dungeonTicketMax != 1 {
		t.Fatalf("a new account must start with 3 Rift and 1 Dungeon Ticket: %+v", tk)
	}
	tk.spend(true)
	if tk.have(true) != 0 || tk.have(false) != 3 {
		t.Fatalf("a Dungeon run spent the wrong ticket: %+v", tk)
	}
	tk.spend(true)
	if tk.DN != 0 {
		t.Fatal("Dungeon Tickets went below 0")
	}
	tk.spend(false)
	if tk.have(false) != 2 || tk.have(true) != 0 {
		t.Fatalf("a Rift run spent the wrong ticket: %+v", tk)
	}
	today := time.Now().Unix() / 86400
	// an account saved before v5_588 has no Dungeon fields: it gets its Dungeon Ticket, the Rift tickets stay as they were
	riftTix[riftKey(p)] = &riftTicket{N: 1, Day: today}
	if tk = riftGet(p); tk.N != 1 || tk.DN != 1 {
		t.Fatalf("old record not migrated: %+v", tk)
	}
	// a new UTC day refills both
	riftTix[riftKey(p)] = &riftTicket{N: 0, Day: today - 1, DN: 0, DD: today - 1}
	if tk = riftGet(p); tk.N != 3 || tk.DN != 1 {
		t.Fatalf("new day did not refill: %+v", tk)
	}
}

// the Dungeon boss has more skills than the Rift boss
func TestBossSkillCounts(t *testing.T) {
	if len(riftBossSkills.skills) != 4 || len(dgBossSkills.skills) != 7 || len(midBossSkills.skills) != 2 || len(wbBossSkills.skills) != 6 {
		t.Fatalf("skills: rift %d, dungeon %d, medium %d, world boss %d", len(riftBossSkills.skills), len(dgBossSkills.skills), len(midBossSkills.skills), len(wbBossSkills.skills))
	}
	if len(dgBossSkills.skills) <= len(riftBossSkills.skills) {
		t.Fatal("the Dungeon boss must have more skills than the Rift boss")
	}
}

func bossTestRealm(def *riftDef) (*Realm, *Mon, *Player) {
	r := &Realm{players: map[int]*Player{}, rift: &riftRun{def: def}}
	m := &Mon{id: 1, boss: true, rift: true, atk: 1000, lvl: 100, hp: 100, maxhp: 100, state: 1, x: worldCentre, y: worldCentre + townR + 300}
	r.mons = []*Mon{m}
	p := &Player{id: 7, name: "T", joined: true, out: make(chan []byte, 64), lv: 100, x: m.x, y: m.y}
	r.players[p.id] = p
	m.target = p
	return r, m, p
}

// a skill is announced first (rings + wind-up), then it lands on a player who stood still inside
func TestBossSkillTelegraphAndHit(t *testing.T) {
	r, m, p := bossTestRealm(&riftDefs[0])
	r.bossSkillStep(m, bskFirstCd+.1)
	if len(m.casts) != 1 {
		t.Fatalf("no skill started: %d casts", len(m.casts))
	}
	if !m.bossCasting() {
		t.Fatal("bossCasting is false during a cast")
	}
	out := strings.Join(riftDrain(p), "")
	if !strings.Contains(out, `"t":"bsk"`) || !strings.Contains(out, `"z":[[`) {
		t.Fatalf("no ring message: %s", out)
	}
	r.bossSkillStep(m, 5)
	if len(m.casts) != 0 {
		t.Fatal("the skill did not land")
	}
	if out = strings.Join(riftDrain(p), ""); !strings.Contains(out, `"t":"bhit"`) {
		t.Fatalf("a player inside the ring was not hit: %s", out)
	}
}

// stepping out of the ring before it lands = no damage
func TestBossSkillDodge(t *testing.T) {
	r, m, p := bossTestRealm(&riftDefs[0])
	r.bossSkillStep(m, bskFirstCd+.1)
	riftDrain(p)
	p.x += 3000
	r.bossSkillStep(m, 5)
	if out := strings.Join(riftDrain(p), ""); strings.Contains(out, `"t":"bhit"`) {
		t.Fatalf("a player far outside the ring was hit: %s", out)
	}
}

// the Dungeon boss only uses Overdrive Crush below 30% HP, and a dead boss drops its rings
func TestBossSkillDungeonAndClear(t *testing.T) {
	r, m, p := bossTestRealm(&riftDefs[dgIndex()])
	m.hp = m.maxhp // full HP: never the Overdrive Crush
	for i := 0; i < 200; i++ {
		m.skLast, m.skCd, m.casts = -1, 0, nil
		m.skInit = true
		r.bossSkillStep(m, .1)
		if len(m.casts) == 1 && m.casts[0].name == "Overdrive Crush" {
			t.Fatal("Overdrive Crush used at full HP")
		}
	}
	riftDrain(p)
	m.casts = []*bossCast{{id: 99, name: "Gear Slam", left: 2, mul: 1}}
	r.bossCastsClear(m)
	if len(m.casts) != 0 || !strings.Contains(strings.Join(riftDrain(p), ""), `"t":"bskc"`) {
		t.Fatal("rings not cleared")
	}
}

// v5_592 HP phases: below 70% / 40% / 15% the boss goes up a phase, the clients are told, and skills unlock by phase
func TestBossPhases(t *testing.T) {
	r, m, p := bossTestRealm(&riftDefs[dgIndex()])
	m.skInit, m.skLast = true, -1
	m.hp = m.maxhp * .6
	r.bossSkillStep(m, .1)
	if m.phase != 1 || !strings.Contains(strings.Join(riftDrain(p), ""), `"t":"bph"`) {
		t.Fatalf("phase 1 not reached or not announced: phase %d", m.phase)
	}
	m.hp = m.maxhp * .1
	r.bossSkillStep(m, .1)
	if m.phase != 3 {
		t.Fatalf("phase 3 expected below 15%%, got %d", m.phase)
	}
	m.hp = m.maxhp * .9 // the phase never goes back down
	r.bossSkillStep(m, .1)
	if m.phase != 3 {
		t.Fatal("phase went back down")
	}
}

func TestBossSkillsUnlockByPhase(t *testing.T) {
	r, m, p := bossTestRealm(&riftDefs[dgIndex()])
	m.hp, m.skInit = m.maxhp, true
	locked := map[string]bool{"Triple Crush": true, "Cog Rain": true, "Gear Storm": true, "Overdrive Crush": true, "Chain Link": true}
	for i := 0; i < 300; i++ {
		m.skLast, m.skCd, m.casts = -1, 0, nil
		r.bossSkillStep(m, .1)
		if len(m.casts) == 1 && locked[m.casts[0].name] {
			t.Fatalf("%s used in phase 0", m.casts[0].name)
		}
	}
	m.hp = m.maxhp * .1 // phase 3: everything is open, the Overdrive Crush comes
	seen := map[string]bool{}
	for i := 0; i < 600; i++ {
		m.skLast, m.skCd, m.casts = -1, 0, nil
		r.bossSkillStep(m, .1)
		if len(m.casts) == 1 {
			seen[m.casts[0].name] = true
		}
	}
	riftDrain(p)
	if !seen["Overdrive Crush"] || !seen["Gear Storm"] {
		t.Fatalf("phase 3 skills not used: %v", seen)
	}
}

// v5_592 the World Boss casts the same rings (no raid run needed), only at players near it
func TestWorldBossSkills(t *testing.T) {
	r, m, p := bossTestRealm(&riftDefs[0])
	r.rift, m.rift, m.wb = nil, false, true
	r.bossSkillStep(m, bskFirstCd+.1)
	if len(m.casts) != 1 || !strings.Contains(strings.Join(riftDrain(p), ""), `"t":"bsk"`) {
		t.Fatal("the World Boss did not start a skill")
	}
	m.casts, m.skCd = nil, 0
	p.x += bskWbRange + 500 // far away: nobody to target
	r.bossSkillStep(m, .1)
	if len(m.casts) != 0 {
		t.Fatal("the World Boss targeted a player out of range")
	}
}

// v5_593 Chain Link: the ring lands on a player, then jumps to the nearest player that was not hit yet (a line links the rings), until the jumps are used up
func TestChainLink(t *testing.T) {
	r, m, p1 := bossTestRealm(&riftDefs[dgIndex()])
	mk := func(id int, dx float64) *Player {
		p := &Player{id: id, name: "C", joined: true, out: make(chan []byte, 64), lv: 100, x: p1.x + dx, y: p1.y}
		r.players[id] = p
		return p
	}
	p2, p3 := mk(8, 300), mk(9, 600)
	m.casts = []*bossCast{{id: 1, name: "Chain Link", left: .1, mul: 1, zones: []bossZone{{p1.x, p1.y, 105}}, chain: 2, wind: 1.1, hit: map[int]bool{}}}
	r.bossSkillStep(m, .2) // ring 1 lands on p1 and jumps to p2 (the nearest unhit player)
	o1, o2 := strings.Join(riftDrain(p1), ""), strings.Join(riftDrain(p2), "")
	if !strings.Contains(o1, `"t":"bhit"`) || strings.Contains(o2, `"t":"bhit"`) {
		t.Fatalf("ring 1 must hit only p1: p1=%s p2=%s", o1, o2)
	}
	if len(m.casts) != 1 || m.casts[0].zones[0].x != p2.x || !strings.Contains(o2, `"f":[`) {
		t.Fatalf("the ring did not jump to p2 with a link: %d casts %s", len(m.casts), o2)
	}
	r.bossSkillStep(m, 1.5) // ring 2 lands on p2 and jumps to p3
	if o := strings.Join(riftDrain(p2), ""); !strings.Contains(o, `"t":"bhit"`) {
		t.Fatalf("ring 2 did not hit p2: %s", o)
	}
	if len(m.casts) != 1 || m.casts[0].zones[0].x != p3.x {
		t.Fatal("the ring did not jump to p3")
	}
	r.bossSkillStep(m, 1.5) // ring 3 lands on p3, no jumps left
	if o := strings.Join(riftDrain(p3), ""); !strings.Contains(o, `"t":"bhit"`) {
		t.Fatalf("ring 3 did not hit p3: %s", o)
	}
	for _, c := range m.casts {
		if c.chain > 0 {
			t.Fatal("the chain went on after its jumps were used up")
		}
	}
}

// nobody to jump to (out of range / all hit): the chain simply ends
func TestChainLinkEnds(t *testing.T) {
	r, m, p1 := bossTestRealm(&riftDefs[dgIndex()])
	m.casts = []*bossCast{{id: 1, name: "Chain Link", left: .1, mul: 1, zones: []bossZone{{p1.x, p1.y, 105}}, chain: 3, wind: 1.1, hit: map[int]bool{}}}
	r.bossSkillStep(m, .2)
	if len(m.casts) != 0 {
		t.Fatal("a chain with nobody left to jump to must end")
	}
	_ = riftDrain(p1)
}
