package main

import (
	"strings"
	"testing"
	"time"
)

// A whole Tower run through the real lobby and boss-kill path.
func TestTowerRun(t *testing.T) {
	riftFile = t.TempDir() + "/rift.json"
	lbFile = t.TempDir() + "/lb.json"
	riftTix = map[string]*riftTicket{}
	old, oldLB := riftDefs, lbs
	defer func() { riftDefs, lbs = old, oldLB }()
	lbs = &LB{d: lbData{M: map[string]*lbRec{}, Week: lbWeekStart(time.Now())}}
	riftDefs = append(append([]riftDef{}, riftDefs...), towerDefs()...)
	idx := len(old)
	d := riftDefs[idx]

	h := newHub()
	theHub = h
	h.realms[3] = newRealm(3)
	a := wbTestPlayer(h, 1, "A", h.realms[3])
	a.email, a.ps, a.lv = "a@x", d.ps, 200
	riftTix[riftKey(a)] = &riftTicket{N: 3, Day: 1 << 40, DN: 1, DD: 1 << 40}

	run := func(floors int) string {
		h.riftLobbyMsg(a, &inMsg{M: "create", I: idx})
		h.riftLobbyMsg(a, &inMsg{M: "start"})
		r := a.realm
		if r.rift == nil || !r.rift.def.tower {
			t.Fatal("no tower run")
		}
		boss := r.mons[0]
		atk := boss.atk
		for i := 0; i < floors; i++ {
			drain(a)
			h.riftAddDmg(r, a, boss.hp)
			boss.phase, boss.skInit = 3, true
			boss.dmgBy = map[int]*Player{a.id: a}
			r.kill(boss, a)
			h.riftKilled(r, boss)
			if boss.dead || boss.hp != boss.maxhp || boss.phase != 0 || boss.skInit {
				t.Fatalf("floor %d: boss not reset (dead %v, hp %v, phase %d)", i+1, boss.dead, boss.hp, boss.phase)
			}
			if got := drain(a); !strings.Contains(got, `"l":0,"tw":1`) {
				t.Fatalf("floor %d: wrong kill message %s", i+1, got)
			}
			if r.rift.done {
				t.Fatal("the run ended on a floor")
			}
		}
		if floors > 1 && boss.atk <= atk {
			t.Fatal("boss attack did not rise")
		}
		drain(a)
		h.riftFinish(r, r.rift.floor > 0)
		out := drain(a)
		h.onRift(a, &inMsg{M: "exit"})
		return out
	}

	if out := run(12); !strings.Contains(out, "Floors 12, your best this week 12") || !strings.Contains(out, "Floor 10 bonus") {
		t.Fatalf("first run: %s", out)
	}
	if rows := lbs.rows("t100"); len(rows) != 1 || rows[0].s != 12 {
		t.Fatalf("board: %+v", rows)
	}
	if out := run(11); strings.Contains(out, "bonus)") && strings.Contains(out, "Floor 10 bonus") {
		t.Fatalf("milestone paid twice: %s", out)
	}
	if out := run(3); !strings.Contains(out, "your best this week 12") {
		t.Fatalf("best was lowered: %s", out)
	}

	tk := riftTix[riftKey(a)]
	tk.TwW -= 7 * 86400 // a new week
	tk.N = 3
	if out := run(10); !strings.Contains(out, "your best this week 10") || !strings.Contains(out, "Floor 10 bonus") {
		t.Fatalf("new week: %s", out)
	}
	lbs.mu.Lock()
	lbs.roll(time.Now().Add(7 * 24 * time.Hour))
	lbs.mu.Unlock()
	if len(lbs.rows("t100")) != 0 || len(lbs.d.Prev["t100"]) != 1 {
		t.Fatal("the board did not roll over")
	}
}
