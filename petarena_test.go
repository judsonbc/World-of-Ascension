package main

import (
	"math"
	"testing"
)

func paRoom(boost float64, pets ...string) *petRoom {
	m := &petRoom{ar: true}
	for _, p := range pets {
		m.r = append(m.r, &petRacer{name: p, pet: p, boost: boost})
	}
	m.arenaStart()
	return m
}

func paRun(t *testing.T, m *petRoom) float64 {
	dt := 1.0 / tickHz
	for m.tick = 1; m.tick < 200*tickHz; m.tick++ {
		over := m.arena(dt)
		for _, q := range m.r {
			if math.Hypot(q.f.x, q.f.y) > paRadius+0.01 || q.f.hp < 0 || q.f.hp > q.f.max {
				t.Fatalf("bad state %+v", q.f)
			}
		}
		m.ev = nil
		if over {
			return float64(m.tick) * dt
		}
	}
	t.Fatal("fight never ended")
	return 0
}

func TestPetArenaPlaces(t *testing.T) {
	for k := 0; k < 300; k++ {
		m := paRoom(0.05, "1:3", "2:3", "3:3", "4:3", "5:3", "0:0")
		if s := paRun(t, m); s > paLimit+1 {
			t.Fatalf("too long: %v", s)
		}
		seen := map[int]bool{}
		for _, q := range m.r {
			if q.place < 1 || q.place > 6 || seen[q.place] {
				t.Fatalf("places wrong: %d", q.place)
			}
			seen[q.place] = true
		}
	}
}

func TestPetArenaGrowthCounts(t *testing.T) {
	if paNew("4:6", 0).max <= paNew("4:0", 0).max || paNew("4:2", 0.1).atk <= paNew("4:2", 0).atk {
		t.Fatal("class and growth must make a pet stronger")
	}
	if paNew("9:9", 99).max > paNew("0:0", 1).max {
		t.Fatal("bad input must be clamped")
	}
}

// every special species should win a fair share of equal-class fights
func TestPetArenaBalance(t *testing.T) {
	names := []string{"Dragon", "Fairy", "Phoenix", "Tiger", "Wolf"}
	duel, ffa, secs := [6]int{}, [6]int{}, 0.0
	const n = 600
	for a := 1; a <= 5; a++ {
		for b := a + 1; b <= 5; b++ {
			for k := 0; k < n; k++ {
				m := paRoom(0, string(rune('0'+a))+":3", string(rune('0'+b))+":3")
				secs += paRun(t, m)
				for _, q := range m.r {
					if q.place == 1 {
						duel[q.f.sp]++
					}
				}
			}
		}
	}
	for k := 0; k < 3000; k++ {
		m := paRoom(0, "1:3", "2:3", "3:3", "4:3", "5:3")
		paRun(t, m)
		for _, q := range m.r {
			if q.place == 1 {
				ffa[q.f.sp]++
			}
		}
	}
	t.Logf("average duel %.1f s", secs/(10*n))
	for i, s := range names {
		d, f := float64(duel[i+1])/(4*n), float64(ffa[i+1])/3000
		t.Logf("%-8s duel wins %.0f%%   5-pet wins %.0f%%", s, d*100, f*100)
		if d < 0.35 || d > 0.65 || f < 0.10 || f > 0.32 {
			t.Errorf("%s is out of balance", s)
		}
	}
}
