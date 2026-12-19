package main

import (
	"strings"
	"testing"
	"time"
)

func wbTestPlayer(h *Hub, id int, name string, r *Realm) *Player {
	p := &Player{id: id, name: name, email: name + "@x", out: make(chan []byte, 1000), realm: r, joined: true, x: worldCentre, y: worldCentre}
	h.players[id] = p
	r.players[id] = p
	return p
}

func drain(p *Player) string {
	var s []string
	for {
		select {
		case b := <-p.out:
			s = append(s, string(b))
		default:
			return strings.Join(s, "\n")
		}
	}
}

func TestWorldBoss(t *testing.T) {
	wbFile = t.TempDir() + "/wb.json"
	lbFile = t.TempDir() + "/lb.json"
	wbs = loadWB()
	lbs = loadLB()
	h := newHub()
	theHub = h
	h.realms[2] = newRealm(2)
	r := h.realms[2]
	a, b, c := wbTestPlayer(h, 1, "A", r), wbTestPlayer(h, 2, "B", r), wbTestPlayer(h, 3, "C", r)
	h.wbSpawn(5, 2)
	m := r.mons[wbs.monID]
	if !m.wb || m.maxhp < 1e6 || !wbs.active {
		t.Fatal("boss not spawned", m.maxhp)
	}
	// damage: A 60%, B 39.8%, C 0.2% (below the 0.5% share)
	m.hp = m.maxhp
	h.wbAddDmg(a, m.maxhp*.6)
	h.wbAddDmg(b, m.maxhp*.398)
	h.wbAddDmg(c, m.maxhp*.002)
	m.hp, m.dead = 0, true
	a.x, a.y, b.x, b.y, c.x, c.y = m.x, m.y, m.x, m.y, m.x, m.y
	drain(a)
	drain(b)
	drain(c)
	h.wbFinish(true, m.x, m.y)
	if len(wbs.chests) < 3 || wbs.chests[0].rar != 3 {
		t.Fatal("chests", len(wbs.chests))
	}
	ra, rb, rc := drain(a), drain(b), drain(c)
	if !strings.Contains(ra, `"t":"wbrw"`) || !strings.Contains(rb, `"t":"wbrw"`) || strings.Contains(rc, `"t":"wbrw"`) {
		t.Fatalf("rewards wrong:\n%s\n--\n%s\n--\n%s", ra, rb, rc)
	}
	if !strings.Contains(ra, `"t":"wbc"`) {
		t.Fatal("no chests sent")
	}
	// chest lock: A opens, B is refused, B hits A (phit -> wbHit), then B can open
	ch := wbs.chests[0]
	a.x, a.y, b.x, b.y = ch.x, ch.y, ch.x, ch.y
	h.onWBChest(a, &inMsg{M: "open", I: ch.id})
	if ch.lock != a || !strings.Contains(drain(a), `"t":"wbg"`) {
		t.Fatal("A should hold the lock")
	}
	h.onWBChest(b, &inMsg{M: "open", I: ch.id})
	if ch.lock != a || !strings.Contains(drain(b), "is opening this chest") {
		t.Fatal("B must be refused")
	}
	if !pvpCanHit(b, a) { // A holds a lock: attackable even if B is peaceful
		t.Fatal("holder should be attackable")
	}
	h.wbHit(a)
	if ch.lock != nil {
		t.Fatal("hit must release")
	}
	h.onWBChest(b, &inMsg{M: "open", I: ch.id})
	if ch.lock != b {
		t.Fatal("B should hold it now")
	}
	// too early claim releases, a full opening gets the chest
	h.onWBChest(b, &inMsg{M: "claim", I: ch.id})
	if ch.lock != nil || len(wbs.chests) < 3 {
		t.Fatal("early claim must fail")
	}
	h.onWBChest(b, &inMsg{M: "open", I: ch.id})
	ch.lockAt = time.Now().Add(-20 * time.Second)
	n := len(wbs.chests)
	h.onWBChest(b, &inMsg{M: "claim", I: ch.id})
	if len(wbs.chests) != n-1 || !strings.Contains(drain(b), `"t":"wbok"`) {
		t.Fatal("B should have got the chest")
	}
	// offline reward waits
	wbs.give(h, "off@x", &wbRew{C: 5, G: 1})
	if wbs.data.Pend["off@x"] == nil {
		t.Fatal("no pending reward")
	}
	// timeout payout is small and chest-free
	h.wbSpawn(6, 3)
	h.wbAddDmg(a, 100)
	nc := len(wbs.chests)
	h.wbFinish(false, 0, 0)
	if len(wbs.chests) != nc {
		t.Fatal("timeout must not drop chests")
	}
}

func TestWBSchedule(t *testing.T) {
	if wbWorldFor(0) != 1 || wbWorldFor(int64(len(worldDefs)-1)) != 1 || wbWorldFor(2) != 3 {
		t.Fatal("rotation")
	}
}
