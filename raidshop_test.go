package main

import (
	"encoding/json"
	"strings"
	"testing"
	"time"
)

// v5_594 the ticket shop: the server owns the price and the weekly limit
func TestTicketShop(t *testing.T) {
	riftFile = t.TempDir() + "/rift.json"
	riftTix = map[string]*riftTicket{}
	h := newHub()
	p := riftTestPlayer(h, "Shop", 100) // 3 Rift + 1 Dungeon Ticket
	buy := func(kind string, paid int64) string {
		p.lastTr = time.Time{} // the 150 ms rate limit
		h.riftShopBuy(p, kind, paid)
		return strings.Join(riftDrain(p), "")
	}
	// the price rises with every ticket of the week: 0.5M, 1M, 1.5M ...
	for i := 0; i < shopRiftWeek; i++ {
		if o := buy("r", shopRiftBase*int64(i+1)); !strings.Contains(o, `"ok":1`) || riftGet(p).N != 3+i+1 {
			t.Fatalf("Rift Ticket #%d: %s %+v", i+1, o, riftGet(p))
		}
	}
	if o := buy("r", shopRiftBase*int64(shopRiftWeek+1)); !strings.Contains(o, `"ok":0`) || riftGet(p).N != 3+shopRiftWeek {
		t.Fatalf("a Rift Ticket above the weekly limit was sold: %s", o)
	}
	// the wrong price (an old client, or a price that moved) pays nothing
	if o := buy("d", shopDungeonBase*2); !strings.Contains(o, `"ok":0`) || riftGet(p).DN != 1 {
		t.Fatalf("wrong price accepted: %s", o)
	}
	if o := buy("d", 1); !strings.Contains(o, `"ok":0`) || riftGet(p).DN != 1 {
		t.Fatalf("a 1 coin price accepted: %s", o)
	}
	for i := 0; i < shopDungeonWeek; i++ {
		if o := buy("d", shopDungeonBase*int64(i+1)); !strings.Contains(o, `"ok":1`) || riftGet(p).DN != 1+i+1 {
			t.Fatalf("Dungeon Ticket #%d: %s", i+1, o)
		}
	}
	if o := buy("d", shopDungeonBase*3); !strings.Contains(o, `"ok":0`) {
		t.Fatalf("a Dungeon Ticket above the weekly limit was sold: %s", o)
	}
	for _, k := range []string{"", "x", "rd", "R"} {
		if o := buy(k, shopRiftBase); !strings.Contains(o, `"ok":0`) {
			t.Fatalf("unknown ticket %q sold: %s", k, o)
		}
	}
	// the view for the window: [bought, max, next price (0 = sold out), received, trade max]
	v := shopView(riftGet(p))
	if r := v[0].([]interface{}); r[0] != shopRiftWeek || r[2] != int64(0) || r[4] != tradeRiftWeek {
		t.Fatalf("shop view: %v", v)
	}
	// a new UTC week: everything can be bought again
	riftGet(p).SW--
	if riftGet(p).SBR != 0 || riftGet(p).SBD != 0 {
		t.Fatalf("the weekly counters were not cleared in a new week: %+v", riftGet(p))
	}
	if o := buy("r", shopRiftBase); !strings.Contains(o, `"ok":1`) {
		t.Fatalf("no purchase in the new week: %s", o)
	}
	// never above the cap
	riftGet(p).N = raidTixCap
	if o := buy("r", shopRiftBase*2); !strings.Contains(o, `"ok":0`) || riftGet(p).N != raidTixCap || riftGet(p).SBR != 1 {
		t.Fatalf("a ticket was sold above the cap (the coins would be refunded): %s", o)
	}
}

// v5_594 ticket trade: the givers must hold the tickets, the receivers have a weekly limit and the cap
func TestTicketTradeCheck(t *testing.T) {
	riftFile = t.TempDir() + "/rift.json"
	riftTix = map[string]*riftTicket{}
	h := newHub()
	a := riftTestPlayer(h, "Ann", 100)
	b := riftTestPlayer(h, "Ben", 100)
	tr := &Trade{a: a, b: b}
	if m := tixTradeCheck(tr); m != "" {
		t.Fatalf("an empty trade: %s", m)
	}
	tr.offA = tOffer{Rt: 2}
	tr.offB = tOffer{Dt: 1}
	if m := tixTradeCheck(tr); m != "" {
		t.Fatalf("2 Rift for 1 Dungeon Ticket should work: %s", m)
	}
	h.tixTradeApply(tr)
	ka, kb := riftGet(a), riftGet(b)
	if ka.N != 1 || ka.DN != 2 || kb.N != 5 || kb.DN != 0 {
		t.Fatalf("tickets after the trade: %+v %+v", ka, kb)
	}
	if ka.TRD != 1 || ka.TRR != 0 || kb.TRR != 2 || kb.TRD != 0 {
		t.Fatalf("received counters: %+v %+v", ka, kb)
	}
	if o := strings.Join(riftDrain(a), ""); !strings.Contains(o, `"k":"trade"`) || !strings.Contains(o, `"d":1`) {
		t.Fatalf("Ann was not told: %s", o)
	}
	// Ann has 1 Rift Ticket left: she cannot give 2
	tr.offA, tr.offB = tOffer{Rt: 2}, tOffer{}
	if m := tixTradeCheck(tr); !strings.Contains(m, "Ann") {
		t.Fatalf("a giver without the tickets: %q", m)
	}
	// the weekly receive limit (Ben gives, Ann receives)
	kb.N = 50
	tr.offA, tr.offB = tOffer{}, tOffer{Rt: tradeRiftWeek + 1}
	if m := tixTradeCheck(tr); !strings.Contains(m, "Ann") || !strings.Contains(m, "week") {
		t.Fatalf("one more than the weekly receive limit of %d: %q", tradeRiftWeek, m)
	}
	ka.TRR = 3
	tr.offA, tr.offB = tOffer{}, tOffer{Rt: 5}
	if m := tixTradeCheck(tr); !strings.Contains(m, "Ann") {
		t.Fatalf("3 + 5 is over the weekly limit of %d: %q", tradeRiftWeek, m)
	}
	tr.offB = tOffer{Rt: 4}
	if m := tixTradeCheck(tr); m != "" {
		t.Fatalf("3 + 4 = the weekly limit exactly: %q", m)
	}
	// the cap of 99
	ka.TRR = 0
	ka.N = raidTixCap - 1
	tr.offB = tOffer{Rt: 2}
	if m := tixTradeCheck(tr); !strings.Contains(m, "Ann") {
		t.Fatalf("a holding above the cap: %q", m)
	}
	// a new week gives the limit back
	ka.TRR = tradeRiftWeek
	ka.N = 1
	ka.SW--
	tr.offB = tOffer{Rt: 4}
	if m := tixTradeCheck(riftWeekRoll(tr)); m != "" {
		t.Fatalf("a new week should clear the receive limit: %q", m)
	}
	// offers: malformed ticket amounts are refused, a ticket-only offer is not empty
	o := tOffer{Rt: -1}
	if cleanOffer(&o) {
		t.Fatal("a negative ticket amount was accepted")
	}
	o = tOffer{Dt: raidTixCap + 1}
	if cleanOffer(&o) {
		t.Fatal("more tickets than the cap were accepted")
	}
	o = tOffer{Rt: 1}
	if !cleanOffer(&o) || offerEmpty(&o) {
		t.Fatal("a ticket-only offer must be a valid, non-empty offer")
	}
}

// riftWeekRoll makes both records of a trade current (riftGet does it), then returns the trade.
func riftWeekRoll(tr *Trade) *Trade {
	riftGet(tr.a)
	riftGet(tr.b)
	return tr
}

// v5_594 the whole trade window flow with tickets: off -> rdy -> put -> done
func TestTicketTradeFlow(t *testing.T) {
	riftFile = t.TempDir() + "/rift.json"
	riftTix = map[string]*riftTicket{}
	old := mkt
	mkt = &Market{Box: map[string]*mBox{}, Next: 1}
	defer func() { mkt = old }()
	h := newHub()
	a := riftTestPlayer(h, "Ann", 100)
	b := riftTestPlayer(h, "Ben", 100)
	tr := &Trade{a: a, b: b}
	a.trade, b.trade = tr, tr
	say := func(p *Player, m, body string) string {
		riftDrain(a)
		riftDrain(b)
		h.onTrade(p, &inMsg{T: "trade", M: m, Tr: json.RawMessage(body)})
		return strings.Join(riftDrain(a), "") + strings.Join(riftDrain(b), "")
	}
	// Ann offers more than she has: refused, nothing is offered
	if o := say(a, "off", `{"o":{"rt":4}}`); !strings.Contains(o, "do not have that many") || tr.offA.Rt != 0 {
		t.Fatalf("an offer of tickets she does not hold: %s %+v", o, tr.offA)
	}
	say(a, "off", `{"o":{"rt":2}}`)
	say(b, "off", `{"o":{"dt":1}}`)
	if tr.offA.Rt != 2 || tr.offB.Dt != 1 {
		t.Fatalf("offers: %+v %+v", tr.offA, tr.offB)
	}
	say(a, "rdy", `{"r":1}`)
	if o := say(b, "rdy", `{"r":1}`); tr.phase != 1 || !strings.Contains(o, `"m":"go"`) {
		t.Fatalf("both ready should start the hand-over: %s", o)
	}
	say(a, "put", `{"o":{"rt":2}}`)
	if o := say(b, "put", `{"o":{"dt":1}}`); !strings.Contains(o, `"m":"done"`) {
		t.Fatalf("the trade did not finish: %s", o)
	}
	if riftGet(a).N != 1 || riftGet(a).DN != 2 || riftGet(b).N != 5 || riftGet(b).DN != 0 {
		t.Fatalf("tickets after the trade: %+v %+v", riftGet(a), riftGet(b))
	}
	if a.trade != nil || b.trade != nil {
		t.Fatal("the trade window is still open")
	}
}
