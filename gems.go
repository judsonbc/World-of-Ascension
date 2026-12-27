package main

// v5_710 GEMS: rare raid drops, kept in the bag (no stats until socketing exists). A gem code is kind + rarity, e.g. "atk2".
// World Boss gems are NOT rolled here: they only come from the World Boss chests (web-src/client/04_worldboss.js wbGive).
import "math/rand"

var gemKeys = []string{"atk", "def", "acc", "eva", "cdb"}

// drop chance per rewarded player per run, by rarity: Common, Rare, Epic
var (
	gemRift    = []float64{0.08, 0.02}
	gemDungeon = []float64{0.10, 0.04, 0.01}
	gemTower   = []float64{0.08, 0.03, 0.005}
)

// rollGem gives at most one gem: "" = no drop.
func rollGem(d *riftDef) string {
	odds := gemRift
	if d.tower {
		odds = gemTower
	} else if d.dg {
		odds = gemDungeon
	}
	x := rand.Float64()
	for r, c := range odds {
		if x < c {
			return gemKeys[rand.Intn(len(gemKeys))] + itoa(r)
		}
		x -= c
	}
	return ""
}
