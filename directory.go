package main

// SERVER LIST CONNECTION (v5_457).
// The server list (woa-server-list) keeps its list of servers in a JSON file on GitHub (servers.json). This server can add itself to that
// file at start-up (listreg.go, never removes itself); you can also add / delete servers in the list's /admin page.
// The old Cloudflare Worker heartbeat is gone. Besides the registration, the list asks this server:
//
//   GET /api/status      public, read-only JSON: name, version, players, max players. The list server polls this
//                        to show LIVE player counts and to confirm the server is really reachable.
//
// Optional settings (what /api/status reports, and what listreg.go writes into the list):
//
//   -dir-name   / WOA_SERVER_NAME   name reported in /api/status (default "World of Ascension")
//   -dir-id     / WOA_ROOM_ID       room id reported in /api/status (a-z 0-9 - only; default: made from the name)
//   -dir-region / WOA_REGION        e.g. eu, us, asia
//   -dir-max    / WOA_MAX_PLAYERS   capacity reported in /api/status (0 = unlimited / not shown)

import (
	_ "embed"
	"encoding/json"
	"net/http"
	"os"
	"strconv"
	"strings"
	"sync/atomic"
)

//go:embed VERSION
var versionRaw string

// statOnline is the number of signed-in players; the hub goroutine refreshes it once a second (see Hub.step), everything else only reads it.
var statOnline atomic.Int32

type statusConfig struct {
	roomID, name, region string
	maxPlayers           int
}

var statCfg statusConfig

func gameVersion() string { return strings.TrimSpace(versionRaw) }

func envInt(name string, def int) int {
	if v := strings.TrimSpace(os.Getenv(name)); v != "" {
		if n, err := strconv.Atoi(v); err == nil {
			return n
		}
	}
	return def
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
	name := statCfg.name
	if name == "" {
		name = "World of Ascension"
	}
	_ = json.NewEncoder(w).Encode(map[string]interface{}{
		"game":       "World of Ascension",
		"name":       name,
		"roomId":     statCfg.roomID,
		"region":     statCfg.region,
		"version":    gameVersion(),
		"players":    int(statOnline.Load()),
		"maxPlayers": statCfg.maxPlayers,
		"online":     true,
	})
}

// setupStatus reads the settings that /api/status reports.
func setupStatus(idF, nameF, regionF string, maxF int) {
	c := statusConfig{
		roomID:     strings.ToLower(strings.TrimSpace(envFirst(idF, "WOA_ROOM_ID", ""))),
		name:       envFirst(nameF, "WOA_SERVER_NAME", "World of Ascension"),
		region:     envFirst(regionF, "WOA_REGION", ""),
		maxPlayers: maxF,
	}
	if c.maxPlayers == 0 {
		c.maxPlayers = envInt("WOA_MAX_PLAYERS", 0)
	}
	if c.roomID == "" {
		c.roomID = slugRoomID(c.name)
	}
	statCfg = c
}
