package main

// DUELS: "/duel name" challenges a player, "/duel name" back accepts, "/duel end" gives up, "/duel record [name]" shows wins / losses (duelrecords.go). For duelSecs the two can hit
// each other in any PvP mode (outside town), with their real stats. A duel is free: the loser is left at 1 HP and
// yields (client), so nobody dies, loses coins or gets a PvP kill.

import (
	"strings"
	"time"
)

const (
	duelSecs    = 180
	duelAskSecs = 30
	duelCount   = 5     // countdown after accepting
	duelRadius  = 1000.0 // the ring round the middle of the two players: leaving it loses the duel
	duelSafe    = 5 // seconds after a yield in which the two cannot hit each other
)

func dueling(a, b *Player) bool {
	return a.duelWith == b.id && b.duelWith == a.id && time.Now().Before(a.duelEnd) && !duelCounting(a, b)
}

func duelCounting(a, b *Player) bool {
	return a.duelWith == b.id && b.duelWith == a.id && time.Until(a.duelEnd) > duelSecs*time.Second
}

// duelStop ends the duel of p. p is the side that lost it (died, yielded, left the ring, changed world, disconnected or gave up).
// Nothing is recorded during the countdown; a duel whose time has run out is a draw, whoever ends it.
func (h *Hub) duelStop(p *Player) {
	q := h.players[p.duelWith]
	p.duelWith = 0
	if q == nil || q.duelWith != p.id {
		return
	}
	q.duelWith = 0
	counted := time.Until(p.duelEnd) <= duelSecs*time.Second
	draw := !time.Now().Before(p.duelEnd)
	for _, x := range []*Player{p, q} {
		msg := map[string]interface{}{"t": "duel", "i": 0}
		line := "The duel is over."
		if counted {
			var rec duelRec
			switch {
			case draw:
				rec, msg["dr"] = duels.add(x, 0, 0, 1), 1
				line = "Time is up: the duel is a draw."
			case x == q:
				rec, msg["w"] = duels.add(x, 1, 0, 0), 1
			default:
				rec, msg["w"] = duels.add(x, 0, 1, 0), 0
			}
			msg["rec"] = []int{rec.W, rec.L, rec.D}
			line += " Your record: " + rec.String() + "."
		}
		x.send(jsonBytes(msg))
		x.sysMsg(line)
	}
}

// duelSweep runs once a second: duels that ran out of time end as draws.
func (h *Hub) duelSweep(now time.Time) {
	for _, p := range h.players {
		if p.duelWith != 0 && !now.Before(p.duelEnd) {
			h.duelStop(p)
		}
	}
}

// duelYield: the client of p reports that its duel is lost.
func (h *Hub) duelYield(p *Player) {
	q := h.players[p.duelWith]
	if q == nil || !dueling(p, q) {
		return
	}
	p.lastHitBy = 0
	p.duelSafeID, p.duelSafeEnd = q.id, time.Now().Add(duelSafe*time.Second)
	p.sysMsg(q.name + " won the duel.")
	q.sysMsg("You won the duel against " + p.name + ".")
	h.duelStop(p)
}

// duelBounds runs on every position update: a duellist outside the ring (or in another world) loses.
func (h *Hub) duelBounds(p *Player) {
	q := h.players[p.duelWith]
	if q == nil || q.duelWith != p.id || time.Now().After(p.duelEnd) {
		return
	}
	if p.realm == q.realm && dist(p.x, p.y, p.duelX, p.duelY) <= duelRadius {
		return
	}
	p.duelSafeID, p.duelSafeEnd = q.id, time.Now().Add(duelSafe*time.Second)
	p.lastHitBy = 0
	p.sysMsg("You left the duel ring. " + q.name + " wins.")
	q.sysMsg(p.name + " left the duel ring. You win the duel.")
	h.duelStop(p)
}

// duelCommand handles /duel, which every player may use.
func (h *Hub) duelCommand(p *Player, line string) bool {
	f := strings.Fields(line)
	if len(f) == 0 || !strings.EqualFold(f[0], "/duel") {
		return false
	}
	name := strings.TrimSpace(line[len(f[0]):])
	if len(name) > 8 && strings.EqualFold(name[:8], "decline ") { // the Decline button of the invite
		who := strings.TrimSpace(name[8:])
		for _, q := range h.players {
			if q.joined && strings.EqualFold(q.name, who) && q.duelAsk == p.id {
				q.duelAsk = 0
				q.sysMsg(p.name + " declined your duel.")
			}
		}
		return true
	}
	if strings.EqualFold(name, "record") || (len(name) > 7 && strings.EqualFold(name[:7], "record ")) {
		h.duelShowRecord(p, strings.TrimSpace(name[6:]))
		return true
	}
	if strings.EqualFold(name, "yield") { // sent by the client, not typed
		h.duelYield(p)
		return true
	}
	if strings.EqualFold(name, "end") {
		h.duelStop(p)
		return true
	}
	for _, q := range h.players {
		if q == p || !q.joined || !strings.EqualFold(q.name, name) {
			continue
		}
		if q.realm != p.realm || p.realm.rift != nil {
			p.sysMsg("You can only duel a player in your world, outside raids.")
		} else if dist(p.x, p.y, q.x, q.y) > 600 {
			p.sysMsg("Stand closer to " + q.name + " to duel.")
		} else if dist((p.x+q.x)/2, (p.y+q.y)/2, worldCentre, worldCentre) < townR+duelRadius {
			p.sysMsg("Too close to town for a duel. Move farther out.")
		} else if q.duelAsk == p.id && time.Since(q.duelAskAt) < duelAskSecs*time.Second {
			h.duelStop(p)
			h.duelStop(q)
			q.duelAsk = 0
			p.duelWith, q.duelWith = q.id, p.id
			p.duelEnd = time.Now().Add((duelCount + duelSecs) * time.Second)
			q.duelEnd = p.duelEnd
			p.duelX, p.duelY = (p.x+q.x)/2, (p.y+q.y)/2
			q.duelX, q.duelY = p.duelX, p.duelY
			for _, x := range [][2]*Player{{p, q}, {q, p}} {
				x[0].send(jsonBytes(map[string]interface{}{"t": "duel", "i": x[1].id, "x": p.duelX, "y": p.duelY, "r": duelRadius}))
				x[0].sysMsg("Duel with " + x[1].name + " accepted. It starts in " + itoa(duelCount) + " seconds and lasts 3 minutes. Fight outside town.")
			}
		} else {
			p.duelAsk, p.duelAskAt = q.id, time.Now()
			p.sysMsg("Duel request sent to " + q.name + ".")
			q.sysMsg(p.name + " challenges you to a duel.")
			q.send(jsonBytes(map[string]interface{}{"t": "duelask", "n": p.name}))
		}
		return true
	}
	p.sysMsg("Usage: /duel name (that player must be online), /duel record [name], or /duel end.")
	return true
}
