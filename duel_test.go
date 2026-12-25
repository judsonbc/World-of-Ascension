package main

import (
	"path/filepath"
	"testing"
	"time"
)

func duelPair(t *testing.T) (*Hub, *Player, *Player) {
	t.Helper()
	duels = &DuelBook{m: map[string]*duelRec{}}
	h := &Hub{players: map[int]*Player{}, realms: map[int]*Realm{}}
	a := &Player{id: 1, name: "Ann", email: "a@x", joined: true}
	b := &Player{id: 2, name: "Bob", email: "b@x", joined: true}
	h.players[1], h.players[2] = a, b
	return h, a, b
}

// start puts the two in a duel that has `left` of its time remaining.
func start(a, b *Player, left time.Duration) {
	a.duelWith, b.duelWith = b.id, a.id
	a.duelEnd = time.Now().Add(left)
	b.duelEnd = a.duelEnd
}

func want(t *testing.T, p *Player, w, l, d int) {
	t.Helper()
	if r := duels.get(p); r.W != w || r.L != l || r.D != d {
		t.Fatalf("%s: got %d/%d/%d, want %d/%d/%d", p.name, r.W, r.L, r.D, w, l, d)
	}
}

func TestDuelRecords(t *testing.T) {
	h, a, b := duelPair(t)

	start(a, b, time.Minute)
	h.duelStop(a) // a loses
	want(t, a, 0, 1, 0)
	want(t, b, 1, 0, 0)
	h.duelStop(a) // a second report of the same duel counts nothing
	h.duelStop(b)
	want(t, a, 0, 1, 0)

	start(a, b, (duelSecs+3)*time.Second) // still counting down
	h.duelStop(b)
	want(t, a, 0, 1, 0)
	want(t, b, 1, 0, 0)

	start(a, b, time.Minute)
	h.duelSweep(time.Now()) // still running
	if a.duelWith == 0 {
		t.Fatal("sweep ended a running duel")
	}
	start(a, b, -time.Second)
	h.duelSweep(time.Now())
	want(t, a, 0, 1, 1)
	want(t, b, 1, 0, 1)

	start(a, b, time.Minute)
	b.realm = &Realm{players: map[int]*Player{b.id: b}}
	h.leaveRealm(b) // disconnect or world change
	want(t, a, 1, 1, 1)
	want(t, b, 1, 1, 1)
}

func TestDuelRecordsSaved(t *testing.T) {
	duelFile = filepath.Join(t.TempDir(), "duels.json")
	d := &DuelBook{m: map[string]*duelRec{}}
	d.add(&Player{name: "Ann", email: "a@x"}, 1, 0, 0)
	d.flush()
	r, ok := loadDuels().find("ann")
	if !ok || r.W != 1 {
		t.Fatalf("record not saved: %v %+v", ok, r)
	}
}
