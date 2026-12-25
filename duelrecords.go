package main

// DUEL RECORDS (v5_647). Wins, losses and draws per ACCOUNT (email) in duels.json inside the data folder (flushed every 5 s when something changed).
// Only a duel that got past the countdown counts. A loss = died, yielded, left the ring, gave up (/duel end), changed world or disconnected.
// A draw = the 3 minutes ran out. "/duel record [name]" shows a record.

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"
)

var duelFile = "data/duels.json"

func duelInitPath(dir string) { duelFile = filepath.Join(dir, "duels.json") }

type duelRec struct {
	Name string `json:"n"`
	W    int    `json:"w,omitempty"`
	L    int    `json:"l,omitempty"`
	D    int    `json:"d,omitempty"`
}

func (r duelRec) String() string {
	return fmt.Sprintf("%d won, %d lost, %d drawn", r.W, r.L, r.D)
}

type DuelBook struct {
	mu    sync.Mutex
	wmu   sync.Mutex
	m     map[string]*duelRec // email -> record
	dirty bool
}

// duels starts empty and unsaved (tests); main() replaces it with loadDuels().
var duels = &DuelBook{m: map[string]*duelRec{}}

func loadDuels() *DuelBook {
	d := &DuelBook{m: map[string]*duelRec{}}
	if b, err := os.ReadFile(duelFile); err == nil {
		var m map[string]*duelRec
		if json.Unmarshal(b, &m) == nil && m != nil {
			d.m = m
		} else {
			os.Rename(duelFile, duelFile+".bad") // keep an unreadable file instead of writing over it
		}
	}
	go func() {
		for range time.Tick(5 * time.Second) {
			d.flush()
		}
	}()
	return d
}

func (d *DuelBook) flush() {
	d.wmu.Lock()
	defer d.wmu.Unlock()
	d.mu.Lock()
	if !d.dirty {
		d.mu.Unlock()
		return
	}
	b, err := json.Marshal(d.m)
	d.dirty = false
	d.mu.Unlock()
	if err == nil {
		tmp := duelFile + ".tmp"
		if err = os.WriteFile(tmp, b, 0o600); err == nil {
			err = os.Rename(tmp, duelFile)
		}
	}
	if err != nil { // try again on the next tick
		d.mu.Lock()
		d.dirty = true
		d.mu.Unlock()
	}
}

func duelKey(p *Player) string {
	if p.email != "" {
		return p.email
	}
	return "name:" + strings.ToLower(p.name)
}

// add counts one result for p (w, l, dr are 0 or 1) and returns the new record.
func (d *DuelBook) add(p *Player, w, l, dr int) duelRec {
	d.mu.Lock()
	defer d.mu.Unlock()
	r := d.m[duelKey(p)]
	if r == nil {
		r = &duelRec{}
		d.m[duelKey(p)] = r
	}
	r.Name = p.name
	r.W += w
	r.L += l
	r.D += dr
	d.dirty = true
	return *r
}

func (d *DuelBook) get(p *Player) duelRec {
	d.mu.Lock()
	defer d.mu.Unlock()
	if r := d.m[duelKey(p)]; r != nil {
		return *r
	}
	return duelRec{Name: p.name}
}

// find looks a record up by character name (for players who are offline).
func (d *DuelBook) find(name string) (duelRec, bool) {
	d.mu.Lock()
	defer d.mu.Unlock()
	for _, r := range d.m {
		if strings.EqualFold(r.Name, name) {
			return *r, true
		}
	}
	return duelRec{}, false
}

// duelShowRecord answers "/duel record [name]".
func (h *Hub) duelShowRecord(p *Player, name string) {
	if name == "" || strings.EqualFold(name, p.name) {
		p.sysMsg("Your duel record: " + duels.get(p).String() + ".")
		return
	}
	for _, q := range h.players {
		if q.joined && strings.EqualFold(q.name, name) {
			p.sysMsg(q.name + "'s duel record: " + duels.get(q).String() + ".")
			return
		}
	}
	if r, ok := duels.find(name); ok {
		p.sysMsg(r.Name + "'s duel record: " + r.String() + ".")
		return
	}
	p.sysMsg("No duel record for " + name + ".")
}
