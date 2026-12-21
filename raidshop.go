package main

// v5_594 TICKET SHOP + TICKET TRADE.
//
// Coins can buy a LIMITED number of extra Raid Tickets, and players can trade tickets in the normal trade window. Both are capped PER WEEK
// (UTC week, resets Monday 00:00 like the weekly Dungeon bonus), so they give late-game coins somewhere to go without undermining the daily limit
// (Rift Ticket 3 a day, Dungeon Ticket 1 a day).
//
//   SHOP   : at most shopRiftWeek Rift Tickets and shopDungeonWeek Dungeon Tickets a week. The price RISES with every ticket bought in the week:
//            the n-th ticket (n = 0, 1, ..) costs base x (n + 1), see shopPrice. The server owns the price and the weekly counter.
//   TRADE  : tickets are put into the trade window like coins (tOffer rt / dt, trade.go). Tickets live on the SERVER (rift.json), so the server moves them
//            itself, atomically, when both players have handed their offer in. The tickets a player may RECEIVE by trade are capped per week
//            (tradeRiftWeek / tradeDungeonWeek), so one account cannot be fed by alts, and nobody can hold more than raidTixCap.
//
// COINS live in the player's own save, which the server never opens (see trade.go). So the shop works like the market "buy": the client takes the coins
// out of the character FIRST and sends {"t":"rift","m":"shop","tx":"r"|"d","i":price}; the server checks the price and the weekly limit, pays the ticket and answers
//   {"t":"rfsh","k":"buy","ok":1,"d":0|1,"p":price,"tk":..,"dk":..,"sh":..}   or   {"t":"rfsh","k":"buy","ok":0,"p":price,"x":"why"}  (the client gives the coins back).
// The server cannot see the coins, so it cannot check that the client really paid; the weekly limit is what bounds a cheating client.
// A finished trade that moved tickets tells both players {"t":"rfsh","k":"trade","ok":1,"r":gotRift,"d":gotDungeon,"gr":gaveRift,"gd":gaveDungeon,"tk":..,"dk":..,"sh":..}.
// The Raid window gets "sh" in "rfl" too: [[bought, max, nextPrice (0 = sold out), receivedByTrade, tradeMax] for Rift Tickets, the same for Dungeon Tickets].
// Tune everything in the constants below (the client takes all numbers from the server).

import (
	"strconv"
	"time"
)

const (
	shopRiftWeek    = 5 // Rift Tickets a player can buy per week
	shopDungeonWeek = 2 // Dungeon Tickets a player can buy per week

	shopRiftBase    int64 = 500000  // price of the 1st Rift Ticket of the week; each further one costs one more base (0.5M, 1M, 1.5M, 2M, 2.5M)
	shopDungeonBase int64 = 3000000 // price of the 1st Dungeon Ticket of the week; the 2nd costs twice as much

	tradeRiftWeek    = 7 // Rift Tickets a player can RECEIVE by trade per week
	tradeDungeonWeek = 2 // Dungeon Tickets a player can RECEIVE by trade per week
)

func shopMax(dg bool) int {
	if dg {
		return shopDungeonWeek
	}
	return shopRiftWeek
}

func tradeRecvMax(dg bool) int {
	if dg {
		return tradeDungeonWeek
	}
	return tradeRiftWeek
}

// shopPrice: the price of the next ticket when n were already bought this week.
func shopPrice(dg bool, n int) int64 {
	base := shopRiftBase
	if dg {
		base = shopDungeonBase
	}
	return base * int64(n+1)
}

// shopRoll resets the weekly shop / trade counters when a new UTC week began (riftGetKey calls it, so every record is current).
func (t *riftTicket) shopRoll() {
	w := tixStamp("week", time.Now())
	if t.SW != w {
		t.SW = w
		t.SBR, t.SBD, t.TRR, t.TRD = 0, 0, 0, 0
	}
}

// shopBought: tickets of this kind bought this week.
func (t *riftTicket) shopBought(dg bool) int {
	if dg {
		return t.SBD
	}
	return t.SBR
}

// recvd: tickets of this kind received by trade this week.
func (t *riftTicket) recvd(dg bool) int {
	if dg {
		return t.TRD
	}
	return t.TRR
}

// shopView: [[bought, max, nextPrice (0 = sold out), receivedByTrade, tradeMax] for Rift Tickets, the same for Dungeon Tickets].
func shopView(t *riftTicket) []interface{} {
	row := func(dg bool) []interface{} {
		b := t.shopBought(dg)
		var price int64
		if b < shopMax(dg) {
			price = shopPrice(dg, b)
		}
		return []interface{}{b, shopMax(dg), price, t.recvd(dg), tradeRecvMax(dg)}
	}
	return []interface{}{row(false), row(true)}
}

// riftShopBuy answers {"t":"rift","m":"shop","tx":"r"|"d","i":price}: one ticket for the price the client paid.
func (h *Hub) riftShopBuy(p *Player, kind string, paid int64) {
	deny := func(why string) {
		p.send(jsonBytes(map[string]interface{}{"t": "rfsh", "k": "buy", "ok": 0, "p": paid, "x": why}))
	}
	if kind != "r" && kind != "d" {
		deny("Unknown ticket.")
		return
	}
	dg := kind == "d"
	now := time.Now()
	if now.Sub(p.lastTr) < 150*time.Millisecond {
		deny("Too fast - try again.")
		return
	}
	p.lastTr = now
	tk := riftGet(p)
	n := tk.shopBought(dg)
	if n >= shopMax(dg) {
		deny("Sold out: you bought all " + strconv.Itoa(shopMax(dg)) + " " + ticketName(dg) + "s of this week (new ones every Monday, UTC).")
		h.riftSendList(p)
		return
	}
	if paid != shopPrice(dg, n) {
		deny("The price changed.")
		h.riftSendList(p)
		return
	}
	if tk.have(dg) >= raidTixCap {
		deny("You already hold the maximum of " + strconv.Itoa(raidTixCap) + " " + ticketName(dg) + "s.")
		return
	}
	if dg {
		tk.SBD++
		tk.tixAdd(0, 1)
	} else {
		tk.SBR++
		tk.tixAdd(1, 0)
	}
	riftSave()
	p.send(jsonBytes(map[string]interface{}{"t": "rfsh", "k": "buy", "ok": 1, "d": b2i(dg), "p": paid, "tk": tk.N, "dk": tk.DN, "sh": shopView(tk)}))
}

/* ---------------------------------------------------------------- ticket trade (offers: trade.go) */

func (o *tOffer) tixAny() bool { return o.Rt != 0 || o.Dt != 0 }

// tixOfferCheck: can p give the tickets of this offer right now? "" = yes.
func tixOfferCheck(p *Player, o *tOffer) string {
	if !o.tixAny() {
		return ""
	}
	tk := riftGet(p)
	if o.Rt > tk.N || o.Dt > tk.DN {
		return "You do not have that many tickets (Rift " + strconv.Itoa(tk.N) + ", Dungeon " + strconv.Itoa(tk.DN) + ")."
	}
	return ""
}

// tixRecvCheck: p (ticket record k) gets the tickets of "in" and gives those of "out": the weekly receive limit and the raidTixCap.
func tixRecvCheck(p *Player, k *riftTicket, in, out *tOffer) string {
	if k.recvd(false)+in.Rt > tradeRecvMax(false) || k.recvd(true)+in.Dt > tradeRecvMax(true) {
		return p.name + " can only receive " + strconv.Itoa(tradeRiftWeek) + " Rift and " + strconv.Itoa(tradeDungeonWeek) + " Dungeon Tickets by trade per week."
	}
	if k.N-out.Rt+in.Rt > raidTixCap || k.DN-out.Dt+in.Dt > raidTixCap {
		return p.name + " cannot hold more than " + strconv.Itoa(raidTixCap) + " tickets of one kind."
	}
	return ""
}

// tixTradeCheck: do the tickets of the whole trade work (both givers have them, both receivers are under their limits)? "" = fine.
func tixTradeCheck(t *Trade) string {
	if !t.offA.tixAny() && !t.offB.tixAny() {
		return ""
	}
	if m := tixOfferCheck(t.a, &t.offA); m != "" {
		return t.a.name + ": " + m
	}
	if m := tixOfferCheck(t.b, &t.offB); m != "" {
		return t.b.name + ": " + m
	}
	if m := tixRecvCheck(t.b, riftGet(t.b), &t.offA, &t.offB); m != "" {
		return m
	}
	return tixRecvCheck(t.a, riftGet(t.a), &t.offB, &t.offA)
}

// tixTradeApply moves the tickets of a finished trade (tixTradeCheck said fine) and tells both players.
func (h *Hub) tixTradeApply(t *Trade) {
	if !t.offA.tixAny() && !t.offB.tixAny() {
		return
	}
	ka, kb := riftGet(t.a), riftGet(t.b)
	ka.N += t.offB.Rt - t.offA.Rt
	ka.DN += t.offB.Dt - t.offA.Dt
	kb.N += t.offA.Rt - t.offB.Rt
	kb.DN += t.offA.Dt - t.offB.Dt
	ka.TRR += t.offB.Rt
	ka.TRD += t.offB.Dt
	kb.TRR += t.offA.Rt
	kb.TRD += t.offA.Dt
	riftSave()
	tell := func(p *Player, k *riftTicket, got, gave *tOffer) {
		p.send(jsonBytes(map[string]interface{}{"t": "rfsh", "k": "trade", "ok": 1, "r": got.Rt, "d": got.Dt, "gr": gave.Rt, "gd": gave.Dt, "tk": k.N, "dk": k.DN, "sh": shopView(k)}))
	}
	tell(t.a, ka, &t.offB, &t.offA)
	tell(t.b, kb, &t.offA, &t.offB)
}

// tixTradeInfo: what the trade window needs to know about p's tickets: [Rift Tickets, Dungeon Tickets] p holds and [Rift, Dungeon] p can still receive this week.
func tixTradeInfo(p *Player) ([]int, []int) {
	k := riftGet(p)
	left := func(dg bool) int {
		if n := tradeRecvMax(dg) - k.recvd(dg); n > 0 {
			return n
		}
		return 0
	}
	return []int{k.N, k.DN}, []int{left(false), left(true)}
}
