package main

import (
	"encoding/json"
	"os"
	"strings"
	"testing"
	"time"
)

func TestRiftDefs(t *testing.T) {
	if len(riftDefs) <= len(riftNames) {
		t.Fatalf("%d defs but %d rift names (the dungeons come after the rifts)", len(riftDefs), len(riftNames))
	}
	seen := map[string]bool{}
	prevPS, prevLv := 0, 0
	for i, d := range riftDefs[:len(riftNames)] { // v5_586 the 65 rifts; the dungeons are checked in dungeon_test.go
		if d.dg {
			t.Fatalf("def %d is a dungeon among the rifts", i)
		}
		if seen[d.name] {
			t.Errorf("duplicate name %s", d.name)
		}
		seen[d.name] = true
		w := worldDefs[d.wi]
		if d.lvl < w.lo || d.lvl > w.hi {
			t.Errorf("rift %d lvl %d outside world %d", i, d.lvl, d.wi)
		}
		if d.lvl <= prevLv || d.ps <= prevPS {
			t.Errorf("rift %d (%s) not increasing: lvl %d ps %d", i, d.name, d.lvl, d.ps)
		}
		if d.lvl%riftLvlStep != 0 {
			t.Errorf("rift %d lvl %d is not a multiple of %d", i, d.lvl, riftLvlStep)
		}
		prevPS, prevLv = d.ps, d.lvl
	}
	n := len(riftNames)
	t.Logf("%d rifts, first %s Lv%d PS%d, last %s Lv%d PS%d", n, riftDefs[0].name, riftDefs[0].lvl, riftDefs[0].ps, riftDefs[n-1].name, riftDefs[n-1].lvl, riftDefs[n-1].ps)
}

func riftTestPlayer(h *Hub, name string, ps int) *Player {
	h.nextID++
	p := &Player{id: h.nextID, name: name, out: make(chan []byte, 256), joined: true, ps: ps, lv: 100, email: name + "@x"}
	p.realm = &Realm{wi: 3}
	h.players[p.id] = p
	riftTix[riftKey(p)] = &riftTicket{N: 3, Day: 1 << 40, DN: 1, DD: 1 << 40}
	return p
}

func riftDrain(p *Player) []string {
	var o []string
	for {
		select {
		case b := <-p.out:
			o = append(o, string(b))
		default:
			return o
		}
	}
}

func TestRiftLobby(t *testing.T) {
	h := newHub()
	riftTix = map[string]*riftTicket{}
	d := riftDefs[5]
	a := riftTestPlayer(h, "Alice", d.ps+10)
	b := riftTestPlayer(h, "Bob", d.ps)
	c := riftTestPlayer(h, "Cy", d.ps-1)

	h.riftLobbyMsg(a, &inMsg{M: "create", I: 5, Tx: "hello raid", W: 0, Ps: 1})
	l := a.lobby
	if l == nil || l.ps != d.ps || l.title != "hello raid" {
		t.Fatalf("create failed: %+v", l)
	}
	if h.riftOpenCounts(b)[5] != 1 {
		t.Fatal("lobby not listed")
	}
	h.riftLobbyJoin(c, l.id, "")
	if c.lobby != nil {
		t.Fatal("c has too little PS")
	}
	h.riftLobbyJoin(b, l.id, "")
	if b.lobby != l || len(l.members) != 2 {
		t.Fatal("join without permission failed")
	}
	if got := strings.Join(riftDrain(a), "|"); !strings.Contains(got, "Bob joined.") {
		t.Fatalf("leader got no toast: %s", got)
	}
	// only leader kicks
	h.riftLobbyKick(b, a.id)
	if a.lobby == nil {
		t.Fatal("member kicked the leader")
	}
	h.riftLobbyKick(a, b.id)
	if b.lobby != nil || len(l.members) != 1 {
		t.Fatal("kick failed")
	}
	// private
	h.riftLobbyLeave(a, "bye")
	if len(h.lobbies) != 0 {
		t.Fatal("empty lobby kept")
	}
	h.riftLobbyMsg(a, &inMsg{M: "create", I: 5, W: 1, Name: "pw1"})
	l = a.lobby
	h.riftLobbyJoin(b, l.id, "nope")
	if b.lobby != nil {
		t.Fatal("wrong password accepted")
	}
	h.riftLobbyJoin(b, l.id, "pw1")
	if b.lobby == nil {
		t.Fatal("right password refused")
	}
	// leader leaves: leadership passes
	h.riftLobbyLeave(a, "bye")
	if l.leader != b {
		t.Fatal("leadership not passed")
	}
	// clan lobby without a clan
	h.riftLobbyMsg(c, &inMsg{M: "create", I: 0, W: 2})
	if c.lobby != nil {
		t.Fatal("clan raid without a clan")
	}
	// full lobby
	for i := 0; i < 6; i++ {
		x := riftTestPlayer(h, "P"+itoa(i), d.ps)
		h.riftLobbyJoin(x, l.id, "pw1")
	}
	if len(l.members) != riftMaxLobby {
		t.Fatalf("members %d", len(l.members))
	}
	if h.riftOpenCounts(a)[5] != 0 {
		t.Fatal("full lobby still listed")
	}
}

// a lobby of three starts: everybody is moved into one Rift realm, tickets are spent, the lobby is gone
func TestRiftLobbyStart(t *testing.T) {
	riftFile = t.TempDir() + "/rift.json"
	riftTix = map[string]*riftTicket{}
	h := newHub()
	theHub = h
	h.realms[3] = newRealm(3)
	w := h.realms[3]
	mk := func(name string, ps int) *Player {
		p := wbTestPlayer(h, len(h.players)+1, name, w)
		p.ps = ps
		p.lv = 130
		riftTix[riftKey(p)] = &riftTicket{N: 3, Day: 1 << 40, DN: 1, DD: 1 << 40}
		return p
	}
	d := riftDefs[5]
	a, b, c := mk("A", d.ps), mk("B", d.ps), mk("C", d.ps)
	h.riftLobbyMsg(a, &inMsg{M: "create", I: 5})
	h.riftLobbyJoin(b, a.lobby.id, "")
	h.riftLobbyJoin(c, a.lobby.id, "")
	b.fl = 1 // B is dead: cannot start
	h.riftLobbyMsg(a, &inMsg{M: "start"})
	if a.lobby == nil || a.realm.rift != nil {
		t.Fatal("started with a dead member")
	}
	h.riftLobbyMsg(a, &inMsg{M: "kick", I: b.id})
	h.riftLobbyMsg(a, &inMsg{M: "start"})
	if a.lobby != nil || c.lobby != nil || a.realm.rift == nil || c.realm != a.realm || len(h.lobbies) != 0 {
		t.Fatal("run did not start for the lobby")
	}
	if riftTix[riftKey(a)].N != 2 || riftTix[riftKey(c)].N != 2 || riftTix[riftKey(b)].N != 3 {
		t.Fatal("tickets wrong")
	}
	if b.realm.rift != nil {
		t.Fatal("kicked player was pulled in")
	}
	// a non-leader cannot start; auto-start launches a full lobby by itself
	e := mk("E", d.ps)
	h.riftLobbyMsg(e, &inMsg{M: "create", I: 5})
	h.riftLobbyMsg(e, &inMsg{M: "auto", On: 1})
	for i := 0; i < riftMaxLobby-1; i++ {
		x := mk("X"+itoa(i), d.ps)
		h.riftLobbyJoin(x, e.lobby.id, "")
	}
	if e.realm.rift == nil || len(h.lobbies) != 0 {
		t.Fatal("auto-start did not launch")
	}
}

// when the boss dies everybody gets the reward + the result message, and OK takes a player out at once
func TestRiftResultExit(t *testing.T) {
	riftFile = t.TempDir() + "/rift.json"
	lbFile = t.TempDir() + "/lb.json"
	riftTix = map[string]*riftTicket{}
	h := newHub()
	theHub = h
	h.realms[3] = newRealm(3)
	w := h.realms[3]
	d := riftDefs[5]
	mk := func(name string) *Player {
		p := wbTestPlayer(h, len(h.players)+1, name, w)
		p.ps, p.lv = d.ps, 130
		riftTix[riftKey(p)] = &riftTicket{N: 3, Day: 1 << 40, DN: 1, DD: 1 << 40}
		return p
	}
	a, b := mk("A"), mk("B")
	h.riftLobbyMsg(a, &inMsg{M: "create", I: 5})
	h.riftLobbyJoin(b, a.lobby.id, "")
	h.riftLobbyMsg(a, &inMsg{M: "start"})
	r := a.realm
	if r.rift == nil {
		t.Fatal("no run")
	}
	h.riftAddDmg(r, a, 700)
	h.riftAddDmg(r, b, 300)
	drain(a)
	drain(b)
	h.riftFinish(r, true)
	ra, rb := drain(a), drain(b)
	if !strings.Contains(ra, `"t":"wbrw"`) || !strings.Contains(ra, `"t":"rfr"`) || !strings.Contains(rb, `"t":"rfr"`) {
		t.Fatalf("missing reward / result:\n%s\n--\n%s", ra, rb)
	}
	h.onRift(a, &inMsg{M: "exit"})
	if a.realm == r || a.realm == nil {
		t.Fatal("A was not taken out")
	}
	if b.realm != r {
		t.Fatal("B left too")
	}
	if !strings.Contains(drain(a), `"x":1`) {
		t.Fatal("no leave message")
	}
}

// v5_575 STRIP MAP: 5 groups of 24 climbing in level, DEF raised for 5 players, a big boss, minions round the fighting boss
func TestRiftStripMap(t *testing.T) {
	riftFile = t.TempDir() + "/rift.json"
	riftTix = map[string]*riftTicket{}
	h := newHub()
	theHub = h
	h.realms[3] = newRealm(3)
	w := h.realms[3]
	d := &riftDefs[20]
	mk := func(name string) *Player {
		p := wbTestPlayer(h, len(h.players)+1, name, w)
		p.ps, p.lv = d.ps, d.lvl
		riftTix[riftKey(p)] = &riftTicket{N: 3, Day: 1 << 40, DN: 1, DD: 1 << 40}
		return p
	}
	team := []*Player{mk("A"), mk("B"), mk("C"), mk("D"), mk("E")}
	h.riftLaunch(d, team, nil)
	r := team[0].realm
	if r.rift == nil {
		t.Fatal("no run")
	}
	boss := r.mons[0]
	if !boss.boss || !boss.rift {
		t.Fatal("index 0 is not the boss")
	}
	// groups: 24 each, climbing levels, packs of 3, DEF x2.0, no respawn
	cnt := map[int]int{}
	lvl := map[int]int{}
	ymin, ymax := map[int]float64{}, map[int]float64{}
	minions := 0
	for _, m := range r.mons {
		if m.minion {
			minions++
			if !m.dead || !m.noresp {
				t.Fatal("minion slot must start dead")
			}
			continue
		}
		if m.boss {
			continue
		}
		cnt[m.rg]++
		lvl[m.rg] = m.lvl
		if !m.noresp {
			t.Fatal("group monster would respawn")
		}
		if x, y := riftStripClamp(m.x, m.y); x != m.x || y != m.y {
			t.Fatalf("group monster outside the strip: %v,%v", m.x, m.y)
		}
		if ymin[m.rg] == 0 || m.y < ymin[m.rg] {
			ymin[m.rg] = m.y
		}
		if m.y > ymax[m.rg] {
			ymax[m.rg] = m.y
		}
		base := newMonLv(d.wi, 0, m.x, m.y, -1, 0, m.lvl)
		if want := int(float64(base.def)*2.0 + .5); m.def != want {
			t.Fatalf("group %d def %d want %d", m.rg, m.def, want)
		}
		if len(m.grp) < 1 || len(m.grp) > 3 {
			t.Fatalf("pack size %d", len(m.grp))
		}
	}
	for g := 1; g <= riftGroups; g++ {
		if cnt[g] < 20 || cnt[g] != riftGroupSize {
			t.Fatalf("group %d has %d monsters", g, cnt[g])
		}
		if g > 1 && lvl[g] <= lvl[g-1] {
			t.Fatalf("level does not climb: group %d Lv%d, group %d Lv%d", g-1, lvl[g-1], g, lvl[g])
		}
		if g > 1 && ymax[g] >= ymin[g-1] { // group g lies further north (smaller y) than group g-1
			t.Fatalf("groups overlap: %d and %d", g-1, g)
		}
	}
	if lvl[riftGroups] >= boss.lvl || lvl[1] >= lvl[riftGroups] {
		t.Fatalf("levels %v boss %d", lvl, boss.lvl)
	}
	t.Logf("boss Lv%d, group levels %d %d %d %d %d, boss HP %.0f def %d", boss.lvl, lvl[1], lvl[2], lvl[3], lvl[4], lvl[5], boss.maxhp, boss.def)
	if minions != riftMinionSlot {
		t.Fatalf("%d minion slots", minions)
	}
	// boss: HP x12 x (1+.6*4) = x40.8 of a normal boss, DEF x2.4
	nb := newMon(d.wi, 0, 0, 0, d.bi, d.lvl)
	if want := nb.maxhp * 12 * 3.4; boss.maxhp < want*.999 || boss.maxhp > want*1.001 {
		t.Fatalf("boss HP %v want %v", boss.maxhp, want)
	}
	if want := int(float64(nb.def)*2.4 + .5); boss.def != want {
		t.Fatalf("boss def %d want %d", boss.def, want)
	}
	// the world message carries the strip and every monster's level
	wm := string(r.worldMsg())
	if !strings.Contains(wm, `"strip":{`) {
		t.Fatal("world message without strip")
	}
	// arrival and clamp
	for _, p := range team {
		if x, y := riftStripClamp(p.x, p.y); x != p.x || y != p.y {
			t.Fatalf("player starts outside the strip")
		}
	}
	if x, y := riftStripClamp(worldCentre+9999, worldCentre-99999); x != worldCentre+riftStripW2 || y != worldCentre-riftStripY2 {
		t.Fatalf("arena clamp %v %v", x, y)
	}
	if x, y := riftStripClamp(worldCentre-9999, worldCentre); x != worldCentre-riftStripW1 || y != worldCentre-riftStripY0 {
		t.Fatalf("corridor clamp %v %v", x, y)
	}
	// minions only come once the boss fights; then a wave each 8 s up to the cap
	h.riftStripTick(r, boss)
	for _, m := range r.mons {
		if m.minion && !m.dead {
			t.Fatal("minions before the boss fights")
		}
	}
	boss.hp -= 10 // a hit
	h.riftStripTick(r, boss)
	if r.rift.minOn != true {
		t.Fatal("minions not armed")
	}
	r.rift.minAt = time.Now().Add(-time.Second)
	got := h.riftSpawnMinions(r, boss)
	if len(got) != riftMinionBatch(5) {
		t.Fatalf("wave of %d", len(got))
	}
	for _, m := range got {
		if dd := dist(m.x, m.y, boss.x, boss.y); dd > 560 {
			t.Fatalf("minion %0.f from the boss", dd)
		}
		if m.def != int(float64(newMonLv(d.wi, 0, m.x, m.y, -1, 0, m.lvl).def)*2.0+.5) {
			t.Fatal("minion def not raised")
		}
	}
	for i := 0; i < 20; i++ {
		h.riftSpawnMinions(r, boss)
	}
	alive := 0
	for _, m := range r.mons {
		if m.minion && !m.dead {
			alive++
		}
	}
	if alive != riftMinionCap(5) {
		t.Fatalf("%d minions alive, cap %d", alive, riftMinionCap(5))
	}
	// a killed minion is replaced by the next wave, and stays dead on its own
	var victim *Mon
	for _, m := range r.mons {
		if m.minion && !m.dead {
			victim = m
			break
		}
	}
	r.kill(victim, team[0])
	r.simMon(victim, 100)
	if !victim.dead {
		t.Fatal("minion respawned by itself")
	}
	if n := len(h.riftSpawnMinions(r, boss)); n != 1 {
		t.Fatalf("replacement wave %d", n)
	}
	// wiping a group is announced once and counted
	for _, m := range r.mons {
		if m.rg == 2 {
			m.dead = true
		}
	}
	riftDrain(team[0])
	h.riftMonDown(r, &Mon{rg: 2})
	h.riftMonDown(r, &Mon{rg: 2})
	if r.rift.stage != 1 || !r.rift.cleared[1] {
		t.Fatalf("stage %d", r.rift.stage)
	}
	// boss dies: everything else vanishes, the result goes out
	boss.hp = 0
	r.kill(boss, team[0])
	h.riftKilled(r, boss)
	for _, m := range r.mons {
		if !m.dead {
			t.Fatal("a monster is still alive after the run")
		}
	}
	if got := strings.Join(riftDrain(team[1]), "|"); !strings.Contains(got, `"t":"rcl"`) || !strings.Contains(got, `"t":"rfr"`) {
		t.Fatalf("no clear / result message: %.200s", got)
	}
}

// the strip realm simulates without trouble: a player in group 1 gets attacked, snapshots and the world message are valid
func TestRiftStripSim(t *testing.T) {
	riftFile = t.TempDir() + "/rift.json"
	riftTix = map[string]*riftTicket{}
	h := newHub()
	theHub = h
	h.realms[3] = newRealm(3)
	w := h.realms[3]
	d := &riftDefs[10]
	p := wbTestPlayer(h, 1, "Solo", w)
	p.ps, p.lv = d.ps, d.lvl
	riftTix[riftKey(p)] = &riftTicket{N: 3, Day: 1 << 40, DN: 1, DD: 1 << 40}
	h.riftLaunch(d, []*Player{p}, nil)
	r := p.realm
	var m map[string]interface{}
	if err := json.Unmarshal(r.worldMsg(), &m); err != nil {
		t.Fatalf("world message is not JSON: %v", err)
	}
	mons := m["mons"].([]interface{})
	if want := 1 + riftGroups*riftGroupSize + riftMinionSlot; len(mons) != want {
		t.Fatalf("%d monsters in the world message, want %d", len(mons), want)
	}
	if e := mons[1].([]interface{}); len(e) != 10 {
		t.Fatalf("normal monster entry has %d fields, want 10 (with its level)", len(e))
	}
	g1 := riftGroupY(0)
	p.x, p.y = worldCentre, g1
	hurt := 0
	for i := 0; i < 300; i++ {
		for _, mo := range r.mons {
			r.simMon(mo, .1)
			if mo.atkFlag {
				hurt++
			}
		}
		_ = r.snapshot(p, i%10 == 0, 1, nil)
	}
	if hurt == 0 {
		t.Fatal("nobody in group 1 ever attacked the player standing in it")
	}
	for _, mo := range r.mons {
		if x, y := riftStripClamp(mo.x, mo.y); dist(x, y, mo.x, mo.y) > 300 {
			t.Fatalf("monster wandered far outside the strip: %.0f,%.0f", mo.x, mo.y)
		}
	}
}

// v5_576 admin /rifttickets: refill self, set a number, name, all
func TestRiftTicketCommand(t *testing.T) {
	riftFile = t.TempDir() + "/rift.json"
	riftTix = map[string]*riftTicket{}
	h := newHub()
	theHub = h
	a, b := riftTestPlayer(h, "Alice", 1), riftTestPlayer(h, "Bob", 1)
	riftGet(a).N, riftGet(b).N = 0, 0
	h.riftTicketCommand(a, []string{"/rifttickets"})
	if riftGet(a).N != riftTicketMax || riftGet(b).N != 0 {
		t.Fatal("self refill wrong")
	}
	h.riftTicketCommand(a, []string{"/rifttickets", "10"})
	if riftGet(a).N != 10 {
		t.Fatal("number alone did not set own tickets")
	}
	h.riftTicketCommand(a, []string{"/rifttickets", "bob", "7"})
	if riftGet(b).N != 7 {
		t.Fatal("named player not set")
	}
	h.riftTicketCommand(a, []string{"/rifttickets", "all"})
	if riftGet(a).N != riftTicketMax || riftGet(b).N != riftTicketMax {
		t.Fatal("all not refilled")
	}
}

// v5_577 the groups must be cleared in order: the gate of the first group that still has monsters stops every player.
func TestRiftGate(t *testing.T) {
	if !(riftGateMargin > riftGroupDepth && riftGateMargin < riftGroupGap-riftGroupDepth) {
		t.Fatalf("gate margin %v must lie between the group's far edge (%v) and the next group's near edge (%v)", riftGateMargin, riftGroupDepth, riftGroupGap-riftGroupDepth)
	}
	run := &riftRun{}
	gy, ok := riftGateY(run)
	if !ok || gy != riftGroupY(0)-riftGateMargin {
		t.Fatalf("gate of group 1: %v %v", gy, ok)
	}
	// every monster of group 1 stands south of its own gate, so all of them can be reached
	if riftGroupY(0)-riftGroupDepth < gy {
		t.Fatal("group 1 reaches past its own gate")
	}
	if _, y := riftPlayerClamp(run, worldCentre, riftGroupY(3)); y != gy {
		t.Fatalf("player ran past the gate: y %v want %v", y, gy)
	}
	if _, y := riftPlayerClamp(run, worldCentre, riftGroupY(0)); y != riftGroupY(0) {
		t.Fatalf("player inside group 1 was moved: %v", y)
	}
	run.cleared[0] = true
	if gy2, ok := riftGateY(run); !ok || gy2 != riftGroupY(1)-riftGateMargin {
		t.Fatalf("gate of group 2: %v %v", gy2, ok)
	}
	if _, y := riftPlayerClamp(run, worldCentre, riftGroupY(1)); y != riftGroupY(1) {
		t.Fatalf("group 2 not open after group 1 fell: %v", y)
	}
	for g := range run.cleared {
		run.cleared[g] = true
	}
	if _, ok := riftGateY(run); ok {
		t.Fatal("gate still closed with all groups down")
	}
	if _, y := riftPlayerClamp(run, worldCentre, worldCentre-riftBossY); y != worldCentre-riftBossY {
		t.Fatalf("boss arena closed after all groups: %v", y)
	}
	// the player cannot slip past the gate by clearing group 3 first
	run = &riftRun{}
	run.cleared[2] = true
	if gy3, _ := riftGateY(run); gy3 != riftGroupY(0)-riftGateMargin {
		t.Fatalf("an out-of-order clear opened the gate: %v", gy3)
	}
}

// v5_578 the members of a raid that starts end up in one party.
func TestRiftAutoParty(t *testing.T) {
	h := newHub()
	mk := func(name string) *Player {
		h.nextID++
		p := &Player{id: h.nextID, name: name, out: make(chan []byte, 256), joined: true, email: name + "@x"}
		h.players[p.id] = p
		return p
	}
	a, b, c, d := mk("Aa"), mk("Bb"), mk("Cc"), mk("Dd")
	// nobody in a party: a new Rift party, the leader (team[0]) leads
	h.riftAutoParty([]*Player{a, b, c})
	if a.party == nil || a.party != b.party || a.party != c.party || a.party.leader != a || len(a.party.members) != 3 || a.party.kind != partyRift {
		t.Fatalf("party not formed: %+v", a.party)
	}
	// d is alone, c is in a party with a and b: d joins that party, nobody is moved out of it
	h.riftAutoParty([]*Player{b, d})
	if d.party != a.party || len(a.party.members) != 4 {
		t.Fatalf("d did not join: %d members", len(a.party.members))
	}
	// a player of another party stays there
	e := mk("Ee")
	f := mk("Ff")
	h.riftAutoParty([]*Player{e, f}) // e leads a new party with f
	g := mk("Gg")
	h.riftAutoParty([]*Player{a, g, e})
	if e.party == a.party || g.party != a.party {
		t.Fatal("a player was pulled out of his own party, or the lone player was left out")
	}
	// full party: the extra player is left out, nothing breaks
	x := mk("Xx")
	h.riftAutoParty([]*Player{a, x}) // a's party has 5 seats now (a b c d g)
	if x.party != nil {
		t.Fatal("joined a full party")
	}
	h.riftAutoParty([]*Player{x}) // one player: nothing
}

// v5_579 a player may leave the raid while it is running: back to the old world at once, the others fight on, no reward for the one who left.
func TestRiftLeaveMidRun(t *testing.T) {
	riftFile = t.TempDir() + "/rift.json"
	lbFile = t.TempDir() + "/lb.json"
	riftTix = map[string]*riftTicket{}
	h := newHub()
	theHub = h
	h.realms[3] = newRealm(3)
	w := h.realms[3]
	d := riftDefs[5]
	mk := func(name string) *Player {
		p := wbTestPlayer(h, len(h.players)+1, name, w)
		p.ps, p.lv = d.ps, 130
		riftTix[riftKey(p)] = &riftTicket{N: 3, Day: 1 << 40, DN: 1, DD: 1 << 40}
		return p
	}
	a, b := mk("A"), mk("B")
	h.riftLobbyMsg(a, &inMsg{M: "create", I: 5})
	h.riftLobbyJoin(b, a.lobby.id, "")
	h.riftLobbyMsg(a, &inMsg{M: "start"})
	r := a.realm
	if r.rift == nil || b.realm != r {
		t.Fatal("no run")
	}
	h.riftAddDmg(r, a, 700)
	h.riftAddDmg(r, b, 300)
	drain(a)
	drain(b)
	h.onRift(b, &inMsg{M: "exit"}) // Leave Raid while the boss is alive
	if b.realm == r || b.realm == nil {
		t.Fatal("B was not taken out")
	}
	if a.realm != r || r.rift.done {
		t.Fatal("the run must go on for A")
	}
	if !strings.Contains(drain(b), `"x":1`) {
		t.Fatal("B got no leave message")
	}
	if !strings.Contains(drain(a), "B left the raid.") {
		t.Fatal("A was not told")
	}
	if riftGet(b).N != 2 {
		t.Fatalf("ticket refunded: %d", riftGet(b).N)
	}
	h.riftFinish(r, true)
	if rb := drain(b); strings.Contains(rb, `"t":"wbrw"`) || strings.Contains(rb, `"t":"rfr"`) {
		t.Fatal("B got a reward / result after leaving")
	}
	if ra := drain(a); !strings.Contains(ra, `"t":"wbrw"`) {
		t.Fatal("A got no reward")
	}
	// the last player leaving ends the run for good
	h.onRift(a, &inMsg{M: "exit"})
	if a.realm == nil || a.realm.rift != nil {
		t.Fatal("A was not taken out")
	}
}

// v5_580 the raid party: nobody can leave it from inside the raid, and everybody is taken out of it when they leave the raid or the raid ends.
func TestRiftRaidPartyLeave(t *testing.T) {
	riftFile = t.TempDir() + "/rift.json"
	lbFile = t.TempDir() + "/lb.json"
	riftTix = map[string]*riftTicket{}
	h := newHub()
	theHub = h
	h.realms[3] = newRealm(3)
	w := h.realms[3]
	d := riftDefs[5]
	mk := func(name string) *Player {
		p := wbTestPlayer(h, len(h.players)+1, name, w)
		p.ps, p.lv = d.ps, 130
		riftTix[riftKey(p)] = &riftTicket{N: 3, Day: 1 << 40, DN: 1, DD: 1 << 40}
		return p
	}
	a, b, c := mk("A"), mk("B"), mk("C")
	h.riftLobbyMsg(a, &inMsg{M: "create", I: 5})
	h.riftLobbyJoin(b, a.lobby.id, "")
	h.riftLobbyJoin(c, a.lobby.id, "")
	h.riftLobbyMsg(a, &inMsg{M: "start"})
	r := a.realm
	if r.rift == nil || r.rift.party == nil || a.party != r.rift.party || b.party != a.party || c.party != a.party {
		t.Fatal("no raid party")
	}
	drain(a)
	drain(b)
	drain(c)
	// inside the raid nobody can leave the party, be kicked out of it, or have it disbanded
	h.onParty(b, &inMsg{M: "leave"})
	if b.party == nil || !strings.Contains(drain(b), "cannot leave the raid party") {
		t.Fatal("B left the party from inside the raid")
	}
	h.onParty(a, &inMsg{M: "kick", Name: "B"})
	if b.party == nil {
		t.Fatal("B was kicked out of the party from inside the raid")
	}
	h.onParty(a, &inMsg{M: "disband"})
	if a.party == nil || b.party == nil || c.party == nil {
		t.Fatal("the party was disbanded during the raid")
	}
	// Leave raid: B is out of the raid AND out of the party; the others stay in both
	h.onRift(b, &inMsg{M: "exit"})
	if b.realm == r || b.party != nil {
		t.Fatalf("B still in the raid or the party after leaving the raid (party %v)", b.party)
	}
	if !strings.Contains(drain(b), "taken out of the raid party") {
		t.Fatal("B was not told")
	}
	if a.party == nil || a.party != c.party || len(a.party.members) != 2 {
		t.Fatal("A and C must stay in the party")
	}
	if !strings.Contains(drain(a), "B left the raid and the raid party.") {
		t.Fatal("A was not told")
	}
	// the world map is a way out too (it goes through leaveRealm)
	h.leaveRealm(c)
	h.enterRealm(c, 3)
	if c.party != nil || a.party != nil {
		t.Fatal("C is out of the raid: the party of two must be gone")
	}
	// the raid ends: everybody who is still inside is taken out of the party
	x, y := mk("X"), mk("Y")
	h.riftLobbyMsg(x, &inMsg{M: "create", I: 5})
	h.riftLobbyJoin(y, x.lobby.id, "")
	h.riftLobbyMsg(x, &inMsg{M: "start"})
	r2 := x.realm
	if r2.rift == nil || x.party == nil || x.party != y.party {
		t.Fatal("second raid party missing")
	}
	h.riftAddDmg(r2, x, 600)
	h.riftAddDmg(r2, y, 400)
	h.riftFinish(r2, true)
	if x.party == nil || y.party == nil {
		t.Fatal("the party must last until the raid is closed")
	}
	h.riftClose(r2)
	if x.party != nil || y.party != nil || x.realm == r2 || y.realm == r2 {
		t.Fatal("after the raid everybody must be out of the raid and the party")
	}
	// a player who is already in ANOTHER party is not touched by the raid and can leave that party as usual
	p1, other, m1, m2 := mk("P1"), mk("Other"), mk("M1"), mk("M2")
	h.riftAutoParty([]*Player{p1, other}) // p1 + other: an ordinary party
	h.riftAutoParty([]*Player{m1, m2})    // m1 + m2: this one holds most of the raid team and becomes the raid party
	pOwn := p1.party
	h.riftLobbyMsg(m1, &inMsg{M: "create", I: 5})
	h.riftLobbyJoin(m2, m1.lobby.id, "")
	h.riftLobbyJoin(p1, m1.lobby.id, "")
	h.riftLobbyMsg(m1, &inMsg{M: "start"})
	if m1.realm == nil || m1.realm.rift == nil || p1.realm != m1.realm {
		t.Fatal("third raid did not start")
	}
	if p1.party != pOwn || p1.party == m1.realm.rift.party {
		t.Fatal("p1 must stay in its own party")
	}
	if h.riftPartyLocked(p1) {
		t.Fatal("p1 is not in the raid party and must not be locked")
	}
	h.onParty(p1, &inMsg{M: "leave"})
	if p1.party != nil {
		t.Fatal("p1 could not leave its own party")
	}
}

// v5_580 Rift rewards: bigger than the World Boss table; the top 3 and the last hit get extra rewards that add up.
func TestRiftRewards(t *testing.T) {
	wi := riftDefs[5].wi
	base := wbRewardFor(wi, 1, false, false, true)
	ind := riftRewardFor(wi, 1, 0, false, true)
	if ind.C != int64(float64(base.C)*riftIndMul+0.5) || ind.O < base.O*2 || ind.P != base.P*riftItemMul || ind.E != base.E*riftItemMul || len(ind.GL) != 0 {
		t.Fatalf("individual reward wrong: %+v (base %+v)", ind, base)
	}
	top1 := riftRewardFor(wi, 1, 1, false, true)
	top2 := riftRewardFor(wi, 1, 2, false, true)
	top3 := riftRewardFor(wi, 1, 3, false, true)
	if !(top1.C > top2.C && top2.C > top3.C && top3.C > ind.C) {
		t.Fatalf("top 3 coins must fall from #1 to #3 and beat the individual reward: %d %d %d %d", top1.C, top2.C, top3.C, ind.C)
	}
	if len(top1.GL) != 1 || top1.GL[0] != 3 || len(top2.GL) != 1 || len(top3.GL) != 1 || top1.E <= ind.E {
		t.Fatalf("top 3 must get a gear piece (#1 Legendary) and eggs: %+v %+v %+v", top1, top2, top3)
	}
	last := riftRewardFor(wi, 1, 0, true, true)
	if last.C <= ind.C || len(last.GL) != 1 || last.GL[0] < 2 || last.TP <= ind.TP {
		t.Fatalf("last hit reward wrong: %+v", last)
	}
	both := riftRewardFor(wi, 3, 1, true, true) // best damage tier + #1 + last hit: everything adds up (3 gear pieces)
	if len(both.GL) != 3 || both.C <= top1.C {
		t.Fatalf("bonuses must add up: %+v", both)
	}
	// time ran out: coins and ore only, still bigger than before; no bonuses
	lost := riftRewardFor(wi, 1, 1, true, false)
	if lost.C <= wbRewardFor(wi, 1, false, false, false).C || len(lost.GL) != 0 || lost.E != 0 {
		t.Fatalf("failed run reward wrong: %+v", lost)
	}
	// the World Boss table itself is untouched (no gear list)
	if wb := wbRewardFor(wi, 3, true, true, true); len(wb.GL) != 0 || wb.G != 2 {
		t.Fatalf("World Boss reward changed: %+v", wb)
	}
}

// v5_580 in a finished run the last hit and the top 3 are paid even under the minimum damage share, and a player who left does not take a top-3 place.
func TestRiftTop3LastHitPaid(t *testing.T) {
	riftFile = t.TempDir() + "/rift.json"
	lbFile = t.TempDir() + "/lb.json"
	riftTix = map[string]*riftTicket{}
	h := newHub()
	theHub = h
	h.realms[3] = newRealm(3)
	w := h.realms[3]
	d := riftDefs[5]
	mk := func(name string) *Player {
		p := wbTestPlayer(h, len(h.players)+1, name, w)
		p.ps, p.lv = d.ps, 130
		riftTix[riftKey(p)] = &riftTicket{N: 3, Day: 1 << 40, DN: 1, DD: 1 << 40}
		return p
	}
	a, b, c, e := mk("A"), mk("B"), mk("C"), mk("E")
	h.riftLobbyMsg(a, &inMsg{M: "create", I: 5})
	h.riftLobbyJoin(b, a.lobby.id, "")
	h.riftLobbyJoin(c, a.lobby.id, "")
	h.riftLobbyJoin(e, a.lobby.id, "")
	h.riftLobbyMsg(a, &inMsg{M: "start"})
	r := a.realm
	h.riftAddDmg(r, a, 5000) // #1 (leaves before the end)
	h.riftAddDmg(r, b, 3000) // #2 -> top 1 of those inside
	h.riftAddDmg(r, c, 1990)
	h.riftAddDmg(r, e, 10) // under 2% but makes the last hit
	for _, p := range []*Player{a, b, c, e} {
		drain(p)
	}
	h.onRift(a, &inMsg{M: "exit"}) // A leaves: no reward, no top-3 place
	h.riftFinish(r, true)
	if strings.Contains(drain(a), `"t":"wbrw"`) {
		t.Fatal("A left but got a reward")
	}
	rb, rc, re := drain(b), drain(c), drain(e)
	if !strings.Contains(rb, "Top 1 damage bonus") || !strings.Contains(rc, "Top 2 damage bonus") {
		t.Fatalf("top places must count only the players inside:\nB: %s\nC: %s", rb, rc)
	}
	if !strings.Contains(re, "Last hit bonus") || !strings.Contains(re, `"t":"wbrw"`) {
		t.Fatalf("E made the last hit and must be paid under the minimum share: %s", re)
	}
}

// v5_581 FIRST CLEAR: paid once per account and rift (also under the minimum share), remembered in rift.json, not paid again.
func TestRiftFirstClear(t *testing.T) {
	riftFile = t.TempDir() + "/rift.json"
	lbFile = t.TempDir() + "/lb.json"
	riftTix = map[string]*riftTicket{}
	h := newHub()
	theHub = h
	h.realms[3] = newRealm(3)
	w := h.realms[3]
	d := riftDefs[5]
	mk := func(name string) *Player {
		p := wbTestPlayer(h, len(h.players)+1, name, w)
		p.ps, p.lv = d.ps, 130
		riftTix[riftKey(p)] = &riftTicket{N: 5, Day: 1 << 40, DN: 1, DD: 1 << 40}
		return p
	}
	a, b := mk("A"), mk("B")
	run := func() (string, string) {
		h.riftLobbyMsg(a, &inMsg{M: "create", I: 5})
		h.riftLobbyJoin(b, a.lobby.id, "")
		h.riftLobbyMsg(a, &inMsg{M: "start"})
		r := a.realm
		h.riftAddDmg(r, a, 9990)
		h.riftAddDmg(r, b, 10) // 0.1%: under the minimum share
		drain(a)
		drain(b)
		h.riftFinish(r, true)
		ra, rb := drain(a), drain(b)
		h.riftClose(r)
		return ra, rb
	}
	ra, rb := run()
	if !strings.Contains(ra, "FIRST CLEAR bonus") || !strings.Contains(rb, "FIRST CLEAR bonus") {
		t.Fatalf("both must get the first clear reward (also under the minimum share):\nA: %s\nB: %s", ra, rb)
	}
	if !riftGet(a).cleared(d.lvl) || !riftGet(b).cleared(d.lvl) {
		t.Fatal("first clear not recorded")
	}
	m := map[string]*riftTicket{}
	bs, err := os.ReadFile(riftFile)
	if err != nil || json.Unmarshal(bs, &m) != nil || !m[riftKey(a)].cleared(d.lvl) {
		t.Fatalf("rift.json does not hold the first clear: %v %s", err, bs)
	}
	ra, _ = run()
	if strings.Contains(ra, "FIRST CLEAR bonus") {
		t.Fatal("first clear paid twice")
	}
	// another rift is a new first clear; the list marks the open ones
	if riftGet(a).cleared(riftDefs[6].lvl) {
		t.Fatal("another rift must still be open")
	}
	// a boss that was not killed never pays it
	rw := &wbRew{G: -1}
	riftFirstClearAdd(rw, d.wi)
	if rw.C <= 0 || len(rw.GL) != 1 || rw.E != riftFirstClear.eggs {
		t.Fatalf("first clear reward wrong: %+v", rw)
	}
}

// v5_583: the + of an empty slot: the picker lists online players, a member invites, the invitee accepts (no password needed) or declines
func TestRiftLobbyInvite(t *testing.T) {
	h := newHub()
	riftTix = map[string]*riftTicket{}
	d := riftDefs[5]
	a := riftTestPlayer(h, "Alice", d.ps+10)
	b := riftTestPlayer(h, "Bob", d.ps)
	c := riftTestPlayer(h, "Cy", d.ps-1) // PS too low
	e := riftTestPlayer(h, "Eve", d.ps+5)
	g := riftTestPlayer(h, "Gus", d.ps+5)
	g.realm.rift = &riftRun{} // inside a run
	riftDrain(a)

	h.riftLobbyMsg(a, &inMsg{M: "invite", I: b.id}) // no lobby yet
	if b.rinv != nil {
		t.Fatal("invited without a lobby")
	}
	h.riftLobbyMsg(a, &inMsg{M: "create", I: 5, W: 1, Name: "secret"}) // Private: an invite must skip the password
	riftDrain(a)

	h.riftLobbyMsg(a, &inMsg{M: "cands"})
	var cm struct {
		T string          `json:"t"`
		A [][]interface{} `json:"a"`
		F [][]interface{} `json:"f"`
		C [][]interface{} `json:"c"`
	}
	got := false
	for _, s := range riftDrain(a) {
		if strings.Contains(s, `"rfc"`) {
			got = json.Unmarshal([]byte(s), &cm) == nil
		}
	}
	if !got || len(cm.A) != 4 || len(cm.F) != 0 || len(cm.C) != 0 {
		t.Fatalf("candidates wrong: %+v", cm)
	}
	why := map[string]string{}
	for _, r := range cm.A {
		why[r[1].(string)], _ = r[5].(string)
	}
	if why["Bob"] != "" || why["Eve"] != "" || why["Cy"] != "PS too low" || why["Gus"] != "In a run" {
		t.Fatalf("reasons wrong: %v", why)
	}
	if cm.A[len(cm.A)-1][5] == "" {
		t.Fatal("players who cannot join must be listed last")
	}

	h.riftLobbyMsg(a, &inMsg{M: "invite", I: c.id}) // refused: PS
	h.riftLobbyMsg(a, &inMsg{M: "invite", I: g.id}) // refused: in a run
	if c.rinv != nil || g.rinv != nil {
		t.Fatal("invited somebody who cannot join")
	}
	h.riftLobbyMsg(a, &inMsg{M: "invite", I: b.id})
	if b.rinv == nil {
		t.Fatal("invite not stored")
	}
	inv := false
	for _, s := range riftDrain(b) {
		inv = inv || (strings.Contains(s, `"rfv"`) && strings.Contains(s, `"f":"Alice"`))
	}
	if !inv {
		t.Fatal("invitee got no rfv message")
	}
	h.riftLobbyMsg(b, &inMsg{M: "invyes"})
	if b.lobby != a.lobby || len(a.lobby.members) != 2 || b.rinv != nil {
		t.Fatal("accepting did not seat the invitee")
	}
	h.riftLobbyMsg(b, &inMsg{M: "cands"}) // a member sees the picker too, and Bob is no candidate any more
	h.riftLobbyMsg(b, &inMsg{M: "invite", I: e.id})
	h.riftLobbyMsg(e, &inMsg{M: "invno"})
	if e.lobby != nil || e.rinv != nil {
		t.Fatal("declining joined the raid")
	}
	h.riftLobbyMsg(a, &inMsg{M: "invite", I: e.id})
	e.rinv.at = time.Now().Add(-time.Minute) // expired
	h.riftLobbyMsg(e, &inMsg{M: "invyes"})
	if e.lobby != nil {
		t.Fatal("an expired invite was accepted")
	}
	h.riftLobbyMsg(e, &inMsg{M: "invyes"}) // nothing pending: harmless
	// the raid closes before the invite is answered
	h.riftLobbyMsg(b, &inMsg{M: "leave"})
	h.riftLobbyMsg(a, &inMsg{M: "invite", I: e.id})
	h.riftLobbyMsg(a, &inMsg{M: "leave"})
	h.riftLobbyMsg(e, &inMsg{M: "invyes"})
	if e.lobby != nil || len(h.lobbies) != 0 {
		t.Fatal("joined a closed raid")
	}
}

// v5_587: the first-clear reward shown in the Raid window (row [10] of "rfl") is exactly what riftFirstClearAddD pays, for every Rift and Dungeon.
func TestRiftFirstClearView(t *testing.T) {
	for i, d := range riftDefs {
		v := riftFirstClearView(d)
		w := &wbRew{G: -1}
		riftFirstClearAddD(d.dg, w, d.wi)
		if v.C != w.C || v.O != w.O || v.P != w.P || v.TP != w.TP || v.E != w.E || len(v.GL) != len(w.GL) {
			t.Fatalf("def %d: view %+v differs from the paid reward %+v", i, v, w)
		}
		if v.C <= 0 || v.O <= 0 || v.P <= 0 || v.TP <= 0 || v.E <= 0 || len(v.GL) != 1 {
			t.Fatalf("def %d: first clear view is empty: %+v", i, v)
		}
	}
}

// v5_587: the other rewards of the Raid window: damage reward, top damage rows (3 / 5), last hit, medium boss only for a Dungeon.
func TestRiftRewardView(t *testing.T) {
	for i, d := range riftDefs {
		v := riftRewardView(d)
		if len(v) != 4 {
			t.Fatalf("def %d: view has %d parts", i, len(v))
		}
		want := 3
		if d.dg {
			want = 5
		}
		if ts, ok := v[1].([]interface{}); !ok || len(ts) != want {
			t.Fatalf("def %d: top damage rows %v, want %d", i, v[1], want)
		}
		if (v[3] != nil) != d.dg {
			t.Fatalf("def %d: medium boss row %v (dungeon %v)", i, v[3], d.dg)
		}
		ind := riftRewardForD(d.dg, d.wi, 3, 0, false, true, false)
		if row, ok := v[0].([]interface{}); !ok || row[0].(int64) != ind.C || row[1].(int64) != ind.O {
			t.Fatalf("def %d: damage reward row %v does not match %+v", i, v[0], ind)
		}
	}
}

// v5_587: the compact reward row of the result window.
func TestRiftRewRow(t *testing.T) {
	r := riftRewRow(&wbRew{C: 5, O: 6, P: 7, TP: 8, E: 9})
	if len(r) != 6 || r[0].(int64) != 5 || r[1].(int64) != 6 || r[2].(int) != 7 || r[3].(int) != 8 || r[4].(int) != 9 {
		t.Fatalf("row %v", r)
	}
	if gl, ok := r[5].([]int); !ok || gl == nil || len(gl) != 0 {
		t.Fatalf("gear must be an empty list, not null: %v", r[5])
	}
}

// v5_587 a Dungeon Raid always gets a Dungeon party (15 seats), also with only 2-5 players; a Rift keeps the Rift party. A Rift party that hosts a Dungeon Raid is turned into a Dungeon party.
func TestDungeonAutoPartyKind(t *testing.T) {
	h := newHub()
	mk := func(name string) *Player {
		h.nextID++
		p := &Player{id: h.nextID, name: name, out: make(chan []byte, 256), joined: true, email: name + "@x"}
		h.players[p.id] = p
		return p
	}
	a, b, c := mk("Aa"), mk("Bb"), mk("Cc")
	pt := h.riftAutoPartyD([]*Player{a, b, c}, true)
	if pt == nil || pt.kind != partyDungeon || pt.capacity() != partyMaxDungeon || len(pt.members) != 3 {
		t.Fatalf("a Dungeon Raid of 3 must form a Dungeon party: %+v", pt)
	}
	d, e := mk("Dd"), mk("Ee")
	pr := h.riftAutoPartyD([]*Player{d, e}, false)
	if pr == nil || pr.kind != partyRift || pr.capacity() != partyMaxRift {
		t.Fatalf("a Rift of 2 must form a Rift party: %+v", pr)
	}
	f := mk("Ff")
	pd := h.riftAutoPartyD([]*Player{d, e, f}, true) // the Rift party of d + e hosts a Dungeon Raid
	if pd != pr || pr.kind != partyDungeon || f.party != pr || len(pr.members) != 3 {
		t.Fatalf("the hosting Rift party must become a Dungeon party: %+v", pr)
	}
}
