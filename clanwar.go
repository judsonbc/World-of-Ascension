package main

// Clan War (v5_557). The Leader of a clan can declare war on another clan for cwCost coins (the client pays it; see the client's
// clWarDeclare, which deducts the coins first and gets them back on a {"t":"cwno"} refusal). A clan can be in at most cwMax wars at once.
// After cwCountdown seconds the war goes LIVE and lasts cwDuration seconds. While it is live the members of the two clans can attack each
// other even when they are Lawful (pvpCanHit, areWarEnemies) and every PvP kill that pays a bounty (the same victim only once per
// pvpBountyCd) scores 1 point for the killer's clan. At the end the clan with more points wins (a tie is a draw and nobody wins):
//   - Clan points (CP): winner +50 +5 per point (max 40 points counted), loser +10, draw +10 each. Clan level = 1 + floor(sqrt(CP/25)).
//   - Every winning member who scored at least once gets coins + ore (cwRewardCoins / cwRewardOre), paid by {"t":"cwrw"}; a reward for an
//     offline member waits in the clan record and is paid at the next login.
//   - Wins / losses / draws are counted per clan: the War Ranking board and a war title (cwTitle) come from the wins.
// Everything is stored inside clans.json (the wars a clan DECLARED are in its record, "wr"; stats "ww" "wl" "wd" "cp"; waiting rewards "rw"),
// so backups and pack.bat need no change. A clan that is deleted takes its wars with it; a war whose target clan is gone is dropped.
//
// Client -> server: {"t":"clan","m":"war","name":"Clan Name"}   declare war (LEADER ONLY)
//                   {"t":"clan","m":"wboard"}                    the War Ranking board
// Server -> client: {"t":"cw","now":unix,"w":[[id,enemy,state(0 countdown,1 live),startUnix,endUnix,myPts,theirPts,declaredByMe],...],"en":[names of the enemy members while a war is live],
//                    "cp":clanPoints,"lv":clanLevel,"st":[wins,losses,draws],"tt":title,"cost":cost,"h":[last results],"c":clanName}
//                   {"t":"cwb","b":[[clan,title,wins,losses,draws,cp,level,members],...]}
//                   {"t":"cwpay","c":cost,"n":enemy}   the war was declared (the client already paid)   {"t":"cwno","m":reason}  refused: give the coins back
//                   {"t":"cwrw","c":coins,"o":ore,"n":text}   a reward to add to the character

import (
	"math"
	"sort"
	"strings"
	"time"
)

const (
	cwCost      = 10000000 // coins the Leader pays to declare one war
	cwMax       = 5        // wars a clan can be in at the same time
	cwCountdown = 120      // seconds between the declaration and the first fight
	cwDuration  = 3600     // seconds a war lasts
	cwRewardCoins = 200000 // winner reward per member who scored: coins = cwRewardCoins + cwRewardPer * min(points, 10)
	cwRewardPer   = 100000
	cwRewardOre   = 20 // ore = cwRewardOre + 5 * min(points, 10)
	cwHist        = 8
)

type clWar struct {
	ID    int64          `json:"id"`
	To    string         `json:"to"`  // lower-case name of the clan that was challenged
	ToN   string         `json:"tn"`
	Start int64          `json:"s"`
	End   int64          `json:"e"`
	SA    int            `json:"sa"` // points of the declaring clan
	SB    int            `json:"sb"` // points of the challenged clan
	Live  bool           `json:"l,omitempty"`
	K     map[string]int `json:"k,omitempty"` // account email -> points scored in this war
}

type cwRew struct {
	C int64 `json:"c"`
	O int64 `json:"o"`
}

func cwLevel(cp int) int { return 1 + int(math.Sqrt(float64(cp)/25)) }

func cwTitle(wins int) string {
	switch {
	case wins >= 30:
		return "Warmonger"
	case wins >= 15:
		return "Conqueror"
	case wins >= 7:
		return "Warlord"
	case wins >= 3:
		return "Warband"
	case wins >= 1:
		return "Challenger"
	}
	return ""
}

func cwPair(a, b string) string {
	if a > b {
		a, b = b, a
	}
	return a + "\x00" + b
}

// cwRebuild recomputes the set of clan pairs that are at war right now (cls.mu must be held).
func (c *Clans) cwRebuild() {
	now := time.Now().Unix()
	live := map[string]bool{}
	for k, r := range c.m {
		for _, w := range r.Wars {
			if w.Live && now < w.End {
				live[cwPair(k, w.To)] = true
			}
		}
	}
	c.live = live
}

// areWarEnemies: both players are in clans that are at war with each other right now.
func areWarEnemies(a, b *Player) bool {
	if cls == nil || a == nil || b == nil || a.email == "" || b.email == "" {
		return false
	}
	ea, eb := strings.ToLower(a.email), strings.ToLower(b.email)
	cls.mu.Lock()
	defer cls.mu.Unlock()
	if len(cls.live) == 0 {
		return false
	}
	ka, ok1 := cls.of[ea]
	kb, ok2 := cls.of[eb]
	return ok1 && ok2 && ka != kb && cls.live[cwPair(ka, kb)]
}

// cwWarsOf lists the wars a clan is in: [declaring clan record, war] (cls.mu must be held).
func (c *Clans) cwWarsOf(key string) (out []struct {
	R *clRec
	W *clWar
}) {
	for k, r := range c.m {
		for _, w := range r.Wars {
			if k == key || w.To == key {
				out = append(out, struct {
					R *clRec
					W *clWar
				}{r, w})
			}
		}
	}
	return
}

func (h *Hub) cwMsg(email string) []byte {
	now := time.Now().Unix()
	out := map[string]interface{}{"t": "cw", "now": now, "cost": cwCost}
	cls.mu.Lock()
	key, ok := cls.of[email]
	r := cls.m[key]
	if !ok || r == nil {
		cls.mu.Unlock()
		out["w"] = []interface{}{}
		out["en"] = []string{}
		return jsonBytes(out)
	}
	ws := []interface{}{}
	var enemyMem []string
	for _, x := range cls.cwWarsOf(key) {
		w := x.W
		mine, my, their, enemy, enemyKey := 0, w.SA, w.SB, w.ToN, w.To
		if x.R != r { // I am the challenged clan
			my, their, enemy, enemyKey = w.SB, w.SA, x.R.Name, strings.ToLower(x.R.Name)
		} else {
			mine = 1
		}
		st := 0
		if w.Live {
			st = 1
			if er := cls.m[enemyKey]; er != nil {
				enemyMem = append(enemyMem, er.Members...)
			}
		}
		ws = append(ws, []interface{}{w.ID, enemy, st, w.Start, w.End, my, their, mine})
	}
	out["c"], out["cp"], out["lv"], out["st"], out["tt"] = r.Name, r.CP, cwLevel(r.CP), []int{r.Won, r.Lost, r.Drawn}, cwTitle(r.Won)
	out["h"] = append([]string(nil), r.Hist...)
	cls.mu.Unlock()
	names := []string{}
	for _, e := range enemyMem {
		if n := accts.ignOf(e); n != "" {
			names = append(names, n)
		}
	}
	out["w"], out["en"] = ws, names
	return jsonBytes(out)
}

func (h *Hub) cwPush(p *Player) {
	if cls == nil || p == nil || p.gone || !p.joined {
		return
	}
	p.send(h.cwMsg(strings.ToLower(p.email)))
}

// cwPushClan sends the war state to every online member of a clan (by lower-case clan key). Call WITHOUT cls.mu held.
func (h *Hub) cwPushClan(key string) {
	cls.mu.Lock()
	var mem []string
	if r := cls.m[key]; r != nil {
		mem = append(mem, r.Members...)
	}
	cls.mu.Unlock()
	for _, e := range mem {
		if q := h.byEmail(e); q != nil {
			h.cwPush(q)
		}
	}
}

func (h *Hub) cwSayClan(key, text string) {
	cls.mu.Lock()
	var mem []string
	if r := cls.m[key]; r != nil {
		mem = append(mem, r.Members...)
	}
	cls.mu.Unlock()
	for _, e := range mem {
		if q := h.byEmail(e); q != nil {
			q.sysMsg(text)
		}
	}
}

// cwDeliver pays the rewards that wait for this account (called at login and when a war ends).
func (h *Hub) cwDeliver(p *Player) {
	if cls == nil || p == nil || p.gone || !p.joined {
		return
	}
	me := strings.ToLower(p.email)
	var rw cwRew
	cls.mu.Lock()
	if r := cls.clanOf(me); r != nil {
		if v, ok := r.Rew[me]; ok {
			rw = v
			delete(r.Rew, me)
			cls.dirty = true
		}
	}
	cls.mu.Unlock()
	if rw.C > 0 || rw.O > 0 {
		p.send(jsonBytes(map[string]interface{}{"t": "cwrw", "c": rw.C, "o": rw.O, "n": "Clan War reward"}))
		p.sysMsg("Clan War reward: +" + fmtInt(rw.C) + " coins, +" + fmtInt(rw.O) + " ore.")
	}
}

func fmtInt(n int64) string {
	s := itoa(int(n))
	for i := len(s) - 3; i > 0; i -= 3 {
		s = s[:i] + "," + s[i:]
	}
	return s
}

func cwMin(a, b int) int {
	if a < b {
		return a
	}
	return b
}

// clanWarDeclare: the Leader declares war on another clan.
func (h *Hub) clanWarDeclare(p *Player, name string) {
	no := func(msg string) {
		p.sysMsg(msg)
		p.send(jsonBytes(map[string]interface{}{"t": "cwno", "m": msg}))
	}
	me := strings.ToLower(p.email)
	tk := strings.ToLower(strings.TrimSpace(name))
	if tk == "" {
		no("Usage: /clan war clanname")
		return
	}
	var res string
	var myName, toName, myKey string
	cls.mu.Lock()
	r := cls.clanOf(me)
	t := cls.m[tk]
	switch {
	case r == nil:
		res = "noclan"
	case r.rank(me) != clRankLeader:
		res = "notleader"
	case t == nil:
		res = "gone"
	case t == r:
		res = "self"
	default:
		myKey = cls.of[me]
		myName, toName = r.Name, t.Name
		ws := cls.cwWarsOf(myKey)
		wt := cls.cwWarsOf(tk)
		dup := false
		for _, x := range ws {
			if (x.R == r && x.W.To == tk) || (x.R == t && x.R != r && strings.ToLower(x.R.Name) == tk) {
				dup = true
			}
		}
		switch {
		case dup:
			res = "dup"
		case len(ws) >= cwMax:
			res = "mymax"
		case len(wt) >= cwMax:
			res = "theirmax"
		default:
			now := time.Now().Unix()
			r.Wars = append(r.Wars, &clWar{ID: time.Now().UnixNano() / 1000, To: tk, ToN: t.Name, Start: now + cwCountdown, End: now + cwCountdown + cwDuration, K: map[string]int{}})
			cls.dirty = true
			res = "ok"
		}
	}
	cls.mu.Unlock()
	switch res {
	case "noclan":
		no("You are not in a clan.")
	case "notleader":
		no("Only the clan Leader can declare war.")
	case "gone":
		no("There is no clan with that name.")
	case "self":
		no("You cannot declare war on your own clan.")
	case "dup":
		no("Your clan is already at war with " + toName + ".")
	case "mymax":
		no("Your clan is already in " + itoa(cwMax) + " wars. Wait for one to end.")
	case "theirmax":
		no(toName + " is already in " + itoa(cwMax) + " wars.")
	case "ok":
		p.send(jsonBytes(map[string]interface{}{"t": "cwpay", "c": cwCost, "n": toName}))
		txt := "WAR! The clan " + myName + " declared war on " + toName + ". Fighting starts in " + itoa(cwCountdown/60) + " minutes and lasts " + itoa(cwDuration/60) + " minutes."
		h.cwSayClan(myKey, txt)
		h.cwSayClan(tk, txt)
		h.cwPushClan(myKey)
		h.cwPushClan(tk)
	}
}

// clanWarKill: killer k defeated victim v in PvP (the kill already paid a bounty, so it is not farming the same player). Scores for the war between their clans.
func (h *Hub) clanWarKill(k, v *Player) {
	if cls == nil || k == nil || v == nil || k.email == "" || v.email == "" {
		return
	}
	ke, ve := strings.ToLower(k.email), strings.ToLower(v.email)
	var ka, kb string
	var sa, sb int
	var an, bn string
	cls.mu.Lock()
	ka, ok1 := cls.of[ke]
	kb, ok2 := cls.of[ve]
	if !ok1 || !ok2 || ka == kb || !cls.live[cwPair(ka, kb)] {
		cls.mu.Unlock()
		return
	}
	now := time.Now().Unix()
	done := false
	for _, x := range cls.cwWarsOf(ka) {
		w := x.W
		if !w.Live || now >= w.End {
			continue
		}
		declarer := x.R == cls.m[ka] // my clan declared this war
		other := strings.ToLower(x.R.Name)
		if declarer {
			other = w.To
		}
		if other != kb {
			continue
		}
		if declarer {
			w.SA++
			sa, sb = w.SA, w.SB
		} else {
			w.SB++
			sa, sb = w.SB, w.SA
		}
		if w.K == nil {
			w.K = map[string]int{}
		}
		w.K[ke]++
		cls.dirty = true
		done = true
		break
	}
	if done {
		an, bn = cls.m[ka].Name, cls.m[kb].Name
	}
	cls.mu.Unlock()
	if !done {
		return
	}
	txt := "[Clan War] " + k.name + " (" + an + ") defeated " + v.name + " (" + bn + ").  " + an + " " + itoa(sa) + " : " + itoa(sb) + " " + bn
	h.cwSayClan(ka, txt)
	h.cwSayClan(kb, txt)
	h.cwPushClan(ka)
	h.cwPushClan(kb)
}

type cwNote struct {
	keys []string // clans to tell
	text string
}

// clanWarTick runs once a second in the hub loop: wars go live, wars end.
func (h *Hub) clanWarTick() {
	if cls == nil {
		return
	}
	now := time.Now().Unix()
	var notes []cwNote
	var push []string
	var payEmails []string
	cls.mu.Lock()
	changed := false
	for k, r := range cls.m {
		keep := r.Wars[:0]
		for _, w := range r.Wars {
			t := cls.m[w.To]
			if t == nil { // the challenged clan is gone: the war is dropped
				changed = true
				notes = append(notes, cwNote{[]string{k}, "The war against " + w.ToN + " ended: that clan no longer exists."})
				continue
			}
			if !w.Live && now >= w.Start && now < w.End {
				w.Live = true
				changed = true
				txt := "WAR BEGINS! " + r.Name + " vs " + t.Name + ": you can attack each other outside the hub (even in Lawful mode). The war lasts " + itoa(cwDuration/60) + " minutes."
				notes = append(notes, cwNote{[]string{k, w.To}, txt})
				push = append(push, k, w.To)
			}
			if now < w.End {
				keep = append(keep, w)
				continue
			}
			// the war is over
			changed = true
			a, b := r, t
			txt := ""
			switch {
			case w.SA > w.SB:
				txt = r.Name + " WON the war against " + t.Name + " (" + itoa(w.SA) + " : " + itoa(w.SB) + ")."
				cls.cwFinish(a, b, w.SA, w.SB, true)
				payEmails = append(payEmails, cls.cwPay(a, w)...)
			case w.SB > w.SA:
				txt = t.Name + " WON the war against " + r.Name + " (" + itoa(w.SB) + " : " + itoa(w.SA) + ")."
				cls.cwFinish(b, a, w.SB, w.SA, true)
				payEmails = append(payEmails, cls.cwPay(b, w)...)
			default:
				txt = "The war between " + r.Name + " and " + t.Name + " ended in a DRAW (" + itoa(w.SA) + " : " + itoa(w.SB) + ")."
				cls.cwFinish(a, b, w.SA, w.SB, false)
			}
			notes = append(notes, cwNote{[]string{k, w.To}, "[Clan War] " + txt})
			push = append(push, k, w.To)
		}
		for i := len(keep); i < len(r.Wars); i++ {
			r.Wars[i] = nil
		}
		r.Wars = keep
	}
	if changed {
		cls.dirty = true
	}
	cls.cwRebuild()
	cls.mu.Unlock()
	for _, n := range notes {
		for _, k := range n.keys {
			h.cwSayClan(k, n.text)
		}
	}
	seen := map[string]bool{}
	for _, k := range push {
		if !seen[k] {
			seen[k] = true
			h.cwPushClan(k)
		}
	}
	for _, e := range payEmails {
		if q := h.byEmail(e); q != nil {
			h.cwDeliver(q)
		}
	}
}

func cwAddHist(r *clRec, s string) {
	r.Hist = append(r.Hist, s)
	if len(r.Hist) > cwHist {
		r.Hist = r.Hist[len(r.Hist)-cwHist:]
	}
}

// cwFinish books a finished war (cls.mu held). a / b = the two clans with their points (draw: any order); decisive = a won. Returns the emails that got a reward.
func (c *Clans) cwFinish(a, b *clRec, ap, bp int, decisive bool) []string {
	if !decisive { // draw: both get a few points
		a.CP += 10
		b.CP += 10
		a.Drawn++
		b.Drawn++
		cwAddHist(a, "Draw vs "+b.Name+" ("+itoa(ap)+":"+itoa(bp)+")")
		cwAddHist(b, "Draw vs "+a.Name+" ("+itoa(bp)+":"+itoa(ap)+")")
		return nil
	}
	a.CP += 50 + 5*cwMin(ap, 40)
	b.CP += 10
	a.Won++
	b.Lost++
	cwAddHist(a, "Won vs "+b.Name+" ("+itoa(ap)+":"+itoa(bp)+")")
	cwAddHist(b, "Lost vs "+a.Name+" ("+itoa(bp)+":"+itoa(ap)+")")
	return nil
}

// cwPay queues the winner reward for every member of clan win who scored in the war w (cls.mu held); returns their emails.
func (c *Clans) cwPay(win *clRec, w *clWar) []string {
	var paid []string
	for _, e := range win.Members {
		k := w.K[e]
		if k < 1 {
			continue
		}
		m := cwMin(k, 10)
		if win.Rew == nil {
			win.Rew = map[string]cwRew{}
		}
		rw := win.Rew[e]
		rw.C += int64(cwRewardCoins + cwRewardPer*m)
		rw.O += int64(cwRewardOre + 5*m)
		win.Rew[e] = rw
		paid = append(paid, e)
	}
	return paid
}

// clanWarBoard sends the War Ranking board.
func (h *Hub) clanWarBoard(p *Player) {
	type row struct {
		n          string
		w, l, d, c int
		m          int
	}
	var rows []row
	cls.mu.Lock()
	for _, r := range cls.m {
		if r.Won+r.Lost+r.Drawn == 0 && r.CP == 0 {
			continue
		}
		rows = append(rows, row{r.Name, r.Won, r.Lost, r.Drawn, r.CP, len(r.Members)})
	}
	cls.mu.Unlock()
	sort.Slice(rows, func(i, j int) bool {
		if rows[i].w != rows[j].w {
			return rows[i].w > rows[j].w
		}
		if rows[i].c != rows[j].c {
			return rows[i].c > rows[j].c
		}
		return strings.ToLower(rows[i].n) < strings.ToLower(rows[j].n)
	})
	if len(rows) > 30 {
		rows = rows[:30]
	}
	b := make([][]interface{}, 0, len(rows))
	for _, r := range rows {
		b = append(b, []interface{}{r.n, cwTitle(r.w), r.w, r.l, r.d, r.c, cwLevel(r.c), r.m})
	}
	p.send(jsonBytes(map[string]interface{}{"t": "cwb", "b": b}))
}
