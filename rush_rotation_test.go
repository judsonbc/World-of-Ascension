package main

import "testing"

// The other Rift tests expect a single boss, whatever day they run on.
func init() { rushDay = func() int64 { return -1 } }

func TestRushRotation(t *testing.T) {
	old := rushDay
	defer func() { rushDay = old }()
	count := map[int]int{}
	for day := int64(0); day < rushRotation; day++ {
		rushDay = func() int64 { return day }
		for i, d := range buildRiftDefs() {
			if rushFeatured(&d) {
				count[i]++
			}
		}
	}
	for i := range buildRiftDefs() {
		if count[i] != 1 {
			t.Fatalf("rift %d was featured %d times in one rotation", i, count[i])
		}
	}
}
