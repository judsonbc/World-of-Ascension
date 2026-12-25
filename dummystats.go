package main

// v5_658 Training dummy "copy a friend or clan mate". Each account keeps the overall stats its own client last reported
// (level, class, max HP, DEF, PS, dodge, crit EVA, crit DMG reduction, PvP DMG reduction), so offline friends and clan mates can be picked too.
//
// Client -> server: {"t":"dumst"}
// Server -> client: {"t":"dumst","l":[[name,level,class,maxHP,def,ps,group,full,eva,cev,cdr,pdr]]}   group 0 = friend, 1 = clan mate (not a friend)

type dumStat struct {
	Lv  int `json:"lv"`
	Cls int `json:"cl"`
	Mh  int `json:"mh"`
	Df  int `json:"df"`
	Ps  int `json:"ps"`
	// v5_660 the victim-side PvP stats, as the client works them out. Full is false for stats saved before v5_660.
	Full bool    `json:"full"`
	Eva  float64 `json:"eva"`
	Cev  float64 `json:"cev"`
	Cdr  float64 `json:"cdr"`
	Pdr  float64 `json:"pdr"`
}

func (a *Accounts) noteStats(email string, s dumStat) {
	a.mu.Lock()
	defer a.mu.Unlock()
	u := a.users[email]
	if u == nil {
		return
	}
	if !s.Full && u.St != nil && u.St.Full { // the join message has no PvP stats: keep the last ones
		s.Full, s.Eva, s.Cev, s.Cdr, s.Pdr = true, u.St.Eva, u.St.Cev, u.St.Cdr, u.St.Pdr
	}
	if u.St == nil || *u.St != s {
		u.St = &s
		a.dirty = true
	}
}

func (a *Accounts) statsOf(email string) (dumStat, bool) {
	a.mu.Lock()
	defer a.mu.Unlock()
	if u := a.users[email]; u != nil && u.St != nil {
		return *u.St, true
	}
	return dumStat{}, false
}

// dumStatsMsg lists only the asker's own friends and clan mates.
func (h *Hub) dumStatsMsg(email string) []byte {
	list := [][]interface{}{}
	seen := map[string]bool{email: true}
	add := func(emails []string, group int) {
		for _, e := range emails {
			if seen[e] {
				continue
			}
			seen[e] = true
			n := accts.ignOf(e)
			s, ok := accts.statsOf(e)
			if n != "" && ok {
				list = append(list, []interface{}{n, s.Lv, s.Cls, s.Mh, s.Df, s.Ps, group, s.Full, s.Eva, s.Cev, s.Cdr, s.Pdr})
			}
		}
	}
	if frs != nil {
		fr, _, _ := frs.snapshot(email)
		add(fr, 0)
	}
	if cls != nil {
		_, mem, _, _ := cls.snapshot(email)
		add(mem, 1)
	}
	return jsonBytes(map[string]interface{}{"t": "dumst", "l": list})
}
