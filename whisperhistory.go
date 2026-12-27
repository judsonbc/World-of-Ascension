package main

// v5_708 WHISPER HISTORY. The server keeps each account's newest whispers (sent and received) in whisper_history.json in the
// data folder, so they survive a re-deploy, a new web address or another device. It is part of the GitHub backup.

import (
	"encoding/json"
	"log"
	"os"
	"strings"
	"sync"
	"time"
)

const histMax = 200 // newest messages kept per account

type histMsg struct {
	N  string `json:"n"`            // the other character
	M  string `json:"m"`
	T  int64  `json:"t"`
	Me int    `json:"me,omitempty"` // 1 = this account sent it
}

type WhisperHist struct {
	wmu   sync.Mutex // one writer of the file at a time
	mu    sync.Mutex
	m     map[string][]histMsg // account email -> messages, oldest first
	dirty bool
}

var whist *WhisperHist

func loadWhisperHist() *WhisperHist {
	w := &WhisperHist{m: map[string][]histMsg{}}
	if b, err := os.ReadFile(historyFile); err == nil {
		var d map[string][]histMsg
		if err := json.Unmarshal(b, &d); err != nil {
			log.Printf("cannot read %s: %v", historyFile, err)
		} else if d != nil {
			w.m = d
		}
	}
	go func() {
		for range time.Tick(5 * time.Second) {
			w.flush()
		}
	}()
	return w
}

func (w *WhisperHist) flush() {
	if w == nil {
		return
	}
	w.wmu.Lock()
	defer w.wmu.Unlock()
	w.mu.Lock()
	if !w.dirty {
		w.mu.Unlock()
		return
	}
	b, err := json.Marshal(w.m)
	w.dirty = false
	w.mu.Unlock()
	if err != nil {
		return
	}
	tmp := historyFile + ".tmp"
	if err = os.WriteFile(tmp, b, 0o600); err == nil {
		err = os.Rename(tmp, historyFile)
	}
	if err != nil {
		log.Printf("cannot save %s: %v", historyFile, err)
		w.mu.Lock()
		w.dirty = true
		w.mu.Unlock()
	}
}

func (w *WhisperHist) add(email, other, text string, me int, t int64) {
	email = strings.ToLower(email)
	if w == nil || email == "" {
		return
	}
	w.mu.Lock()
	defer w.mu.Unlock()
	l := append(w.m[email], histMsg{N: other, M: text, T: t, Me: me})
	if len(l) > histMax {
		l = l[len(l)-histMax:]
	}
	w.m[email] = l
	w.dirty = true
}

// remove deletes the conversation with one character, or everything when all is true.
func (w *WhisperHist) remove(email, other string, all bool) {
	email = strings.ToLower(email)
	if w == nil || email == "" {
		return
	}
	w.mu.Lock()
	defer w.mu.Unlock()
	var keep []histMsg
	if !all {
		for _, x := range w.m[email] {
			if !strings.EqualFold(x.N, other) {
				keep = append(keep, x)
			}
		}
	}
	if len(keep) == 0 {
		delete(w.m, email)
	} else {
		w.m[email] = keep
	}
	w.dirty = true
}

// send hands a player the stored history. Called at join, before the queued offline whispers are delivered.
func (w *WhisperHist) send(p *Player) {
	if w == nil {
		return
	}
	w.mu.Lock()
	l := append([]histMsg(nil), w.m[strings.ToLower(p.email)]...)
	w.mu.Unlock()
	if len(l) > 0 {
		p.send(jsonBytes(map[string]interface{}{"t": "pmh", "l": l}))
	}
}
