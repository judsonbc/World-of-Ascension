package main

import (
	"regexp"
	"strconv"
	"testing"
)

// v5_646: a capped PvP hit is scaled by the attacker's class, and a spirit's hit further.
func TestPvpClassBalance(t *testing.T) {
	h := newHub()
	r := newRealm(1)
	a := wbTestPlayer(h, 1, "A", r)
	b := wbTestPlayer(h, 2, "B", r)
	for _, p := range []*Player{a, b} {
		p.x, p.lv, p.mh, p.pvpLvl = worldCentre+townR+500, 100, 1000, 3
	}
	re := regexp.MustCompile(`"t":"phurt","d":(\d+)`)
	for cls := 0; cls < 5; cls++ {
		for orb, o := range []float64{1, pvpSpiritMul} {
			a.cls, a.tokens = cls, 60
			drain(b)
			h.onMsg(a, []byte(`{"t":"phit","i":2,"d":1000000,"orb":`+strconv.Itoa(orb)+`}`))
			m := re.FindStringSubmatch(drain(b))
			want := int(1000*pvpHitCap*o + .5) // v5_780: the cap comes after the class multiplier
			if m == nil || m[1] != strconv.Itoa(want) {
				t.Fatalf("class %d orb %d: got %v, want %d", cls, orb, m, want)
			}
		}
	}
}
