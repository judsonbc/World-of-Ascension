package main

import "testing"

// the other tests expect one medium boss whatever the date: no dungeon is featured unless a test sets the week
func init() { dgWeek = func() int64 { return -1 } }

func TestDungeonRotation(t *testing.T) {
	old := dgWeek
	defer func() { dgWeek = old }()
	d := &riftDefs[dgIndex()]
	seen := 0
	for w := int64(0); w < dgRotation; w++ {
		dgWeek = func() int64 { return w }
		if dgFeatured(d) {
			seen++
		}
	}
	if seen != 1 {
		t.Fatalf("featured %d weeks out of %d", seen, dgRotation)
	}
	one := riftStripMons(d, 5)
	n := len(one)
	two := dgAddTwin(d, 5, one)
	mids := 0
	for i, m := range two {
		if m.mid {
			mids++
			if m.id != i || m.rg != dgGeo.mid+1 {
				t.Fatalf("bad medium boss %+v", m)
			}
		}
	}
	if len(two) != n+1 || mids != 2 {
		t.Fatalf("%d monsters, %d medium bosses", len(two), mids)
	}
}
