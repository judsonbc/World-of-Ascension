package main

// v5_458 SELF-REGISTER IN THE SERVER LIST.
// At start-up this server adds ITS OWN entry to servers.json, the file in the GitHub repository that woa-server-list reads. It never removes
// itself (not on shutdown either): to take a server out of the list, delete it in the list's /admin page or edit servers.json.
// If the entry is already in the file exactly as it would be written, nothing is committed, so restarts do not spam the repository.
//
// Needs (environment variables on the host; nothing is stored in the code):
//   GITHUB_LIST_REPO    owner/name of the repository that holds servers.json, e.g. myname/WOA-Servers-Data   (the same one as GITHUB_REPO on the list server)
//   GITHUB_LIST_TOKEN   fine-grained token for THAT repository only, permission "Contents: Read and write"
//                       (NOT the player-backup token: use two different tokens)
//   GITHUB_LIST_FILE    optional, default servers.json
//   GITHUB_LIST_BRANCH  optional, default: the repository's default branch
//   -dir-host / WOA_PUBLIC_HOST   the address PLAYERS use (domain or public IP). A LAN address is refused.
//   -dir-port / WOA_PUBLIC_PORT   public port (default: the port this server listens on; 443 behind https hosting)
// The entry also uses -dir-id / -dir-name / -dir-region / -dir-max (see directory.go).
//
// Whoever has GITHUB_LIST_TOKEN can edit the list, so only put it on game servers you run yourself.

import (
	"bytes"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"net"
	"net/http"
	"net/url"
	"os"
	"strconv"
	"strings"
	"time"
)

func lrToken() string { return strings.TrimSpace(os.Getenv("GITHUB_LIST_TOKEN")) }
func lrRepo() string  { return strings.Trim(strings.TrimSpace(os.Getenv("GITHUB_LIST_REPO")), "/") }

func lrConfigured() bool { return lrToken() != "" && strings.Contains(lrRepo(), "/") }

func lrFile() string {
	f := strings.Trim(strings.TrimSpace(os.Getenv("GITHUB_LIST_FILE")), "/")
	if f == "" {
		f = "servers.json"
	}
	return f
}

func lrBranch() string { return strings.TrimSpace(os.Getenv("GITHUB_LIST_BRANCH")) }

func lrURL() string {
	parts := strings.Split(lrFile(), "/")
	for i, p := range parts {
		parts[i] = url.PathEscape(p)
	}
	return "https://api.github.com/repos/" + lrRepo() + "/contents/" + strings.Join(parts, "/")
}

func lrDo(method, u string, body []byte) (int, []byte, error) {
	var rd io.Reader
	if body != nil {
		rd = bytes.NewReader(body)
	}
	req, err := http.NewRequest(method, u, rd)
	if err != nil {
		return 0, nil, err
	}
	req.Header.Set("Authorization", "Bearer "+lrToken())
	req.Header.Set("Accept", "application/vnd.github+json")
	req.Header.Set("X-GitHub-Api-Version", "2022-11-28")
	req.Header.Set("User-Agent", "world-of-ascension-list/"+gameVersion())
	req.Header.Set("Cache-Control", "no-cache")
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	resp, err := ghClient.Do(req)
	if err != nil {
		return 0, nil, err
	}
	defer resp.Body.Close()
	data, _ := io.ReadAll(io.LimitReader(resp.Body, 5<<20))
	return resp.StatusCode, data, nil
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

// lrBadHost explains why a host cannot go into a PUBLIC list ("" = fine).
func lrBadHost(h string) string {
	if h == "" {
		return "no public address: set -dir-host (or WOA_PUBLIC_HOST) to the domain or public IP players use"
	}
	l := strings.ToLower(h)
	if l == "localhost" || strings.HasSuffix(l, ".local") || strings.HasSuffix(l, ".lan") {
		return "\"" + h + "\" is not reachable from the internet"
	}
	if ip := net.ParseIP(h); ip != nil && (ip.IsLoopback() || ip.IsPrivate() || ip.IsLinkLocalUnicast() || ip.IsUnspecified()) {
		return "\"" + h + "\" is a LAN / local address; players on the internet cannot reach it (use your public IP or domain)"
	}
	return ""
}

func lrNorm(v interface{}) string {
	if f, ok := v.(float64); ok {
		return strconv.FormatFloat(f, 'f', -1, 64)
	}
	return fmt.Sprint(v)
}

func lrRoomOf(m map[string]interface{}) string {
	for _, k := range []string{"roomId", "room_id", "RoomID", "id"} {
		if v, ok := m[k]; ok {
			return strings.TrimSpace(fmt.Sprint(v))
		}
	}
	return ""
}

// lrRegisterOnce reads the list file, adds or updates this server's entry, and commits it. msg describes what happened.
func lrRegisterOnce(entry map[string]interface{}) (msg string, err error) {
	q := ""
	if b := lrBranch(); b != "" {
		q = "?ref=" + url.QueryEscape(b)
	}
	for attempt := 0; attempt < 3; attempt++ {
		code, body, e := lrDo(http.MethodGet, lrURL()+q, nil)
		if e != nil {
			return "", e
		}
		sha := ""
		root := map[string]interface{}{}
		var items []interface{}
		switch {
		case code == http.StatusOK:
			var f struct {
				SHA      string `json:"sha"`
				Content  string `json:"content"`
				Encoding string `json:"encoding"`
			}
			if e := json.Unmarshal(body, &f); e != nil || f.Encoding != "base64" {
				return "", fmt.Errorf("%s is not a regular file under 1 MB", lrFile())
			}
			sha = f.SHA
			raw, e := base64.StdEncoding.DecodeString(strings.NewReplacer("\n", "", "\r", "").Replace(f.Content))
			if e != nil {
				return "", fmt.Errorf("bad file encoding: %v", e)
			}
			if len(bytes.TrimSpace(raw)) > 0 {
				var payload interface{}
				if e := json.Unmarshal(raw, &payload); e != nil {
					return "", fmt.Errorf("%s is not valid JSON, not touching it: %v", lrFile(), e)
				}
				switch t := payload.(type) {
				case []interface{}:
					items = t
				case map[string]interface{}:
					root = t
					if arr, ok := t["servers"].([]interface{}); ok {
						items = arr
					} else if len(t) != 0 {
						return "", fmt.Errorf("%s has no \"servers\" list, not touching it", lrFile())
					}
				default:
					return "", fmt.Errorf("%s has an unexpected shape, not touching it", lrFile())
				}
			}
		case code == http.StatusNotFound:
			// the file does not exist yet: this registration creates it
		case code == http.StatusUnauthorized || code == http.StatusForbidden:
			return "", fmt.Errorf("GitHub rejected the token (HTTP %d): GITHUB_LIST_TOKEN needs Contents read and write on %s. %s", code, lrRepo(), ghShort(body))
		default:
			return "", fmt.Errorf("GitHub answered HTTP %d: %s", code, ghShort(body))
		}

		room := entry["roomId"].(string)
		idx := -1
		for i, it := range items {
			if m, ok := it.(map[string]interface{}); ok && lrRoomOf(m) == room {
				idx = i
				break
			}
		}
		verb := "added"
		if idx >= 0 {
			cur := items[idx].(map[string]interface{})
			same := true
			for k, v := range entry {
				if cv, ok := cur[k]; !ok || lrNorm(cv) != lrNorm(v) {
					same = false
					break
				}
			}
			if same {
				return "already in the list, nothing to change", nil
			}
			merged := map[string]interface{}{}
			for k, v := range cur { // keep any extra fields somebody put on the entry
				merged[k] = v
			}
			for k, v := range entry {
				merged[k] = v
			}
			items[idx] = merged
			verb = "updated"
		} else {
			items = append(items, entry)
		}
		if items == nil {
			items = []interface{}{}
		}
		root["servers"] = items
		out, e := json.MarshalIndent(root, "", "  ")
		if e != nil {
			return "", e
		}
		payload := map[string]interface{}{
			"message": "Server " + verb + ": " + fmt.Sprint(entry["name"]),
			"content": base64.StdEncoding.EncodeToString(append(out, '\n')),
		}
		if sha != "" {
			payload["sha"] = sha
		}
		if b := lrBranch(); b != "" {
			payload["branch"] = b
		}
		pb, _ := json.Marshal(payload)
		code, body, e = lrDo(http.MethodPut, lrURL(), pb)
		if e != nil {
			return "", e
		}
		switch {
		case code == http.StatusOK || code == http.StatusCreated:
			return verb + " in the list", nil
		case code == http.StatusConflict || code == http.StatusUnprocessableEntity:
			continue // somebody changed the file in between: read it again
		case code == http.StatusUnauthorized || code == http.StatusForbidden:
			return "", fmt.Errorf("GitHub rejected the token (HTTP %d): GITHUB_LIST_TOKEN needs Contents read and write on %s. %s", code, lrRepo(), ghShort(body))
		case code == http.StatusNotFound:
			return "", fmt.Errorf("repository or branch not found, or the token cannot see %s (HTTP 404)", lrRepo())
		default:
			return "", fmt.Errorf("GitHub answered HTTP %d: %s", code, ghShort(body))
		}
	}
	return "", errors.New("the list file kept changing while saving")
}

// startListRegistration runs in the background; it never blocks or stops the game server. Nothing is ever removed from the list.
func startListRegistration(hostF string, portF, listenPort int) {
	if !lrConfigured() {
		fmt.Println("  Server list: not self-registering (set GITHUB_LIST_REPO, GITHUB_LIST_TOKEN and -dir-host to appear in the list by itself, or add this server in the list's /admin page). Status is at /api/status")
		return
	}
	host := strings.TrimSpace(envFirst(hostF, "WOA_PUBLIC_HOST", ""))
	host = strings.TrimPrefix(strings.TrimPrefix(host, "https://"), "http://")
	host = strings.TrimRight(host, "/")
	port := portF
	if port == 0 {
		port = envInt("WOA_PUBLIC_PORT", listenPort)
	}
	if strings.Count(host, ":") == 1 { // "play.example.com:7777"
		h, p, _ := strings.Cut(host, ":")
		host = h
		if n, err := strconv.Atoi(p); err == nil && portF == 0 && os.Getenv("WOA_PUBLIC_PORT") == "" {
			port = n
		}
	}
	if why := lrBadHost(host); why != "" {
		fmt.Println("  Server list: NOT registering - " + why)
		return
	}
	if !validRoomID(statCfg.roomID) {
		fmt.Printf("  Server list: NOT registering - room id %q is not valid (lowercase letters, digits and - only, max 64). Set -dir-id.\n", statCfg.roomID)
		return
	}
	entry := map[string]interface{}{
		"roomId":     statCfg.roomID,
		"name":       statCfg.name,
		"region":     statCfg.region,
		"host":       host,
		"port":       port,
		"maxPlayers": statCfg.maxPlayers,
	}
	fmt.Printf("  Server list: registering %q (%s:%d) in %s/%s ...\n", statCfg.roomID, host, port, lrRepo(), lrFile())
	go func() {
		delays := []time.Duration{0, 20 * time.Second, 2 * time.Minute, 10 * time.Minute}
		for i, d := range delays {
			time.Sleep(d)
			msg, err := lrRegisterOnce(entry)
			if err == nil {
				log.Printf("server list: %q %s", statCfg.roomID, msg)
				return
			}
			if i == len(delays)-1 {
				log.Printf("server list: could not register after %d tries: %v (add the server in the list's /admin page instead)", len(delays), err)
				return
			}
			log.Printf("server list: registering failed: %v (will retry)", err)
		}
	}()
}
