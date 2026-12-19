package main

// Rift runs (v5_573) = the "simple raid": an instanced boss run for a RIFT party (up to 5 players, see party.go) or a lone player.
//   - Menu > Rift (chat /rift): the list of rifts, each with a boss level and a required PS (Power), your Raid Tickets (riftTicketMax, refilled to that every UTC day), "Create a Raid".
//   - The party LEADER starts the run for the whole party; every member needs the PS and one Raid Ticket (spent when the run starts). A Dungeon party (15) cannot start a Rift run.
//   - The run is its own Realm (Realm.rift != nil, map key riftKeyBase+n, Realm.wi = the base world so the terrain and the level range are that world's). No ordinary monsters,
//     no boss waves: one boss that never leashes or heals (Mon.rift), HP = a normal boss x riftHpBase x (1 + riftHpPerHead per extra player), riftDur seconds to kill it.
//   - Damage per player is tracked (boss hits go through h.riftAddDmg). When the boss dies (or time runs out) everybody still inside gets a reward by the damage share
//     compared with an equal share (the World Boss table wbRewardFor, made bigger by riftRewardFor: v5_580 x3 coins / ore, x2 items, gear, plus extra rewards for the TOP 3 damage dealers and for the LAST HIT). After a short while (riftLinger) everybody is
//     taken back to the world they came from. Leaving early (world map) forfeits the reward.
//   - Raid Tickets are kept per account in rift.json (data folder).
//   Search Raids (public lobbies), buying tickets with coins and the 15-player Dungeons are NOT part of v5_573 (see TODO.txt).
//
// v5_574 RAID LOBBIES (riftlobby.go): "Create a Raid" opens a lobby that is listed under its rift for everybody to join (no approval by the leader; Private needs a password,
//   Clan only lets clan mates in). The leader can kick, toggles Auto-Start and presses Start. The lobby members are the team; the rift run itself is unchanged.
//   65 rifts: one for every 20 boss levels (Lv 20, 40 ... 900, then 1020 ... 1400; 920-1000 is the Arena band and has no monster world), see buildRiftDefs.
//
// v5_575 STRIP MAP (riftstrip.go): the run is no longer played on the round world: it is a long strip with 5 monster groups of 24 (levels climbing to near the boss level), then the boss arena.
//   Monster / boss DEF and boss HP are raised for a team of 5, and minions keep appearing round the fighting boss. Mons index 0 is still the boss.
//
// Client -> server: {"t":"rift","m":"list"}                                   the rifts + your tickets
//                   {"t":"rift","m":"lobbies","i":riftIndex}                  the open lobbies of one rift
//                   lobby messages: see the top of riftlobby.go
// Server -> client: {"t":"rfl","r":[[i,name,desc,world,bossLv,needPS,openLobbies]..],"tk":tickets,"mx":max,"in":0|1}   list + your tickets
//                   {"t":"rfd","n":name,"hp","mx","e":endUnix,"tp":[[name,dmg]..3],"you":[dmg,rank]}      to the players inside, every 2 s (the HUD)
//                   {"t":"rfe","ok":0|1,"x":0|1}  run over (x = 1: you were taken out, hide the HUD)       {"t":"wbn",...} banners / chat notes (same as the World Boss)
//                   {"t":"wbrw",...} the reward (same message as the World Boss reward)

import (
	"encoding/json"
	"math"
	"os"
	"path/filepath"
	"sort"
	"strconv"
	"strings"
	"time"
)

const (
	riftTicketMax  = 3
	riftDur        = 30 * 60 // seconds to clear the 5 groups and kill the boss (v5_575: was 10 minutes for the boss alone)
	riftLinger     = 30      // seconds the result window stays before everybody is taken out automatically (OK leaves at once)
	riftLingerFail = 15      // ... after time ran out
	riftHpBase     = 12.0    // boss HP = a normal boss of the same level x this ... (v5_575: was 6; the World Boss is x60, a full team of 5 here fights x12 x 3.4 = about x41)
	riftHpPerHead  = 0.6     // ... x (1 + this per extra player)
	riftMinShare   = 0.02    // a player who dealt less than this share of all damage gets nothing (the top 3 and the last hit are paid anyway)
	riftIndMul     = 3.0     // v5_580 INDIVIDUAL reward: coins and ore = the World Boss table (wbRewardFor) x this
	riftItemMul    = 2       // v5_580 ... potions, Home Scrolls and Pet Eggs x this
	riftBossDist   = 600.0   // the boss stands this far north of the arrival point (the hub side of every world is free of monsters up to 500)
	riftKeyBase    = 1000    // map keys of the instanced realms in Hub.realms (worlds use 0 .. len(worldDefs)-1)
)

// riftBonus is an EXTRA reward on top of the individual one, paid only when the boss was killed.
//   coin = extra coins and ore as a fraction of the player's own individual coins / ore; pots = extra Health + Mana Potions each; gear = rarity floor of one extra gear piece
//   (0 Common, 1 Rare, 2 Epic, 3 Legendary).
type riftBonus struct {
	coin               float64
	pots, scrolls, eggs int
	gear               int
}

// v5_580 TOP 3 (by damage) and LAST HIT rewards. They add up: the last hit of the #1 damage dealer gets both. Tune here.
var (
	riftTopBonus     = [3]riftBonus{{2.0, 10, 2, 3, 3}, {1.2, 6, 1, 2, 2}, {0.7, 4, 1, 1, 2}} // #1, #2, #3
	riftLastHitBonus = riftBonus{1.0, 6, 1, 2, 2}
)

// riftRewardFor (v5_580): the reward of one player of a Rift run. tier = the damage-share tier (0..3, as in the World Boss), rank = 1..3 for the top 3 damage dealers
// of a KILLED boss (0 = not in the top 3), lastHit = made the killing blow. Rift rewards are bigger than the World Boss table (wbRewardFor, which stays unchanged):
// individual = coins / ore x riftIndMul, potions / scrolls / eggs x riftItemMul, a gear piece from tier 2 (Rare) and tier 3 (Epic); plus the top-3 and last-hit bonuses
// above. Everything is ONE reward message ({"t":"wbrw"}) so the result window shows it all. A boss that was not killed pays only the (bigger) coins and ore.
func riftRewardFor(wi, tier, rank int, lastHit, killed bool) *wbRew {
	rw := wbRewardFor(wi, tier, false, false, killed)
	rw.G = -1
	rw.C = int64(math.Round(float64(rw.C) * riftIndMul))
	rw.O = int64(math.Round(float64(rw.O) * riftIndMul))
	if !killed {
		return rw
	}
	rw.P *= riftItemMul
	rw.TP *= riftItemMul
	rw.E *= riftItemMul
	c0, o0 := float64(rw.C), float64(rw.O) // the extras are a fraction of the individual part, not of each other
	var gear []int
	switch {
	case tier >= 3:
		gear = append(gear, 2)
	case tier >= 2:
		gear = append(gear, 1)
	}
	add := func(b riftBonus) {
		rw.C += int64(math.Round(c0 * b.coin))
		rw.O += int64(math.Round(o0 * b.coin))
		rw.P += b.pots
		rw.TP += b.scrolls
		rw.E += b.eggs
		gear = append(gear, b.gear)
	}
	if rank >= 1 && rank <= 3 {
		add(riftTopBonus[rank-1])
	}
	if lastHit {
		add(riftLastHitBonus)
	}
	rw.GL = gear
	return rw
}

// v5_581 FIRST CLEAR: the first time an account kills the boss of a rift it gets this ONCE for that rift, on top of everything else (it is added into the same reward message).
// Coins / ore = coin x the tier-3 individual reward of that rift's world; gear = rarity floors of the extra pieces. Paid to every player who was inside when the boss died and
// dealt damage, whatever their damage share. Kept per account in rift.json (riftTicket.Clr). Tune here.
var riftFirstClear = riftBonus{coin: 2.0, pots: 10, scrolls: 2, eggs: 3, gear: 2}

func (t *riftTicket) cleared(lvl int) bool {
	for _, v := range t.Clr {
		if v == lvl {
			return true
		}
	}
	return false
}

// riftFirstClearAdd adds the first-clear reward to rw.
func riftFirstClearAdd(rw *wbRew, wi int) {
	ref := wbRewardFor(wi, 3, false, false, true)
	b := riftFirstClear
	rw.C += int64(math.Round(float64(ref.C) * riftIndMul * b.coin))
	rw.O += int64(math.Round(float64(ref.O) * riftIndMul * b.coin))
	rw.P += b.pots
	rw.TP += b.scrolls
	rw.E += b.eggs
	rw.GL = append(rw.GL, b.gear)
}

type riftDef struct {
	name, desc string
	wi         int // base world: terrain and level range
	lvl        int // boss level (kept inside the world's level range by newMon)
	bi         int // boss type 0-3 of that world
	ps         int // required PS of every member
}

// riftNames: 65 names, one per rift, from the lowest boss level up (Lv 20, 40 ... 900, 1020 ... 1400).
var riftNames = []string{
	"Ember Hollow", "Mossback Burrow", "Whispering Culvert", "Tallow Mine", "Hollowbell Crypt", "Lanternfall Cellars", "Saltglass Caverns", "Thornwick Warren", "Ironroot Gallery", "Pale Orchard",
	"Dustmoth Archive", "Cinderwake Forge", "Sunken Bellfry", "Verdigris Vault", "Gloamreach", "Brinewatch Keep", "Splitstone Quarry", "Harrowfen", "Emberthrone Pit", "Wraithloom Hall",
	"Frostmaw Den", "Rustcrown Citadel", "Stormglass Spire", "Duskwither Grove", "Lantern Deep", "Blackreed Mire", "Skullbrook Ruins", "Moonrot Cistern", "Ashveil Barrow", "Gravelight Chapel",
	"Thunderkiln", "Hushmarrow Tunnels", "Crowfeather Gallows", "Quillback Labyrinth", "Sablefang Pass", "Opalscale Reef", "Cragmaw Keep", "Mirrorpool Sanctum", "Bonechime Hollow", "Wyrmspine Ridge",
	"Stillwater Crypt", "Voidlantern Hall", "Cometfall Crater", "Tidebreak Abyss", "Starved Chorus", "Nightbloom Atrium", "Hourglass Breach", "Silentbell Cathedral", "Ruinlight Orrery", "Gale Marrow",
	"Thornhalo Maze", "Obsidian Choir", "Driftglass Vault", "Pyrelit Antechamber", "Eclipse Cradle", "Echoing Kiln", "Veilrend Gate", "Ninefold Scar", "Lastlight Bastion", "Throne of Cinders",
	"Wrathglass Dome", "Shattered Meridian", "Godfall Trench", "Sundering Wake", "The Unwritten Door",
}

var riftDescs = []string{
	"Something old stirs below. Bring a full party of five and strike before it wakes.",
	"The walls hum with a heartbeat that is not yours. Its keeper does not like visitors.",
	"A guardian circles the centre of the rift and has never once been surprised.",
	"Light does not stay long here. Hold together and focus the keeper down.",
	"Every door in this rift leads back to the same room, and the same boss.",
	"The ground is warm and the air tastes of metal. The keeper waits at the far end.",
	"Travellers who came in alone are still counted among the missing.",
	"A rift boss, a ticking clock and a floor that does not forgive mistakes.",
}

const (
	riftLvlStep = 20     // one rift for every 20 boss levels
	riftPSMul   = 1.3    // required PS = the gearless PS of a player of the boss level x this (so a little gear is needed)
	riftMaxLobby = 5
)

// riftGearlessPS is the PS (see psVal in 07_hud.js: ATK*6 + DEF*4 + max HP*0.25) of a gearless player of level lvl, without class and pet bonuses.
func riftGearlessPS(lvl int) float64 {
	ri := float64((lvl - 1) / 10)
	l := float64(lvl)
	atk := math.Round((10 + l*3.5) * (1 + ri*0.12))
	def := math.Round(l * 3 * (1 + ri*0.04))
	hp := math.Round((100 + l*32) * (1 + ri*0.1))
	return atk*6 + def*4 + hp*0.25
}

// riftPSFor: the PS a member needs for a rift whose boss has level lvl, rounded to 100 (to 1,000 from 100,000 up).
func riftPSFor(lvl int) int {
	v := riftGearlessPS(lvl) * riftPSMul
	if v >= 100000 {
		return int(math.Round(v/1000)) * 1000
	}
	return int(math.Round(v/100)) * 100
}

// riftWorldFor: the monster world whose level range holds lvl, -1 when none does (901-1000 is the Arena band).
func riftWorldFor(lvl int) int {
	for i := 1; i < len(worldDefs); i++ {
		if lvl >= worldDefs[i].lo && lvl <= worldDefs[i].hi {
			return i
		}
	}
	return -1
}

func buildRiftDefs() []riftDef {
	var out []riftDef
	for lvl := riftLvlStep; lvl <= worldDefs[len(worldDefs)-1].hi; lvl += riftLvlStep {
		wi := riftWorldFor(lvl)
		if wi < 0 {
			continue
		}
		k := len(out)
		name := "Rift Lv " + itoa(lvl)
		if k < len(riftNames) {
			name = riftNames[k]
		}
		out = append(out, riftDef{name, riftDescs[k%len(riftDescs)], wi, lvl, k % 4, riftPSFor(lvl)})
	}
	return out
}

var riftDefs = buildRiftDefs()

type riftDmg struct {
	name, email string
	d           float64
}

type riftRun struct {
	def     *riftDef
	start   time.Time
	end     time.Time
	closeAt time.Time
	done    bool
	ok      bool
	back    map[int]int // player id -> world to return to
	dmg     map[int]*riftDmg
	total   float64
	lastID  int // id of the player who made the last hit
	party   *Party // v5_580 the raid party made at Start (nil for a solo run): leaving the raid / the end of the raid takes you out of it
	tp      int
	// v5_575 strip map
	cleared [riftGroups]bool // monster groups wiped out
	stage   int              // how many
	minOn   bool             // the boss is fighting: minions come
	minAt   time.Time        // next minion wave
}

/* ---------------------------------------------------------------- tickets (rift.json) */

type riftTicket struct {
	N   int   `json:"n"`
	Day int64 `json:"d"` // UTC day number of the last refill
	Clr []int `json:"c,omitempty"` // v5_581 boss levels of the rifts this account has cleared (the FIRST CLEAR reward was paid for them)
}

var (
	riftFile = "data/rift.json"
	riftTix  = map[string]*riftTicket{}
)

func riftInitPath(dir string) { riftFile = filepath.Join(dir, "rift.json") }

func loadRift() {
	b, err := os.ReadFile(riftFile)
	if err != nil {
		return
	}
	m := map[string]*riftTicket{}
	if json.Unmarshal(b, &m) == nil {
		riftTix = m
	}
}

func riftSave() {
	b, err := json.Marshal(riftTix)
	if err != nil {
		return
	}
	tmp := riftFile + ".tmp"
	if os.WriteFile(tmp, b, 0644) == nil {
		os.Rename(tmp, riftFile)
	}
}

func riftKey(p *Player) string {
	if e := strings.ToLower(strings.TrimSpace(p.email)); e != "" {
		return e
	}
	return "id:" + itoa(p.id)
}

// riftGet returns the ticket record of p, refilled to riftTicketMax when a new UTC day began.
func riftGet(p *Player) *riftTicket {
	k := riftKey(p)
	today := time.Now().Unix() / 86400
	t := riftTix[k]
	if t == nil {
		t = &riftTicket{N: riftTicketMax, Day: today}
		riftTix[k] = t
	}
	if t.Day < today {
		if t.N < riftTicketMax {
			t.N = riftTicketMax
		}
		t.Day = today
	}
	return t
}

/* ---------------------------------------------------------------- messages */

func (h *Hub) onRift(p *Player, in *inMsg) {
	switch in.M {
	case "exit": // the OK button of the result window; v5_579 also Leave Raid during the run
		h.riftExit(p)
	case "list":
		h.riftSendList(p)
		h.riftLobbyState(p, "") // so a reopened window shows your lobby again
	default:
		h.riftLobbyMsg(p, in)
	}
}

func (h *Hub) riftSendList(p *Player) {
	open := h.riftOpenCounts(p)
	var rs [][]interface{}
	for i, d := range riftDefs {
		rs = append(rs, []interface{}{i, d.name, d.desc, d.wi, d.lvl, d.ps, open[i], b2i(!riftGet(p).cleared(d.lvl))}) // v5_581 [7] = 1: the first-clear reward is still open
	}
	inRun := 0
	if p.realm != nil && p.realm.rift != nil {
		inRun = 1
	}
	p.send(jsonBytes(map[string]interface{}{"t": "rfl", "r": rs, "tk": riftGet(p).N, "mx": riftTicketMax, "in": inRun}))
}

func (h *Hub) riftNote(r *Realm, msg, col string) {
	r.sendAll(jsonBytes(map[string]interface{}{"t": "wbn", "m": msg, "c": col, "b": 1}), nil)
}

/* ---------------------------------------------------------------- start */

// riftCheckTeam tells why the run cannot start with this team ("" = fine).
func riftCheckTeam(d *riftDef, psNeed int, team []*Player) string {
	for _, q := range team {
		switch {
		case !q.joined || q.gone || q.realm == nil:
			return q.name + " is not ready."
		case q.realm.rift != nil:
			return q.name + " is already inside a Rift run."
		case q.fl&1 != 0:
			return q.name + " is dead."
		case q.ps < psNeed:
			return q.name + " needs " + itoa(psNeed) + " PS for " + d.name + " (PS " + itoa(q.ps) + ")."
		case riftGet(q).N < 1:
			return q.name + " has no Raid Ticket left today."
		}
	}
	return ""
}

// riftLaunch starts the run for team (the members of a lobby, already checked by riftCheckTeam). party = the raid party of the team (riftAutoParty), may be nil.
func (h *Hub) riftLaunch(d *riftDef, team []*Player, party *Party) {
	h.nextRift++
	key := riftKeyBase + h.nextRift
	run := &riftRun{def: d, start: time.Now(), end: time.Now().Add(riftDur * time.Second), back: map[int]int{}, dmg: map[int]*riftDmg{}, party: party}
	r := &Realm{wi: d.wi, key: key, rift: run, players: map[int]*Player{}, oreCd: make([]float64, nOre), bossT: 1e18}
	r.mons = riftStripMons(d, len(team)) // v5_575 the strip map: boss (index 0), 5 groups, minion slots
	boss := r.mons[0]
	h.realms[key] = r
	for _, q := range team {
		riftGet(q).N--
		run.back[q.id] = q.realm.wi
		h.leaveRealm(q)
		h.placeIn(q, r)
	}
	riftSave()
	for _, q := range team {
		q.sysMsg("Rift run: " + d.name + " (boss Lv " + itoa(boss.lvl) + "). Fight through the 5 monster groups and defeat the boss within " + itoa(riftDur/60) + " minutes. 1 Raid Ticket spent.")
		h.riftSendList(q)
	}
	h.riftNote(r, "RIFT: "+d.name+"! Clear the 5 groups, then defeat the boss within "+itoa(riftDur/60)+" minutes.", "#c58bff")
	h.riftDamageMsgs(r, boss)
	h.broadcastOnline()
}

/* ---------------------------------------------------------------- during the run */

func (h *Hub) riftAddDmg(r *Realm, p *Player, d float64) {
	run := r.rift
	if run == nil || run.done {
		return
	}
	e := run.dmg[p.id]
	if e == nil {
		e = &riftDmg{name: p.name, email: p.email}
		run.dmg[p.id] = e
	}
	e.d += d
	run.total += d
	run.lastID = p.id
}

func (h *Hub) riftKilled(r *Realm, m *Mon) {
	if r.rift != nil && !r.rift.done {
		h.riftFinish(r, true)
	}
}

type riftRank struct {
	id int
	e  *riftDmg
}

func (run *riftRun) ranked() []riftRank {
	rk := make([]riftRank, 0, len(run.dmg))
	for id, e := range run.dmg {
		rk = append(rk, riftRank{id, e})
	}
	sort.Slice(rk, func(a, b int) bool {
		if rk[a].e.d != rk[b].e.d {
			return rk[a].e.d > rk[b].e.d
		}
		return rk[a].id < rk[b].id
	})
	return rk
}

func (h *Hub) riftDamageMsgs(r *Realm, m *Mon) {
	run := r.rift
	rk := run.ranked()
	var tp [][]interface{}
	rank := map[int]int{}
	for i, x := range rk {
		rank[x.id] = i + 1
		if i < 3 {
			tp = append(tp, []interface{}{x.e.name, math.Round(x.e.d)})
		}
	}
	for _, p := range r.players {
		my := 0.0
		if e := run.dmg[p.id]; e != nil {
			my = e.d
		}
		p.send(jsonBytes(map[string]interface{}{"t": "rfd", "n": run.def.name, "hp": math.Round(m.hp), "mx": math.Round(m.maxhp), "e": run.end.Unix(), "tp": tp, "you": []interface{}{math.Round(my), rank[p.id]}, "gs": run.stage, "gg": riftFirstOpen(run), "gt": riftGroups, "mn": b2i(run.minOn)}))
	}
}

// riftFinish ends the run: killed = the boss died. Rewards go to everybody still inside, then the realm closes after a short while.
func (h *Hub) riftFinish(r *Realm, killed bool) {
	run := r.rift
	if run == nil || run.done {
		return
	}
	run.done, run.ok = true, killed
	h.riftClearField(r) // v5_575 the groups / minions that are left vanish
	if killed {
		run.closeAt = time.Now().Add(riftLinger * time.Second)
	} else {
		run.closeAt = time.Now().Add(riftLingerFail * time.Second)
	}
	rk := run.ranked()
	crew := float64(len(run.back))
	if crew < 1 {
		crew = 1
	}
	names := ""
	got := map[int]bool{}
	saveTix := false // v5_581 a first clear was recorded: rift.json is saved once after the loop
	nth := 0 // v5_580 place among the players who are still inside (a player who left does not take a top-3 place)
	for i, x := range rk {
		if i < 3 {
			if i > 0 {
				names += ", "
			}
			names += x.e.name
		}
		q := r.players[x.id]
		if q == nil || !q.joined || q.gone || run.total <= 0 {
			continue
		}
		share := x.e.d / run.total
		nth++
		rank := 0 // v5_580 1..3 = one of the top 3 damage dealers (still inside) of a killed boss
		if killed && nth <= 3 {
			rank = nth
		}
		lastHit := killed && x.id == run.lastID
		tk := riftGet(q)
		first := killed && x.e.d > 0 && !tk.cleared(run.def.lvl) // v5_581 first clear of this rift on this account
		if share < riftMinShare && rank == 0 && !lastHit && !first { // the top 3, the last hit and a first clear are paid whatever the share
			continue
		}
		rel := share * crew // 1.0 = an equal share of the damage
		tier := 0
		switch {
		case rel >= 1.5:
			tier = 3
		case rel >= 1.1:
			tier = 2
		case rel >= 0.6:
			tier = 1
		}
		rw := riftRewardFor(run.def.wi, tier, rank, lastHit, killed)
		if first {
			riftFirstClearAdd(rw, run.def.wi)
			tk.Clr = append(tk.Clr, run.def.lvl)
			saveTix = true
		}
		if killed {
			rw.N = "Rift cleared: " + run.def.name
			if first {
				rw.N += " (FIRST CLEAR bonus)"
			}
			if rank > 0 {
				rw.N += " (Top " + itoa(rank) + " damage bonus)"
			}
			if lastHit {
				rw.N += " (Last hit bonus)"
			}
		} else {
			rw.N = "Rift: time ran out, thanks for fighting"
		}
		q.send(wbRewMsg(rw))
		got[x.id] = true
	}
	if saveTix {
		riftSave()
	}
	// the result window (client: rfResult): clear time, whether you got a reward, everybody's damage
	var party [][]interface{}
	for i, x := range rk {
		sh := 0.0
		if run.total > 0 {
			sh = math.Round(x.e.d/run.total*1000) / 10
		}
		party = append(party, []interface{}{x.e.name, math.Round(x.e.d), sh, i + 1})
	}
	left := riftLinger
	if !killed {
		left = riftLingerFail
	}
	ct := int(time.Since(run.start).Seconds())
	if ct > riftDur {
		ct = riftDur
	}
	for _, q := range r.players {
		rw := 0
		if got[q.id] {
			rw = 1
		}
		ok := 0
		if killed {
			ok = 1
		}
		q.send(jsonBytes(map[string]interface{}{"t": "rfr", "ok": ok, "n": run.def.name, "lv": run.def.lvl, "ct": ct, "left": left, "rw": rw, "pt": party}))
	}
	if killed {
		h.riftNote(r, "RIFT CLEARED! "+run.def.name+" is done. Top damage: "+names+". You will be taken back in "+itoa(riftLinger)+" seconds.", "#ffd24a")
	} else {
		h.riftNote(r, "The Rift is lost: time ran out. Taking you back in a moment.", "#ff9a6a")
	}
	ok := 0
	if killed {
		ok = 1
	}
	r.sendAll(jsonBytes(map[string]interface{}{"t": "rfe", "ok": ok, "x": 0}), nil)
}

// riftExit: the OK button of the result window (the run is over: you leave with your reward), and since v5_579 also LEAVE RAID while the run is still going:
// you are taken back to the world you came from at once. The Raid Ticket is not refunded and a player who is not inside when the boss dies gets no reward
// (rewards go to everybody still inside, see riftFinish). The others are told; the run goes on for them (the party is not touched: /leave does that).
func (h *Hub) riftExit(p *Player) {
	r := p.realm
	if r == nil || r.rift == nil {
		return
	}
	run := r.rift
	back, ok := run.back[p.id]
	if !ok || back < 0 || back >= len(worldDefs) {
		back = run.def.wi
	}
	early := !run.done
	h.leaveRealm(p)
	h.enterRealm(p, back)
	p.send(jsonBytes(map[string]interface{}{"t": "rfe", "ok": 0, "x": 1}))
	if early {
		p.sysMsg("You left the raid. Its Raid Ticket is not refunded and you get no reward.")
		h.riftNote(r, p.name+" left the raid.", "#ff9a6a") // p is not in r.players any more: only the others see it
	}
	h.broadcastOnline()
}

// riftPartyLockMsg: what a player is told when they try to leave the raid party from inside the raid.
const riftPartyLockMsg = "You cannot leave the raid party while you are inside the Rift raid. Leave the raid first (Leave raid in the Rift panel); you are taken out of the party then."

// riftPartyLocked (v5_580): true while p is inside a Rift run and still sits in the raid party that run made. Such a player cannot leave the party (or be kicked out of it)
// unless they leave the raid. A player who stays in some OTHER party (riftAutoParty never pulls anybody out of one) is not locked.
func (h *Hub) riftPartyLocked(p *Player) bool {
	r := p.realm
	return p.party != nil && r != nil && r.rift != nil && r.rift.party != nil && r.rift.party == p.party
}

// riftPartyOut (v5_580): p is leaving the realm r. When r is a Rift run, p is taken out of the raid party at once: Leave raid, the OK button, the end of the run
// (riftClose), the world map and a lost connection all pass through leaveRealm. Nothing happens for a player who is in another party or in none.
func (h *Hub) riftPartyOut(p *Player, r *Realm) {
	if r == nil || r.rift == nil || r.rift.party == nil || p.party != r.rift.party {
		return
	}
	if r.rift.done { // the raid is over: one message for p, the others are not spammed once per leaver
		h.partyRemove(p, "The raid is over: you were taken out of the raid party.", "")
		return
	}
	h.partyRemove(p, "You left the raid, so you were taken out of the raid party.", p.name+" left the raid and the raid party.")
}

// riftClose takes everybody back to the world they came from; the realm disappears with its last player.
func (h *Hub) riftClose(r *Realm) {
	run := r.rift
	var ps []*Player
	for _, q := range r.players {
		ps = append(ps, q)
	}
	for _, q := range ps {
		back, ok := run.back[q.id]
		if !ok || back < 0 || back >= len(worldDefs) {
			back = run.def.wi
		}
		h.leaveRealm(q)
		h.enterRealm(q, back)
		q.send(jsonBytes(map[string]interface{}{"t": "rfe", "ok": 0, "x": 1}))
	}
	delete(h.realms, r.key) // also when it was already empty
	h.broadcastOnline()
}

// riftTick, once a second: timeout, finished runs closing, the HUD numbers every 2 s.
func (h *Hub) riftTick() {
	now := time.Now()
	for _, r := range h.realms {
		run := r.rift
		if run == nil {
			continue
		}
		var boss *Mon
		if len(r.mons) > 0 {
			boss = r.mons[0]
		}
		switch {
		case run.done:
			if now.After(run.closeAt) {
				h.riftClose(r)
			}
		case boss == nil || boss.dead:
			h.riftFinish(r, true)
		case now.After(run.end):
			r.despawn(boss)
			h.riftFinish(r, false)
		default:
			h.riftStripTick(r, boss) // v5_575 minions round the fighting boss
			if run.tp++; run.tp%2 == 0 {
				h.riftDamageMsgs(r, boss)
			}
		}
	}
}

func b2i(b bool) int {
	if b {
		return 1
	}
	return 0
}

// riftTicketCommand (v5_576, admin chat, for testing): /rifttickets [name|all] [n]
//   no argument = refill YOUR Raid Tickets to the daily maximum; "name" = that online player; "all" = everybody online; n = set that many instead (0..99).
//   A number alone ("/rifttickets 10") sets your own.
func (h *Hub) riftTicketCommand(p *Player, f []string) {
	who, n := "", riftTicketMax
	for _, a := range f[1:] {
		if v, err := strconv.Atoi(a); err == nil {
			n = clampI(v, 0, 99)
		} else {
			who = a
		}
	}
	var targets []*Player
	switch strings.ToLower(who) {
	case "":
		targets = []*Player{p}
	case "all":
		for _, q := range h.players {
			if q.joined {
				targets = append(targets, q)
			}
		}
	default:
		q := h.playerByName(who)
		if q == nil || !q.joined {
			p.sysMsg("No online player called " + who + ".")
			return
		}
		targets = []*Player{q}
	}
	for _, q := range targets {
		riftGet(q).N = n
		h.riftSendList(q)
		if q != p {
			q.sysMsg("An admin set your Raid Tickets to " + itoa(n) + ".")
		}
	}
	riftSave()
	p.sysMsg("Raid Tickets set to " + itoa(n) + " for " + itoa(len(targets)) + " player(s).")
}
