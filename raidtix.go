package main

// v5_589 RAID TICKETS AS REWARDS.
//
// A Rift Ticket / Dungeon Ticket can now be a reward of a few quests, daily / weekly / login rewards, achievements and the World Boss.
//   - World Boss: paid by the SERVER at the end of the event (wbTixFor, worldboss.go), also to players who are offline.
//   - Everything else is paid by the CLIENT game (quests, dailies, achievements live in the save), so the client only ASKS: {"t":"rift","m":"tix","tx":"ach:l3"}.
//     The server decides what that source pays (tixSources below, or the qm:/qc: rules) and pays it ONCE per period (once / UTC day / UTC week / UTC month),
//     kept per account in rift.json ("gr"), so a client that asks twice, or has its save rolled back, cannot farm tickets.
//     Answer: {"t":"rftg","k":key,"ok":1,"r":riftTickets,"d":dungeonTickets,"tk":RiftTicketsNow,"dk":DungeonTicketsNow} (ok 0 = not paid: unknown source or already paid in this period).
// The same table is in the client (RAID_TIX, web-src/client/04_rift.js): keep them equal, node tools/check_constants.js compares them.
// Tickets are capped at raidTixCap (the daily refill never lowers a higher number).

import (
	"strconv"
	"strings"
	"time"
)

const raidTixCap = 99

type tixSrc struct {
	rt, dt int    // Rift Tickets, Dungeon Tickets
	per    string // "once", "day", "week", "month": how often this source may pay
}

var tixSources = map[string]tixSrc{
	// daily / weekly bonus, weekly quests, login calendar and streak
	"dq:all":   {1, 0, "day"},
	"wq:all":   {2, 1, "week"},
	"wq:boss":  {1, 0, "week"},
	"wq:chest": {1, 0, "week"},
	"lg:7":     {1, 0, "month"},
	"lg:14":    {1, 0, "month"},
	"lg:21":    {1, 0, "month"},
	"lg:28":    {2, 1, "month"},
	"st:7":     {1, 0, "month"},
	"st:14":    {1, 1, "month"},
	"st:30":    {2, 1, "month"},
	"st:60":    {3, 1, "month"},
	"st:100":   {5, 2, "month"},
	// achievements (the bigger ones)
	"ach:l1": {1, 0, "once"},
	"ach:l2": {2, 0, "once"},
	"ach:l3": {3, 1, "once"},
	"ach:l4": {5, 2, "once"},
	"ach:b3": {2, 1, "once"},
	"ach:t2": {1, 0, "once"},
	"ach:c2": {2, 0, "once"},
	"ach:o3": {2, 0, "once"},
	"ach:h3": {2, 0, "once"},
	"ach:g3": {2, 0, "once"},
	"ach:p4": {2, 1, "once"},
	"ach:r2": {3, 1, "once"},
	"ach:v3": {2, 0, "once"},
	"ach:q2": {2, 0, "once"},
	"ach:w3": {3, 1, "once"},
}

// tixLookup: what a source pays. "qm:W" = the main quest of world W (a Rift Ticket, plus a Dungeon Ticket in every 3rd world), "qc:W" = the story chapter of world W (a Rift Ticket). Both once.
func tixLookup(key string) (tixSrc, bool) {
	if s, ok := tixSources[key]; ok {
		return s, true
	}
	if strings.HasPrefix(key, "qm:") || strings.HasPrefix(key, "qc:") {
		w, err := strconv.Atoi(key[3:])
		if err != nil || w < 1 || w >= len(worldDefs) || strconv.Itoa(w) != key[3:] {
			return tixSrc{}, false
		}
		if key[1] == 'm' && w%3 == 0 {
			return tixSrc{1, 1, "once"}, true
		}
		return tixSrc{1, 0, "once"}, true
	}
	return tixSrc{}, false
}

// tixStamp: the number of the current period (UTC). Weeks start on Monday (1970-01-01 was a Thursday).
func tixStamp(per string, now time.Time) int64 {
	now = now.UTC()
	day := now.Unix() / 86400
	switch per {
	case "day":
		return day
	case "week":
		return (day + 3) / 7
	case "month":
		return int64(now.Year())*12 + int64(now.Month())
	}
	return 1
}

func tixCap(n int) int {
	if n > raidTixCap {
		return raidTixCap
	}
	return n
}

// tixAdd gives tickets (capped).
func (t *riftTicket) tixAdd(rt, dt int) {
	t.N = tixCap(t.N + rt)
	t.DN = tixCap(t.DN + dt)
}

// riftTixGrant answers {"t":"rift","m":"tix","tx":key}.
func (h *Hub) riftTixGrant(p *Player, key string) {
	deny := func() {
		p.send(jsonBytes(map[string]interface{}{"t": "rftg", "k": key, "ok": 0}))
	}
	src, ok := tixLookup(key)
	if !ok {
		deny()
		return
	}
	tk := riftGet(p)
	st := tixStamp(src.per, time.Now())
	if prev, had := tk.Gr[key]; had && prev >= st {
		deny()
		return
	}
	if tk.Gr == nil {
		tk.Gr = map[string]int64{}
	}
	tk.Gr[key] = st
	tk.tixAdd(src.rt, src.dt)
	riftSave()
	p.send(jsonBytes(map[string]interface{}{"t": "rftg", "k": key, "ok": 1, "r": src.rt, "d": src.dt, "tk": tk.N, "dk": tk.DN}))
}

// wbTixFor: the tickets of a World Boss reward (killed only): Rift Tickets by damage tier (0 / 1 / 1 / 2) + 1 for the last hit, a Dungeon Ticket for the top 3 damage dealers.
func wbTixFor(tier int, top, lastHit, killed bool) (rt, dt int) {
	if !killed || tier < 0 || tier > 3 {
		return 0, 0
	}
	rt = []int{0, 1, 1, 2}[tier]
	if lastHit {
		rt++
	}
	if top {
		dt = 1
	}
	return rt, dt
}

// riftTixGiveEmail pays tickets to an account by e-mail (online or not). The caller saves (riftSave) once afterwards.
func riftTixGiveEmail(email string, rt, dt int) {
	if rt <= 0 && dt <= 0 {
		return
	}
	k := strings.ToLower(strings.TrimSpace(email))
	if k == "" {
		return
	}
	riftGetKey(k).tixAdd(rt, dt)
}
