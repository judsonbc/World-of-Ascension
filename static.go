package main

import (
	"bytes"
	"compress/gzip"
	"crypto/sha256"
	"encoding/hex"
	"io/fs"
	"mime"
	"net/http"
	"path"
	"sort"
	"strconv"
	"strings"
	"time"
)

// Static file serving with caching (v5_57).
//   - every file in web/ is loaded into memory once at start-up, with an ETag (content hash)
//   - text files are gzip-compressed once (index.html shrinks ~4x on phones / LAN)
//   - Cache-Control: no-cache + ETag  -> browsers keep a copy and re-check it with a tiny 304 reply
//   - /sw.js is generated: the placeholder __BUILD__ becomes a hash of all web files, so the service worker
//     (and its cache) refreshes by itself whenever you rebuild with changed files
type staticFile struct {
	raw, gz []byte
	etag    string
	ctype   string
	sum     string // v5_445 content hash (12 hex chars) of the file; empty for index.html / sw.js / files.json, which carry or list the hashes
	immut   bool   // v5_445 true when a request with ?v=<sum> may be cached for a year (the URL changes whenever the content does)
}

type staticHandler struct {
	files map[string]*staticFile
	build string
	other http.Handler
}

func newStaticHandler(sub fs.FS) http.Handler {
	h := &staticHandler{files: map[string]*staticFile{}, other: http.FileServer(http.FS(sub))}
	var names []string
	_ = fs.WalkDir(sub, ".", func(p string, d fs.DirEntry, err error) error {
		if err == nil && !d.IsDir() {
			names = append(names, p)
		}
		return nil
	})
	sort.Strings(names)
	all := sha256.New()
	for _, n := range names {
		b, err := fs.ReadFile(sub, n)
		if err != nil {
			continue
		}
		if n != "sw.js" {
			all.Write([]byte(n))
			all.Write(b)
		}
		h.files["/"+n] = &staticFile{raw: b}
	}
	h.build = hex.EncodeToString(all.Sum(nil))[:12]
	// v5_445 ONE list of every game file: path -> [content hash, bytes]. The hash comes from the file itself, so a file that did not change keeps the
	// same hash from release to release and a player only ever needs the files whose hash is new. index.html and sw.js are left out of the list they carry.
	for _, n := range names {
		f := h.files["/"+n]
		if f == nil || n == "index.html" || n == "sw.js" {
			continue
		}
		s := sha256.Sum256(f.raw)
		f.sum = hex.EncodeToString(s[:6])
		f.immut = true
	}
	// index.html: its script tags get ?v=<hash> (a changed script is a new URL, an unchanged one stays in the browser for good), and the list goes in
	// (placeholder __ASSETS__). The loading screen uses it to fetch only what is new or changed on browsers without a service worker.
	if ix, ok := h.files["/index.html"]; ok {
		ix.raw = hashScripts(ix.raw, h.files)
		ix.raw = bytes.ReplaceAll(ix.raw, []byte("__ASSETS__"), []byte(fileList(names, h.files)))
		s := sha256.Sum256(ix.raw)
		ix.sum = hex.EncodeToString(s[:6])
	}
	// sw.js is generated: __MANIFEST__ becomes the same list plus index.html, so the service worker (and everything it saved) only changes when a file did
	manifest := fileList(names, h.files)
	if sw, ok := h.files["/sw.js"]; ok {
		sw.raw = bytes.ReplaceAll(sw.raw, []byte("__MANIFEST__"), []byte(manifest))
		sw.raw = bytes.ReplaceAll(sw.raw, []byte("__BUILD__"), []byte(h.build))
	}
	// /files.json: the same list for anything that wants to compare versions (tools, other clients)
	h.files["/files.json"] = &staticFile{raw: []byte("{\"build\":" + strconv.Quote(h.build) + ",\"files\":" + manifest + "}")}
	for n, f := range h.files {
		sum := sha256.Sum256(f.raw)
		f.etag = `"` + hex.EncodeToString(sum[:8]) + `"`
		f.ctype = mime.TypeByExtension(path.Ext(n))
		switch path.Ext(n) {
		case ".js":
			f.ctype = "application/javascript; charset=utf-8"
		case ".html":
			f.ctype = "text/html; charset=utf-8"
		case ".json":
			f.ctype = "application/json; charset=utf-8"
		case ".mp4":
			f.ctype = "video/mp4"
		}
		switch path.Ext(n) {
		case ".html", ".js", ".json", ".css", ".svg", ".txt", ".vrm", ".glb":
			var buf bytes.Buffer
			zw, _ := gzip.NewWriterLevel(&buf, gzip.BestCompression)
			zw.Write(f.raw)
			zw.Close()
			if buf.Len() < len(f.raw) {
				f.gz = buf.Bytes()
			}
		}
	}
	return h
}

func (h *staticHandler) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet && r.Method != http.MethodHead {
		h.other.ServeHTTP(w, r)
		return
	}
	p := path.Clean("/" + r.URL.Path)
	if p == "/" {
		p = "/index.html"
	}
	f, ok := h.files[p]
	if !ok {
		h.other.ServeHTTP(w, r)
		return
	}
	hd := w.Header()
	hd.Set("ETag", f.etag)
	switch {
	case f.immut && r.URL.Query().Get("v") == f.sum:
		hd.Set("Cache-Control", "public, max-age=31536000, immutable") // v5_445 requested by its hash (?v=): the URL changes with the content, so it never needs a re-check
	case heavyExt(p):
		hd.Set("Cache-Control", "public, max-age=2592000") // v5_441 models, sounds, video, textures: kept by the browser, no request at all on a refresh (index.html tells the loading screen which ones changed)
	default:
		hd.Set("Cache-Control", "no-cache")
	}
	if p == "/sw.js" {
		hd.Set("Service-Worker-Allowed", "/")
	}
	if inm := r.Header.Get("If-None-Match"); inm != "" && strings.Contains(inm, f.etag) {
		w.WriteHeader(http.StatusNotModified)
		return
	}
	if strings.HasPrefix(f.ctype, "video/") { // v5_438 welcome video: byte ranges so Safari / iOS can play it
		hd.Set("Content-Type", f.ctype)
		http.ServeContent(w, r, p, time.Time{}, bytes.NewReader(f.raw))
		return
	}
	body := f.raw
	if f.gz != nil {
		hd.Set("Vary", "Accept-Encoding")
		if strings.Contains(r.Header.Get("Accept-Encoding"), "gzip") {
			hd.Set("Content-Encoding", "gzip")
			body = f.gz
		}
	}
	hd.Set("Content-Type", f.ctype)
	hd.Set("Content-Length", strconv.Itoa(len(body)))
	w.WriteHeader(http.StatusOK)
	if r.Method == http.MethodGet {
		w.Write(body)
	}
}

// heavyExt: the big binary assets (avatars, weapons, animations, tree data, video, music, textures). They are cached by the browser for 30 days;
// a changed file is re-fetched by the loading screen with cache: 'reload' (see the version list in index.html).
func heavyExt(n string) bool {
	switch path.Ext(n) {
	case ".vrm", ".glb", ".mp4", ".wav", ".bin", ".png", ".jpg":
		return true
	}
	return false
}

// fileList returns {"/path":["hash",bytes],...} for every file that has a hash (v5_445). The order is the sorted file order, so the same files always give the same text.
func fileList(names []string, files map[string]*staticFile) string {
	var sb strings.Builder
	sb.WriteString("{")
	first := true
	for _, n := range names {
		f := files["/"+n]
		if f == nil || f.sum == "" {
			continue
		}
		if !first {
			sb.WriteString(",")
		}
		first = false
		sb.WriteString(strconv.Quote("/" + n))
		sb.WriteString(":[")
		sb.WriteString(strconv.Quote(f.sum))
		sb.WriteString(",")
		sb.WriteString(strconv.Itoa(len(f.raw)))
		sb.WriteString("]")
	}
	sb.WriteString("}")
	return sb.String()
}

// hashScripts adds ?v=<hash> to every local <script src="..."> of the page (v5_445). Scripts on other sites are left alone.
func hashScripts(page []byte, files map[string]*staticFile) []byte {
	const tag = `<script src="`
	s := string(page)
	var out strings.Builder
	for {
		i := strings.Index(s, tag)
		if i < 0 {
			break
		}
		j := i + len(tag)
		k := strings.Index(s[j:], `"`)
		if k < 0 {
			break
		}
		u := s[j : j+k]
		out.WriteString(s[:j])
		out.WriteString(u)
		if f := files["/"+u]; f != nil && f.sum != "" && strings.HasSuffix(u, ".js") {
			out.WriteString("?v=" + f.sum)
		}
		s = s[j+k:]
	}
	out.WriteString(s)
	return []byte(out.String())
}
