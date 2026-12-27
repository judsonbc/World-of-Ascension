package main

// Party system. A party holds up to 5 (Rift party) or 15 (Dungeon party) players (any world) and has one leader (whoever formed it).
// v5_572 TWO PARTY TYPES: a RIFT party (simple raid, max partyMaxRift = 5) and a DUNGEON party (boss raid, max partyMaxDungeon = 15).
//   The type is picked when the party is formed (/invite name rift|dungeon, default rift) and the leader can switch it later (/ptype rift|dungeon;
//   going back to rift needs 5 seats or fewer). Everything else (EXP share, chat, kick, grace seats) works the same for both.
//  - invite / accept / decline / leave; the leader can kick, hand over leadership (promote) or disband.
//  - party chat (/p text) reaches members in any world.
//  - EXP sharing: when a normal monster dies, party members in the same world within partyXPRange of it who did NOT
//    damage it receive a share. Limits: no shared EXP from bosses; the member must be within partyShareGap levels of the
//    party's top damager; the share shrinks if the monster is much higher level than the member; dead or AFK (tab hidden)
//    members get nothing. Members who did damage it get full EXP as usual.
//  - PvP: party members can never flag or hit each other (see game.go "pvp"/"phit").
// When the leader leaves, leadership passes to the next member. With one member left the party disbands.
// v5_316 DISCONNECT GRACE: a member who only loses the connection keeps the seat for partyGraceSecs (Party.off). Logging in again as the same
//   account (also from another tab / device) puts them back into the party, as leader again if they led it. A manual /leave, a kick or a disband
//   is final. The seats still count towards the party cap. Expired seats are swept once a second (partySweep).
//
// Client -> server:  {"t":"party","m":"invite","name":"Player"} | "accept" | "decline" | "leave" | "disband"
//                    {"t":"party","m":"kick"|"leader","name":"Player"} | {"t":"party","m":"chat","tx":"hello"}
//                    v5_572: {"t":"party","m":"invite","name":"Player","tx":"rift"|"dungeon"} (tx = type of a NEW party) | {"t":"party","m":"type","tx":"rift"|"dungeon"} (leader)
// Server -> client:  {"t":"party","l":leaderId,"k":0|1,"m":[[id,name,lv,hp,maxhp,world,dead],...]}   (empty list = not in a party; k: 0 Rift party, 1 Dungeon party)
//                    {"t":"pchat","n":"Name","m":"text"}  and  {"t":"kp","i":monsterId,"f":factor} (EXP share; client multiplies the kill's EXP by f)
//                    {"t":"pinv","n":"Inviter","s":30,"k":0|1}                  (you were invited; k = type of the party)
// Feedback text goes through the normal {"t":"sys"} message.

import (
	"bytes"
	"strings"
	"time"
)

const (
	partyMaxRift    = 5  // v5_572 Rift party (simple raid)
	partyMaxDungeon = 15 // v5_572 Dungeon party (boss raid)
	partyGraceSecs = 600 // v5_316 how long a disconnected member keeps the seat
	partyInvSecs = 30
	partyXPRange = 2500.0

	// EXP-sharing limits (anti power-levelling). All enforced here on the server.
	partyXPBase   = 0.5  // share of the kill's EXP before the limits below
	partyShareGap = 10   // a member gets nothing if the party's best damager is more than this many levels above them
	partyMonSlack = 5    // monsters up to member level + this give the full share...
	partyMonFall  = 0.10 // ...then the share drops by this much per extra level (0 at slack + 1/fall = +15 levels)
)

// v5_572 party types
const (
	partyRift    = 0
	partyDungeon = 1
)

func partyCap(kind int) int {
	if kind == partyDungeon {
		return partyMaxDungeon
	}
	return partyMaxRift
}

func partyKindLabel(kind int) string {
	if kind == partyDungeon {
		return "Dungeon party (up to " + itoa(partyMaxDungeon) + " players)"
	}
	return "Rift party (up to " + itoa(partyMaxRift) + " players)"
}

// partyKindFrom reads "rift" / "dungeon" (any case); ok is false for anything else.
func partyKindFrom(s string) (kind int, ok bool) {
	switch strings.ToLower(strings.TrimSpace(s)) {
	case "rift":
		return partyRift, true
	case "dungeon":
		return partyDungeon, true
	}
	return partyRift, false
}

type Party struct {
	id      int
	kind    int // v5_572 partyRift or partyDungeon: sets the seat cap (5 / 15)
	leader  *Player
	members []*Player
	last    []byte // last update sent, so unchanged parties cost nothing
	off     []partyOff // v5_316 members that lost the connection and may still return
	leadOff string     // v5_316 account (email) of a leader that lost the connection: gets the leadership back when returning
}

// partyOff is a seat that is kept for a member who is offline right now.
type partyOff struct {
	email string // lower case
	name  string
	until time.Time
	raid  bool // v5_705 away in a raid party: taken back on returning to a world (raidHomeBack), not by partyRejoin
}

type partyInvite struct {
	from *Player
	at   time.Time
	kind int // v5_572 type of the party this invite creates (an existing party keeps its own type)
}

// capacity is the seat cap of this party's type; seats counts members plus the seats kept for members who lost the connection.
func (pt *Party) capacity() int { return partyCap(pt.kind) }
func (pt *Party) seats() int    { return len(pt.members) + len(pt.off) }

func (pt *Party) has(p *Player) bool {
	for _, m := range pt.members {
		if m == p {
			return true
		}
	}
	return false
}

// findOnline resolves a name to exactly one joined player: exact match first, then a unique prefix.
func (h *Hub) findOnline(name string) (*Player, string) {
	var exact, prefix []*Player
	ln := strings.ToLower(name)
	for _, q := range h.players {
		if !q.joined || q.gone {
			continue
		}
		if strings.EqualFold(q.name, name) {
			exact = append(exact, q)
		} else if len(ln) >= 2 && strings.HasPrefix(strings.ToLower(q.name), ln) {
			prefix = append(prefix, q)
		}
	}
	c := exact
	if len(c) == 0 {
		c = prefix
	}
	switch len(c) {
	case 0:
		return nil, "No player named \"" + name + "\" is online."
	case 1:
		return c[0], ""
	}
	return nil, "More than one player matches \"" + name + "\". Type the full name."
}

func (h *Hub) partyMsg(pt *Party) []byte {
	lid := 0
	if pt.leader != nil {
		lid = pt.leader.id
	}
	b := []byte(`{"t":"party","l":` + itoa(lid) + `,"k":` + itoa(pt.kind) + `,"m":[`)
	for i, m := range pt.members {
		if i > 0 {
			b = append(b, ',')
		}
		w := 0
		if m.realm != nil {
			w = m.realm.wi
		}
		dead := 0
		if m.fl&1 != 0 {
			dead = 1
		}
		b = append(b, '[')
		b = ai(b, m.id)
		b = append(b, ',')
		b = append(b, jsonBytes(m.name)...)
		b = append(b, ',')
		b = ai(b, m.lv)
		b = append(b, ',')
		b = af(b, m.hp, 0)
		b = append(b, ',')
		b = ai(b, m.mh)
		b = append(b, ',')
		b = ai(b, w)
		b = append(b, ',')
		b = ai(b, dead)
		b = append(b, ']')
	}
	return append(b, "]}"...)
}

// partyPush sends the member list to everyone in the party; force resends even if nothing changed.
func (h *Hub) partyPush(pt *Party, force bool) {
	msg := h.partyMsg(pt)
	if !force && bytes.Equal(msg, pt.last) {
		return
	}
	pt.last = msg
	for _, m := range pt.members {
		m.send(msg)
	}
}

var partyNone = []byte(`{"t":"party","m":[]}`)

// partyDrop (v5_316) is used when p LOSES THE CONNECTION: instead of leaving for good, p keeps the seat for partyGraceSecs.
func (h *Hub) partyDrop(p *Player) {
	pt := p.party
	if pt == nil {
		return
	}
	email := strings.ToLower(p.email)
	if email == "" {
		h.partyLeave(p, "")
		return
	}
	// the same account is already signed in again (another tab / device took over): that session simply inherits the seat
	for _, q := range h.players {
		if q != p && !q.gone && q.joined && q.party == nil && strings.EqualFold(q.email, p.email) {
			for i, m := range pt.members {
				if m == p {
					pt.members[i] = q
				}
			}
			if pt.leader == p {
				pt.leader = q
			}
			p.party = nil
			q.party = pt
			h.partyPush(pt, true)
			return
		}
	}
	p.party = nil
	for i, m := range pt.members {
		if m == p {
			pt.members = append(pt.members[:i], pt.members[i+1:]...)
			break
		}
	}
	pt.off = append(pt.off, partyOff{email: email, name: p.name, until: time.Now().Add(partyGraceSecs * time.Second)})
	if pt.leader == p {
		if pt.leadOff == "" { // the first leader to drop keeps the claim, even if the leadership is passed on while they are away
			pt.leadOff = email
		}
		pt.leader = nil
		if len(pt.members) > 0 {
			pt.leader = pt.members[0]
		}
	}
	for _, m := range pt.members {
		m.sysMsg(p.name + " lost the connection and keeps a seat in the party for " + itoa(partyGraceSecs/60) + " minutes.")
		if pt.leader == m && pt.leadOff == email {
			m.sysMsg("You are the party leader until " + p.name + " returns.")
		}
	}
	if len(pt.members) > 0 {
		h.partyPush(pt, true)
	}
}

// partyRejoin (v5_316) runs when p enters a world: if p's account holds a kept seat in a party, p takes it back.
func (h *Hub) partyRejoin(p *Player) {
	if p.party != nil || p.email == "" {
		return
	}
	email := strings.ToLower(p.email)
	now := time.Now()
	for _, pt := range h.parties {
		for i, o := range pt.off {
			if o.raid || o.email != email || now.After(o.until) || len(pt.members) >= pt.capacity() {
				continue
			}
			pt.off = append(pt.off[:i], pt.off[i+1:]...)
			pt.members = append(pt.members, p)
			p.party = pt
			if pt.leader == nil || pt.leadOff == email {
				pt.leader = p
				pt.leadOff = ""
			}
			for _, m := range pt.members {
				if m != p {
					m.sysMsg(p.name + " is back in the party.")
				}
			}
			p.sysMsg("You are back in your party.")
			h.partyPush(pt, true)
			return
		}
	}
}

// partySweep (v5_316), once a second: drops kept seats whose time ran out; a party that is left with fewer than two seats is disbanded.
func (h *Hub) partySweep() {
	now := time.Now()
	for id, pt := range h.parties {
		if len(pt.off) == 0 {
			continue
		}
		kept := make([]partyOff, 0, len(pt.off))
		var gone []string
		for _, o := range pt.off {
			if now.After(o.until) {
				gone = append(gone, o.name)
			} else {
				kept = append(kept, o)
			}
		}
		if len(gone) == 0 {
			continue
		}
		pt.off = kept
		still := false
		for _, o := range kept {
			if o.email == pt.leadOff {
				still = true
			}
		}
		if !still {
			pt.leadOff = ""
		}
		for _, n := range gone {
			for _, m := range pt.members {
				m.sysMsg(n + " did not return and was removed from the party.")
			}
		}
		if len(pt.members)+len(pt.off) < 2 {
			for _, m := range pt.members {
				m.party = nil
				m.send(partyNone)
				m.sysMsg("The party was disbanded.")
			}
			delete(h.parties, id)
			continue
		}
		if len(pt.members) > 0 {
			h.partyPush(pt, true)
		}
	}
}

func (h *Hub) partyLeave(p *Player, reason string) {
	h.partyRemove(p, reason, p.name+" left the party.")
}

// partyRemove takes p out of its party: reason is shown to p, others is shown to the remaining members.
// The party is dissolved when fewer than two members remain; if p led it, the next member becomes leader.
func (h *Hub) partyRemove(p *Player, reason, others string) {
	pt := p.party
	if pt == nil {
		return
	}
	p.party = nil
	for i, m := range pt.members {
		if m == p {
			pt.members = append(pt.members[:i], pt.members[i+1:]...)
			break
		}
	}
	p.send(partyNone)
	if reason != "" {
		p.sysMsg(reason)
	}
	if len(pt.members)+pt.raidSeats() < 2 { // v5_705 seats held for raiders keep the party alive
		for _, m := range pt.members {
			m.party = nil
			m.send(partyNone)
			m.sysMsg("The party was disbanded.")
		}
		delete(h.parties, pt.id)
		return
	}
	if others != "" {
		for _, m := range pt.members {
			m.sysMsg(others)
		}
	}
	if pt.leader == p && len(pt.members) == 0 {
		pt.leader = nil
	} else if pt.leader == p {
		pt.leader = pt.members[0]
		for _, m := range pt.members {
			m.sysMsg(pt.leader.name + " is now the party leader.")
		}
	}
	h.partyPush(pt, true)
}

func (h *Hub) partyInvite(p *Player, name, kindTx string) {
	q, err := h.findOnline(strings.TrimSpace(name))
	if q == nil {
		if strings.TrimSpace(name) == "" {
			err = "Usage: /invite playername"
		}
		p.sysMsg(err)
		return
	}
	switch {
	case q == p:
		p.sysMsg("You cannot invite yourself.")
		return
	case q.party != nil && q.party == p.party:
		p.sysMsg(q.name + " is already in your party.")
		return
	case q.party != nil:
		p.sysMsg(q.name + " is already in a party.")
		return
	case p.party != nil && p.party.seats() >= p.party.capacity():
		p.sysMsg("Your party is full (" + itoa(p.party.capacity()) + " players). A Rift party holds " + itoa(partyMaxRift) + ", a Dungeon party " + itoa(partyMaxDungeon) + ": the leader can change it with /ptype dungeon.")
		return
	}
	kind, _ := partyKindFrom(kindTx) // v5_572 the type only matters for a NEW party; default Rift
	if p.party != nil {
		kind = p.party.kind
	}
	if q.inv != nil && q.inv.from == p && time.Since(q.inv.at) < 3*time.Second {
		return // spam guard
	}
	q.inv = &partyInvite{from: p, at: time.Now(), kind: kind}
	q.send(jsonBytes(map[string]interface{}{"t": "pinv", "n": p.name, "s": partyInvSecs, "k": kind}))
	p.sysMsg("Party invite sent to " + q.name + " (" + partyKindLabel(kind) + ").")
}

func (h *Hub) partyAccept(p *Player) {
	inv := p.inv
	p.inv = nil
	if inv == nil || time.Since(inv.at) > (partyInvSecs+5)*time.Second {
		p.sysMsg("You have no pending party invite.")
		return
	}
	f := inv.from
	switch {
	case p.party != nil:
		p.sysMsg("You are already in a party. Use /leave first.")
		return
	case f.gone || !f.joined:
		p.sysMsg(f.name + " is no longer online.")
		return
	case f.party != nil && f.party.seats() >= f.party.capacity():
		p.sysMsg(f.name + "'s party is full.")
		return
	}
	pt := f.party
	if pt == nil {
		h.nextParty++
		pt = &Party{id: h.nextParty, kind: inv.kind, leader: f, members: []*Player{f}}
		f.party = pt
		h.parties[pt.id] = pt
	}
	pt.members = append(pt.members, p)
	p.party = pt
	for _, m := range pt.members {
		if m != p {
			m.sysMsg(p.name + " joined the party.")
		}
	}
	p.sysMsg("You joined " + f.name + "'s " + partyKindLabel(pt.kind) + ".")
	h.partyPush(pt, true)
}

func (h *Hub) partyDecline(p *Player) {
	inv := p.inv
	p.inv = nil
	if inv == nil {
		return
	}
	if f := inv.from; !f.gone && f.joined {
		f.sysMsg(p.name + " declined your party invite.")
	}
}

func (h *Hub) onParty(p *Player, in *inMsg) {
	switch in.M {
	case "invite":
		h.partyInvite(p, in.Name, in.Tx)
	case "type": // v5_572 leader switches Rift <-> Dungeon
		h.partyType(p, in.Tx)
	case "accept":
		h.partyAccept(p)
	case "decline":
		h.partyDecline(p)
	case "leave":
		if p.party == nil {
			p.sysMsg("You are not in a party.")
			return
		}
		if h.riftPartyLocked(p) {
			p.sysMsg(riftPartyLockMsg)
			return
		}
		h.partyLeave(p, "You left the party.")
	case "kick", "leader":
		h.partyLeaderAct(p, in.M, in.Name)
	case "disband":
		pt := p.party
		if pt == nil || pt.leader != p {
			p.sysMsg("Only the party leader can disband the party.")
			return
		}
		for _, m := range pt.members { // v5_580 nobody can be pulled out of the raid party while they are inside the raid
			if h.riftPartyLocked(m) {
				p.sysMsg("You cannot disband the party while " + m.name + " is inside the Rift raid.")
				return
			}
		}
		for _, m := range pt.members {
			m.party = nil
			m.send(partyNone)
			m.sysMsg("The party was disbanded by " + p.name + ".")
		}
		delete(h.parties, pt.id)
	case "chat":
		pt := p.party
		txt := cleanChat(in.Tx)
		now := time.Now()
		if pt == nil {
			p.sysMsg("You are not in a party.")
			return
		}
		if txt == "" || now.Sub(p.lastChat) < 400*time.Millisecond {
			return
		}
		p.lastChat = now
		msg := jsonBytes(map[string]interface{}{"t": "pchat", "id": p.id, "n": p.name, "m": txt})
		for _, m := range pt.members {
			m.send(msg)
		}
	}
}

// partyType (v5_572): the leader switches the party between Rift (max 5) and Dungeon (max 15). Going back to Rift needs 5 seats or fewer.
func (h *Hub) partyType(p *Player, kindTx string) {
	pt := p.party
	if pt == nil {
		p.sysMsg("You are not in a party. Start one with /invite name rift or /invite name dungeon.")
		return
	}
	if pt.leader != p {
		p.sysMsg("Only the party leader can change the party type.")
		return
	}
	k, ok := partyKindFrom(kindTx)
	if !ok {
		p.sysMsg("Usage: /ptype rift (up to " + itoa(partyMaxRift) + " players) or /ptype dungeon (up to " + itoa(partyMaxDungeon) + " players)")
		return
	}
	if k == pt.kind {
		p.sysMsg("Your party is already a " + partyKindLabel(k) + ".")
		return
	}
	if pt.seats() > partyCap(k) {
		p.sysMsg("Your party has " + itoa(pt.seats()) + " players: remove " + itoa(pt.seats()-partyCap(k)) + " first to make it a " + partyKindLabel(k) + ".")
		return
	}
	pt.kind = k
	for _, m := range pt.members {
		m.sysMsg(p.name + " changed the party to a " + partyKindLabel(k) + ".")
	}
	h.partyPush(pt, true)
}

// partyLeaderAct: kick / hand over leadership. Leader only; the target must be in the same party.
func (h *Hub) partyLeaderAct(p *Player, act, name string) {
	pt := p.party
	if pt == nil {
		p.sysMsg("You are not in a party.")
		return
	}
	if pt.leader != p {
		p.sysMsg("Only the party leader can do that.")
		return
	}
	name = strings.TrimSpace(name)
	if name == "" {
		p.sysMsg("Usage: /" + act + " playername")
		return
	}
	var q *Player
	for _, m := range pt.members {
		if strings.EqualFold(m.name, name) {
			q = m
		}
	}
	if q == nil { // allow a unique prefix among members
		for _, m := range pt.members {
			if len(name) >= 2 && strings.HasPrefix(strings.ToLower(m.name), strings.ToLower(name)) {
				if q != nil {
					p.sysMsg("More than one member matches \"" + name + "\". Type the full name.")
					return
				}
				q = m
			}
		}
	}
	if q == nil {
		p.sysMsg("\"" + name + "\" is not in your party.")
		return
	}
	if q == p {
		p.sysMsg("You cannot do that to yourself.")
		return
	}
	if act == "kick" {
		if h.riftPartyLocked(q) { // v5_580
			p.sysMsg(q.name + " is inside the Rift raid and cannot be removed from the party until they leave the raid.")
			return
		}
		h.partyRemove(q, "You were removed from the party by "+p.name+".", q.name+" was removed from the party.")
		return
	}
	pt.leader = q
	pt.leadOff = "" // v5_316
	for _, m := range pt.members {
		m.sysMsg(q.name + " is now the party leader.")
	}
	h.partyPush(pt, true)
}

func sameParty(a, b *Player) bool { return a.party != nil && a.party == b.party }

// partyXPShare tells party members of everyone who damaged monster m that they earned a share of its EXP.
func (r *Realm) partyXPShare(m *Mon) {
	if m.boss || len(m.dmgBy) == 0 {
		return
	}
	done := map[int]bool{}
	for _, p := range m.dmgBy {
		done[p.id] = true
	}
	for _, p := range m.dmgBy {
		if p.party == nil {
			continue
		}
		top := 0 // highest level among this party's members who damaged the monster
		for _, d := range m.dmgBy {
			if d.party == p.party && d.lv > top {
				top = d.lv
			}
		}
		for _, q := range p.party.members {
			if done[q.id] || q.gone || !q.joined || q.realm != r || q.fl&(1|16) != 0 || dist(q.x, q.y, m.x, m.y) > partyXPRange {
				continue
			}
			if top-q.lv > partyShareGap {
				continue
			}
			f := partyXPBase * clampF(1-float64(m.lvl-(q.lv+partyMonSlack))*partyMonFall, 0, 1)
			if f < 0.02 {
				continue
			}
			done[q.id] = true
			q.send([]byte(`{"t":"kp","i":` + itoa(m.id) + `,"f":` + string(af(nil, f, 3)) + `}`))
		}
	}
}

// riftAutoParty (v5_578, v5_705): the raid team gets its OWN new party for the run, so EXP share, party chat and the party list hold raiders only.
// team[0] (the lobby leader) leads it. Returns nil for a lone player. Members cannot leave it while inside (riftPartyLocked); they are taken out
// when they leave the raid or it ends (riftPartyOut), and go back to their usual party on arriving in a world (raidHomeBack).
func (h *Hub) riftAutoParty(team []*Player) *Party { return h.riftAutoPartyD(team, false) }

// riftAutoPartyD (v5_587): riftAutoParty for a Rift (dg false) or a Dungeon Raid (dg true). A Dungeon Raid ALWAYS gets a Dungeon party (15 seats), whatever the team size.
// v5_705: the raid party is always NEW and holds only the raid team (partySetAside / raidHomeBack look after the usual party).
func (h *Hub) riftAutoPartyD(team []*Player, dg bool) *Party {
	if len(team) < 2 {
		return nil
	}
	if h.parties == nil {
		h.parties = map[int]*Party{}
	}
	kind := partyRift
	if dg || len(team) > partyMaxRift {
		kind = partyDungeon
	}
	h.nextParty++
	host := &Party{id: h.nextParty, kind: kind, leader: team[0]}
	h.parties[host.id] = host
	until := time.Now().Add((dgDur + partyGraceSecs) * time.Second) // the longest raid, then the usual grace
	for _, q := range team {
		if len(host.members) >= host.capacity() {
			q.sysMsg("The raid party is full: you fight on without joining it.")
			continue
		}
		h.partySetAside(q, until)
		q.inv = nil
		host.members = append(host.members, q)
		q.party = host
		q.sysMsg("Raid: you are in " + host.leader.name + "'s " + partyKindLabel(host.kind) + " until the raid ends.")
	}
	h.partyPush(host, true)
	return host // v5_580 the run remembers it: everybody still in it is taken out when they leave the raid or the raid ends
}

// partySetAside (v5_705): p goes into a raid party; the seat in the party p was in is held, and its other members stay as they are.
func (h *Hub) partySetAside(p *Player, until time.Time) {
	pt := p.party
	if pt == nil {
		return
	}
	email := strings.ToLower(p.email)
	if email == "" {
		h.partyLeave(p, "")
		return
	}
	p.party = nil
	for i, m := range pt.members {
		if m == p {
			pt.members = append(pt.members[:i], pt.members[i+1:]...)
			break
		}
	}
	pt.off = append(pt.off, partyOff{email: email, name: p.name, until: until, raid: true})
	if pt.leader == p {
		if pt.leadOff == "" {
			pt.leadOff = email
		}
		pt.leader = nil
		if len(pt.members) > 0 {
			pt.leader = pt.members[0]
		}
	}
	for _, m := range pt.members {
		m.sysMsg(p.name + " went into a raid and keeps a seat in this party.")
	}
	h.partyPush(pt, true)
}

// raidHomeBack (v5_705) runs when p enters a world (not a raid): the seat held by partySetAside is taken back.
func (h *Hub) raidHomeBack(p *Player) {
	email := strings.ToLower(p.email)
	for _, pt := range h.parties {
		for i, o := range pt.off {
			if !o.raid || o.email != email {
				continue
			}
			pt.off = append(pt.off[:i], pt.off[i+1:]...)
			if p.party != nil {
				return
			}
			pt.members = append(pt.members, p)
			p.party = pt
			if pt.leader == nil || pt.leadOff == email {
				pt.leader = p
				pt.leadOff = ""
			}
			for _, m := range pt.members {
				if m != p {
					m.sysMsg(p.name + " is back in the party.")
				}
			}
			p.sysMsg("You are back in your party.")
			h.partyPush(pt, true)
			return
		}
	}
}

// raidSeats: how many seats are held for members who are away in a raid.
func (pt *Party) raidSeats() (n int) {
	for _, o := range pt.off {
		if o.raid {
			n++
		}
	}
	return
}
