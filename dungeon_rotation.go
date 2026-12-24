package main

// v5_630 WEEKLY DUNGEON ROTATION: every UTC week (Monday 00:00) a different third of the dungeons is FEATURED. A featured dungeon has TWO medium bosses on its
// middle floor and pays more coins and ore for a clear. All dungeons stay open. The week is fixed when a run starts.

import (
	"math"
	"time"
)

const (
	dgRotation     = 3   // every dungeon is featured one week out of this many
	dgFeaturedCoin = 0.5 // extra coins and ore, as a share, for clearing a featured dungeon
	dgTwinHp       = 0.7 // HP of each twin medium boss (together 1.4 x a single one)
	dgTwinGap      = 200.0
)

// dgWeek is a variable so that tests can pin the week.
var dgWeek = func() int64 { return int64(tixStamp("week", time.Now())) }

func dgFeatured(d *riftDef) bool {
	return d.dg && int64(d.lvl/dgLvlStep)%dgRotation == dgWeek()%dgRotation
}

// dgAddTwin puts a second medium boss beside the first one (appended at the end, so the index of every other monster stays).
func dgAddTwin(d *riftDef, n int, mons []*Mon) []*Mon {
	for _, a := range mons {
		if !a.mid {
			continue
		}
		b := newMon(d.wi, len(mons), a.x+dgTwinGap, a.y, (d.bi+2)%4, a.lvl)
		a.x, a.hx = a.x-dgTwinGap, a.hx-dgTwinGap
		a.maxhp = math.Round(a.maxhp * dgTwinHp)
		a.hp = a.maxhp
		b.maxhp, b.hp = a.maxhp, a.maxhp
		b.life, b.aggro, b.r = a.life, a.aggro, a.r
		b.mid, b.noresp, b.rg = true, true, a.rg
		riftBoostDef(b, d.defMul(n, true))
		return append(mons, b)
	}
	return mons
}
