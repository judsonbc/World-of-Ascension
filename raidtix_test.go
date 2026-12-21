package main

import (
	"strings"
	"testing"
	"time"
)

// v5_589 a ticket reward is paid once per period, the server decides the amount, unknown sources pay nothing
func TestTixGrant(t *testing.T) {
	riftFile = t.TempDir() + "/rift.json"
	riftTix = map[string]*riftTicket{}
	h := newHub()
	p := riftTestPlayer(h, "Tix", 100) // 3 Rift + 1 Dungeon Ticket
	ask := func(k string) string {
		h.riftTixGrant(p, k)
		return strings.Join(riftDrain(p), "")
	}
	if o := ask("ach:l3"); !strings.Contains(o, `"ok":1`) || riftGet(p).N != 6 || riftGet(p).DN != 2 {
		t.Fatalf("ach:l3 should pay 3 Rift + 1 Dungeon: %s %+v", o, riftGet(p))
	}
	if o := ask("ach:l3"); !strings.Contains(o, `"ok":0`) || riftGet(p).N != 6 {
		t.Fatalf("a second claim of a once-only source paid again: %s", o)
	}
	if o := ask("ach:nope"); !strings.Contains(o, `"ok":0`) {
		t.Fatalf("unknown source paid: %s", o)
	}
	if o := ask("dq:all"); !strings.Contains(o, `"ok":1`) || riftGet(p).N != 7 {
		t.Fatalf("dq:all: %s", o)
	}
	if o := ask("dq:all"); !strings.Contains(o, `"ok":0`) {
		t.Fatalf("daily bonus paid twice in one day: %s", o)
	}
	riftGet(p).Gr["dq:all"] = tixStamp("day", time.Now()) - 1 // yesterday's bonus: today it pays again
	if o := ask("dq:all"); !strings.Contains(o, `"ok":1`) {
		t.Fatalf("daily bonus did not pay on a new day: %s", o)
	}
	n, d := riftGet(p).N, riftGet(p).DN
	if o := ask("qm:3"); !strings.Contains(o, `"ok":1`) || riftGet(p).N != n+1 || riftGet(p).DN != d+1 {
		t.Fatalf("qm:3 = 1 Rift + 1 Dungeon: %s", o)
	}
	n, d = riftGet(p).N, riftGet(p).DN
	if o := ask("qm:4"); !strings.Contains(o, `"ok":1`) || riftGet(p).N != n+1 || riftGet(p).DN != d {
		t.Fatalf("qm:4 = 1 Rift: %s", o)
	}
	for _, k := range []string{"qm:0", "qm:03", "qm:999", "qc:x", "qc:", "qm:-1"} {
		if o := ask(k); !strings.Contains(o, `"ok":0`) {
			t.Fatalf("%s paid: %s", k, o)
		}
	}
	// the cap
	riftGet(p).N = raidTixCap - 1
	delete(riftGet(p).Gr, "ach:l4")
	ask("ach:l4")
	if riftGet(p).N != raidTixCap {
		t.Fatalf("tickets above the cap: %d", riftGet(p).N)
	}
}

func TestTixPeriods(t *testing.T) {
	mon := time.Date(2026, 12, 21, 10, 0, 0, 0, time.UTC) // a Monday
	sun := time.Date(2026, 12, 20, 23, 59, 0, 0, time.UTC)
	sat := time.Date(2026, 12, 26, 12, 0, 0, 0, time.UTC)
	nextMon := time.Date(2026, 12, 28, 0, 0, 1, 0, time.UTC)
	if tixStamp("week", mon) == tixStamp("week", sun) || tixStamp("week", mon) != tixStamp("week", sat) || tixStamp("week", nextMon) == tixStamp("week", mon) {
		t.Fatal("weeks must run Monday to Sunday")
	}
	if tixStamp("month", mon) != tixStamp("month", sat) || tixStamp("month", mon) == tixStamp("month", time.Date(2027, 1, 1, 0, 0, 0, 0, time.UTC)) {
		t.Fatal("month stamp")
	}
	if tixStamp("once", mon) != 1 {
		t.Fatal("once stamp")
	}
}

func TestWbTix(t *testing.T) {
	if r, d := wbTixFor(3, true, true, true); r != 3 || d != 1 {
		t.Fatalf("top + last hit + tier 3: %d %d", r, d)
	}
	if r, d := wbTixFor(0, false, false, true); r != 0 || d != 0 {
		t.Fatalf("tier 0 pays no ticket: %d %d", r, d)
	}
	if r, d := wbTixFor(3, true, true, false); r != 0 || d != 0 {
		t.Fatal("a boss that was not killed pays no ticket")
	}
}

// an offline World Boss reward pays its tickets at once, by e-mail
func TestWbTixOffline(t *testing.T) {
	riftFile = t.TempDir() + "/rift.json"
	riftTix = map[string]*riftTicket{}
	riftTixGiveEmail(" Off@X ", 2, 1)
	k := riftGetKey("off@x")
	if k.N != 5 || k.DN != 2 {
		t.Fatalf("offline tickets: %+v", k)
	}
	riftTixGiveEmail("", 5, 5) // no account, nothing happens
}

// v5_591 the weekly Dungeon bonus: open once a week (UTC, Monday), pays coins + the tickets
func TestWeeklyDungeonBonus(t *testing.T) {
	tk := &riftTicket{}
	if !tk.weeklyOpen() {
		t.Fatal("a new account has the weekly bonus open")
	}
	tk.Wk = tixStamp("week", time.Now())
	if tk.weeklyOpen() {
		t.Fatal("open again in the same week")
	}
	tk.Wk--
	if !tk.weeklyOpen() {
		t.Fatal("not open in a new week")
	}
	rw := &wbRew{G: -1}
	dgWeeklyAdd(rw, 5)
	if rw.RT != dgWeeklyRT || rw.DT != dgWeeklyDT || rw.C <= 0 || rw.O <= 0 || len(rw.GL) != 1 {
		t.Fatalf("weekly bonus content: %+v", rw)
	}
	tk2 := &riftTicket{N: 3, DN: 1}
	tk2.tixAdd(rw.RT, rw.DT)
	if tk2.N != 3+dgWeeklyRT || tk2.DN != 1+dgWeeklyDT {
		t.Fatalf("tickets: %+v", tk2)
	}
}
