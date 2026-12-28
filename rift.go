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
// v5_586 DUNGEON RAIDS: the same machinery with its own list of 26 dungeons (one for every 50 boss levels: Lv 50 ... 900, 1050 ... 1400), up to 15 players, 7 groups of 42 monsters,
//   a MEDIUM BOSS in the middle group (the 4th: it must fall before that group counts as cleared), a bigger final boss (HP x20 + 45% per extra player, bigger body, +25% ATK),
//   45 minutes and much bigger rewards (dgIndMul ... dgTopBonus: top 5 damage, last hit, medium-boss bonus, first clear). A Dungeon is a riftDef with dg = true, listed AFTER the 65 rifts
//   in riftDefs, so lobbies / invites / tickets all work unchanged (the Raid Ticket is shared with the Rifts). Tune everything in the dg* constants below and in dgGeo (riftstrip.go).
//
// Client -> server: {"t":"rift","m":"list"}                                   the rifts + your tickets
//                   {"t":"rift","m":"lobbies","i":riftIndex}                  the open lobbies of one rift
//                   lobby messages: see the top of riftlobby.go
// Server -> client: {"t":"rfl","r":[[i,name,desc,world,bossLv,needPS,openLobbies]..],"tk":tickets,"mx":max,"in":0|1}   list + your tickets
//                   v5_586 the rows of "rfl" also hold [8] = 1 for a Dungeon and [9] = max players, v5_587 [10] = the first-clear reward {c,o,p,tp,e,gl}; "rfd" also has "dg" (1 = Dungeon), "mb" (medium boss: 0 none, 1 alive, 2 down), "mg" (its group index)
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
	riftTicketMax  = 3 // v5_588 Rift Tickets per UTC day
	dungeonTicketMax = 1 // v5_588 Dungeon Tickets per UTC day (a Dungeon has its OWN ticket, it no longer uses the Rift ticket)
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

// v5_586 DUNGEON RAID numbers. Everything is tuned here (and dgGeo in riftstrip.go).
const (
	dgMaxLobby       = 15
	dgLvlStep        = 50      // one dungeon for every 50 boss levels
	dgPSMul          = 1.5 * psStatBoost     // required PS = the gearless PS of the boss level x this (a Rift: riftPSMul 1.3)
	dgDur            = 45 * 60 // seconds to clear 7 groups, the medium boss and the final boss
	dgGroups         = 7
	dgGroupSize      = 42 // monsters per group (a Rift: 24) = 294 monsters on the way
	dgMinionSlot     = 60
	dgHpBase         = 20.0 // final boss HP = a normal boss x this x (1 + dgHpPerHead per extra player): 15 players = x146 (a Rift boss with 5 players: x41)
	dgHpPerHead      = 0.45
	dgMidHpBase      = 6.0 // medium boss HP = a normal boss x this x (1 + dgHpPerHead per extra player): 15 players = x44
	dgMidFrac        = 0.72
	dgBossR          = 46.0 // body radius of the final boss (a normal boss: 30)
	dgMidR           = 36.0 // ... of the medium boss
	dgBossAtk        = 1.25 // final boss ATK x this
	dgMonDefPerHead  = 0.08 // monster DEF x (1 + this per extra player): 15 players = x2.1
	dgBossDefPerHead = 0.10 // boss / medium boss DEF x (1 + this per extra player): 15 players = x2.4
	dgIndMul         = 5.0  // INDIVIDUAL reward: coins and ore = the World Boss table x this (a Rift: 3)
	dgItemMul        = 3    // ... potions, Home Scrolls and Pet Eggs x this (a Rift: 2)
)

// v5_586 Dungeon bonuses (see riftBonus below): TOP 5 by damage, LAST HIT, the MEDIUM BOSS bonus (paid to everybody who hit the medium boss and fought the final boss; coins / ore also when
// time runs out, the items only when the final boss died) and the FIRST CLEAR of a dungeon.
var (
	dgTopBonus     = [5]riftBonus{{3.0, 16, 3, 4, 3}, {2.0, 10, 2, 3, 3}, {1.4, 8, 2, 2, 2}, {1.0, 6, 1, 2, 2}, {0.7, 4, 1, 1, 2}}
	dgLastHitBonus = riftBonus{1.5, 10, 2, 3, 3}
	dgMidBonus     = riftBonus{0.6, 4, 1, 1, 1}
	dgFirstClear   = riftBonus{coin: 5.0, pots: 25, scrolls: 5, eggs: 6, gear: 3}
	dgWeekly       = riftBonus{coin: 1.5, pots: 8, scrolls: 2, eggs: 2, gear: 2} // v5_591 WEEKLY DUNGEON BONUS: the first Dungeon clear of every UTC week (Monday 00:00) pays this on top (coins / ore = coin x the tier-3 reward of that world x dgIndMul), plus the tickets below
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
	return riftRewardForD(false, wi, tier, rank, lastHit, killed, false)
}

// riftRewardForD (v5_586): riftRewardFor for a Rift (dg false) or a Dungeon Raid (dg true: bigger multipliers, top 5, bigger last hit). mid = the player hit the medium boss (Dungeon only).
func riftRewardForD(dg bool, wi, tier, rank int, lastHit, killed, mid bool) *wbRew {
	indMul, itemMul, tops, lastB := riftIndMul, riftItemMul, riftTopBonus[:], riftLastHitBonus
	if dg {
		indMul, itemMul, tops, lastB = dgIndMul, dgItemMul, dgTopBonus[:], dgLastHitBonus
	}
	rw := wbRewardFor(wi, tier, false, false, killed)
	rw.G = -1
	rw.C = int64(math.Round(float64(rw.C) * indMul))
	rw.O = int64(math.Round(float64(rw.O) * indMul))
	c0, o0 := float64(rw.C), float64(rw.O) // the extras are a fraction of the individual part, not of each other
	if dg && mid { // the medium boss pays coins and ore whatever happens to the final boss
		rw.C += int64(math.Round(c0 * dgMidBonus.coin))
		rw.O += int64(math.Round(o0 * dgMidBonus.coin))
	}
	if !killed {
		return rw
	}
	rw.P *= itemMul
	rw.TP *= itemMul
	rw.E *= itemMul
	var gear []int
	switch {
	case tier >= 3:
		gear = append(gear, 2)
	case tier >= 2:
		gear = append(gear, 1)
	}
	add := func(b riftBonus, coins bool) {
		if coins {
			rw.C += int64(math.Round(c0 * b.coin))
			rw.O += int64(math.Round(o0 * b.coin))
		}
		rw.P += b.pots
		rw.TP += b.scrolls
		rw.E += b.eggs
		gear = append(gear, b.gear)
	}
	if rank >= 1 && rank <= len(tops) {
		add(tops[rank-1], true)
	}
	if lastHit {
		add(lastB, true)
	}
	if dg && mid {
		add(dgMidBonus, false) // its coins were added above
	}
	rw.GL = gear
	return rw
}

// v5_581 FIRST CLEAR: the first time an account kills the boss of a rift it gets this ONCE for that rift, on top of everything else (it is added into the same reward message).
// Coins / ore = coin x the tier-3 individual reward of that rift's world; gear = rarity floors of the extra pieces. Paid to every player who was inside when the boss died and
// dealt damage, whatever their damage share. Kept per account in rift.json (riftTicket.Clr). Tune here.
var riftFirstClear = riftBonus{coin: 2.0, pots: 10, scrolls: 2, eggs: 3, gear: 2}

const (
	dgWeeklyRT = 2 // v5_591 Rift Tickets of the weekly Dungeon bonus
	dgWeeklyDT = 1 // v5_591 Dungeon Tickets of the weekly Dungeon bonus
)

// weeklyOpen: the weekly Dungeon bonus of this account is still to be earned this week.
func (t *riftTicket) weeklyOpen() bool { return t.Wk < tixStamp("week", time.Now()) }

// dgWeeklyAdd adds the weekly Dungeon bonus to rw (the tickets are paid by the caller, riftFinish, with tixAdd).
func dgWeeklyAdd(rw *wbRew, wi int) {
	ref := wbRewardFor(wi, 3, false, false, true)
	b := dgWeekly
	rw.C += int64(math.Round(float64(ref.C) * dgIndMul * b.coin))
	rw.O += int64(math.Round(float64(ref.O) * dgIndMul * b.coin))
	rw.P += b.pots
	rw.TP += b.scrolls
	rw.E += b.eggs
	rw.GL = append(rw.GL, b.gear)
	rw.RT += dgWeeklyRT
	rw.DT += dgWeeklyDT
}

func (t *riftTicket) cleared(lvl int) bool {
	for _, v := range t.Clr {
		if v == lvl {
			return true
		}
	}
	return false
}

// riftFirstClearAdd adds the first-clear reward to rw.
func riftFirstClearAdd(rw *wbRew, wi int) { riftFirstClearAddD(false, rw, wi) }

// riftFirstClearAddD (v5_586): the first-clear reward of a Rift or of a Dungeon (dgFirstClear, dgIndMul).
func riftFirstClearAddD(dg bool, rw *wbRew, wi int) {
	ref := wbRewardFor(wi, 3, false, false, true)
	b, mul := riftFirstClear, riftIndMul
	if dg {
		b, mul = dgFirstClear, dgIndMul
	}
	rw.C += int64(math.Round(float64(ref.C) * mul * b.coin))
	rw.O += int64(math.Round(float64(ref.O) * mul * b.coin))
	rw.P += b.pots
	rw.TP += b.scrolls
	rw.E += b.eggs
	rw.GL = append(rw.GL, b.gear)
}

// riftRewRow (v5_587): one paid reward as a compact row for the result window: [coins, ore, potions, scrolls, eggs, [gear rarity floors]].
func riftRewRow(w *wbRew) []interface{} {
	gl := w.GL
	if gl == nil {
		gl = []int{}
	}
	return []interface{}{w.C, w.O, w.P, w.TP, w.E, gl}
}

// riftRewardView (v5_587): every other reward of a Rift / Dungeon for the Raid window, as compact rows [coins, ore, potions, scrolls, eggs, [gear rarity floors]]:
//   [damage reward, [top damage #1.. rows], last hit, medium boss (a Dungeon only, else null)].
// The damage reward is the best damage-share tier (3); the bonuses are the extras of that player (a fraction of his own coins / ore, so "up to").
func riftRewardView(d riftDef) []interface{} {
	ind := riftRewardForD(d.dg, d.wi, 3, 0, false, true, false)
	c0, o0 := float64(ind.C), float64(ind.O)
	row := func(c, o int64, p, tp, e int, gl []int) []interface{} {
		if gl == nil {
			gl = []int{}
		}
		return []interface{}{c, o, p, tp, e, gl}
	}
	bon := func(b riftBonus) []interface{} {
		return row(int64(math.Round(c0*b.coin)), int64(math.Round(o0*b.coin)), b.pots, b.scrolls, b.eggs, []int{b.gear})
	}
	tops, lastB := riftTopBonus[:], riftLastHitBonus
	if d.dg {
		tops, lastB = dgTopBonus[:], dgLastHitBonus
	}
	var ts []interface{}
	for _, b := range tops {
		ts = append(ts, bon(b))
	}
	var mid interface{}
	if d.dg {
		mid = bon(dgMidBonus)
	}
	return []interface{}{row(ind.C, ind.O, ind.P, ind.TP, ind.E, ind.GL), ts, bon(lastB), mid}
}

// riftFirstClearView (v5_587): the exact first-clear reward of a Rift or Dungeon (coins, ore, potions, scrolls, eggs, gear rarity floors), for the list window and the lobby.
// Same numbers riftFirstClearAddD pays, so what the window shows is what the result window gives.
func riftFirstClearView(d riftDef) *wbRew {
	rw := &wbRew{G: -1}
	riftFirstClearAddD(d.dg, rw, d.wi)
	return rw
}

type riftDef struct {
	tower      bool // an Endless Tower entry (tower.go)
	name, desc string
	wi         int // base world: terrain and level range
	lvl        int // boss level (kept inside the world's level range by newMon)
	bi         int // boss type 0-3 of that world
	ps         int // required PS of every member
	dg         bool // v5_586 a Dungeon Raid (15 players, 7 groups + a medium boss) instead of a Rift
}

func (d *riftDef) maxN() int {
	if d.dg {
		return dgMaxLobby
	}
	return riftMaxLobby
}

func (d *riftDef) dur() int {
	if d.tower {
		return towerDur
	}
	if d.dg {
		return dgDur
	}
	return riftDur
}

func (d *riftDef) geo() *stripGeo {
	if d.dg {
		return dgGeo
	}
	return riftGeo
}

// clrKey: the number kept in riftTicket.Clr for a first clear. A Dungeon uses the NEGATIVE boss level, because a Rift and a Dungeon can have the same level (Lv 100, 200 ...).
func (d *riftDef) clrKey() int {
	if d.tower {
		return d.lvl + 1000000 // its own first clear, not the Rift's
	}
	if d.dg {
		return -d.lvl
	}
	return d.lvl
}

func (d *riftDef) kind() string {
	if d.dg {
		return "Dungeon"
	}
	return "Rift"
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
	riftPSMul   = 1.3 * psStatBoost    // required PS = the gearless PS of a player of the boss level x this (so a little gear is needed)
	riftMaxLobby = 5
)

// psStatBoost: extra factor on every raid requirement. It was 1.3 for the old added-up PS (v5_718); 1.0 with the v5_775 formula. Tune here.
const psStatBoost = 1.0

// riftGearlessPS is the PS of a gearless player of level lvl, without class and pet bonuses. KEEP EQUAL TO psCalc in web-src/client/07_hud.js
// (v5_775: 1.5 x sqrt(DPS x effective HP) x a level factor).
func riftGearlessPS(lvl int) float64 {
	ri := float64((lvl - 1) / 10)
	l := float64(lvl)
	atk := math.Round((10 + l*3.5) * (1 + ri*0.12))
	def := math.Round(l * 3 * (1 + ri*0.04))
	hp := math.Round((100 + l*32) * (1 + ri*0.1))
	crit := math.Min(.75, .15+l*.0001)
	dps := atk * (1 + crit*(1.8+l*.05/100-1)) * (1 + l*.03/100) / .55
	const rc, rm, cm = .5, 2.5, 1.8
	cev, cdr, pdr := math.Min(75, l*.03)/100, math.Min(90, l*.03)/100, math.Min(75, l*.03)/100
	eva := math.Min(50, 5+l*.02) / 100
	hit := cev*rm/cm + (1-cev)*rm*(1-(1-1/cm)*cdr)
	red := math.Min(pDefCap, def/(def+pDefK+l*pDefKLv))
	taken := (1 - red) * (1 - eva) * (1 - pdr) * (1 - rc + rc*hit) / (1 - rc + rc*rm)
	return 1.5 * math.Sqrt(dps*hp/taken) * math.Exp(.0018*(l-1000))
}

// riftPSFor: the PS a member needs for a rift whose boss has level lvl, rounded to 10 (to 100 from 10,000, to 1,000 from 100,000 up).
func riftPSFor(lvl int) int { return roundPS(riftGearlessPS(lvl) * riftPSMul) }

func roundPS(v float64) int {
	step := 10.0
	if v >= 100000 {
		step = 1000
	} else if v >= 10000 {
		step = 100
	}
	return int(math.Round(v/step) * step)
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
		out = append(out, riftDef{name: name, desc: riftDescs[k%len(riftDescs)], wi: wi, lvl: lvl, bi: k % 4, ps: riftPSFor(lvl)})
	}
	return out
}

// dgNames: 26 names, one per dungeon from the lowest boss level up (Lv 50, 100 ... 900, 1050 ... 1400).
var dgNames = []string{
	"Bonehollow Stronghold", "Mireglass Warren", "Ashen Undercroft", "Gravewind Bastion", "Sunless Foundry", "Thornmaw Depths",
	"Ironveil Garrison", "Cindercrown Vaults", "Hollowtide Citadel", "Wraithspire Keep", "Blightmarrow Fortress", "Duskfang Labyrinth",
	"Stormcleft Bulwark", "Emberwake Catacombs", "Voidroot Sanctum", "Nightglass Redoubt", "Frostbane Ziggurat", "Skyrend Bastille",
	"Obsidian Maw", "Starfall Gauntlet", "Gloamthrone Palace", "Rimeheart Cathedral", "Ruinbloom Spire", "Sundering Halls",
	"Godless Citadel", "The Last Bulwark",
}

var dgDescs = []string{
	"A fortress built for a whole warband. Bring fifteen, fight through seven groups and a warlord, then face what he guards.",
	"The halls go on and on. Halfway down a captain holds the road, and behind him something much older waits.",
	"No small party has come back from here. Gather a raid, break the middle guard and bring down the master of the keep.",
	"Seven gates, one captain in the middle, and a ruler at the end who has never been beaten.",
}

// buildDungeonDefs (v5_586): one Dungeon Raid for every dgLvlStep boss levels; a level in the Arena band (901-1000) has no monster world and is skipped.
func buildDungeonDefs() []riftDef {
	var out []riftDef
	for lvl := dgLvlStep; lvl <= worldDefs[len(worldDefs)-1].hi; lvl += dgLvlStep {
		wi := riftWorldFor(lvl)
		if wi < 0 {
			continue
		}
		k := len(out)
		name := "Dungeon Lv " + itoa(lvl)
		if k < len(dgNames) {
			name = dgNames[k]
		}
		ps := roundPS(riftGearlessPS(lvl) * dgPSMul)
		out = append(out, riftDef{name: name, desc: dgDescs[k%len(dgDescs)], wi: wi, lvl: lvl, bi: k % 4, ps: ps, dg: true})
	}
	return out
}

// riftDefs: the 65 rifts first (the indexes the clients already know), then the dungeons.
var riftDefs = append(buildRiftDefs(), buildDungeonDefs()...)

type riftDmg struct {
	name, email string
	d           float64
}

type riftRun struct {
	floor int // Endless Tower: floors beaten
	goAt    time.Time // v5_655 end of the start countdown: no moving off the start pad and no hits before it
	rush   int // Boss Rush: bosses still to come after this one
	won    int // reward multiplier: 1, or rushStages for a Boss Rush
	mix    int // class mix bonus: extra classes in the Dungeon team at launch (0..4)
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
	away    map[string]int // v5_704 e-mail -> old player id of members who lost the connection; their place is held until the run ends
	// v5_575 strip map
	cleared [riftGroupsMax]bool // monster groups wiped out
	midBy   map[int]bool       // v5_586 Dungeon: players who hit the medium boss
	midDead bool               // v5_586 the medium boss fell (v5_630: all of them)
	twin    bool               // v5_630 featured dungeon: two medium bosses, more coins and ore
	stage   int              // how many
	minOn   bool             // the boss is fighting: minions come
	minAt   time.Time        // next minion wave
}

/* ---------------------------------------------------------------- tickets (rift.json) */

type riftTicket struct {
	TwW int64       `json:"tww,omitempty"` // v5_648 Endless Tower: the week (lbWeekStart) the two maps belong to
	TwB map[int]int `json:"twb,omitempty"` // best floor this week, by tower level
	TwM map[int]int `json:"twm,omitempty"` // milestone bonuses paid this week, by tower level
	N   int   `json:"n"`
	Day int64 `json:"d"` // UTC day number of the last refill
	DN  int   `json:"dn"` // v5_588 Dungeon Tickets left today
	Wk  int64 `json:"wk,omitempty"` // v5_591 UTC week number of the last weekly Dungeon bonus (the first Dungeon clear of a week)
	Gr  map[string]int64 `json:"gr,omitempty"` // v5_589 ticket rewards already paid: source key -> period number (raidtix.go)
	DD  int64 `json:"dd"` // v5_588 UTC day number of the last Dungeon Ticket refill (old records have 0 = refilled on first use)
	Clr []int `json:"c,omitempty"` // v5_581 boss levels of the rifts this account has cleared (the FIRST CLEAR reward was paid for them)
	SW  int64 `json:"sw,omitempty"`  // v5_594 UTC week number the four counters below belong to (raidshop.go: shopRoll clears them in a new week)
	SBR int   `json:"sbr,omitempty"` // v5_594 Rift Tickets bought in the ticket shop this week
	SBD int   `json:"sbd,omitempty"` // v5_594 Dungeon Tickets bought in the ticket shop this week
	TRR int   `json:"trr,omitempty"` // v5_594 Rift Tickets received by trade this week
	TRD int   `json:"trd,omitempty"` // v5_594 Dungeon Tickets received by trade this week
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
func riftGet(p *Player) *riftTicket { return riftGetKey(riftKey(p)) }

// riftGetKey: the same by account key (the lower-case e-mail, see riftKey), for rewards paid to players who may be offline.
func riftGetKey(k string) *riftTicket {
	today := time.Now().Unix() / 86400
	t := riftTix[k]
	if t == nil {
		t = &riftTicket{N: riftTicketMax, Day: today, DN: dungeonTicketMax, DD: today}
		riftTix[k] = t
	}
	if t.Day < today {
		if t.N < riftTicketMax {
			t.N = riftTicketMax
		}
		t.Day = today
	}
	if t.DD < today { // v5_588 the Dungeon Ticket refills on its own day number
		if t.DN < dungeonTicketMax {
			t.DN = dungeonTicketMax
		}
		t.DD = today
	}
	t.shopRoll() // v5_594 a new UTC week clears the shop / trade counters
	return t
}

// have: how many tickets of the right kind are left (dg = a Dungeon Ticket, otherwise a Rift Ticket).
func (t *riftTicket) have(dg bool) int {
	if dg {
		return t.DN
	}
	return t.N
}

// spend uses one ticket of the right kind.
func (t *riftTicket) spend(dg bool) {
	if dg {
		if t.DN > 0 {
			t.DN--
		}
	} else if t.N > 0 {
		t.N--
	}
}

// ticketName: the ticket a raid of this kind costs.
func ticketName(dg bool) string {
	if dg {
		return "Dungeon Ticket"
	}
	return "Rift Ticket"
}

/* ---------------------------------------------------------------- messages */

func (h *Hub) onRift(p *Player, in *inMsg) {
	switch in.M {
	case "exit": // the OK button of the result window; v5_579 also Leave Raid during the run
		h.riftExit(p)
	case "list":
		h.riftSendList(p)
		h.riftLobbyState(p, "") // so a reopened window shows your lobby again
	case "tix": // v5_589 a quest / daily / achievement asks for its ticket reward (raidtix.go)
		h.riftTixGrant(p, in.Tx)
	case "shop": // v5_594 buy one extra ticket with coins: tx "r" Rift / "d" Dungeon, i = the price the client paid (raidshop.go)
		h.riftShopBuy(p, in.Tx, int64(in.I))
	default:
		h.riftLobbyMsg(p, in)
	}
}

func (h *Hub) riftSendList(p *Player) {
	open := h.riftOpenCounts(p)
	var rs [][]interface{}
	for i, d := range riftDefs {
		rs = append(rs, []interface{}{i, d.name, d.desc, d.wi, d.lvl, d.ps, open[i], b2i(!riftGet(p).cleared(d.clrKey())), b2i(d.dg), d.maxN(), riftFirstClearView(d), riftRewardView(d), b2i(dgFeatured(&d) || rushFeatured(&d))}) // v5_581 [7] = 1: the first-clear reward is still open; v5_586 [8] Dungeon, [9] max players; v5_587 [10] the first-clear reward itself (a wbRew: c, o, p, tp, e, gl), [11] riftRewardView (the other rewards)
	}
	inRun := 0
	if p.realm != nil && p.realm.rift != nil {
		inRun = 1
	}
	p.send(jsonBytes(map[string]interface{}{"t": "rfl", "r": rs, "tk": riftGet(p).N, "mx": riftTicketMax, "dk": riftGet(p).DN, "dm": dungeonTicketMax, "wk": b2i(riftGet(p).weeklyOpen()), "sh": shopView(riftGet(p)), "in": inRun}))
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
		case riftGet(q).have(d.dg) < 1:
			return q.name + " has no " + ticketName(d.dg) + " left today."
		}
	}
	return ""
}

// riftLaunch starts the run for team (the members of a lobby, already checked by riftCheckTeam). party = the raid party of the team (riftAutoParty), may be nil.
const (
	rushStages = 3
	rushAtk    = 1.25 // boss attack multiplier at each return
)

const riftCountdown = 5 // v5_655 seconds, Rift / Dungeon / Endless Tower

func (run *riftRun) holding() bool { return time.Now().Before(run.goAt) }

const dgMixStep = 0.05 // +5% coins and ore per extra class in a Dungeon team

// dgClassMix counts the classes beyond the first in a Dungeon team (0 for a Rift).
func dgClassMix(d *riftDef, team []*Player) int {
	if !d.dg {
		return 0
	}
	seen := map[int]bool{}
	for _, q := range team {
		seen[q.cls] = true
	}
	if len(seen) < 2 {
		return 0
	}
	return len(seen) - 1
}

func (h *Hub) riftLaunch(d *riftDef, team []*Player, party *Party) {
	h.nextRift++
	key := riftKeyBase + h.nextRift
	goAt := time.Now().Add(riftCountdown * time.Second) // v5_655 the run clock starts when the countdown ends
	run := &riftRun{def: d, mix: dgClassMix(d, team), goAt: goAt, start: goAt, end: goAt.Add(time.Duration(d.dur()) * time.Second), back: map[int]int{}, dmg: map[int]*riftDmg{}, party: party}
	r := &Realm{wi: d.wi, key: key, rift: run, players: map[int]*Player{}, oreCd: make([]float64, nOre), bossT: 1e18}
	r.mons = riftStripMons(d, len(team)) // v5_575 the strip map: boss (index 0), 5 groups, minion slots
	if dgFeatured(d) {
		run.twin = true
		r.mons = dgAddTwin(d, len(team), r.mons)
	}
	boss := r.mons[0]
	h.realms[key] = r
	run.won = 1
	if rushFeatured(d) {
		run.rush, run.won = rushStages-1, rushStages
	}
	for _, q := range team {
		riftGet(q).spend(d.dg) // v5_588 a Rift costs a Rift Ticket, a Dungeon a Dungeon Ticket
		run.back[q.id] = q.realm.wi
		h.leaveRealm(q)
		h.placeIn(q, r)
	}
	riftSave()
	for _, q := range team {
		if d.dg {
			q.sysMsg("Dungeon Raid: " + d.name + " (boss Lv " + itoa(boss.lvl) + "). Fight through the " + itoa(dgGroups) + " monster groups (the medium boss guards group " + itoa(d.geo().mid+1) + "), then defeat the boss within " + itoa(d.dur()/60) + " minutes. 1 Dungeon Ticket spent.")
		} else {
			q.sysMsg("Rift run: " + d.name + " (boss Lv " + itoa(boss.lvl) + "). Fight through the 5 monster groups and defeat the boss within " + itoa(d.dur()/60) + " minutes. 1 Rift Ticket spent.")
		}
		if run.twin {
			q.sysMsg("Featured this week: TWO medium bosses guard group " + itoa(d.geo().mid+1) + ", and a clear pays 50% more coins and ore.")
		}
		h.riftSendList(q)
	}
	if d.dg {
		h.riftNote(r, "DUNGEON: "+d.name+"! Clear the "+itoa(dgGroups)+" groups, beat the medium boss in group "+itoa(d.geo().mid+1)+", then defeat the boss within "+itoa(d.dur()/60)+" minutes.", "#ff9a4a")
	} else {
		h.riftNote(r, "RIFT: "+d.name+"! Clear the 5 groups, then defeat the boss within "+itoa(d.dur()/60)+" minutes.", "#c58bff")
	}
	if run.won > 1 {
		h.riftNote(r, "BOSS RUSH: beat the boss "+itoa(rushStages)+" times in a row before time runs out. Each return hits harder.", "#ffd24a")
	}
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
	if run := r.rift; run != nil && !run.done {
		if run.def.tower { // next floor
			h.towerFloor(r, m)
			return
		}
		if run.rush > 0 { // Boss Rush: the boss comes straight back, stronger
			run.rush--
			riftRevive(m)
			m.atk *= rushAtk
			h.riftNote(r, "BOSS RUSH: the boss returns! "+itoa(run.rush+1)+" to go.", "#ffd24a")
			return
		}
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

// midState: 0 = no medium boss in this run, 1 = it stands, 2 = it fell.
func (run *riftRun) midState() int {
	switch {
	case run.geo().mid < 0:
		return 0
	case run.midDead:
		return 2
	}
	return 1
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
		cd := time.Until(run.goAt).Milliseconds()
		if cd < 0 {
			cd = 0
		}
		p.send(jsonBytes(map[string]interface{}{"t": "rfd", "cd": cd, "n": run.def.name, "hp": math.Round(m.hp), "mx": math.Round(m.maxhp), "e": run.end.Unix(), "tp": tp, "you": []interface{}{math.Round(my), rank[p.id]}, "gs": run.stage, "gg": riftFirstOpen(run), "gt": run.geo().groups, "mn": b2i(run.minOn), "dg": b2i(run.def.dg), "mb": run.midState(), "mg": run.geo().mid, "tw": b2i(run.twin)}))
	}
}

// riftFinish ends the run: killed = the boss died. Rewards go to everybody still inside, then the realm closes after a short while.
func (h *Hub) riftFinish(r *Realm, killed bool) {
	run := r.rift
	if run == nil || run.done {
		return
	}
	run.done, run.ok = true, killed
	for _, mo := range r.mons { // v5_588 no skill lands after the run is over
		r.bossCastsClear(mo)
	}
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
	rews := map[int]*wbRew{} // v5_587 what each player got (shown to everybody in the result window)
	topOf := map[int]int{}   // v5_587 the top damage place (1..) of a player who got the top bonus
	saveTix := false // v5_581 a first clear was recorded: rift.json is saved once after the loop
	tops := riftTopBonus[:]
	if run.def.dg {
		tops = dgTopBonus[:] // v5_586 a Dungeon pays its top 5
	}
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
		if killed && nth <= len(tops) {
			rank = nth
		}
		lastHit := killed && x.id == run.lastID
		tk := riftGet(q)
		first := killed && x.e.d > 0 && !tk.cleared(run.def.clrKey()) // v5_581 first clear of this rift on this account (v5_586 a Dungeon has its own key)
		mid := run.def.dg && run.midBy[x.id]                           // v5_586 hit the medium boss
		weekly := killed && run.def.dg && x.e.d > 0 && tk.weeklyOpen() // v5_591 the first Dungeon clear of the week
		if share < riftMinShare && rank == 0 && !lastHit && !first && !mid && !weekly && towerDue(tk, run) == 0 { // the top 3 (5), the last hit, a first clear and the medium boss are paid whatever the share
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
		rw := riftRewardForD(run.def.dg, run.def.wi, tier, rank, lastHit, killed, mid)
		featured := killed && run.twin
		if killed && run.mix > 0 { // class mix bonus: coins and ore only
			rw.C += int64(math.Round(float64(rw.C) * dgMixStep * float64(run.mix)))
			rw.O += int64(math.Round(float64(rw.O) * dgMixStep * float64(run.mix)))
		}
		if killed && run.won > 1 { // Boss Rush pays coins and ore for every boss
			rw.C *= int64(run.won)
			rw.O *= int64(run.won)
		}
		if featured { // before the first-clear and weekly bonuses: those are not raised
			rw.C += int64(math.Round(float64(rw.C) * dgFeaturedCoin))
			rw.O += int64(math.Round(float64(rw.O) * dgFeaturedCoin))
		}
		milestones := 0
		if run.def.tower && x.e.d > 0 { // v5_648 after the multipliers: the milestone bonus is not raised
			milestones = towerPay(tk, run, rw)
			saveTix = true
		}
		if first {
			riftFirstClearAddD(run.def.dg, rw, run.def.wi)
			tk.Clr = append(tk.Clr, run.def.clrKey())
			saveTix = true
		}
		if weekly {
			dgWeeklyAdd(rw, run.def.wi)
			tk.tixAdd(rw.RT, rw.DT)
			tk.Wk = tixStamp("week", time.Now())
			saveTix = true
		}
		if killed {
			rw.N = run.def.kind() + " cleared: " + run.def.name
			if first {
				rw.N += " (FIRST CLEAR bonus)"
			}
			if weekly {
				rw.N += " (WEEKLY Dungeon bonus)"
			}
			if rank > 0 {
				rw.N += " (Top " + itoa(rank) + " damage bonus)"
			}
			if lastHit {
				rw.N += " (Last hit bonus)"
			}
			if mid {
				rw.N += " (Medium boss bonus)"
			}
			if run.def.tower {
				tk.towerWeek(time.Now())
				rw.N += " (Floors " + itoa(run.floor) + ", your best this week " + itoa(tk.TwB[run.def.lvl]) + ")"
				if milestones > 0 {
					rw.N += " (Floor " + itoa(tk.TwM[run.def.lvl]*towerStep) + " bonus)"
				}
			}
			if run.mix > 0 {
				rw.N += " (Class mix +" + itoa(int(math.Round(dgMixStep*100))*run.mix) + "%)"
			}
			if featured {
				rw.N += " (Featured dungeon bonus)"
			}
		} else {
			rw.N = run.def.kind() + ": time ran out, thanks for fighting"
		}
		if killed {
			rw.GM = rollGem(run.def) // v5_710
		}
		q.send(wbRewMsg(rw))
		got[x.id] = true
		rews[x.id] = rw
		topOf[x.id] = rank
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
		var rr interface{} // v5_587 [4] this player's reward [coins, ore, potions, scrolls, eggs, [gear rarity floors]] (null = none), [5] top damage bonus place (0 = none), [6] 1 = made the last hit
		if w := rews[x.id]; w != nil {
			rr = riftRewRow(w)
		}
		party = append(party, []interface{}{x.e.name, math.Round(x.e.d), sh, i + 1, rr, topOf[x.id], b2i(killed && x.id == run.lastID)})
	}
	left := riftLinger
	if !killed {
		left = riftLingerFail
	}
	ct := int(time.Since(run.start).Seconds())
	if ct > run.def.dur() {
		ct = run.def.dur()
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
		q.send(jsonBytes(map[string]interface{}{"t": "rfr", "ok": ok, "n": run.def.name, "lv": run.def.lvl, "dg": b2i(run.def.dg), "ct": ct, "left": left, "rw": rw, "pt": party}))
	}
	if killed {
		h.riftNote(r, strings.ToUpper(run.def.kind())+" CLEARED! "+run.def.name+" is done. Top damage: "+names+". You will be taken back in "+itoa(riftLinger)+" seconds.", "#ffd24a")
	} else {
		h.riftNote(r, "The "+run.def.kind()+" is lost: time ran out. Taking you back in a moment.", "#ff9a6a")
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

// riftHold (v5_704) is called when p LOSES THE CONNECTION, before p leaves the realm: inside a running raid the place is kept.
func (h *Hub) riftHold(p *Player) {
	r := p.realm
	if r == nil || r.rift == nil || r.rift.done || p.email == "" {
		return
	}
	if r.rift.away == nil {
		r.rift.away = map[string]int{}
	}
	r.rift.away[strings.ToLower(p.email)] = p.id
}

// riftAway: p's place in this run is being held (p disconnected; they did not use Leave raid).
func (run *riftRun) riftAway(p *Player) bool {
	id, ok := run.away[strings.ToLower(p.email)]
	return ok && id == p.id
}

// riftResume (v5_704) runs when an account signs in: if a running raid holds its place, p goes back in (same damage total, same way home).
func (h *Hub) riftResume(p *Player) bool {
	email := strings.ToLower(p.email)
	for _, r := range h.realms {
		run := r.rift
		if run == nil || run.done {
			continue
		}
		old, ok := run.away[email]
		if !ok {
			continue
		}
		delete(run.away, email)
		if wi, ok := run.back[old]; ok {
			delete(run.back, old)
			run.back[p.id] = wi
		}
		if e := run.dmg[old]; e != nil {
			delete(run.dmg, old)
			run.dmg[p.id] = e
		}
		if run.midBy[old] {
			delete(run.midBy, old)
			run.midBy[p.id] = true
		}
		if run.lastID == old {
			run.lastID = p.id
		}
		h.placeIn(p, r)
		p.sysMsg("You are back in your raid.")
		h.riftNote(r, p.name+" is back in the raid.", "#8ff0c4")
		if len(r.mons) > 0 {
			h.riftDamageMsgs(r, r.mons[0])
		}
		return true
	}
	return false
}

// riftPartyOut (v5_580): p is leaving the realm r. When r is a Rift run, p is taken out of the raid party at once: Leave raid, the OK button, the end of the run
// (riftClose), the world map and a lost connection all pass through leaveRealm. Nothing happens for a player who is in another party or in none.
func (h *Hub) riftPartyOut(p *Player, r *Realm) {
	if r == nil || r.rift == nil || r.rift.party == nil || p.party != r.rift.party || r.rift.riftAway(p) {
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
	if pt := run.party; pt != nil { // v5_705 a member who never came back does not keep a seat in the finished raid party
		for email := range run.away {
			for i, o := range pt.off {
				if o.email == email && !o.raid {
					pt.off = append(pt.off[:i], pt.off[i+1:]...)
					break
				}
			}
		}
		if len(run.away) > 0 && len(pt.members)+len(pt.off) < 2 {
			for _, m := range pt.members {
				m.party = nil
				m.send(partyNone)
			}
			delete(h.parties, pt.id)
		}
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
			h.riftFinish(r, run.floor > 0) // a Tower run with a floor beaten counts as a clear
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
	dg := strings.HasPrefix(strings.ToLower(f[0]), "dungeon") || strings.HasPrefix(strings.ToLower(f[0]), "/dungeon") // v5_588 /dungeontickets
	for _, a := range f[1:] {
		if la := strings.ToLower(a); la == "dungeon" || la == "dg" { // v5_588 "/rifttickets dungeon 5"
			dg = true
		}
	}
	if dg {
		n = dungeonTicketMax
	}
	for _, a := range f[1:] {
		if la := strings.ToLower(a); la == "dungeon" || la == "dg" {
			continue
		}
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
		if dg {
			riftGet(q).DN = n
		} else {
			riftGet(q).N = n
		}
		h.riftSendList(q)
		if q != p {
			q.sysMsg("An admin set your " + ticketName(dg) + "s to " + itoa(n) + ".")
		}
	}
	riftSave()
	p.sysMsg(ticketName(dg) + "s set to " + itoa(n) + " for " + itoa(len(targets)) + " player(s).")
}
