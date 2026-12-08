package main

// SERVER LIST CONNECTION.
// Makes this game server show up in the World of Ascension server list (woa-server-list) and lets the list talk back to it.
//
//   1. GET /api/status      public, read-only JSON: name, version, players, max players. The list server polls this
//                           to show LIVE player counts and to confirm the server is really reachable.
//   2. Directory heartbeat  every dir-every (default 30 s) the server POSTs itself to the directory (the Cloudflare Worker):
//                           {roomId, name, region, host, port, maxPlayers, players, version, lastSeen}. A server that stops sending
//                           goes stale and the list marks it offline. On a clean shutdown the entry is DELETEd.
//
// Turned ON only when a directory token is given. Without one the server behaves exactly as before.
//
//   -dir-token  / WOA_DIRECTORY_TOKEN   write token of the directory (required to register)
//   -dir-url    / WOA_DIRECTORY_URL     default https://world-of-ascension-server.judsonbc.workers.dev
//   -dir-id     / WOA_ROOM_ID           unique room id: a-z 0-9 - only, max 64  (default: derived from the name)
//   -dir-name   / WOA_SERVER_NAME       name shown in the list (default "World of Ascension")
//   -dir-region / WOA_REGION            e.g. eu, us, asia
//   -dir-host   / WOA_PUBLIC_HOST       the address PLAYERS use (public IP, domain). Required: a LAN address is useless to the list
//   -dir-port   / WOA_PUBLIC_PORT       public port (default: the port this server listens on; use 443 behind https hosting)
//   -dir-max    / WOA_MAX_PLAYERS       shown as capacity in the list (0 = unlimited / not shown)
//   -dir-every  / WOA_DIRECTORY_EVERY   heartbeat interval, default 30s

import (
	"bytes"
	"context"
	_ "embed"
	"encoding/json"
	"fmt"
	"io"
	"log"
	"net/http"
	"net/url"
	"os"
	"strconv"
	"strings"
	"sync/atomic"
	"time"
)

//go:embed VERSION
var versionRaw string

// statOnline is the number of signed-in players; the hub goroutine refreshes it once a second (see Hub.step), everything else only reads it.
var statOnline atomic.Int32

type dirConfig struct {
	url, token, roomID, name, region, host string
	port, maxPlayers                       int
	every                                  time.Duration
}

var dirCfg dirConfig

func gameVersion() string { return strings.TrimSpace(versionRaw) }

func envInt(name string, def int) int {
	if v := strings.TrimSpace(os.Getenv(name)); v != "" {
		if n, err := strconv.Atoi(v); err == nil {
			return n
		}
	}
	return def
}

func validRoomID(id string) bool {
	if id == "" || len(id) > 64 {
		return false
	}
	for _, c := range id {
		switch {
		case c >= 'a' && c <= 'z', c >= '0' && c <= '9', c == '-':
		default:
			return false
		}
	}
	return true
}

// slugRoomID turns a display name into a valid room id ("My Server!" -> "my-server").
func slugRoomID(name string) string {
	var b strings.Builder
	dash := false
	for _, c := range strings.ToLower(name) {
		switch {
		case c >= 'a' && c <= 'z', c >= '0' && c <= '9':
			b.WriteRune(c)
			dash = false
		default:
			if !dash && b.Len() > 0 {
				b.WriteByte('-')
				dash = true
			}
		}
	}
	return strings.Trim(b.String(), "-")
}

// statusHandler serves GET /api/status for the server list (and anyone else). Nothing private in it.
func statusHandler(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("Access-Control-Allow-Origin", "*")
	w.Header().Set("Cache-Control", "no-store")
	name := dirCfg.name
	if name == "" {
		name = "World of Ascension"
	}
	_ = json.NewEncoder(w).Encode(map[string]interface{}{
		"game":       "World of Ascension",
		"name":       name,
		"roomId":     dirCfg.roomID,
		"region":     dirCfg.region,
		"version":    gameVersion(),
		"players":    int(statOnline.Load()),
		"maxPlayers": dirCfg.maxPlayers,
		"online":     true,
	})
}

// setupDirectory reads the settings. It returns true when registration is switched on.
func setupDirectory(urlF, tokenF, idF, nameF, regionF, hostF string, portF, maxF int, everyF time.Duration, listenPort int) bool {
	c := dirConfig{
		url:        strings.TrimRight(envFirst(urlF, "WOA_DIRECTORY_URL", "https://world-of-ascension-server.judsonbc.workers.dev"), "/"),
		token:      envFirst(tokenF, "WOA_DIRECTORY_TOKEN", ""),
		roomID:     envFirst(idF, "WOA_ROOM_ID", ""),
		name:       envFirst(nameF, "WOA_SERVER_NAME", "World of Ascension"),
		region:     envFirst(regionF, "WOA_REGION", ""),
		host:       envFirst(hostF, "WOA_PUBLIC_HOST", ""),
		port:       portF,
		maxPlayers: maxF,
		every:      everyF,
	}
	if c.port == 0 {
		c.port = envInt("WOA_PUBLIC_PORT", listenPort)
	}
	if c.maxPlayers == 0 {
		c.maxPlayers = envInt("WOA_MAX_PLAYERS", 0)
	}
	if v := os.Getenv("WOA_DIRECTORY_EVERY"); v != "" && c.every == 0 {
		if d, err := time.ParseDuration(v); err == nil {
			c.every = d
		}
	}
	if c.every < 10*time.Second {
		c.every = 30 * time.Second
	}
	c.roomID = strings.ToLower(strings.TrimSpace(c.roomID)) // the directory only accepts a-z 0-9 -
	if c.roomID == "" {
		c.roomID = slugRoomID(c.name)
	}
	dirCfg = c
	if c.token == "" {
		return false
	}
	if !validRoomID(c.roomID) {
		log.Printf("server list: NOT registering - room id %q is not valid (lowercase letters, digits and - only, max 64). Set -dir-id.", c.roomID)
		return false
	}
	if c.host == "" {
		log.Printf("server list: NOT registering - set -dir-host (the public address players use; a LAN address would be useless in a public list).")
		return false
	}
	return true
}

func envFirst(flagVal, env, def string) string {
	if flagVal != "" {
		return flagVal
	}
	if v := strings.TrimSpace(os.Getenv(env)); v != "" {
		return v
	}
	return def
}

var dirHTTP = &http.Client{Timeout: 10 * time.Second}

func dirBody() []byte {
	b, _ := json.Marshal(map[string]interface{}{
		"roomId":     dirCfg.roomID,
		"name":       dirCfg.name,
		"region":     dirCfg.region,
		"host":       dirCfg.host,
		"port":       dirCfg.port,
		"maxPlayers": dirCfg.maxPlayers,
		"players":    int(statOnline.Load()),
		"version":    gameVersion(),
		"lastSeen":   time.Now().UnixMilli(),
	})
	return b
}

func dirDo(ctx context.Context, method, path string, body []byte) (int, string, error) {
	var rdr io.Reader
	if body != nil {
		rdr = bytes.NewReader(body)
	}
	req, err := http.NewRequestWithContext(ctx, method, dirCfg.url+path, rdr)
	if err != nil {
		return 0, "", err
	}
	req.Header.Set("Authorization", "Bearer "+dirCfg.token)
	req.Header.Set("Accept", "application/json")
	req.Header.Set("User-Agent", "woa-game/"+gameVersion())
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	resp, err := dirHTTP.Do(req)
	if err != nil {
		return 0, "", err
	}
	defer resp.Body.Close()
	data, _ := io.ReadAll(io.LimitReader(resp.Body, 4<<10))
	return resp.StatusCode, strings.TrimSpace(string(data)), nil
}

// dirBeat sends one heartbeat. POST creates/updates the entry; if the directory answers "already exists" it is updated with PUT.
func dirBeat(ctx context.Context) error {
	body := dirBody()
	code, msg, err := dirDo(ctx, http.MethodPost, "/directory", body)
	if err != nil {
		return err
	}
	if code == http.StatusConflict || code == http.StatusMethodNotAllowed {
		code, msg, err = dirDo(ctx, http.MethodPut, "/directory/"+url.PathEscape(dirCfg.roomID), body)
		if err != nil {
			return err
		}
	}
	switch {
	case code >= 200 && code < 300:
		return nil
	case code == http.StatusUnauthorized || code == http.StatusForbidden:
		return fmt.Errorf("directory rejected the token (HTTP %d)", code)
	default:
		if len(msg) > 160 {
			msg = msg[:160] + "..."
		}
		return fmt.Errorf("directory answered HTTP %d: %s", code, msg)
	}
}

// startDirectory runs the heartbeat in the background. The returned function removes the entry (call it on shutdown).
func startDirectory() (stop func()) {
	ctx, cancel := context.WithCancel(context.Background())
	done := make(chan struct{})
	go func() {
		defer close(done)
		ok, lastErr := false, ""
		beat := func() {
			c, cc := context.WithTimeout(ctx, 12*time.Second)
			defer cc()
			err := dirBeat(c)
			switch {
			case err == nil && !ok:
				log.Printf("server list: registered as %q (%s) at %s:%d", dirCfg.roomID, dirCfg.name, dirCfg.host, dirCfg.port)
				ok, lastErr = true, ""
			case err == nil:
			case ctx.Err() != nil:
			default:
				if e := err.Error(); e != lastErr { // log a repeating problem once, not every 30 s
					log.Printf("server list: heartbeat failed: %v (will keep trying)", err)
					lastErr = e
				}
				ok = false
			}
		}
		beat()
		t := time.NewTicker(dirCfg.every)
		defer t.Stop()
		for {
			select {
			case <-ctx.Done():
				return
			case <-t.C:
				beat()
			}
		}
	}()
	return func() {
		cancel()
		<-done
		c, cc := context.WithTimeout(context.Background(), 5*time.Second)
		defer cc()
		if code, _, err := dirDo(c, http.MethodDelete, "/directory/"+url.PathEscape(dirCfg.roomID), nil); err == nil && code >= 200 && code < 300 {
			log.Printf("server list: removed %q from the directory", dirCfg.roomID)
		}
	}
}
