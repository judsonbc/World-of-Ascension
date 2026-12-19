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
	if len(riftBossSkills.skills) != 2 || len(dgBossSkills.skills) != 5 || len(midBossSkills.skills) != 2 {
		t.Fatalf("skills: rift %d, dungeon %d, medium %d", len(riftBossSkills.skills), len(dgBossSkills.skills), len(midBossSkills.skills))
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
