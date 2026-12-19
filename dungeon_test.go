package main

import (
	"strings"
	"testing"
)

// v5_586 DUNGEON RAIDS: the definitions, the strip, a 15-player lobby, the medium boss and the bigger rewards.

func dgIndex() int {
	for i, d := range riftDefs {
		if d.dg {
			return i
		}
	}
	return -1
}

func TestDungeonDefs(t *testing.T) {
	seen := map[string]bool{}
	n, prevLv, prevPS := 0, 0, 0
	for i, d := range riftDefs {
		if !d.dg {
			if n > 0 {
				t.Fatalf("rift %d after a dungeon: the dungeons must come last", i)
			}
			continue
		}
		n++
		if seen[d.name] || strings.HasPrefix(d.name, "Dungeon Lv") {
			t.Errorf("dungeon %d: duplicate or unnamed %q", i, d.name)
		}
		seen[d.name] = true
		if d.lvl%dgLvlStep != 0 {
			t.Errorf("%s Lv%d is not a multiple of %d", d.name, d.lvl, dgLvlStep)
		}
		if d.lvl <= prevLv || d.ps <= prevPS {
			t.Errorf("%s not increasing: lvl %d ps %d", d.name, d.lvl, d.ps)
		}
		if d.lvl >= 901 && d.lvl <= 1000 {
			t.Errorf("%s Lv%d lies in the Arena band", d.name, d.lvl)
		}
		w := worldDefs[d.wi]
		if d.lvl < w.lo || d.lvl > w.hi {
			t.Errorf("%s Lv%d outside world %d", d.name, d.lvl, d.wi)
		}
		if d.maxN() != 15 || d.dur() != dgDur || d.geo() != dgGeo || d.clrKey() != -d.lvl {
			t.Errorf("%s has the wrong dungeon settings", d.name)
		}
		prevLv, prevPS = d.lvl, d.ps
	}
	if n != 26 {
		t.Fatalf("%d dungeons, want 26 (Lv 50..900 and 1050..1400 in steps of 50)", n)
	}
	// a dungeon asks for more PS than the rift of the same level
	for _, d := range riftDefs {
		if !d.dg {
			continue
		}
		for _, r := range riftDefs {
			if !r.dg && r.lvl == d.lvl && d.ps <= r.ps {
				t.Errorf("dungeon %s PS %d not above rift %s PS %d", d.name, d.ps, r.name, r.ps)
			}
		}
	}
}

func TestDungeonStrip(t *testing.T) {
	g := dgGeo
	// geometry: gate rule, strip inside the world
	if !(riftGateMargin > riftGroupDepth && riftGateMargin < g.gGap-riftGroupDepth) {
		t.Fatalf("gate margin %v does not fit between the groups (gap %v)", riftGateMargin, g.gGap)
	}
	if worldCentre-g.y2 < worldCentre-rimR || worldCentre-g.w2 < worldCentre-rimR {
		t.Fatal("dungeon strip leaves the world")
	}
	if last := g.gFirst + float64(g.groups-1)*g.gGap + riftGateMargin; last >= g.y1 {
		t.Fatalf("the last gate (%v) lies beyond the end of the corridor (%v)", last, g.y1)
	}
	d := &riftDefs[len(riftDefs)-1]
	if !d.dg {
		t.Fatal("last def is not a dungeon")
	}
	mons := riftStripMons(d, 15)
	if want := 1 + g.groups*g.size + 1 + g.slots; len(mons) != want {
		t.Fatalf("%d monsters, want %d", len(mons), want)
	}
	boss := mons[0]
	if !boss.boss || !boss.rift || boss.mid || boss.r != dgBossR {
		t.Fatal("index 0 is not the final boss")
	}
	nb := newMon(d.wi, 0, 0, 0, d.bi, d.lvl)
	if want := nb.maxhp * dgHpBase * (1 + dgHpPerHead*14); boss.maxhp < want*.999 || boss.maxhp > want*1.001 {
		t.Fatalf("boss HP %v want %v", boss.maxhp, want)
	}
	if boss.atk <= nb.atk*1.2 {
		t.Fatal("the dungeon boss does not hit harder")
	}
	// a rift boss of 5 players for comparison: the dungeon boss is clearly bigger
	rb := riftStripMons(&riftDefs[len(riftNames)-1], 5)[0]
	if boss.maxhp < rb.maxhp*3 {
		t.Fatalf("dungeon boss HP %v is not much bigger than a rift boss %v", boss.maxhp, rb.maxhp)
	}
	var mid *Mon
	cnt := map[int]int{}
	lvl := map[int]int{}
	for _, m := range mons[1:] {
		if m.minion {
			if !m.dead {
				t.Fatal("minion slot not dead")
			}
			continue
		}
		if m.mid {
			if mid != nil {
				t.Fatal("two medium bosses")
			}
			mid = m
			continue
		}
		if m.boss {
			t.Fatal("a second boss besides the final and the medium boss")
		}
		cnt[m.rg]++
		lvl[m.rg] = m.lvl
		if x, y := g.clamp(m.x, m.y); x != m.x || y != m.y {
			t.Fatalf("group %d monster outside the strip", m.rg)
		}
	}
	for k := 1; k <= g.groups; k++ {
		if cnt[k] != g.size {
			t.Fatalf("group %d has %d monsters, want %d", k, cnt[k], g.size)
		}
		if k > 1 && lvl[k] <= lvl[k-1] {
			t.Fatalf("level does not climb at group %d", k)
		}
	}
	if lvl[g.groups] >= boss.lvl {
		t.Fatal("last group is not below the boss level")
	}
	if mid == nil || !mid.boss || mid.rift || mid.rg != g.mid+1 || !mid.noresp || mid.r != dgMidR {
		t.Fatalf("medium boss wrong: %+v", mid)
	}
	if mid.maxhp >= boss.maxhp/2 || mid.maxhp <= nb.maxhp*10 {
		t.Fatalf("medium boss HP %v should be a medium share of the final boss %v", mid.maxhp, boss.maxhp)
	}
	if mid.lvl >= boss.lvl || mid.lvl <= lvl[g.mid+1] {
		t.Fatalf("medium boss level %d must lie between its group %d and the boss %d", mid.lvl, lvl[g.mid+1], boss.lvl)
	}
	// the middle group is the 4th of 7
	if g.mid != g.groups/2 {
		t.Fatalf("medium boss group %d is not the middle of %d", g.mid, g.groups)
	}
	// every group of the pack lists packs of at most 3 and the medium boss has none
	if mid.grp != nil {
		t.Fatal("the medium boss must not be in a pack")
	}
	// the strip shape the client gets carries the medium boss group
	sh := riftStripShape(g)
	if sh["mg"] != 3 || len(sh["g"].([]float64)) != 7 {
		t.Fatalf("strip shape: %v", sh)
	}
}

// a Dungeon lobby holds 15, the party becomes a Dungeon party, the run takes 15 players, the medium boss gates its group, the final boss ends it.
func TestDungeonRun(t *testing.T) {
	riftFile = t.TempDir() + "/rift.json"
	lbFile = t.TempDir() + "/lb.json"
	riftTix = map[string]*riftTicket{}
	h := newHub()
	theHub = h
	h.realms[3] = newRealm(3)
	w := h.realms[3]
	di := dgIndex() + 5
	d := &riftDefs[di]
	mk := func(name string) *Player {
		p := wbTestPlayer(h, len(h.players)+1, name, w)
		p.ps, p.lv = d.ps, d.lvl
		riftTix[riftKey(p)] = &riftTicket{N: 3, Day: 1 << 40, DN: 1, DD: 1 << 40}
		return p
	}
	var ps []*Player
	for i := 0; i < 16; i++ {
		ps = append(ps, mk("P"+string(rune('A'+i))))
	}
	h.riftLobbyMsg(ps[0], &inMsg{M: "create", I: di})
	l := ps[0].lobby
	if l == nil || !strings.Contains(string(h.riftLobbyMsgFor(l, "")), `"mx":15`) {
		t.Fatal("dungeon lobby does not hold 15")
	}
	for i := 1; i < 15; i++ {
		h.riftLobbyJoin(ps[i], l.id, "")
		if ps[i].lobby != l {
			t.Fatalf("player %d could not join", i)
		}
	}
	h.riftLobbyJoin(ps[15], l.id, "")
	if ps[15].lobby != nil {
		t.Fatal("the 16th player got in")
	}
	// the list row says Dungeon and 15
	h.riftSendList(ps[0])
	if !strings.Contains(drain(ps[0]), `"mx"`) {
		t.Fatal("no list sent")
	}
	h.riftLobbyMsg(ps[0], &inMsg{M: "start"})
	r := ps[0].realm
	if r.rift == nil || !r.rift.def.dg {
		t.Fatal("dungeon did not start")
	}
	if got := int(r.rift.end.Sub(r.rift.start).Seconds()); got != dgDur {
		t.Fatalf("dungeon lasts %d s, want %d", got, dgDur)
	}
	if ps[0].party == nil || ps[0].party.kind != partyDungeon || ps[0].party.seats() != 15 {
		t.Fatalf("the 15 players are not in one Dungeon party: %+v", ps[0].party)
	}
	if riftGet(ps[3]).DN != 0 || riftGet(ps[3]).N != 3 { // v5_588 a Dungeon costs a Dungeon Ticket, the 3 Rift Tickets stay
		t.Fatal("dungeon ticket not spent (or a rift ticket was spent)")
	}
	for _, p := range ps[:15] {
		if p.realm != r {
			t.Fatal("a member is not inside")
		}
		if x, y := r.rift.geo().clamp(p.x, p.y); x != p.x || y != p.y {
			t.Fatal("player starts outside the dungeon strip")
		}
	}
	boss := r.mons[0]
	hit := func(m *Mon, p *Player) { // what the "hit" handler does for the pieces that matter here
		if m.rift {
			h.riftAddDmg(r, p, m.hp)
		} else if m.mid {
			h.riftMidHit(r, p)
		}
		r.kill(m, p)
		if m.rift {
			h.riftKilled(r, m)
		} else {
			h.riftMonDown(r, m)
		}
	}
	// clear group by group; group 4 holds the medium boss: it does not count as cleared while the boss stands
	for g := 1; g <= dgGroups; g++ {
		var mid *Mon
		for _, m := range r.mons {
			if m.rg != g || m.dead {
				continue
			}
			if m.mid {
				mid = m
				continue
			}
			hit(m, ps[g])
		}
		if g == dgGeo.mid+1 {
			if mid == nil {
				t.Fatal("group 4 has no medium boss")
			}
			if r.rift.cleared[g-1] || r.rift.stage != g-1 {
				t.Fatalf("group %d cleared with the medium boss alive", g)
			}
			if r.rift.midState() != 1 {
				t.Fatal("medium boss should be alive")
			}
			if gy, ok := riftGateY(r.rift); !ok || gy != dgGeo.groupY(g-1)-riftGateMargin {
				t.Fatal("the gate of the medium boss group opened")
			}
			hit(mid, ps[7])
			hit(mid, ps[8]) // already dead: nothing more happens
			if r.rift.midState() != 2 {
				t.Fatal("medium boss not marked down")
			}
		}
		if !r.rift.cleared[g-1] || r.rift.stage != g {
			t.Fatalf("group %d not cleared (stage %d)", g, r.rift.stage)
		}
	}
	if _, ok := riftGateY(r.rift); ok {
		t.Fatal("the way to the boss is still closed")
	}
	if !r.rift.midBy[ps[7].id] || r.rift.midBy[ps[1].id] {
		t.Fatal("medium boss damage not recorded for the right players")
	}
	// the final boss: 15 damage dealers, the 6th and the medium boss hitter get paid
	for i, p := range ps[:15] {
		h.riftAddDmg(r, p, float64(1000-i*10))
	}
	h.riftAddDmg(r, ps[14], 1) // the last hit
	for _, p := range ps[:15] {
		drain(p)
	}
	boss.hp = 0
	h.riftKilled(r, boss)
	if !r.rift.done || !r.rift.ok {
		t.Fatal("run not finished")
	}
	out := make([]string, 15)
	for i, p := range ps[:15] {
		out[i] = drain(p)
	}
	for i := 0; i < 5; i++ {
		if !strings.Contains(out[i], "Top "+itoa(i+1)+" damage bonus") {
			t.Fatalf("player %d did not get the Top %d bonus: %s", i, i+1, out[i])
		}
	}
	if strings.Contains(out[6], "damage bonus)") || strings.Contains(out[10], "damage bonus)") {
		t.Fatal("only the top 5 get a place bonus")
	}
	if !strings.Contains(out[7], "Medium boss bonus") || strings.Contains(out[10], "Medium boss bonus") {
		t.Fatalf("medium boss bonus wrong:\n7: %s\n10: %s", out[7], out[10])
	}
	if !strings.Contains(out[14], "Last hit bonus") {
		t.Fatal("no last hit bonus")
	}
	for i := 0; i < 15; i++ {
		if !strings.Contains(out[i], "FIRST CLEAR bonus") || !strings.Contains(out[i], "Dungeon cleared") {
			t.Fatalf("player %d: %s", i, out[i])
		}
		if !riftGet(ps[i]).cleared(-d.lvl) || riftGet(ps[i]).cleared(d.lvl) {
			t.Fatal("first clear key wrong: a dungeon must not mark the rift of the same level")
		}
	}
	h.riftClose(r)
	if ps[0].party != nil {
		t.Fatal("the raid party was not dissolved at the end")
	}
}

// the same Lv for a Rift and a Dungeon are two different first clears
func TestDungeonFirstClearKey(t *testing.T) {
	tk := &riftTicket{}
	var rift, dung *riftDef
	for i := range riftDefs {
		if riftDefs[i].lvl == 100 {
			if riftDefs[i].dg {
				dung = &riftDefs[i]
			} else {
				rift = &riftDefs[i]
			}
		}
	}
	if rift == nil || dung == nil {
		t.Fatal("no Lv 100 rift and dungeon")
	}
	tk.Clr = append(tk.Clr, dung.clrKey())
	if tk.cleared(rift.clrKey()) || !tk.cleared(dung.clrKey()) {
		t.Fatal("rift and dungeon of Lv 100 share a first clear")
	}
}

func TestDungeonRewards(t *testing.T) {
	wi := riftDefs[dgIndex()].wi
	rift := riftRewardForD(false, wi, 1, 1, false, true, false)
	dung := riftRewardForD(true, wi, 1, 1, false, true, false)
	if dung.C <= rift.C*3/2 || dung.O <= rift.O || dung.P <= rift.P || dung.E < rift.E {
		t.Fatalf("a dungeon must pay clearly more than a rift: %+v vs %+v", dung, rift)
	}
	// place 4 and 5 are paid in a dungeon, not in a rift
	r5 := riftRewardForD(true, wi, 1, 5, false, true, false)
	r6 := riftRewardForD(true, wi, 1, 0, false, true, false)
	if r5.C <= r6.C || len(r5.GL) <= len(r6.GL) {
		t.Fatalf("top 5 not paid: %+v vs %+v", r5, r6)
	}
	// the medium boss pays coins even when the boss survives, and items only when it dies
	lostMid := riftRewardForD(true, wi, 0, 0, false, false, true)
	lost := riftRewardForD(true, wi, 0, 0, false, false, false)
	if lostMid.C <= lost.C || lostMid.P != lost.P {
		t.Fatalf("medium boss reward when time ran out: %+v vs %+v", lostMid, lost)
	}
	won := riftRewardForD(true, wi, 0, 0, false, true, true)
	wonNo := riftRewardForD(true, wi, 0, 0, false, true, false)
	if won.C <= wonNo.C || won.P <= wonNo.P || len(won.GL) <= len(wonNo.GL) {
		t.Fatalf("medium boss reward on a win: %+v vs %+v", won, wonNo)
	}
	// the existing Rift reward is unchanged
	if a, b := riftRewardFor(wi, 1, 1, true, true), riftRewardForD(false, wi, 1, 1, true, true, false); a.C != b.C || a.P != b.P || len(a.GL) != len(b.GL) {
		t.Fatal("riftRewardFor changed")
	}
	fc, fcd := &wbRew{G: -1}, &wbRew{G: -1}
	riftFirstClearAddD(false, fc, wi)
	riftFirstClearAddD(true, fcd, wi)
	if fcd.C <= fc.C*2 || fcd.GL[0] != 3 {
		t.Fatalf("dungeon first clear: %+v vs %+v", fcd, fc)
	}
}

// minions in a dungeon: more of them, and never more than the slots
func TestDungeonMinions(t *testing.T) {
	d := &riftDefs[dgIndex()]
	if d.minionCap(15) > dgMinionSlot || d.minionCap(15) <= riftMinionCap(5) || d.minionBatch(15) <= riftMinionBatch(5) {
		t.Fatalf("minion numbers: cap %d batch %d", d.minionCap(15), d.minionBatch(15))
	}
	if riftDefs[0].minionCap(5) != riftMinionCap(5) || riftDefs[0].minionBatch(3) != riftMinionBatch(3) {
		t.Fatal("rift minion numbers changed")
	}
}
