package main

// Weekly Leaderboards (v5_570). Boards (v5_648: plus the best floor of each Endless Tower, "t<level>") that that reset every Monday 00:00 UTC:
//   - LEVEL:        levels gained this week (the level a player had the first time the server saw them this week is the starting point). Ties: higher level first.
//   - BOSS DAMAGE:  damage dealt to bosses (every "hit" on a boss monster counts, capped at the boss's remaining HP so a hit can never score more than the boss had).
//   - ARENA WINS:   PvP kills in the Arena (world 0). The same victim only counts once per pvpBountyCd (the same rule as the PvP bounty), so farming one friend does nothing.
// Everything is kept per ACCOUNT (email) in leaderboard.json inside the data folder (flushed every 5 s when something changed). The week that just ended is kept
// as "last week": its top 3 of every board are shown next to the live boards.
//
// Client -> server: {"t":"lb"}                       asks for the boards (rate limited to once per 2 s)
// Server -> client: {"t":"lbd","now":unix,"end":unix (next reset),"lv":[[name,gain,level],...top lbTop],"bd":[[name,damage],...],"aw":[[name,wins],...],
//                    "me":{"lv":[rank,gain],"bd":[rank,damage],"aw":[rank,wins]}  (rank 0 = not on the board yet),
//                    "pv":{"lv":[names],"bd":[names],"aw":[names]}  (last week's top 3; "pv" missing when there is none)}

import (
	"encoding/json"
	"os"
	"path/filepath"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"
)

const lbTop = 20

// lbKinds: the three boards, then "t<level>" for every Endless Tower.
func lbKinds() []string {
	k := []string{"lv", "bd", "aw"}
	for _, lvl := range towerLevels() {
		k = append(k, "t"+strconv.Itoa(lvl))
	}
	return k
}

var lbFile = "data/leaderboard.json"

type lbRec struct {
	Name string  `json:"n"`
	Base int     `json:"b"`           // level at the first sighting this week
	Lv   int     `json:"l"`           // latest level
	Dmg  float64 `json:"d,omitempty"` // boss damage this week
	Wins int     `json:"w,omitempty"` // arena wins this week
	Tl   map[int]int `json:"tl,omitempty"` // v5_649 best Endless Tower floor this week, by tower level (a new key: v5_648 wrote an array as "t")
}

type lbData struct {
	Week int64               `json:"wk"`           // unix time of the Monday 00:00 UTC that started this week
	M    map[string]*lbRec   `json:"m"`            // email -> record
	Prev map[string][]string `json:"pv,omitempty"` // last week's top 3 names: "lv" "bd" "aw"
}

type LB struct {
	mu    sync.Mutex
	wmu   sync.Mutex // one file write at a time: a backup must not read while a save is still being written
	d     lbData
	dirty bool
}

var lbs *LB

func lbWeekStart(t time.Time) int64 {
	t = t.UTC()
	d := (int(t.Weekday()) + 6) % 7 // Monday = 0
	return time.Date(t.Year(), t.Month(), t.Day()-d, 0, 0, 0, 0, time.UTC).Unix()
}

func loadLB() *LB {
	l := &LB{d: lbData{M: map[string]*lbRec{}}}
	if b, err := os.ReadFile(lbFile); err == nil {
		var d lbData
		if json.Unmarshal(b, &d) == nil && d.M != nil {
			l.d = d
		}
	}
	if l.d.Week == 0 {
		l.d.Week = lbWeekStart(time.Now())
		l.dirty = true
	}
	go func() {
		for range time.Tick(5 * time.Second) {
			l.flush()
		}
	}()
	return l
}

func (l *LB) flush() {
	l.wmu.Lock()
	defer l.wmu.Unlock()
	l.mu.Lock()
	if !l.dirty {
		l.mu.Unlock()
		return
	}
	b, err := json.Marshal(l.d)
	l.dirty = false
	l.mu.Unlock()
	if err != nil {
		return
	}
	tmp := lbFile + ".tmp"
	if os.WriteFile(tmp, b, 0o600) == nil {
		os.Rename(tmp, lbFile)
	}
}

// top returns the rows of one board ("lv", "bd" or "aw") sorted best first, score > 0 only. mu must be held.
func (l *LB) rows(kind string) []lbRow {
	var out []lbRow
	for e, r := range l.d.M {
		var s float64
		switch kind {
		case "lv":
			s = float64(r.Lv - r.Base)
		case "bd":
			s = r.Dmg
		case "aw":
			s = float64(r.Wins)
		default: // "t<level>"
			lvl, _ := strconv.Atoi(kind[1:])
			s = float64(r.Tl[lvl])
		}
		if s > 0 {
			out = append(out, lbRow{e, r, s})
		}
	}
	sort.Slice(out, func(i, j int) bool {
		if out[i].s != out[j].s {
			return out[i].s > out[j].s
		}
		if kind == "lv" && out[i].r.Lv != out[j].r.Lv {
			return out[i].r.Lv > out[j].r.Lv
		}
		return strings.ToLower(out[i].r.Name) < strings.ToLower(out[j].r.Name)
	})
	return out
}

type lbRow struct {
	e string
	r *lbRec
	s float64
}

// roll starts a new week when the Monday has passed: the old top 3 are kept as "last week" and every record is cleared. mu must be held.
// It returns true when it rolled (the caller re-seeds the players who are online).
func (l *LB) roll(now time.Time) bool {
	ws := lbWeekStart(now)
	if ws <= l.d.Week {
		return false
	}
	pv := map[string][]string{}
	for _, k := range lbKinds() {
		for i, r := range l.rows(k) {
			if i >= 3 {
				break
			}
			pv[k] = append(pv[k], r.r.Name)
		}
	}
	if len(pv) == 0 {
		pv = nil
	}
	l.d.Prev, l.d.Week, l.d.M, l.dirty = pv, ws, map[string]*lbRec{}, true
	return true
}

func (l *LB) rec(email, name string, lv int) *lbRec {
	r := l.d.M[email]
	if r == nil {
		r = &lbRec{Base: lv, Lv: lv}
		l.d.M[email] = r
	}
	r.Name = name
	return r
}

// noteLevel records the level a player reports (join, level-up). Never lowers the starting point.
func (l *LB) noteLevel(email, name string, lv int) {
	if l == nil || email == "" || lv < 1 {
		return
	}
	l.mu.Lock()
	defer l.mu.Unlock()
	l.roll(time.Now())
	r := l.rec(email, name, lv)
	if r.Lv != lv {
		r.Lv, l.dirty = lv, true
	}
	if lv < r.Base { // lost a level somehow (admin command): the start follows it down so the gain never goes negative
		r.Base, l.dirty = lv, true
	}
}

func (l *LB) addBoss(p *Player, dmg float64) {
	if l == nil || p.email == "" || !(dmg > 0) {
		return
	}
	l.mu.Lock()
	defer l.mu.Unlock()
	l.roll(time.Now())
	l.rec(p.email, p.name, p.lv).Dmg += dmg
	l.dirty = true
}

func (l *LB) addWin(p *Player) {
	if l == nil || p.email == "" {
		return
	}
	l.mu.Lock()
	defer l.mu.Unlock()
	l.roll(time.Now())
	l.rec(p.email, p.name, p.lv).Wins++
	l.dirty = true
}

// addTower keeps the best floor of the week on the board of one tower.
func (l *LB) addTower(p *Player, lvl, floor int) {
	if l == nil || p.email == "" {
		return
	}
	l.mu.Lock()
	defer l.mu.Unlock()
	l.roll(time.Now())
	r := l.rec(p.email, p.name, p.lv)
	if floor > r.Tl[lvl] {
		if r.Tl == nil {
			r.Tl = map[int]int{}
		}
		r.Tl[lvl], l.dirty = floor, true
	}
}

// lbTick runs once a second: starts the new week on time and seeds everybody who is online.
func (h *Hub) lbTick() {
	if lbs == nil {
		return
	}
	lbs.mu.Lock()
	rolled := lbs.roll(time.Now())
	lbs.mu.Unlock()
	if rolled {
		for _, p := range h.players {
			if p.joined && !p.gone {
				lbs.noteLevel(p.email, p.name, p.lv)
			}
		}
	}
}

// lbSend answers {"t":"lb"}.
func (h *Hub) lbSend(p *Player) {
	if lbs == nil {
		return
	}
	if time.Since(p.lastLb) < 2*time.Second {
		return
	}
	p.lastLb = time.Now()
	lbs.noteLevel(p.email, p.name, p.lv)
	lbs.mu.Lock()
	out := map[string]interface{}{"t": "lbd", "tl": towerLevels(), "now": time.Now().Unix(), "end": lbs.d.Week + 7*86400}
	me := map[string]interface{}{}
	for _, k := range lbKinds() {
		rs := lbs.rows(k)
		list := make([][]interface{}, 0, lbTop)
		for i, r := range rs {
			if r.e == p.email {
				me[k] = []interface{}{i + 1, r.s}
			}
			if i >= lbTop {
				continue
			}
			if k == "lv" {
				list = append(list, []interface{}{r.r.Name, r.s, r.r.Lv})
			} else {
				list = append(list, []interface{}{r.r.Name, r.s})
			}
		}
		if _, ok := me[k]; !ok {
			me[k] = []interface{}{0, 0}
		}
		out[k] = list
	}
	out["me"] = me
	if lbs.d.Prev != nil {
		out["pv"] = lbs.d.Prev
	}
	lbs.mu.Unlock()
	p.send(jsonBytes(out))
}

func lbInitPath(dir string) { lbFile = filepath.Join(dir, "leaderboard.json") }
