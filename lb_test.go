package main

import (
	"testing"
	"time"
)

func TestLB(t *testing.T) {
	lbFile = t.TempDir() + "/lb.json"
	l := &LB{d: lbData{M: map[string]*lbRec{}, Week: lbWeekStart(time.Now())}}
	l.noteLevel("a@x", "A", 10)
	l.noteLevel("a@x", "A", 13)
	l.noteLevel("b@x", "B", 50)
	l.noteLevel("b@x", "B", 52)
	pa, pb := &Player{email: "a@x", name: "A", lv: 13}, &Player{email: "b@x", name: "B", lv: 52}
	l.addBoss(pa, 500)
	l.addBoss(pb, 700)
	l.addWin(pb)
	l.mu.Lock()
	lv, bd, aw := l.rows("lv"), l.rows("bd"), l.rows("aw")
	l.mu.Unlock()
	if len(lv) != 2 || lv[0].r.Name != "A" || lv[0].s != 3 || bd[0].r.Name != "B" || len(aw) != 1 {
		t.Fatalf("bad rows %v %v %v", lv, bd, aw)
	}
	l.mu.Lock()
	if !l.roll(time.Now().Add(8 * 24 * time.Hour)) {
		t.Fatal("no roll")
	}
	if len(l.d.M) != 0 || l.d.Prev["lv"][0] != "A" || l.d.Prev["bd"][0] != "B" {
		t.Fatalf("roll wrong %+v", l.d)
	}
	l.mu.Unlock()
	l.dirty = true
	l.flush()
}
func TestLBWeek(t *testing.T) {
	// 2026-12-19 is a Saturday: the week starts Monday 2026-12-14
	got := time.Unix(lbWeekStart(time.Date(2026, 12, 19, 10, 0, 0, 0, time.UTC)), 0).UTC().Format("2006-01-02 Mon")
	if got != "2026-12-14 Mon" {
		t.Fatal(got)
	}
}
