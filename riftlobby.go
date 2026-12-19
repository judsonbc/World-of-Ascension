package main

// Rift raid lobbies (v5_574). The "Raid Party" part of the Rift window:
//   - "Create a Raid" opens a LOBBY for one rift. The creator is its leader. The lobby is LISTED under that rift for everybody (Menu > Rift) and anybody who fits can join
//     with one tap: NO approval by the leader. Privacy: Public (everybody), Private (needs the password the leader typed), Clan (only clan mates of the leader; hidden from others).
//   - A lobby holds up to riftMaxLobby (5) players. A member needs the lobby's PS requirement (never lower than the rift's) and a Raid Ticket (spent when the run starts).
//   - The leader can KICK any member, switch Auto-Start (the run starts by itself when the lobby is full) and press Start (a lobby of one starts a solo run).
//   - Leaving, losing the connection or being kicked takes you out at once; when the leader leaves the next member leads; an empty lobby, or one nobody touched for riftLobbyIdle, is closed.
//   - Starting spends 1 Raid Ticket of every member and launches the run (riftLaunch in rift.go), the lobby is gone then.
//
// Client -> server (all {"t":"rift","m":...}):
//   "lobbies","i":riftIndex                               ask for the open lobbies of one rift
//   "create","i":riftIndex,"tx":title,"w":0|1|2,"name":password,"ps":requirement   (w: 0 Public, 1 Private, 2 Clan)
//   "join","i":lobbyId,"name":password                    "leave"      "kick","i":playerId (leader)      "auto","on":0|1 (leader)      "start" (leader)
// Server -> client:
//   {"t":"rfo","i":riftIndex,"r":[[lobbyId,title,leaderName,leaderLv,members,max,ps,priv]..]}      the list
//   {"t":"rfy","id":lobbyId,"i":riftIndex,"n":title,"l":leaderId,"pv":priv,"ps":ps,"au":0|1,"mx":5,"m":[[id,name,lv,ps,cls]..],"note":"x joined."}   your lobby (note = a toast, optional)
//   {"t":"rfy","x":1,"note":"..."}                                                                  you are in no lobby (any more)

import (
	"sort"
	"strings"
	"time"
	"unicode/utf8"
)

const (
	riftLobbyIdle  = 15 * 60 // seconds a lobby may stay untouched (nobody joined / left / changed it)
	riftTitleMax   = 28      // runes of the Raid Introduction
	riftPwMax      = 12
	riftListMax    = 40 // lobbies sent per list
	riftDefaultTit = "Recruiting Raid"
)

const (
	riftPubOpen    = 0
	riftPubPrivate = 1
	riftPubClan    = 2
)

type riftLobby struct {
	id      int
	def     int
	title   string
	priv    int
	pw      string
	clan    string // lower-case clan name of the leader, for the Clan privacy
	ps      int
	auto    bool
	leader  *Player
	members []*Player
	touched time.Time
}

func (l *riftLobby) full() bool { return len(l.members) >= riftMaxLobby }

func (l *riftLobby) has(p *Player) bool {
	for _, m := range l.members {
		if m == p {
			return true
		}
	}
	return false
}

// riftClanOf: the lower-case clan name of p's account ("" = no clan).
func riftClanOf(p *Player) string {
	e := strings.ToLower(strings.TrimSpace(p.email))
	if e == "" || cls == nil {
		return ""
	}
	n, _, _, _ := cls.snapshot(e)
	return strings.ToLower(n)
}

// visibleTo: a Clan lobby is only seen by the clan mates of its leader; the others are listed to everybody.
func (l *riftLobby) visibleTo(p *Player) bool {
	if l.priv != riftPubClan {
		return true
	}
	return l.clan != "" && riftClanOf(p) == l.clan
}

// riftOpenCounts: how many lobbies with a free seat p can see, per rift index.
func (h *Hub) riftOpenCounts(p *Player) map[int]int {
	m := map[int]int{}
	for _, l := range h.lobbies {
		if !l.full() && l.visibleTo(p) {
			m[l.def]++
		}
	}
	return m
}

func (h *Hub) riftLobbyMsg(p *Player, in *inMsg) {
	switch in.M {
	case "lobbies":
		h.riftSendLobbies(p, in.I)
	case "create":
		h.riftLobbyCreate(p, in)
	case "join":
		h.riftLobbyJoin(p, in.I, in.Name)
	case "leave":
		if p.lobby == nil {
			h.riftLobbyState(p, "")
			return
		}
		h.riftLobbyLeave(p, "You left the raid.")
	case "kick":
		h.riftLobbyKick(p, in.I)
	case "auto":
		l := p.lobby
		if l == nil || l.leader != p {
			p.sysMsg("Only the raid leader can change that.")
			return
		}
		l.auto = in.On != 0
		l.touched = time.Now()
		note := "Auto-Start is off."
		if l.auto {
			note = "Auto-Start is on: the raid starts when it is full."
		}
		h.riftLobbyPush(l, note)
		if l.auto && l.full() {
			h.riftLobbyStart(l, p)
		}
	case "start":
		l := p.lobby
		if l == nil || l.leader != p {
			p.sysMsg("Only the raid leader can start the raid.")
			return
		}
		h.riftLobbyStart(l, p)
	}
}

func (h *Hub) riftSendLobbies(p *Player, def int) {
	if def < 0 || def >= len(riftDefs) {
		return
	}
	var ls []*riftLobby
	for _, l := range h.lobbies {
		if l.def == def && !l.full() && l.visibleTo(p) {
			ls = append(ls, l)
		}
	}
	sort.Slice(ls, func(a, b int) bool { return ls[a].id > ls[b].id }) // newest first
	if len(ls) > riftListMax {
		ls = ls[:riftListMax]
	}
	rows := make([][]interface{}, 0, len(ls))
	for _, l := range ls {
		rows = append(rows, []interface{}{l.id, l.title, l.leader.name, l.leader.lv, len(l.members), riftMaxLobby, l.ps, l.priv})
	}
	p.send(jsonBytes(map[string]interface{}{"t": "rfo", "i": def, "r": rows}))
}

// riftLobbyState tells p which lobby it is in (or that it is in none), with an optional toast.
func (h *Hub) riftLobbyState(p *Player, note string) {
	l := p.lobby
	if l == nil {
		p.send(jsonBytes(map[string]interface{}{"t": "rfy", "x": 1, "note": note}))
		return
	}
	p.send(h.riftLobbyMsgFor(l, note))
}

func (h *Hub) riftLobbyMsgFor(l *riftLobby, note string) []byte {
	ms := make([][]interface{}, 0, len(l.members))
	for _, m := range l.members {
		ms = append(ms, []interface{}{m.id, m.name, m.lv, m.ps, m.cls})
	}
	au := 0
	if l.auto {
		au = 1
	}
	lid := 0
	if l.leader != nil {
		lid = l.leader.id
	}
	return jsonBytes(map[string]interface{}{"t": "rfy", "id": l.id, "i": l.def, "n": l.title, "l": lid, "pv": l.priv, "ps": l.ps, "au": au, "mx": riftMaxLobby, "m": ms, "note": note})
}

func (h *Hub) riftLobbyPush(l *riftLobby, note string) {
	b := h.riftLobbyMsgFor(l, note)
	for _, m := range l.members {
		m.send(b)
	}
}

// riftCanEnter tells why p cannot be in a raid of this rift with this PS requirement ("" = fine).
func riftCanEnter(p *Player, d *riftDef, psNeed int) string {
	switch {
	case !p.joined || p.gone || p.realm == nil:
		return "You are not ready."
	case p.realm.rift != nil:
		return "You are already inside a Rift run."
	case p.ps < psNeed:
		return "You need " + itoa(psNeed) + " PS for " + d.name + " (your PS: " + itoa(p.ps) + ")."
	case riftGet(p).N < 1:
		return "You have no Raid Ticket left today."
	}
	return ""
}

func (h *Hub) riftLobbyCreate(p *Player, in *inMsg) {
	if in.I < 0 || in.I >= len(riftDefs) {
		return
	}
	if p.lobby != nil {
		p.sysMsg("You are already in a raid. Leave it first.")
		return
	}
	d := &riftDefs[in.I]
	psNeed := in.Ps
	if psNeed < d.ps {
		psNeed = d.ps
	}
	if psNeed > p.ps && p.ps >= d.ps {
		psNeed = p.ps // a leader cannot ask for more PS than they have themselves
	}
	if why := riftCanEnter(p, d, psNeed); why != "" {
		p.sysMsg(why)
		return
	}
	title := cleanChat(in.Tx)
	for utf8.RuneCountInString(title) > riftTitleMax {
		_, n := utf8.DecodeLastRuneInString(title)
		title = title[:len(title)-n]
	}
	title = strings.TrimSpace(title)
	if title == "" {
		title = riftDefaultTit
	}
	l := &riftLobby{def: in.I, title: title, priv: riftPubOpen, ps: psNeed, leader: p, touched: time.Now()}
	switch in.W {
	case riftPubPrivate:
		pw := cleanChat(in.Name)
		for utf8.RuneCountInString(pw) > riftPwMax {
			_, n := utf8.DecodeLastRuneInString(pw)
			pw = pw[:len(pw)-n]
		}
		if pw == "" {
			p.sysMsg("A Private raid needs a password.")
			return
		}
		l.priv, l.pw = riftPubPrivate, pw
	case riftPubClan:
		c := riftClanOf(p)
		if c == "" {
			p.sysMsg("You are not in a clan, so you cannot make a Clan raid.")
			return
		}
		l.priv, l.clan = riftPubClan, c
	}
	if h.lobbies == nil {
		h.lobbies = map[int]*riftLobby{}
	}
	h.nextLobby++
	l.id = h.nextLobby
	l.members = []*Player{p}
	h.lobbies[l.id] = l
	p.lobby = l
	h.riftLobbyPush(l, "")
}

func (h *Hub) riftLobbyJoin(p *Player, id int, pw string) {
	if p.lobby != nil {
		p.sysMsg("You are already in a raid. Leave it first.")
		return
	}
	l := h.lobbies[id]
	if l == nil {
		p.sysMsg("That raid is gone.")
		return
	}
	d := &riftDefs[l.def]
	switch {
	case l.full():
		p.sysMsg("That raid is full.")
		return
	case !l.visibleTo(p):
		p.sysMsg("That raid is for clan mates only.")
		return
	case l.priv == riftPubPrivate && strings.TrimSpace(cleanChat(pw)) != l.pw:
		p.sysMsg("Wrong password.")
		return
	}
	if why := riftCanEnter(p, d, l.ps); why != "" {
		p.sysMsg(why)
		return
	}
	// no permission from the leader is needed: the seat is taken at once
	l.members = append(l.members, p)
	p.lobby = l
	l.touched = time.Now()
	h.riftLobbyPush(l, p.name+" joined.")
	if l.auto && l.full() {
		h.riftLobbyStart(l, l.leader)
	}
}

// riftLobbyLeave takes p out of its lobby. msg "" = silent for p (a disconnect); otherwise p is told and gets the "no lobby" state.
func (h *Hub) riftLobbyLeave(p *Player, msg string) { h.riftLobbyOut(p, msg, "") }

// riftLobbyOut is riftLobbyLeave with its own toast for the others (note "" = "<name> left.").
func (h *Hub) riftLobbyOut(p *Player, msg, note string) {
	l := p.lobby
	if l == nil {
		return
	}
	p.lobby = nil
	for i, m := range l.members {
		if m == p {
			l.members = append(l.members[:i], l.members[i+1:]...)
			break
		}
	}
	if msg != "" {
		p.send(jsonBytes(map[string]interface{}{"t": "rfy", "x": 1, "note": msg}))
	}
	if len(l.members) == 0 {
		delete(h.lobbies, l.id)
		return
	}
	l.touched = time.Now()
	if note == "" {
		note = p.name + " left."
	}
	if l.leader == p {
		l.leader = l.members[0]
		note += " " + l.leader.name + " is now the raid leader."
	}
	h.riftLobbyPush(l, note)
}

func (h *Hub) riftLobbyKick(p *Player, id int) {
	l := p.lobby
	if l == nil || l.leader != p {
		p.sysMsg("Only the raid leader can remove players.")
		return
	}
	var q *Player
	for _, m := range l.members {
		if m.id == id {
			q = m
		}
	}
	switch {
	case q == nil:
		return
	case q == p:
		p.sysMsg("You cannot remove yourself. Use Leave.")
		return
	}
	h.riftLobbyOut(q, "You were removed from the raid by "+p.name+".", q.name+" was removed from the raid.")
}

// riftLobbyStart: the leader starts the raid for everybody in the lobby.
func (h *Hub) riftLobbyStart(l *riftLobby, starter *Player) {
	d := &riftDefs[l.def]
	if why := riftCheckTeam(d, l.ps, l.members); why != "" {
		if starter != nil {
			starter.sysMsg("Cannot start: " + why)
		}
		h.riftLobbyPush(l, "Cannot start: "+why)
		return
	}
	team := append([]*Player(nil), l.members...)
	delete(h.lobbies, l.id)
	for _, q := range team {
		q.lobby = nil
		q.send(jsonBytes(map[string]interface{}{"t": "rfy", "x": 1}))
	}
	if l.leader != nil { // v5_578 leader first: the raid members are put into one party (riftAutoParty in party.go)
		for i, q := range team {
			if q == l.leader {
				team[0], team[i] = team[i], team[0]
				break
			}
		}
	}
	h.riftLaunch(d, team, h.riftAutoParty(team))
}

// riftLobbySweep, once a second: closes lobbies nobody touched for riftLobbyIdle.
func (h *Hub) riftLobbySweep() {
	now := time.Now()
	for id, l := range h.lobbies {
		if now.Sub(l.touched) < riftLobbyIdle*time.Second {
			continue
		}
		delete(h.lobbies, id)
		for _, m := range l.members {
			m.lobby = nil
			m.send(jsonBytes(map[string]interface{}{"t": "rfy", "x": 1, "note": "The raid was closed after " + itoa(riftLobbyIdle/60) + " minutes of waiting."}))
		}
	}
}
