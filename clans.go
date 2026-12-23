package main

// Clans (v5_493). A straight copy of the friends system (friends.go): requests are saved per ACCOUNT (email) in clans.json, so they
// work while the other player is offline and survive restarts. In-game names (IGN) are permanent, so an invite always reaches the right person.
// The only differences: a clan has a name and up to 50 members, and a player is in at most one clan.
//
// Client -> server: {"t":"clan","m":"create","name":"Clan Name"}   found a clan (you must not be in one)
//                   {"t":"clan","m":"add","name":"Player"}          invite a player (any clan member can)
//                   {"t":"clan","m":"accept"|"decline","name":"Clan Name"}   an invite you received (empty name works when exactly one is pending)
//                   {"t":"clan","m":"cancel","name":"Player"}       take back an invite your clan sent
//                   {"t":"clan","m":"leave"}                        leave your clan (the clan is deleted when the last member leaves; a leaving leader hands the clan to the highest-ranked member)
//                   {"t":"clan","m":"role","name":"Player","tx":"officer"|"member"|"new"}   set a member's position (LEADER ONLY for now)
//                   {"t":"clan","m":"kick","name":"Player"}         remove a member from the clan (LEADER ONLY; v5_502; the Leader cannot be kicked)
//                   {"t":"clan","m":"list"}                         refresh the list (the client does this while the window is open)
//                   {"t":"clan","m":"all"}                          v5_506: ask for every clan on the server (Clan List window)
//                   {"t":"clan","m":"view","name":"Clan Name"}       v5_599: visit any clan from the Clan List (read-only details + members; answer {"t":"clview",...})
//                   {"t":"clan","m":"join","name":"Clan Name"}      v5_507: join a clan from the Clan List (you must not be in a clan; joins as a New Member). v5_509: only when the clan is on AUTO approve; on MANUAL approve this sends a join request instead
//                   {"t":"clan","m":"mode","tx":"auto"|"manual"}     v5_509: set how the clan takes join requests from the Clan List (LEADER ONLY). Auto = anybody joins at once (the default, and what every older clan keeps). Manual = a Leader or Officer approves each request. Switching to auto admits everybody who is waiting (as far as there is room)
//                   {"t":"clan","m":"minps","tx":"5000"}            v5_510: the PS (Power) a player needs to join the clan from the Clan List (LEADER ONLY; "0" / "off" = no requirement). Checked against the joining player's own PS, which the client reports in its join / info messages as "ps"; invites ignore it
//                   {"t":"clan","m":"approve"|"reject","name":"Player"}   v5_509: answer a join request (LEADER or OFFICER)
//                   {"t":"clan","m":"cancelreq","name":"Clan Name"}  v5_509: take back your own join request
// Positions (v5_494): 3 Leader, 2 Officer, 1 Member, 0 New Member. The founder is the Leader, everybody who joins starts as a New Member, and only the Leader can change positions
// (Officers have no extra powers yet). Clans saved before v5_494 have no positions: the first member in the list becomes Leader and the rest Members.
// Server -> client: {"t":"cl","c":"Clan Name","r":yourPosition,"f":[[name,online,level,world,position,lastSeenUnix],...],"in":[clan names],"o":[names],"mj":manualApprove,"rq":[[name,level,ps],...],"my":[clan names],"mp":minPS}   clan / your position / members / invites received / invites sent / v5_509: clan is on manual approve / join requests waiting (Leader and Officers only) / clans you asked to join (only while you have no clan)
//                   {"t":"clall","me":"Your Clan Name","c":[[clanName,leaderName,members,online,manual(0|1),youAsked(0|1)],...]}   v5_506: all clans, biggest first (max 200)
//                   {"t":"creq","n":"Clan Name","f":"Inviter"}      an invite just arrived (shows the Accept / Decline pop-up)
// Feedback text goes through the normal {"t":"sys"} message.
// Limits: 50 members per clan, 30 pending invites per clan, 30 pending invites per player. Declining an invite is silent. v5_509: 30 waiting join requests per clan, 5 open requests per player.
// Clan mates are treated like friends by the PvP mode rules (pvpCanHit).
// v5_557 Clan War: {"t":"clan","m":"war","name":"Clan"} and {"t":"clan","m":"wboard"}, see clanwar.go.

import (
	"encoding/json"
	"log"
	"os"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"
	"unicode"
)

const (
	clanMax     = 50
	clanPendMax = 30

	clanReqMax       = 30 // v5_509 join requests waiting in one clan
	clanReqPlayerMax = 5  // v5_509 clans one player can have a request open with
	clanPSMax        = 999999999 // v5_510 highest PS a clan can ask for (and the highest PS a client may report)
)

// Clan positions (v5_494).
const (
	clRankNew     = 0
	clRankMember  = 1
	clRankOfficer = 2
	clRankLeader  = 3
)

var clRankName = []string{"New Member", "Member", "Officer", "Leader"}

type clRec struct {
	Name    string         `json:"n"`
	Members []string       `json:"m,omitempty"` // account emails
	Invited []string       `json:"i,omitempty"` // account emails with a pending invite
	Roles   map[string]int `json:"r,omitempty"` // account email -> position (a member with no entry is a Member)
	Manual  bool           `json:"mj,omitempty"` // v5_509 true = manual approve (a Leader / Officer approves join requests); false (also every clan saved before v5_509) = auto approve
	Reqs    []string       `json:"q,omitempty"`  // v5_509 account emails that asked to join (manual approve only)
	Wars    []*clWar       `json:"wr,omitempty"` // v5_557 Clan War: the wars THIS clan declared (clanwar.go)
	Won     int            `json:"ww,omitempty"` // v5_557 war record
	Lost    int            `json:"wl,omitempty"`
	Drawn   int            `json:"wd,omitempty"`
	CP      int            `json:"cp,omitempty"` // v5_557 clan points (from wars); the clan level comes from them (cwLevel)
	Hist    []string       `json:"wh,omitempty"` // v5_557 the last war results
	Rew     map[string]cwRew `json:"rw,omitempty"` // v5_557 war rewards waiting for a member (account email) to log in
	MinPS   int            `json:"ps,omitempty"` // v5_510 PS (Power) a player needs to join this clan from the Clan List (0 = no requirement, also every older clan). Invites ignore it
}

// rank returns a member's position (c.mu must be held).
func (r *clRec) rank(email string) int {
	if v, ok := r.Roles[email]; ok && v >= clRankNew && v <= clRankLeader {
		return v
	}
	return clRankMember
}

func (r *clRec) setRank(email string, v int) {
	if r.Roles == nil {
		r.Roles = map[string]int{}
	}
	r.Roles[email] = v
}

// ensureLeader makes sure the clan has a Leader (c.mu must be held). When it has none, the highest-ranked member
// (the one who has been in the clan longest among equals) becomes Leader. Returns that member's email, or "" when nothing changed.
func (r *clRec) ensureLeader() string {
	best, bs := "", -1
	for _, e := range r.Members {
		s := r.rank(e)
		if s == clRankLeader {
			return ""
		}
		if s > bs {
			best, bs = e, s
		}
	}
	if best != "" {
		r.setRank(best, clRankLeader)
	}
	return best
}

type Clans struct {
	mu    sync.Mutex
	m     map[string]*clRec // lower-case clan name -> clan
	of    map[string]string // account email -> lower-case clan name
	live  map[string]bool   // v5_557 clan pairs at war right now (cwPair), rebuilt every second
	dirty bool
}

var cls *Clans

func loadClans() *Clans {
	c := &Clans{m: map[string]*clRec{}, of: map[string]string{}}
	if b, err := os.ReadFile(clansFile); err == nil {
		var d map[string]*clRec
		if json.Unmarshal(b, &d) == nil && d != nil {
			c.m = d
		}
	}
	for k, r := range c.m {
		if r == nil || len(r.Members) == 0 {
			delete(c.m, k)
			continue
		}
		for _, e := range r.Members {
			c.of[e] = k
		}
		if r.ensureLeader() != "" { // clan saved before positions existed (or without a leader)
			c.dirty = true
		}
	}
	go func() {
		for range time.Tick(5 * time.Second) {
			c.flush()
		}
	}()
	return c
}

func (c *Clans) flush() {
	c.mu.Lock()
	if !c.dirty {
		c.mu.Unlock()
		return
	}
	b, err := json.Marshal(c.m)
	c.dirty = false
	c.mu.Unlock()
	if err != nil {
		return
	}
	tmp := clansFile + ".tmp"
	if err := os.WriteFile(tmp, b, 0o600); err != nil {
		log.Printf("cannot save %s: %v", clansFile, err)
		return
	}
	if err := os.Rename(tmp, clansFile); err != nil {
		log.Printf("cannot save %s: %v", clansFile, err)
	}
}

// clanOf returns the clan an account belongs to (c.mu must be held), or nil.
func (c *Clans) clanOf(email string) *clRec {
	if k, ok := c.of[email]; ok {
		return c.m[k]
	}
	return nil
}

// snapshot copies the clan name, member emails, invited emails and the names of the clans that invited this account.
func (c *Clans) snapshot(email string) (name string, mem, inv, in []string) {
	c.mu.Lock()
	defer c.mu.Unlock()
	if r := c.clanOf(email); r != nil {
		name, mem, inv = r.Name, append([]string(nil), r.Members...), append([]string(nil), r.Invited...)
	}
	for _, r := range c.m {
		if frIdx(r.Invited, email) >= 0 {
			in = append(in, r.Name)
		}
	}
	sort.Strings(in)
	return
}

// ranks returns the position of every member of the clan this account is in, keyed by member email.
func (c *Clans) ranks(email string) map[string]int {
	c.mu.Lock()
	defer c.mu.Unlock()
	m := map[string]int{}
	if r := c.clanOf(email); r != nil {
		for _, e := range r.Members {
			m[e] = r.rank(e)
		}
	}
	return m
}

// reqInfo (v5_509): the approve mode of this account's clan, its waiting join requests (only Leader / Officer get them, as emails) and, for an account
// without a clan, the names of the clans it asked to join.
func (c *Clans) reqInfo(email string) (manual bool, reqs, my []string) {
	c.mu.Lock()
	defer c.mu.Unlock()
	if r := c.clanOf(email); r != nil {
		manual = r.Manual
		if r.rank(email) >= clRankOfficer {
			reqs = append([]string(nil), r.Reqs...)
		}
		return
	}
	for _, r := range c.m {
		if frIdx(r.Reqs, email) >= 0 {
			my = append(my, r.Name)
		}
	}
	sort.Strings(my)
	return
}

// minPSOf (v5_510): the PS requirement of the clan this account is in (0 = none or no clan).
func (c *Clans) minPSOf(email string) int {
	c.mu.Lock()
	defer c.mu.Unlock()
	if r := c.clanOf(email); r != nil {
		return r.MinPS
	}
	return 0
}

// dropReqs removes an account's join requests from every clan (c.mu must be held).
func (c *Clans) dropReqs(email string) {
	for _, r := range c.m {
		if frIdx(r.Reqs, email) >= 0 {
			r.Reqs = frDel(r.Reqs, email)
		}
	}
}

// reqCount counts the clans this account has an open join request with (c.mu must be held).
func (c *Clans) reqCount(email string) int {
	n := 0
	for _, r := range c.m {
		if frIdx(r.Reqs, email) >= 0 {
			n++
		}
	}
	return n
}

// admit makes an account a New Member of clan r and voids its other invites and join requests (c.mu must be held; the caller checked room and that it has no clan).
func (c *Clans) admit(r *clRec, email string) {
	for _, o := range c.m {
		o.Invited = frDel(o.Invited, email)
	}
	c.dropReqs(email)
	r.Members = append(r.Members, email)
	r.setRank(email, clRankNew)
	c.of[email] = strings.ToLower(r.Name)
}

// clValid: 3-16 letters / digits, single spaces between words.
func clValid(n string) bool {
	rs := []rune(n)
	if len(rs) < 3 || len(rs) > 16 || rs[0] == ' ' || rs[len(rs)-1] == ' ' {
		return false
	}
	for i, r := range rs {
		if r == ' ' {
			if rs[i-1] == ' ' {
				return false
			}
		} else if !unicode.IsLetter(r) && !unicode.IsDigit(r) {
			return false
		}
	}
	return true
}

// clPickName chooses one clan name out of list: exact name first, then a unique prefix (2+ letters). An empty name picks the only entry.
func clPickName(list []string, name string) (string, string) {
	name = strings.TrimSpace(name)
	if name == "" {
		if len(list) == 1 {
			return list[0], ""
		}
		if len(list) == 0 {
			return "", "There is nothing in that list."
		}
		return "", "Type the clan's name."
	}
	ln := strings.ToLower(name)
	var pre []string
	for _, n := range list {
		l := strings.ToLower(n)
		if l == ln {
			return n, ""
		}
		if len(ln) >= 2 && strings.HasPrefix(l, ln) {
			pre = append(pre, n)
		}
	}
	switch len(pre) {
	case 1:
		return pre[0], ""
	case 0:
		return "", "\"" + name + "\" is not in that list."
	}
	return "", "More than one clan matches \"" + name + "\". Type the full name."
}

// clanListMsg builds the clan message for one account. Highest position first, then online members, then by name.
func (h *Hub) clanListMsg(email string) []byte {
	cn, mem, inv, in := cls.snapshot(email)
	rks := cls.ranks(email)
	mj, rqe, my := cls.reqInfo(email) // v5_509
	type row struct {
		n      string
		on, lv int
		w      int
		rk     int
		seen   int64
	}
	var rows []row
	for _, e := range mem {
		n := accts.ignOf(e)
		if n == "" {
			continue
		}
		r := row{n: n, rk: rks[e]}
		if q := h.byEmail(e); q != nil {
			r.on, r.lv = 1, q.lv
			if q.realm != nil {
				r.w = q.realm.wi
			}
		} else {
			r.seen, r.lv = accts.seenOf(e) // v5_499 offline: when they left and their level then
		}
		rows = append(rows, r)
	}
	sort.Slice(rows, func(i, j int) bool {
		if rows[i].rk != rows[j].rk {
			return rows[i].rk > rows[j].rk
		}
		if rows[i].on != rows[j].on {
			return rows[i].on > rows[j].on
		}
		return strings.ToLower(rows[i].n) < strings.ToLower(rows[j].n)
	})
	f := make([][]interface{}, 0, len(rows))
	for _, r := range rows {
		f = append(f, []interface{}{r.n, r.on, r.lv, r.w, r.rk, r.seen})
	}
	o := []string{}
	for _, e := range inv {
		if n := accts.ignOf(e); n != "" {
			o = append(o, n)
		}
	}
	if in == nil {
		in = []string{}
	}
	rq := make([][]interface{}, 0, len(rqe)) // v5_509 join requests waiting: [name, level]
	for _, e := range rqe {
		n := accts.ignOf(e)
		if n == "" {
			continue
		}
		lv, ps := 0, 0
		if q := h.byEmail(e); q != nil {
			lv, ps = q.lv, q.ps
		} else {
			_, lv = accts.seenOf(e)
		}
		rq = append(rq, []interface{}{n, lv, ps}) // v5_510 ps = the applicant's PS while online (0 = not known)
	}
	if my == nil {
		my = []string{}
	}
	return jsonBytes(map[string]interface{}{"t": "cl", "c": cn, "r": rks[email], "f": f, "in": in, "o": o, "mj": mj, "rq": rq, "my": my, "mp": cls.minPSOf(email)})
}

// clanAllMsg (v5_506) lists every clan for the Clan List window: name, leader, members and how many are online. Biggest clans first, at most 200.
func (h *Hub) clanAllMsg(email string) []byte {
	type snap struct {
		name, leader string
		mem          []string
		manual, asked bool // v5_509
		minPS        int // v5_510
	}
	var all []snap
	mine := ""
	cls.mu.Lock()
	if r := cls.clanOf(email); r != nil {
		mine = r.Name
	}
	for _, r := range cls.m {
		sn := snap{name: r.Name, mem: append([]string(nil), r.Members...), manual: r.Manual, asked: frIdx(r.Reqs, email) >= 0, minPS: r.MinPS}
		for _, e := range r.Members {
			if r.rank(e) == clRankLeader {
				sn.leader = e
				break
			}
		}
		all = append(all, sn)
	}
	cls.mu.Unlock()
	sort.Slice(all, func(i, j int) bool {
		if len(all[i].mem) != len(all[j].mem) {
			return len(all[i].mem) > len(all[j].mem)
		}
		return strings.ToLower(all[i].name) < strings.ToLower(all[j].name)
	})
	if len(all) > 200 {
		all = all[:200]
	}
	c := make([][]interface{}, 0, len(all))
	for _, sn := range all {
		on := 0
		for _, e := range sn.mem {
			if h.byEmail(e) != nil {
				on++
			}
		}
		mjv, askv := 0, 0
		if sn.manual {
			mjv = 1
		}
		if sn.asked {
			askv = 1
		}
		c = append(c, []interface{}{sn.name, accts.ignOf(sn.leader), len(sn.mem), on, mjv, askv, sn.minPS})
	}
	return jsonBytes(map[string]interface{}{"t": "clall", "me": mine, "c": c})
}

func (h *Hub) clanPush(p *Player) {
	if cls == nil || p == nil || p.gone || !p.joined {
		return
	}
	p.send(h.clanListMsg(strings.ToLower(p.email)))
	h.cwPush(p) // v5_557 Clan War state
}

func (h *Hub) clanPushEmail(email string) {
	if q := h.byEmail(email); q != nil {
		h.clanPush(q)
	}
}

// clanMembers returns the member emails of the clan this account is in (nil when none).
func clanMembers(email string) []string {
	cls.mu.Lock()
	defer cls.mu.Unlock()
	if r := cls.clanOf(email); r != nil {
		return append([]string(nil), r.Members...)
	}
	return nil
}

// clanOnline runs right after a player joins: shows their clan, and tells their online clan mates they arrived.
func (h *Hub) clanOnline(p *Player) {
	if cls == nil {
		return
	}
	me := strings.ToLower(p.email)
	h.clanPush(p)
	h.cwDeliver(p) // v5_557 war rewards that waited while you were offline
	_, _, _, in := cls.snapshot(me)
	if len(in) > 0 {
		p.sysMsg("You have " + itoa(len(in)) + " clan invite(s). Open the Clan window to answer.")
	}
	for _, e := range clanMembers(me) {
		if e == me {
			continue
		}
		if q := h.byEmail(e); q != nil {
			q.sysMsg(p.name + " is now online.")
			h.clanPush(q)
		}
	}
}

// clanOffline runs when a player leaves, so their clan mates see them go offline.
func (h *Hub) clanOffline(p *Player) {
	if !p.joined {
		return
	}
	if accts != nil && p.email != "" {
		accts.noteSeen(strings.ToLower(p.email), p.lv) // v5_499 last online + level, kept for the clan Members tab
	}
	if cls == nil {
		return
	}
	me := strings.ToLower(p.email)
	for _, e := range clanMembers(me) {
		if e != me {
			h.clanPushEmail(e)
		}
	}
}

// clanViewMsg (v5_599) is the read-only profile of ANY clan for the Clan List "visit" window: name, level, war record, join rules and the member rows.
// {"t":"clview","ok":1,"n":name,"lv":clanLevel,"cp":points,"w":won,"l":lost,"d":drawn,"mj":manual,"mp":minPS,"f":[[name,online,level,world,position,lastSeenUnix],...]}   or {"t":"clview","ok":0,"n":name} when the clan is gone.
func (h *Hub) clanViewMsg(name string) []byte {
	var rec clRec
	var mem []string
	var roles map[string]int
	found := false
	cls.mu.Lock()
	if r := cls.m[strings.ToLower(name)]; r != nil {
		found = true
		rec = clRec{Name: r.Name, Manual: r.Manual, MinPS: r.MinPS, CP: r.CP, Won: r.Won, Lost: r.Lost, Drawn: r.Drawn}
		mem = append([]string(nil), r.Members...)
		roles = make(map[string]int, len(mem))
		for _, e := range mem {
			roles[e] = r.rank(e)
		}
	}
	cls.mu.Unlock()
	if !found {
		return jsonBytes(map[string]interface{}{"t": "clview", "ok": 0, "n": name})
	}
	type row struct {
		n      string
		on, lv int
		w, rk  int
		seen   int64
	}
	var rows []row
	for _, e := range mem {
		n := accts.ignOf(e)
		if n == "" {
			continue
		}
		r := row{n: n, rk: roles[e]}
		if q := h.byEmail(e); q != nil {
			r.on, r.lv = 1, q.lv
			if q.realm != nil {
				r.w = q.realm.wi
			}
		} else {
			r.seen, r.lv = accts.seenOf(e)
		}
		rows = append(rows, r)
	}
	sort.Slice(rows, func(i, j int) bool {
		if rows[i].rk != rows[j].rk {
			return rows[i].rk > rows[j].rk
		}
		if rows[i].on != rows[j].on {
			return rows[i].on > rows[j].on
		}
		return strings.ToLower(rows[i].n) < strings.ToLower(rows[j].n)
	})
	f := make([][]interface{}, 0, len(rows))
	for _, r := range rows {
		f = append(f, []interface{}{r.n, r.on, r.lv, r.w, r.rk, r.seen})
	}
	mj := 0
	if rec.Manual {
		mj = 1
	}
	return jsonBytes(map[string]interface{}{"t": "clview", "ok": 1, "n": rec.Name, "lv": cwLevel(rec.CP), "cp": rec.CP, "w": rec.Won, "l": rec.Lost, "d": rec.Drawn, "mj": mj, "mp": rec.MinPS, "f": f})
}

func (h *Hub) onClan(p *Player, in *inMsg) {
	if cls == nil {
		return
	}
	now := time.Now()
	if in.M == "list" {
		h.clanPush(p)
		return
	}
	if in.M == "chat" { // v5_562 clan chat
		h.clanChat(p, in.Tx)
		return
	}
	if in.M == "chist" { // v5_562 the last clan chat lines
		h.clanChatHist(p)
		return
	}
	if in.M == "wboard" { // v5_557 War Ranking board
		if p.joined && !p.gone {
			h.clanWarBoard(p)
		}
		return
	}
	if in.M == "all" { // v5_506 Clan List window
		if p.joined && !p.gone {
			p.send(h.clanAllMsg(strings.ToLower(p.email)))
		}
		return
	}
	if in.M == "view" { // v5_599 visit any clan from the Clan List: its details and members
		if p.joined && !p.gone {
			if nm := strings.TrimSpace(in.Name); len([]rune(nm)) <= 40 {
				p.send(h.clanViewMsg(nm))
			}
		}
		return
	}
	if now.Sub(p.lastCl) < 400*time.Millisecond {
		return
	}
	p.lastCl = now
	name := strings.TrimSpace(in.Name)
	if len([]rune(name)) > 40 {
		return
	}
	switch in.M {
	case "create":
		h.clanCreate(p, name)
	case "add":
		h.clanAdd(p, name)
	case "role":
		h.clanRole(p, name, in.Tx)
	case "kick":
		h.clanKick(p, name)
	case "accept", "decline", "cancel", "leave":
		h.clanAct(p, in.M, name)
	case "join":
		h.clanJoin(p, name)
	case "mode": // v5_509
		h.clanMode(p, in.Tx)
	case "approve", "reject": // v5_509
		h.clanReq(p, in.M, name)
	case "cancelreq": // v5_509
		h.clanUnreq(p, name)
	case "minps": // v5_510
		h.clanMinPS(p, in.Tx)
	case "war": // v5_557 Clan War: the Leader declares war
		h.clanWarDeclare(p, name)
	}
}

// clanJoin (v5_507): join a clan straight from the Clan List window (no invite needed).
// v5_509: when the clan is on MANUAL approve this only sends a join request; a Leader or Officer approves it (clanReq).
func (h *Hub) clanJoin(p *Player, name string) {
	me := strings.ToLower(p.email)
	var res, cn string
	var notify, staff []string
	need := 0
	cls.mu.Lock()
	r := cls.m[strings.ToLower(name)]
	switch {
	case r == nil:
		res = "gone"
	case cls.clanOf(me) != nil:
		res = "inclan"
	case len(r.Members) >= clanMax:
		res = "full"
	case r.MinPS > 0 && p.ps < r.MinPS: // v5_510 the player's own PS is below what the clan asks for (applies to Auto and Manual clans alike)
		need, res = r.MinPS, "lowps"
	case r.Manual:
		switch {
		case frIdx(r.Reqs, me) >= 0:
			res = "reqdup"
		case len(r.Reqs) >= clanReqMax:
			res = "reqfull"
		case cls.reqCount(me) >= clanReqPlayerMax:
			res = "reqmine"
		default:
			r.Reqs = append(r.Reqs, me)
			cn, notify, res = r.Name, append([]string(nil), r.Members...), "requested"
			for _, e := range r.Members {
				if r.rank(e) >= clRankOfficer {
					staff = append(staff, e)
				}
			}
			cls.dirty = true
		}
	default:
		cls.admit(r, me)
		cn, notify, res = r.Name, append([]string(nil), r.Members...), "joined"
		cls.dirty = true
	}
	cls.mu.Unlock()
	switch res {
	case "gone":
		p.sysMsg("That clan no longer exists.")
	case "inclan":
		p.sysMsg("You are already in a clan. Leave it first.")
	case "full":
		p.sysMsg("The clan " + name + " is full (" + itoa(clanMax) + ").")
	case "lowps": // v5_510
		p.sysMsg("The clan " + name + " asks for at least " + itoa(need) + " PS to join. Your PS is " + itoa(p.ps) + ".")
	case "reqdup":
		p.sysMsg("You already asked to join " + name + ". A Leader or Officer has not answered yet.")
	case "reqfull":
		p.sysMsg("The clan " + name + " has too many join requests waiting. Try again later.")
	case "reqmine":
		p.sysMsg("You have " + itoa(clanReqPlayerMax) + " join requests open. Cancel one first.")
	case "requested":
		p.sysMsg("Your request to join the clan " + cn + " was sent. A Leader or Officer must approve it.")
		for _, e := range staff {
			if q := h.byEmail(e); q != nil {
				q.sysMsg(p.name + " asked to join the clan. Open Clan Info > Clan Management to answer.")
			}
		}
	case "joined":
		p.sysMsg("You joined the clan " + cn + " as a New Member.")
		for _, e := range notify {
			if e != me {
				if q := h.byEmail(e); q != nil {
					q.sysMsg(p.name + " joined the clan.")
				}
			}
		}
	}
	h.clanPush(p)
	for _, e := range notify {
		h.clanPushEmail(e)
	}
	p.send(h.clanAllMsg(me))
}

// clanMode (v5_509): the Leader chooses Auto approve (anybody can join from the Clan List) or Manual approve (join requests wait for a Leader / Officer).
// Switching to Auto admits everybody who is waiting, as far as there is room.
func (h *Hub) clanMode(p *Player, tx string) {
	var manual bool
	switch strings.ToLower(strings.TrimSpace(tx)) {
	case "auto":
		manual = false
	case "manual":
		manual = true
	default:
		p.sysMsg("Usage: /clan mode auto|manual")
		return
	}
	me := strings.ToLower(p.email)
	var res, cn string
	var notify, admitted []string
	cls.mu.Lock()
	a := cls.clanOf(me)
	switch {
	case a == nil:
		res = "noclan"
	case a.rank(me) != clRankLeader:
		res = "notleader"
	case a.Manual == manual:
		res = "same"
	default:
		a.Manual = manual
		if !manual {
			waiting := a.Reqs
			a.Reqs = nil
			for _, e := range waiting {
				if cls.clanOf(e) != nil || len(a.Members) >= clanMax {
					continue
				}
				if a.MinPS > 0 { // v5_510 a PS requirement is checked now: only a waiting player who is online and meets it is admitted
					if q := h.byEmail(e); q == nil || q.ps < a.MinPS {
						continue
					}
				}
				cls.admit(a, e)
				admitted = append(admitted, e)
			}
		}
		cn = a.Name
		notify = append([]string(nil), a.Members...)
		cls.dirty = true
		res = "set"
	}
	cls.mu.Unlock()
	switch res {
	case "noclan":
		p.sysMsg("You are not in a clan.")
	case "notleader":
		p.sysMsg("Only the clan Leader can change the join approval.")
	case "same":
		if manual {
			p.sysMsg("Your clan is already on Manual approve.")
		} else {
			p.sysMsg("Your clan is already on Auto approve.")
		}
	case "set":
		if manual {
			p.sysMsg("Manual approve: players who ask to join " + cn + " wait until a Leader or Officer approves them.")
		} else {
			p.sysMsg("Auto approve: anybody can join " + cn + " from the Clan List.")
		}
		for _, e := range admitted {
			if q := h.byEmail(e); q != nil {
				q.sysMsg("You joined the clan " + cn + " as a New Member.")
			}
			h.clanPushEmail(e)
		}
		if len(admitted) > 0 {
			p.sysMsg(itoa(len(admitted)) + " waiting player(s) joined the clan.")
		}
		for _, e := range notify {
			h.clanPushEmail(e)
		}
	}
}

// clanMinPS (v5_510): the Leader sets the PS (Power) a player needs to join the clan from the Clan List ("0" or "off" = no requirement).
// It is checked against the joining player's own PS. Invites ignore it, and requests already waiting stay (a Leader / Officer still decides on those).
func (h *Hub) clanMinPS(p *Player, tx string) {
	t := strings.ToLower(strings.TrimSpace(strings.ReplaceAll(strings.ReplaceAll(tx, ",", ""), " ", "")))
	v := 0
	if t != "off" && t != "none" {
		n, err := strconv.Atoi(t)
		if err != nil || n < 0 {
			p.sysMsg("Usage: /clan ps number (the PS a player needs to join, 0 = no requirement)")
			return
		}
		v = n
	}
	if v > clanPSMax {
		v = clanPSMax
	}
	me := strings.ToLower(p.email)
	var res, cn string
	var notify []string
	cls.mu.Lock()
	a := cls.clanOf(me)
	switch {
	case a == nil:
		res = "noclan"
	case a.rank(me) != clRankLeader:
		res = "notleader"
	case a.MinPS == v:
		res = "same"
	default:
		a.MinPS = v
		cn = a.Name
		notify = append([]string(nil), a.Members...)
		cls.dirty = true
		res = "set"
	}
	cls.mu.Unlock()
	switch res {
	case "noclan":
		p.sysMsg("You are not in a clan.")
	case "notleader":
		p.sysMsg("Only the clan Leader can change the PS requirement.")
	case "same":
		p.sysMsg("Your clan already has that PS requirement.")
	case "set":
		if v == 0 {
			p.sysMsg("PS requirement removed: players of any PS can join " + cn + " from the Clan List.")
		} else {
			p.sysMsg("PS requirement set: players need at least " + itoa(v) + " PS to join " + cn + " from the Clan List. Invites still work.")
		}
		for _, e := range notify {
			h.clanPushEmail(e)
		}
	}
}

// clanReq (v5_509): a Leader or Officer approves or rejects a join request.
func (h *Hub) clanReq(p *Player, act, name string) {
	if name == "" {
		p.sysMsg("Usage: /clan " + act + " playername")
		return
	}
	te, tn := accts.emailOfIGN(name)
	if te == "" {
		p.sysMsg("No player named \"" + name + "\" exists. Check the spelling.")
		return
	}
	te = strings.ToLower(te)
	me := strings.ToLower(p.email)
	var res, cn string
	var notify []string
	cls.mu.Lock()
	a := cls.clanOf(me)
	switch {
	case a == nil:
		res = "noclan"
	case a.rank(me) < clRankOfficer:
		res = "notstaff"
	case frIdx(a.Reqs, te) < 0:
		res = "norq"
	case act == "reject":
		a.Reqs = frDel(a.Reqs, te)
		cn, notify, res = a.Name, append([]string(nil), a.Members...), "rejected"
		cls.dirty = true
	case cls.clanOf(te) != nil:
		a.Reqs = frDel(a.Reqs, te)
		res = "theminclan"
		cls.dirty = true
	case len(a.Members) >= clanMax:
		res = "mefull"
	default:
		cls.admit(a, te)
		cn, notify, res = a.Name, append([]string(nil), a.Members...), "approved"
		cls.dirty = true
	}
	cls.mu.Unlock()
	switch res {
	case "noclan":
		p.sysMsg("You are not in a clan.")
	case "notstaff":
		p.sysMsg("Only the clan Leader or an Officer can answer join requests.")
	case "norq":
		p.sysMsg(tn + " has no join request waiting.")
	case "theminclan":
		p.sysMsg(tn + " is already in a clan. The request was removed.")
	case "mefull":
		p.sysMsg("Your clan is full (" + itoa(clanMax) + ").")
	case "rejected":
		p.sysMsg("Join request from " + tn + " declined.")
		if q := h.byEmail(te); q != nil {
			q.sysMsg("Your request to join the clan " + cn + " was declined.")
		}
	case "approved":
		p.sysMsg(tn + " joined the clan.")
		if q := h.byEmail(te); q != nil {
			q.sysMsg("Your request to join the clan " + cn + " was approved. You are a New Member.")
		}
		for _, e := range notify {
			if e != me && e != te {
				if q := h.byEmail(e); q != nil {
					q.sysMsg(tn + " joined the clan.")
				}
			}
		}
	}
	if res == "noclan" || res == "notstaff" || res == "norq" {
		return
	}
	for _, e := range clanMembers(me) {
		h.clanPushEmail(e)
	}
	h.clanPushEmail(te)
}

// clanUnreq (v5_509): a player takes back their own join request.
func (h *Hub) clanUnreq(p *Player, name string) {
	me := strings.ToLower(p.email)
	var cn string
	var notify []string
	ok := false
	cls.mu.Lock()
	if r := cls.m[strings.ToLower(name)]; r != nil && frIdx(r.Reqs, me) >= 0 {
		r.Reqs = frDel(r.Reqs, me)
		cn, notify, ok = r.Name, append([]string(nil), r.Members...), true
		cls.dirty = true
	}
	cls.mu.Unlock()
	if !ok {
		p.sysMsg("You have no join request for that clan.")
	} else {
		p.sysMsg("Your request to join the clan " + cn + " was taken back.")
	}
	h.clanPush(p)
	for _, e := range notify {
		h.clanPushEmail(e)
	}
	p.send(h.clanAllMsg(me))
}

func (h *Hub) clanCreate(p *Player, name string) {
	if name == "" {
		p.sysMsg("Usage: /clan create clanname")
		return
	}
	if !clValid(name) {
		p.sysMsg("A clan name has 3-16 letters or digits (spaces between words are fine).")
		return
	}
	me := strings.ToLower(p.email)
	var res string
	cls.mu.Lock()
	k := strings.ToLower(name)
	switch {
	case cls.clanOf(me) != nil:
		res = "inclan"
	case cls.m[k] != nil:
		res = "taken"
	default:
		cls.m[k] = &clRec{Name: name, Members: []string{me}, Roles: map[string]int{me: clRankLeader}}
		cls.of[me] = k
		cls.dirty = true
		res = "made"
	}
	cls.mu.Unlock()
	switch res {
	case "inclan":
		p.sysMsg("You are already in a clan. Leave it first.")
	case "taken":
		p.sysMsg("A clan named \"" + name + "\" already exists.")
	case "made":
		p.sysMsg("You founded the clan " + name + " and are its Leader.")
		h.clanPush(p)
	}
}

func (h *Hub) clanAdd(p *Player, name string) {
	if name == "" {
		p.sysMsg("Usage: /clan playername")
		return
	}
	te, tn := accts.emailOfIGN(name)
	if te == "" { // not an exact name: allow a unique prefix of someone who is online
		q, msg := h.findOnline(name)
		if q == nil {
			if strings.HasPrefix(msg, "More than") {
				p.sysMsg(msg)
			} else {
				p.sysMsg("No player named \"" + name + "\" exists. Check the spelling.")
			}
			return
		}
		te, tn = strings.ToLower(q.email), q.name
	}
	te = strings.ToLower(te)
	me := strings.ToLower(p.email)
	if te == me {
		p.sysMsg("You cannot invite yourself.")
		return
	}
	var res, cn string
	cls.mu.Lock()
	a := cls.clanOf(me)
	if a == nil {
		res = "noclan"
	} else {
		cn = a.Name
		inbox := 0
		for _, r := range cls.m {
			if frIdx(r.Invited, te) >= 0 {
				inbox++
			}
		}
		switch {
		case frIdx(a.Members, te) >= 0:
			res = "already"
		case cls.clanOf(te) != nil:
			res = "theminclan"
		case frIdx(a.Invited, te) >= 0:
			res = "pending"
		case len(a.Members) >= clanMax:
			res = "mefull"
		case len(a.Invited) >= clanPendMax:
			res = "toomany"
		case inbox >= clanPendMax:
			res = "theminbox"
		default:
			a.Invited = append(a.Invited, te)
			cls.dirty = true
			res = "sent"
		}
	}
	cls.mu.Unlock()
	switch res {
	case "noclan":
		p.sysMsg("You are not in a clan. Use /clan create clanname first.")
	case "already":
		p.sysMsg(tn + " is already in your clan.")
	case "theminclan":
		p.sysMsg(tn + " is already in a clan.")
	case "pending":
		p.sysMsg("Your clan already invited " + tn + ".")
	case "mefull":
		p.sysMsg("Your clan is full (" + itoa(clanMax) + ").")
	case "toomany":
		p.sysMsg("Your clan has too many pending invites. Cancel some first.")
	case "theminbox":
		p.sysMsg(tn + " has too many pending invites right now.")
	case "sent":
		p.sysMsg("Clan invite sent to " + tn + ".")
		if q := h.byEmail(te); q != nil {
			q.send(jsonBytes(map[string]interface{}{"t": "creq", "n": cn, "f": p.name}))
			q.sysMsg(p.name + " invited you to the clan " + cn + ".")
		}
		for _, e := range clanMembers(me) {
			h.clanPushEmail(e)
		}
		h.clanPushEmail(te)
	}
}

func (h *Hub) clanAct(p *Player, act, name string) {
	me := strings.ToLower(p.email)
	// choose the target first (same two-step way as friends.go)
	var te, msg string // te: the player (cancel) ...
	var tc string      // ... or the clan name (accept / decline)
	switch act {
	case "accept", "decline":
		_, _, _, in := cls.snapshot(me)
		tc, msg = clPickName(in, name)
		if tc == "" {
			p.sysMsg(strings.TrimSpace("You have no matching clan invite. " + msg))
			return
		}
	case "cancel":
		_, _, inv, _ := cls.snapshot(me)
		te, msg = frPick(inv, name)
		if te == "" {
			p.sysMsg(strings.TrimSpace("You have no matching invite your clan sent. " + msg))
			return
		}
	}
	var res, cn, lead string // lead: email of the member who became Leader because the old Leader left
	var notify []string      // members to push / tell
	cls.mu.Lock()
	switch act {
	case "accept":
		r := cls.m[strings.ToLower(tc)]
		switch {
		case r == nil || frIdx(r.Invited, me) < 0:
			res = "gone"
		case cls.clanOf(me) != nil:
			res = "inclan"
		case len(r.Members) >= clanMax:
			res = "full"
		default:
			cls.admit(r, me) // every other invite / join request of this player is void now
			cn, notify, res = r.Name, append([]string(nil), r.Members...), "accepted"
		}
	case "decline":
		if r := cls.m[strings.ToLower(tc)]; r != nil {
			r.Invited = frDel(r.Invited, me)
			cn, notify = r.Name, append([]string(nil), r.Members...)
		}
		res = "declined"
	case "cancel":
		if r := cls.clanOf(me); r != nil {
			r.Invited = frDel(r.Invited, te)
			cn, notify = r.Name, append([]string(nil), r.Members...)
		}
		res = "cancelled"
	case "leave":
		r := cls.clanOf(me)
		if r == nil {
			res = "noclan"
			break
		}
		cn = r.Name
		r.Members = frDel(r.Members, me)
		delete(r.Roles, me)
		delete(cls.of, me)
		if len(r.Members) == 0 {
			delete(cls.m, strings.ToLower(r.Name))
		} else {
			lead = r.ensureLeader()
			notify = append([]string(nil), r.Members...)
		}
		res = "left"
	}
	if res != "gone" && res != "inclan" && res != "full" && res != "noclan" {
		cls.dirty = true
	}
	cls.mu.Unlock()
	switch res {
	case "gone":
		p.sysMsg("That invite is no longer there.")
	case "inclan":
		p.sysMsg("You are already in a clan. Leave it first.")
	case "full":
		p.sysMsg("The clan " + tc + " is full (" + itoa(clanMax) + ").")
	case "noclan":
		p.sysMsg("You are not in a clan.")
	case "accepted":
		p.sysMsg("You joined the clan " + cn + " as a New Member.")
		for _, e := range notify {
			if e != me {
				if q := h.byEmail(e); q != nil {
					q.sysMsg(p.name + " joined the clan.")
				}
			}
		}
	case "declined":
		p.sysMsg("Clan invite from " + tc + " declined.")
	case "cancelled":
		p.sysMsg("Clan invite to " + accts.ignOf(te) + " cancelled.")
	case "left":
		p.sysMsg("You left the clan " + cn + ".")
		for _, e := range notify {
			if q := h.byEmail(e); q != nil {
				q.sysMsg(p.name + " left the clan.")
				if lead != "" {
					q.sysMsg(accts.ignOf(lead) + " is now the clan Leader.")
				}
			}
		}
	}
	h.clanPush(p)
	for _, e := range notify {
		h.clanPushEmail(e)
	}
	if te != "" {
		h.clanPushEmail(te)
	}
}

// clanRole: the Leader sets a member's position (Officer / Member / New Member). Leader only for now.
func (h *Hub) clanRole(p *Player, name, role string) {
	rk := -1
	switch strings.ToLower(strings.ReplaceAll(strings.TrimSpace(role), " ", "")) {
	case "officer":
		rk = clRankOfficer
	case "member":
		rk = clRankMember
	case "new", "newmember":
		rk = clRankNew
	}
	if name == "" || rk < 0 {
		p.sysMsg("Usage: /clan role playername officer|member|new")
		return
	}
	te, tn := accts.emailOfIGN(name)
	if te == "" {
		p.sysMsg("No player named \"" + name + "\" exists. Check the spelling.")
		return
	}
	te = strings.ToLower(te)
	me := strings.ToLower(p.email)
	var res string
	var notify []string
	cls.mu.Lock()
	a := cls.clanOf(me)
	switch {
	case a == nil:
		res = "noclan"
	case a.rank(me) != clRankLeader:
		res = "notleader"
	case te == me:
		res = "self"
	case frIdx(a.Members, te) < 0:
		res = "notmember"
	case a.rank(te) == rk:
		res = "same"
	default:
		a.setRank(te, rk)
		cls.dirty = true
		notify = append([]string(nil), a.Members...)
		res = "set"
	}
	cls.mu.Unlock()
	switch res {
	case "noclan":
		p.sysMsg("You are not in a clan.")
	case "notleader":
		p.sysMsg("Only the clan Leader can change positions.")
	case "self":
		p.sysMsg("You are the Leader. You cannot change your own position.")
	case "notmember":
		p.sysMsg(tn + " is not in your clan.")
	case "same":
		p.sysMsg(tn + " is already " + clRankName[rk] + ".")
	case "set":
		p.sysMsg(tn + " is now " + clRankName[rk] + ".")
		if q := h.byEmail(te); q != nil {
			q.sysMsg("Your clan position is now " + clRankName[rk] + ".")
		}
		for _, e := range notify {
			h.clanPushEmail(e)
		}
	}
}

// clanKick (v5_502): the Leader removes a member from the clan. The kicked player can be offline; they see it the next time the clan list reaches them.
func (h *Hub) clanKick(p *Player, name string) {
	if name == "" {
		p.sysMsg("Usage: /clan kick playername")
		return
	}
	te, tn := accts.emailOfIGN(name)
	if te == "" {
		p.sysMsg("No player named \"" + name + "\" exists. Check the spelling.")
		return
	}
	te = strings.ToLower(te)
	me := strings.ToLower(p.email)
	var res, cn string
	var notify []string
	cls.mu.Lock()
	a := cls.clanOf(me)
	switch {
	case a == nil:
		res = "noclan"
	case a.rank(me) != clRankLeader:
		res = "notleader"
	case te == me:
		res = "self"
	case frIdx(a.Members, te) < 0:
		res = "notmember"
	default:
		cn = a.Name
		a.Members = frDel(a.Members, te)
		delete(a.Roles, te)
		delete(cls.of, te)
		cls.dirty = true
		notify = append([]string(nil), a.Members...)
		res = "kicked"
	}
	cls.mu.Unlock()
	switch res {
	case "noclan":
		p.sysMsg("You are not in a clan.")
	case "notleader":
		p.sysMsg("Only the clan Leader can kick members.")
	case "self":
		p.sysMsg("You are the Leader. Use Leave clan to leave.")
	case "notmember":
		p.sysMsg(tn + " is not in your clan.")
	case "kicked":
		p.sysMsg(tn + " was removed from the clan " + cn + ".")
		if q := h.byEmail(te); q != nil {
			q.sysMsg("You were removed from the clan " + cn + ".")
		}
		for _, e := range notify {
			if e != me {
				if q := h.byEmail(e); q != nil {
					q.sysMsg(tn + " was removed from the clan.")
				}
			}
		}
		h.clanPushEmail(te)
		for _, e := range notify {
			h.clanPushEmail(e)
		}
	}
}

// areClanmates: both players are logged in and in the same clan (accounts are matched by email). Used by the PvP mode rules, like areFriends.
func areClanmates(a, b *Player) bool {
	if cls == nil || a == nil || b == nil || a.email == "" || b.email == "" {
		return false
	}
	ea, eb := strings.ToLower(a.email), strings.ToLower(b.email)
	cls.mu.Lock()
	defer cls.mu.Unlock()
	k, ok := cls.of[ea]
	return ok && cls.of[eb] == k
}
