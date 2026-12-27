package main

// World Boss events (v5_571). Every wbPeriod seconds (fixed UTC times: 00:00, 04:00, 08:00 ...) one huge boss spawns in ONE realm; the realm rotates through the worlds
// (never the Arena). Everybody gets a warning wbWarn seconds before, the boss lives wbDur seconds.
//   - Damage: every "hit" on the world boss is added to the table of the event, per account (capped at the HP the boss had left, like the Boss damage leaderboard).
//   - INDIVIDUAL REWARDS (paid when the boss dies, or a small one when time runs out): a player who dealt at least wbMinShare of all damage is a participant; the reward tier
//     comes from the share (<2%, 2%, 5%, 10%+), the top 3 damage dealers get one tier more and a gear piece of Epic or better, the last hit adds a gear piece.
//     Paid by {"t":"wbrw"}; a reward for somebody who is offline waits in worldboss.json and is paid at the next login (wbOnline).
//   - SPECIAL CHESTS (separate from the rewards above, only when the boss is KILLED): wbChestsFor chests (1 Legendary, 2+ Epic) appear where the boss died. EVERYBODY in the
//     realm sees them and anybody can take one: stand next to it and open it (the client shows the bar, wbDur[rarity] seconds). While somebody is opening a chest it is LOCKED for the
//     others; the only way to get it is to interrupt him: any hit on him (PvP, allowed on him in every mode except against his party, see pvpCanHit) or him moving / dying / leaving
//     releases the lock. The first one to finish takes the chest, it vanishes for everybody. Unclaimed chests vanish after wbChestTTL seconds.
//     The server decides who holds a lock and who gets a chest; the CLIENT rolls the items (like the rooftop caches).
//
// Client -> server: {"t":"wbc","m":"open","i":chestId}  {"t":"wbc","m":"stop","i":chestId}  {"t":"wbc","m":"claim","i":chestId}  {"t":"wb"} (ask for the state)
// Server -> client: {"t":"wbs",...state...}   {"t":"wbn","m":text,"c":color,"b":1=banner}   {"t":"wbd","hp","mx","tp":[[name,dmg]..5],"tot","you":[dmg,rank],"w":realm}   (to the players in the boss realm, every 2 s)
//                   {"t":"wbc","c":[[id,x,y,rar]..],"ttl":s}  new chests   {"t":"wbg","i","d":seconds}  you may open   {"t":"wbl","i","p":playerId|0}  lock / unlock
//                   {"t":"wbx","i","n":name}  chest gone (taken by n, or "" = expired)   {"t":"wbok","i","r":rarity}  it is yours: roll the items
//                   {"t":"wbrw","c","o","p","tp","e","g","n"}  individual reward
// Admin (chat):  /worldboss now [world 1..N] | end | status | hp N (HP multiplier for the next boss)

import (
	"encoding/json"
	"math"
	"math/rand"
	"os"
	"path/filepath"
	"sort"
	"sync"
	"time"
)

const (
	wbPeriod   = 4 * 3600 // seconds between world bosses
	wbWarn     = 15 * 60  // announcement this long before the spawn
	wbDur      = 20 * 60  // the boss stays this long
	wbChestTTL = 10 * 60  // special chests vanish after this
	wbMinShare = 0.005    // a participant has dealt at least this share of the total damage
	wbReach    = 170.0    // server-side reach to open a chest (the client needs 64)
)

var (
	wbHpMult = 60.0                     // boss HP = a normal boss of the same level x this (admin: /worldboss hp N)
	wbOpenS  = [4]float64{6, 8, 10, 12} // seconds to open a chest by rarity (keep equal to WB_DUR in 04_worldboss.js)
	wbFile   = "data/worldboss.json"
)

type wbDmg struct {
	Name  string
	Email string
	D     float64
}

type wbChest struct {
	id     int
	x, y   float64
	rar    int
	exp    time.Time
	lock   *Player
	lockAt time.Time
}

type wbRew struct {
	C  int64  `json:"c"`
	O  int64  `json:"o"`
	P  int    `json:"p"`
	TP int    `json:"tp"`
	E  int    `json:"e"`
	G  int    `json:"g"`
	GM string `json:"gm,omitempty"` // v5_710 raid gem code (gems.go)
	N  string `json:"n"`
	RT int    `json:"rt,omitempty"` // v5_589 Rift Tickets (paid by the server in give; the client only shows them)
	DT int    `json:"dt,omitempty"` // v5_589 Dungeon Tickets (same)
	GL []int  `json:"gl,omitempty"` // v5_580 Rift: one gear piece per entry, the number is its rarity floor (0 Common .. 3 Legendary); G is -1 then
}

type wbLast struct {
	OK  bool            `json:"ok"`
	W   int             `json:"w"`
	T   int64           `json:"t"`
	Top [][]interface{} `json:"top"`
}

type wbData struct {
	LastSlot int64             `json:"ls"`
	Pend     map[string]*wbRew `json:"pend,omitempty"`
	Last     *wbLast           `json:"last,omitempty"`
}

type WorldBoss struct {
	wmu   sync.Mutex // one file write at a time
	mu    sync.Mutex // guards data (flush goroutine)
	data  wbData
	dirty bool

	// the running event (hub goroutine only)
	active bool
	slot   int64
	wi     int
	monID  int
	start  time.Time
	end    time.Time
	dmg    map[string]*wbDmg
	total  float64
	last   *Player
	chests []*wbChest
	nextID int
	warned map[int64]int // slot -> warnings already given (bit 0 15 min, bit 1 5 min, bit 2 1 min)
	tp     int           // tick counter for the 2 s damage broadcast
}

var wbs *WorldBoss

func loadWB() *WorldBoss {
	w := &WorldBoss{warned: map[int64]int{}, nextID: 1}
	if b, err := os.ReadFile(wbFile); err == nil {
		json.Unmarshal(b, &w.data)
	}
	if w.data.Pend == nil {
		w.data.Pend = map[string]*wbRew{}
	}
	go func() {
		for range time.Tick(5 * time.Second) {
			w.flush()
		}
	}()
	return w
}

func (w *WorldBoss) flush() {
	w.wmu.Lock() // v5_608 one file write at a time, so a backup never reads an older file
	defer w.wmu.Unlock()
	w.mu.Lock()
	if !w.dirty {
		w.mu.Unlock()
		return
	}
	b, err := json.Marshal(w.data)
	w.dirty = false
	w.mu.Unlock()
	if err != nil {
		return
	}
	tmp := wbFile + ".tmp"
	if os.WriteFile(tmp, b, 0o600) == nil {
		os.Rename(tmp, wbFile)
	}
}

func wbInitPath(dir string) { wbFile = filepath.Join(dir, "worldboss.json") }

// the realm of a slot: rotates through worlds 1 .. len(worldDefs)-1
func wbWorldFor(slot int64) int {
	n := int64(len(worldDefs) - 1)
	if n < 1 {
		return 1
	}
	return 1 + int(slot%n)
}

func (h *Hub) wbRealm(wi int) *Realm {
	r := h.realms[wi]
	if r == nil {
		r = newRealm(wi)
		h.realms[wi] = r
	}
	return r
}

func (h *Hub) wbBroadcast(b []byte) {
	for _, p := range h.players {
		if p.joined && !p.gone {
			p.send(b)
		}
	}
}

func (h *Hub) wbNote(msg, col string, banner bool) {
	m := map[string]interface{}{"t": "wbn", "m": msg, "c": col}
	if banner {
		m["b"] = 1
	}
	h.wbBroadcast(jsonBytes(m))
}

// wbStateMsg: what every client needs for the World Boss window.
func (h *Hub) wbStateMsg() []byte {
	w := wbs
	now := time.Now().Unix()
	m := map[string]interface{}{"t": "wbs", "now": now}
	if w.active {
		m["st"] = 2
		m["w"] = w.wi
		m["s"] = w.start.Unix()
		m["e"] = w.end.Unix()
		m["i"] = w.monID
		m["nk"] = (w.slot + 1) * wbPeriod
		m["nw"] = wbWorldFor(w.slot + 1)
	} else {
		nk := w.data.LastSlot + 1
		if k := now / wbPeriod; k >= nk {
			nk = k + 1
		}
		m["st"] = 0
		if int64(nk)*wbPeriod-now <= wbWarn {
			m["st"] = 1
		}
		m["w"] = wbWorldFor(nk)
		m["s"] = nk * wbPeriod
		m["nk"] = nk * wbPeriod
		m["nw"] = wbWorldFor(nk)
	}
	w.mu.Lock()
	if w.data.Last != nil {
		m["last"] = w.data.Last
	}
	w.mu.Unlock()
	return jsonBytes(m)
}

func (h *Hub) wbSendAllState() { h.wbBroadcast(h.wbStateMsg()) }

// wbJoin: a player who enters a realm gets the state, the chests lying there and who is opening them.
func (h *Hub) wbJoin(p *Player) {
	if wbs == nil {
		return
	}
	p.send(h.wbStateMsg())
	if !wbs.active || wbs.wi != p.realm.wi || p.realm.rift != nil || len(wbs.chests) == 0 {
		return
	}
	var c [][]interface{}
	for _, ch := range wbs.chests {
		c = append(c, []interface{}{ch.id, math.Round(ch.x), math.Round(ch.y), ch.rar})
	}
	p.send(jsonBytes(map[string]interface{}{"t": "wbc", "c": c, "ttl": wbChestTTL}))
	for _, ch := range wbs.chests {
		if ch.lock != nil {
			p.send(jsonBytes(map[string]interface{}{"t": "wbl", "i": ch.id, "p": ch.lock.id}))
		}
	}
}

// wbOnline: pay the rewards that waited for this account.
func (h *Hub) wbOnline(p *Player) {
	if wbs == nil {
		return
	}
	wbs.mu.Lock()
	r := wbs.data.Pend[p.email]
	if r != nil {
		delete(wbs.data.Pend, p.email)
		wbs.dirty = true
	}
	wbs.mu.Unlock()
	if r != nil {
		p.send(wbRewMsg(r))
	}
}

func wbRewMsg(r *wbRew) []byte {
	m := map[string]interface{}{"t": "wbrw", "c": r.C, "o": r.O, "p": r.P, "tp": r.TP, "e": r.E, "g": r.G, "n": r.N}
	if len(r.GL) > 0 {
		m["gl"] = r.GL // v5_580
	}
	if r.GM != "" {
		m["gm"] = r.GM // v5_709
	}
	if r.RT > 0 {
		m["rt"] = r.RT // v5_589
	}
	if r.DT > 0 {
		m["dt"] = r.DT
	}
	return jsonBytes(m)
}

func (w *WorldBoss) give(h *Hub, email string, r *wbRew) {
	riftTixGiveEmail(email, r.RT, r.DT) // v5_589 the tickets are paid right here, online or not (the message / pending entry below only shows them)
	for _, p := range h.players {
		if p.joined && !p.gone && p.email == email {
			p.send(wbRewMsg(r))
			return
		}
	}
	w.mu.Lock()
	q := w.data.Pend[email]
	if q == nil {
		q = &wbRew{G: -1}
		w.data.Pend[email] = q
	}
	q.C += r.C
	q.O += r.O
	q.P += r.P
	q.TP += r.TP
	q.E += r.E
	q.RT += r.RT
	q.DT += r.DT
	if r.G > q.G {
		q.G = r.G
	}
	q.N = r.N
	w.dirty = true
	w.mu.Unlock()
}

/* ---------------------------------------------------------------- the event */

// spawn starts the world boss of this slot.
func (h *Hub) wbSpawn(slot int64, wi int) {
	w := wbs
	r := h.wbRealm(wi)
	wd := worldDefs[wi]
	// a boss slot: a dead one, else the first one (its boss is replaced)
	var slot0 *Mon
	for _, m := range r.mons {
		if m.boss && m.dead {
			slot0 = m
			break
		}
	}
	if slot0 == nil {
		for _, m := range r.mons {
			if m.boss {
				slot0 = m
				break
			}
		}
	}
	if slot0 == nil {
		return
	}
	a := rand.Float64() * math.Pi * 2
	d := 900 + rand.Float64()*(rimR-340-900)
	id := slot0.id
	*slot0 = *newMon(wi, id, worldCentre+math.Cos(a)*d, worldCentre+math.Sin(a)*d, rand.Intn(4), wd.hi)
	slot0.wb = true
	slot0.maxhp = math.Round(slot0.maxhp * wbHpMult)
	slot0.hp = slot0.maxhp
	slot0.r = 70
	slot0.aggro = 500
	slot0.life = 1e9
	w.active, w.slot, w.wi, w.monID = true, slot, wi, id
	w.start = time.Now()
	w.end = w.start.Add(wbDur * time.Second)
	w.dmg, w.total, w.last, w.chests = map[string]*wbDmg{}, 0, nil, nil
	w.mu.Lock()
	w.data.LastSlot = slot
	w.dirty = true
	w.mu.Unlock()
	r.sendAll(jsonBytes(map[string]interface{}{"t": "bs", "b": []interface{}{slot0.entry()}}), nil)
	h.wbNote("WORLD BOSS! A huge boss has appeared in "+wbWorldName(wi)+" (Lv "+itoa(slot0.lvl)+"). Everybody can fight it for "+itoa(wbDur/60)+" minutes. Open Menu > World Boss.", "#ff6a4a", true)
	h.wbSendAllState()
}

func wbWorldName(wi int) string { return "World " + itoa(wi) }

func (h *Hub) wbAddDmg(p *Player, d float64) {
	w := wbs
	if w == nil || !w.active {
		return
	}
	e := w.dmg[p.email]
	if e == nil {
		e = &wbDmg{Email: p.email}
		w.dmg[p.email] = e
	}
	e.Name = p.name
	e.D += d
	w.total += d
	w.last = p
}

func (w *WorldBoss) ranked() []*wbDmg {
	var l []*wbDmg
	for _, e := range w.dmg {
		l = append(l, e)
	}
	sort.Slice(l, func(i, j int) bool {
		if l[i].D != l[j].D {
			return l[i].D > l[j].D
		}
		return l[i].Name < l[j].Name
	})
	return l
}

func wbRewardFor(wi int, tier int, top, lastHit bool, killed bool) *wbRew {
	wd := worldDefs[wi]
	L := float64(wd.lo+wd.hi) / 2
	mul := []float64{1, 2, 3.5, 6}[tier]
	r := &wbRew{G: -1}
	if !killed {
		mul = 0.3
	}
	r.C = int64(math.Round((2 + 2*L) * 40 * mul))
	r.O = int64(math.Max(3, math.Round((6+L/14)*mul)))
	if killed {
		r.P = 2 + 2*tier
		if tier >= 1 {
			r.TP = 1
		}
		if tier >= 3 {
			r.TP = 2
		}
		r.E = []int{0, 1, 2, 3}[tier]
		if top {
			r.E++
			r.G = 2
		} else if tier >= 3 {
			r.G = 1
		}
		if lastHit && r.G < 1 {
			r.G = 1
		}
		r.N = "World Boss reward"
	} else {
		r.N = "World Boss: time ran out, thanks for fighting"
	}
	return r
}

// wbFinish ends the event: killed = the boss died.
func (h *Hub) wbFinish(killed bool, x, y float64) {
	w := wbs
	if !w.active {
		return
	}
	rk := w.ranked()
	var lastEmail string
	if w.last != nil {
		lastEmail = w.last.email
	}
	paid := 0
	for i, e := range rk {
		sh := 0.0
		if w.total > 0 {
			sh = e.D / w.total
		}
		if sh < wbMinShare {
			continue
		}
		tier := 0
		switch {
		case sh >= .10:
			tier = 3
		case sh >= .05:
			tier = 2
		case sh >= .02:
			tier = 1
		}
		top := killed && i < 3
		if top && tier < 3 {
			tier++
		}
		lh := killed && e.Email == lastEmail
		wr := wbRewardFor(w.wi, tier, top, lh, killed)
		wr.RT, wr.DT = wbTixFor(tier, top, lh, killed) // v5_589 (wbRewardFor itself is also the base of the Rift rewards, so the tickets are added here only)
		w.give(h, e.Email, wr)
		paid++
	}
	riftSave() // v5_589
	last := &wbLast{OK: killed, W: w.wi, T: time.Now().Unix()}
	for i, e := range rk {
		if i >= 10 {
			break
		}
		last.Top = append(last.Top, []interface{}{e.Name, math.Round(e.D)})
	}
	w.mu.Lock()
	w.data.Last, w.dirty = last, true
	w.mu.Unlock()
	if killed {
		names := ""
		for i, e := range rk {
			if i >= 3 {
				break
			}
			if i > 0 {
				names += ", "
			}
			names += e.Name
		}
		h.wbNote("The World Boss has fallen! Top damage: "+names+". Special chests lie where it died: anybody can take one!", "#ffd24a", true)
		h.wbSpawnChests(x, y, len(rk))
	} else {
		h.wbNote("The World Boss is gone: time ran out. Everybody who fought got a small reward. Next one in "+itoa(wbPeriod/3600)+" hours at most.", "#ff9a6a", true)
	}
	w.active = false
	w.dmg, w.last = nil, nil
	h.wbSendAllState()
}

func (h *Hub) wbSpawnChests(x, y float64, participants int) {
	w := wbs
	r := h.wbRealm(w.wi)
	rars := []int{3, 2, 2}
	for i := 0; i < participants/10 && len(rars) < 6; i++ {
		rars = append(rars, 2)
	}
	exp := time.Now().Add(wbChestTTL * time.Second)
	var c [][]interface{}
	for i, ra := range rars {
		a := float64(i) / float64(len(rars)) * math.Pi * 2
		ch := &wbChest{id: w.nextID, x: x + math.Cos(a)*130, y: y + math.Sin(a)*130, rar: ra, exp: exp}
		w.nextID++
		w.chests = append(w.chests, ch)
		c = append(c, []interface{}{ch.id, math.Round(ch.x), math.Round(ch.y), ch.rar})
	}
	r.sendAll(jsonBytes(map[string]interface{}{"t": "wbc", "c": c, "ttl": wbChestTTL}), nil)
}

// wbKilled: called from the hit handler when the boss's HP reached 0 (after r.kill).
func (h *Hub) wbKilled(m *Mon) {
	if wbs != nil && wbs.active && m.wb && m.id == wbs.monID {
		h.wbFinish(true, m.x, m.y)
	}
}

/* ---------------------------------------------------------------- chests */

func (w *WorldBoss) chestByID(id int) *wbChest {
	for _, c := range w.chests {
		if c.id == id {
			return c
		}
	}
	return nil
}

func (h *Hub) wbUnlock(ch *wbChest) {
	if ch.lock == nil {
		return
	}
	ch.lock = nil
	if r := h.realms[wbs.wi]; r != nil {
		r.sendAll(jsonBytes(map[string]interface{}{"t": "wbl", "i": ch.id, "p": 0}), nil)
	}
}

// wbHit: somebody hit a player: if he was opening a chest, the lock is gone (his client cancels the opening too).
func (h *Hub) wbHit(q *Player) {
	if wbs == nil {
		return
	}
	for _, ch := range wbs.chests {
		if ch.lock == q {
			h.wbUnlock(ch)
		}
	}
}

func (h *Hub) wbHolds(p *Player) bool {
	if wbs == nil {
		return false
	}
	for _, ch := range wbs.chests {
		if ch.lock == p {
			return true
		}
	}
	return false
}

func (h *Hub) wbValidLock(ch *wbChest) bool {
	q := ch.lock
	if q == nil {
		return false
	}
	if q.gone || !q.joined || q.realm == nil || q.realm.wi != wbs.wi || q.fl&1 != 0 {
		return false
	}
	if dist(q.x, q.y, ch.x, ch.y) > wbReach {
		return false
	}
	return time.Since(ch.lockAt).Seconds() <= wbOpenS[clampI(ch.rar, 0, 3)]+12
}

func (h *Hub) onWBChest(p *Player, in *inMsg) {
	w := wbs
	if w == nil || !w.active && len(w.chests) == 0 || p.realm == nil || p.realm.wi != w.wi {
		return
	}
	ch := w.chestByID(in.I)
	if ch == nil {
		return
	}
	switch in.M {
	case "open":
		if p.fl&1 != 0 {
			return
		}
		if ch.lock != nil && ch.lock != p {
			if h.wbValidLock(ch) {
				p.send(jsonBytes(map[string]interface{}{"t": "wbn", "m": ch.lock.name + " is opening this chest. Hit " + ch.lock.name + " to interrupt it!", "c": "#ffc43d"}))
				return
			}
			h.wbUnlock(ch)
		}
		if dist(p.x, p.y, ch.x, ch.y) > wbReach {
			return
		}
		for _, o := range w.chests { // one chest at a time
			if o.lock == p && o != ch {
				h.wbUnlock(o)
			}
		}
		ch.lock, ch.lockAt = p, time.Now()
		p.send(jsonBytes(map[string]interface{}{"t": "wbg", "i": ch.id, "d": wbOpenS[clampI(ch.rar, 0, 3)]}))
		p.realm.sendAll(jsonBytes(map[string]interface{}{"t": "wbl", "i": ch.id, "p": p.id}), nil)
	case "stop":
		if ch.lock == p {
			h.wbUnlock(ch)
		}
	case "claim":
		if ch.lock != p {
			return
		}
		if time.Since(ch.lockAt).Seconds() < wbOpenS[clampI(ch.rar, 0, 3)]*0.85 || !h.wbValidLock(ch) {
			h.wbUnlock(ch)
			return
		}
		for i, c := range w.chests {
			if c == ch {
				w.chests = append(w.chests[:i], w.chests[i+1:]...)
				break
			}
		}
		p.send(jsonBytes(map[string]interface{}{"t": "wbok", "i": ch.id, "r": ch.rar}))
		p.realm.sendAll(jsonBytes(map[string]interface{}{"t": "wbx", "i": ch.id, "n": p.name}), p)
	}
}

/* ---------------------------------------------------------------- once a second */

func (h *Hub) wbTick() {
	w := wbs
	if w == nil {
		return
	}
	now := time.Now()
	// chests: expire, and drop locks that are no longer valid
	for i := 0; i < len(w.chests); {
		ch := w.chests[i]
		if ch.lock != nil && !h.wbValidLock(ch) {
			h.wbUnlock(ch)
		}
		if now.After(ch.exp) {
			if r := h.realms[w.wi]; r != nil {
				r.sendAll(jsonBytes(map[string]interface{}{"t": "wbx", "i": ch.id, "n": ""}), nil)
			}
			w.chests = append(w.chests[:i], w.chests[i+1:]...)
			continue
		}
		i++
	}
	if w.active {
		r := h.realms[w.wi]
		var m *Mon
		if r != nil && w.monID < len(r.mons) {
			m = r.mons[w.monID]
		}
		switch {
		case m == nil || !m.wb: // replaced / cleared by an admin command
			h.wbFinish(false, 0, 0)
		case m.dead:
			h.wbFinish(true, m.x, m.y) // killed some other way
		case now.After(w.end):
			r.despawn(m)
			h.wbFinish(false, 0, 0)
		default:
			if w.tp++; w.tp%2 == 0 {
				h.wbDamageMsgs(r, m)
			}
		}
		return
	}
	// schedule
	ns := now.Unix()
	k := ns / wbPeriod
	if k > w.data.LastSlot {
		if ns-k*wbPeriod < 120 {
			h.wbSpawn(k, wbWorldFor(k))
			return
		}
		w.mu.Lock()
		w.data.LastSlot, w.dirty = k, true
		w.mu.Unlock()
		h.wbSendAllState()
	}
	nk := w.data.LastSlot + 1
	left := nk*wbPeriod - ns
	bits := w.warned[nk]
	for i, t := range []int64{wbWarn, 300, 60} {
		if left <= t && bits&(1<<uint(i)) == 0 {
			w.warned[nk] |= 1 << uint(i)
			wi := wbForNote(nk)
			h.wbNote("World Boss in "+wbMin(left)+" in "+wbWorldName(wi)+"! Menu > World Boss.", "#ff9a6a", i == 0)
			if i == 0 {
				h.wbSendAllState()
			}
		}
	}
}

func wbForNote(nk int64) int { return wbWorldFor(nk) }

func wbMin(s int64) string {
	if s <= 90 {
		return "1 minute"
	}
	return itoa(int((s+30)/60)) + " minutes"
}

func (h *Hub) wbDamageMsgs(r *Realm, m *Mon) {
	w := wbs
	rk := w.ranked()
	var tp [][]interface{}
	for i, e := range rk {
		if i >= 5 {
			break
		}
		tp = append(tp, []interface{}{e.Name, math.Round(e.D)})
	}
	rank := map[string]int{}
	for i, e := range rk {
		rank[e.Email] = i + 1
	}
	for _, p := range r.players {
		my := 0.0
		if e := w.dmg[p.email]; e != nil {
			my = e.D
		}
		p.send(jsonBytes(map[string]interface{}{"t": "wbd", "hp": math.Round(m.hp), "mx": math.Round(m.maxhp), "tp": tp, "tot": math.Round(w.total), "you": []interface{}{math.Round(my), rank[p.email]}, "w": w.wi}))
	}
}

/* ---------------------------------------------------------------- admin */

func (h *Hub) wbCommand(p *Player, f []string) {
	w := wbs
	sub := "status"
	if len(f) > 1 {
		sub = f[1]
	}
	switch sub {
	case "now":
		if w.active {
			p.sysMsg("A world boss is already running.")
			return
		}
		wi := p.realm.wi
		if len(f) > 2 {
			wi = atoiDef(f[2], wi)
		}
		if wi < 1 || wi >= len(worldDefs) {
			p.sysMsg("World must be 1.." + itoa(len(worldDefs)-1))
			return
		}
		h.wbSpawn(w.data.LastSlot, wi) // does not use up a scheduled slot
		p.sysMsg("World boss started in world " + itoa(wi))
	case "end":
		if w.active {
			if r := h.realms[w.wi]; r != nil && w.monID < len(r.mons) {
				r.despawn(r.mons[w.monID])
			}
			h.wbFinish(false, 0, 0)
		}
		w.chests = nil
		p.sysMsg("World boss ended.")
	case "hp":
		if len(f) > 2 {
			if v := float64(atoiDef(f[2], 0)); v >= 1 && v <= 100000 {
				wbHpMult = v
			}
		}
		p.sysMsg("World boss HP multiplier: " + itoa(int(wbHpMult)) + " x a normal boss (applies to the next one).")
	default:
		s := "World boss: "
		if w.active {
			s += "LIVE in world " + itoa(w.wi) + ", " + itoa(int(time.Until(w.end).Seconds())) + " s left, " + itoa(len(w.dmg)) + " fighters, " + itoa(len(w.chests)) + " chests."
		} else {
			nk := w.data.LastSlot + 1
			s += "next in world " + itoa(wbWorldFor(nk)) + " in " + itoa(int(nk*wbPeriod-time.Now().Unix())) + " s."
		}
		p.sysMsg(s)
	}
}

func atoiDef(s string, d int) int {
	n, neg := 0, false
	for i, c := range s {
		if i == 0 && c == '-' {
			neg = true
			continue
		}
		if c < '0' || c > '9' {
			return d
		}
		n = n*10 + int(c-'0')
	}
	if neg {
		n = -n
	}
	return n
}
