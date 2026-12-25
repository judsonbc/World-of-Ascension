package main

// DAILY BOSS RUSH: every UTC day a different fifth of the Rifts is featured. A featured Rift is a Boss Rush. The day is fixed when a run starts.

import "time"

const rushRotation = 5 // every Rift is featured one day out of this many

// rushDay is a variable so that tests can pin the day (a negative day = no Boss Rush).
var rushDay = func() int64 { return tixStamp("day", time.Now()) }

func rushFeatured(d *riftDef) bool {
	day := rushDay()
	return !d.dg && !d.tower && day >= 0 && (int64(d.lvl/riftLvlStep)+day)%rushRotation == 0
}
