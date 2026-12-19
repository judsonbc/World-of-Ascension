package main

// Clan chat (v5_562). Client -> server {"t":"clan","m":"chat","tx":"text"}; the line goes to every ONLINE member of the sender's clan:
//   {"t":"cchat","id":playerId,"n":name,"m":text,"r":rank,"ts":unix}
// The last cchatKeep lines of each clan are kept in memory (not saved to disk) so a member who logs in later can read them:
//   client {"t":"clan","m":"chist"} -> server {"t":"cchist","l":[[name,text,unix,rank],...]}
// Same rules as party chat: 120 characters, one line per 400 ms (p.lastChat), clean of control characters.

import (
	"strings"
	"sync"
	"time"
)

const cchatKeep = 40

type cchatLine struct {
	N    string
	M    string
	Ts   int64
	Rank int
}

var (
	cchatMu   sync.Mutex
	cchatHist = map[string][]cchatLine{}
)

func (h *Hub) clanChat(p *Player, tx string) {
	if cls == nil || p == nil || p.gone || !p.joined {
		return
	}
	txt := cleanChat(tx)
	now := time.Now()
	if txt == "" || now.Sub(p.lastChat) < 400*time.Millisecond {
		return
	}
	me := strings.ToLower(p.email)
	cls.mu.Lock()
	key, ok := cls.of[me]
	r := cls.m[key]
	var mem []string
	rank := 0
	if ok && r != nil {
		mem = append(mem, r.Members...)
		rank = r.rank(me)
	}
	cls.mu.Unlock()
	if !ok || r == nil {
		p.sysMsg("You are not in a clan.")
		return
	}
	p.lastChat = now
	cchatMu.Lock()
	l := append(cchatHist[key], cchatLine{p.name, txt, now.Unix(), rank})
	if len(l) > cchatKeep {
		l = l[len(l)-cchatKeep:]
	}
	cchatHist[key] = l
	cchatMu.Unlock()
	msg := jsonBytes(map[string]interface{}{"t": "cchat", "id": p.id, "n": p.name, "m": txt, "r": rank, "ts": now.Unix()})
	for _, e := range mem {
		if q := h.byEmail(e); q != nil && q.joined {
			q.send(msg)
		}
	}
}

// clanChatHist sends the stored lines of the player's clan.
func (h *Hub) clanChatHist(p *Player) {
	if cls == nil || p == nil || p.gone || !p.joined {
		return
	}
	cls.mu.Lock()
	key, ok := cls.of[strings.ToLower(p.email)]
	cls.mu.Unlock()
	out := [][]interface{}{}
	if ok {
		cchatMu.Lock()
		for _, l := range cchatHist[key] {
			out = append(out, []interface{}{l.N, l.M, l.Ts, l.Rank})
		}
		cchatMu.Unlock()
	}
	p.send(jsonBytes(map[string]interface{}{"t": "cchist", "l": out}))
}
