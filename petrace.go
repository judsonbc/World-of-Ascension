package main

// v5_618 PET RACES: lobbies and a live race between players. The server moves the pets; clients only draw.
// Client -> {"t":"prc","w":op,"i":lobby,"lv":strength}  op 0 list, 1 create, 2 join, 3 leave, 4 start (leader).

import (
	"math"
	"math/rand"
)

const petRaceMax = 6

// v5_620 the track is the Rift strip: progress 0 = start pad, 1 = far wall of the boss arena.
func petAt(y float64) float64 { return (y - riftStripY0) / (riftStripY2 - riftStripY0) }

type petRacer struct {
	p         *Player
	name, pet string
	boost     float64
	lv, ps    int
	x, sp     float64
	place     int
	next      int // next monster in this lane
	ob        []float64
	stun, hop float64    // seconds left knocked down / jumping
	after     bool       // v5_622 still has to jump over the monster that knocked it down
	f         *paFighter // v5_664 Pet Arena only
}
type petRoom struct {
	id, mapI, tick, done int
	on                   bool
	auto                 bool
	ar                   bool        // v5_664 true = Pet Arena fight, false = race
	ev                   [][4]int    // v5_664 hits since the last message: from, to, amount, kind
	slam                 float64     // seconds until the boss slams (0 = idle)
	r                    []*petRacer // r[0] is the leader while waiting
}

func (h *Hub) petRoomOf(p *Player) (*petRoom, int) {
	for _, m := range h.petRooms {
		for i, q := range m.r {
			if q.p == p {
				return m, i
			}
		}
	}
	return nil, -1
}

// v5_624 every lane has its own monsters at random spots: same count for everyone, one in each equal slice of the corridor.
const petMonsters = 8

func petScatter() []float64 {
	lo, hi := 0.08, petAt(riftStripY1)-0.02
	step := (hi - lo) / petMonsters
	o := make([]float64, petMonsters)
	for k := range o {
		o[k] = lo + (float64(k)+0.15+0.7*rand.Float64())*step
	}
	return o
}

func (m *petRoom) msg(t string) map[string]interface{} {
	list := []map[string]interface{}{}
	for _, q := range m.r {
		id := 0
		if q.p != nil {
			id = q.p.id
		}
		if m.ar {
			o := map[string]interface{}{"id": id, "n": q.name, "pet": q.pet, "pl": q.place, "lv": q.lv, "ps": q.ps}
			if f := q.f; f != nil {
				o["x"], o["y"], o["h"], o["mh"], o["foe"] = math.Round(f.x), math.Round(f.y), f.hp, f.max, f.foe
				o["st"], o["rg"] = f.stun > 0, f.rage > 0
			}
			list = append(list, o)
			continue
		}
		list = append(list, map[string]interface{}{"id": id, "n": q.name, "pet": q.pet, "x": q.x, "pl": q.place, "st": q.stun > 0, "hp": q.hop > 0, "lv": q.lv, "ps": q.ps, "ob": q.ob})
	}
	if m.ar {
		ev := m.ev
		if ev == nil {
			ev = [][4]int{}
		}
		return map[string]interface{}{"t": t, "id": m.id, "r": list, "ar": true, "auto": m.auto, "ev": ev, "s": math.Max(0, float64(m.tick)/tickHz), "rush": paRush, "limit": paLimit}
	}
	d := &riftDefs[m.mapI]
	return map[string]interface{}{"t": t, "id": m.id, "r": list, "strip": riftStripShape(riftGeo), "auto": m.auto, "map": d.name, "wi": d.wi, "bi": d.bi, "sw": m.slam > 0,
		"arena": petAt(riftStripY1), "boss": petAt(riftBossY), "wide": riftStripW2 / riftStripW1}
}

func (m *petRoom) push(t string) {
	for _, q := range m.r {
		if q.p != nil {
			o := m.msg(t)
			o["you"] = q.p.id
			q.p.send(jsonBytes(o))
		}
	}
	m.ev = nil // each hit is sent once
}

func (h *Hub) petRaceList(p *Player) {
	if m, _ := h.petRoomOf(p); m != nil {
		o := m.msg("prl")
		o["you"] = p.id
		p.send(jsonBytes(o))
		return
	}
	rooms := []map[string]interface{}{}
	for _, m := range h.petRooms {
		if !m.on && len(m.r) < petRaceMax {
			rooms = append(rooms, map[string]interface{}{"id": m.id, "n": m.r[0].name, "c": len(m.r), "ar": m.ar})
		}
	}
	p.send(jsonBytes(map[string]interface{}{"t": "prs", "rooms": rooms}))
}

func (h *Hub) petRaceLeave(p *Player) {
	m, i := h.petRoomOf(p)
	if m == nil {
		return
	}
	if m.on {
		m.r[i].p = nil // the pet keeps running
		return
	}
	m.r = append(m.r[:i], m.r[i+1:]...)
	if len(m.r) == 0 {
		delete(h.petRooms, m.id)
		return
	}
	m.push("prl")
}

func (h *Hub) onPetRace(p *Player, in *inMsg) {
	m, i := h.petRoomOf(p)
	me := &petRacer{p: p, name: p.name, pet: p.pet, boost: float64(clampI(in.Lv, 0, 100)) / 1000, lv: p.lv, ps: p.ps}
	switch in.W {
	case 1, 2:
		if m != nil {
			break
		}
		if p.pet == "" {
			p.sysMsg("Summon a pet first.")
			return
		}
		if in.W == 1 {
			if h.petRooms == nil {
				h.petRooms = map[int]*petRoom{}
			}
			h.petRoomSeq++
			h.petRooms[h.petRoomSeq] = &petRoom{id: h.petRoomSeq, mapI: rand.Intn(len(riftDefs)), ar: in.I == 1, r: []*petRacer{me}}
		} else if to := h.petRooms[in.I]; to != nil && !to.on && len(to.r) < petRaceMax {
			to.r = append(to.r, me)
			to.push("prl")
			if to.auto && len(to.r) == petRaceMax {
				to.start()
			}
			return
		}
	case 3:
		h.petRaceLeave(p)
	case 4:
		if m != nil && i == 0 && !m.on && len(m.r) > 1 {
			m.start()
			return
		}
	case 5: // who can be invited
		list := []map[string]interface{}{}
		for _, q := range h.players {
			if in2, _ := h.petRoomOf(q); q != p && q.joined && q.pet != "" && in2 == nil && len(list) < 30 {
				list = append(list, map[string]interface{}{"id": q.id, "n": q.name, "lv": q.lv, "ps": q.ps})
			}
		}
		p.send(jsonBytes(map[string]interface{}{"t": "prk", "a": list}))
		return
	case 6: // invite player in.I
		for _, q := range h.players {
			if m != nil && !m.on && q.id == in.I {
				q.send(jsonBytes(map[string]interface{}{"t": "pri", "id": m.id, "n": p.name, "ar": m.ar}))
			}
		}
		return
	case 7:
		if m != nil && i == 0 {
			m.auto = !m.auto
			m.push("prl")
			return
		}
	}
	h.petRaceList(p)
}

// run moves one tick: monster groups can knock a pet down, the boss slams the arena, and pets behind catch up.
func (m *petRoom) run(dt float64) {
	lead := 0.0
	for _, q := range m.r {
		if q.x > lead {
			lead = q.x
		}
	}
	slam := false
	if m.slam > 0 {
		m.slam -= dt
		slam = m.slam <= 0
	} else if lead >= petAt(riftStripY1) && m.tick%(3*tickHz) == 0 {
		m.slam = 1.2 // the warning every client shows
	}
	for _, q := range m.r {
		q.stun, q.hop = q.stun-dt, q.hop-dt
		if q.after && q.stun <= 0 {
			q.after, q.hop = false, 0.6
		}
		if q.place > 0 {
			continue
		}
		if slam && q.x >= petAt(riftStripY1) && rand.Float64() < 0.5 {
			q.stun = 1.5
		}
		if q.stun > 0 {
			continue
		}
		if q.sp == 0 || m.tick%tickHz == 0 {
			q.sp = (1 + q.boost) * (0.7 + 0.6*rand.Float64()) / 30
		}
		catch := (lead - q.x) * 2
		if catch > 0.35 {
			catch = 0.35
		}
		q.x += q.sp * (1 + catch) * dt
		if q.next < len(q.ob) && q.x >= q.ob[q.next]-0.009 { // stops or jumps BEFORE it reaches the monster
			q.next++
			if rand.Float64() < 0.4 {
				q.stun, q.after = 0.8+rand.Float64(), true
			} else {
				q.hop = 0.6
			}
		}
		if q.x >= 1 {
			m.done++
			q.x, q.place = 1, m.done
		}
	}
}

func (m *petRoom) start() {
	if m.ar {
		m.arenaStart()
	} else {
		for m.mapI = rand.Intn(len(riftDefs)); riftDefs[m.mapI].dg; { // Rift maps only
			m.mapI = rand.Intn(len(riftDefs))
		}
		for _, q := range m.r {
			q.ob = petScatter()
		}
	}
	m.on, m.tick = true, -5*tickHz // v5_654 5 s countdown (keep equal to petRaceCount in the client)
	m.push("prg")
}

// petRaceStep runs every server tick: about 35-45 s from start to finish.
func (h *Hub) petRaceStep(dt float64) {
	for id, m := range h.petRooms {
		if !m.on {
			continue
		}
		m.tick++
		if m.tick <= 0 {
			continue
		}
		over := false
		if m.ar {
			over = m.arena(dt)
		} else {
			m.run(dt)
			over = m.done == len(m.r)
		}
		if over {
			m.push("prf")
			delete(h.petRooms, id)
		} else if m.tick%2 == 0 {
			m.push("prg")
		}
	}
}
