package main

// Minimal WebSocket (RFC 6455) server side, standard library only, so the project still builds
// with no external modules and no internet. Supports text frames, ping/pong, close and fragmented messages.

import (
	"bufio"
	"bytes"
	"compress/flate"
	"crypto/sha1"
	"encoding/base64"
	"encoding/binary"
	"errors"
	"io"
	"net"
	"net/http"
	"strings"
	"sync"
	"time"
)

const wsGUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"

const maxMsg = 16 * 1024

// v5_391 STAY CONNECTED WHEN A PHONE / PC IS LOCKED: a locked device stops reading and answering pings for a while.
// The old limits (40 s without any frame, 8 s for one write) dropped it within seconds; now it gets about a minute and a half
// to wake up and carry on on the SAME socket (queued updates are delivered in order when it does).
const (
	wsReadTimeout  = 90 * time.Second
	wsWriteTimeout = 60 * time.Second
)

type wsConn struct {
	c       net.Conn
	br      *bufio.Reader
	wmu     sync.Mutex
	deflate bool // permessage-deflate negotiated (no context takeover, both directions)

	whyMu sync.Mutex // v5_316 why this connection ended (shown in the "left" line of the server log); the first reason wins
	why   string
}

func (w *wsConn) setWhy(s string) {
	w.whyMu.Lock()
	if w.why == "" {
		w.why = s
	}
	w.whyMu.Unlock()
}

func (w *wsConn) getWhy() string {
	w.whyMu.Lock()
	defer w.whyMu.Unlock()
	return w.why
}

// readWhy (v5_316) turns a read error into a sentence for the server log.
func readWhy(err error) string {
	var ne net.Error
	switch {
	case errors.Is(err, io.EOF), errors.Is(err, io.ErrUnexpectedEOF):
		return "the connection was closed from the other side (tab closed, reload, client watchdog, or the tunnel / network dropped it)"
	case errors.As(err, &ne) && ne.Timeout():
		return "no data from the client for 90 s (read timeout; a locked / sleeping device)"
	}
	s := err.Error()
	if len(s) > 120 {
		s = s[:120]
	}
	return "connection error: " + s
}

func headerHas(h http.Header, key, token string) bool {
	for _, v := range h[http.CanonicalHeaderKey(key)] {
		for _, p := range strings.Split(v, ",") {
			if strings.EqualFold(strings.TrimSpace(p), token) {
				return true
			}
		}
	}
	return false
}

// wantsDeflate: true when the client offers plain permessage-deflate that we can serve. An offer that asks for a server window size
// is declined (we always use the full 32 KB window); client_max_window_bits is fine, the client just uses the default.
func wantsDeflate(h http.Header) bool {
	for _, v := range h["Sec-Websocket-Extensions"] {
		for _, offer := range strings.Split(v, ",") {
			parts := strings.Split(offer, ";")
			if !strings.EqualFold(strings.TrimSpace(parts[0]), "permessage-deflate") {
				continue
			}
			ok := true
			for _, p := range parts[1:] {
				name := strings.ToLower(strings.TrimSpace(strings.SplitN(p, "=", 2)[0]))
				switch name {
				case "client_max_window_bits", "client_no_context_takeover", "server_no_context_takeover":
				default: // server_max_window_bits or anything unknown
					ok = false
				}
			}
			if ok {
				return true
			}
		}
	}
	return false
}

var deflPool = sync.Pool{New: func() any {
	w, _ := flate.NewWriter(io.Discard, flate.BestSpeed)
	return w
}}

var deflTail = []byte{0x00, 0x00, 0xff, 0xff}

func deflateMsg(p []byte) ([]byte, error) {
	var buf bytes.Buffer
	fw := deflPool.Get().(*flate.Writer)
	fw.Reset(&buf)
	_, err := fw.Write(p)
	if err == nil {
		err = fw.Flush()
	}
	deflPool.Put(fw)
	if err != nil {
		return nil, err
	}
	b := buf.Bytes()
	if len(b) >= 4 && bytes.Equal(b[len(b)-4:], deflTail) {
		b = b[:len(b)-4]
	}
	return b, nil
}

func inflateMsg(p []byte) ([]byte, error) {
	fr := flate.NewReader(io.MultiReader(bytes.NewReader(p), bytes.NewReader(deflTail)))
	defer fr.Close()
	out, err := io.ReadAll(io.LimitReader(fr, maxMsg+1))
	if err != nil && !errors.Is(err, io.ErrUnexpectedEOF) {
		return nil, err
	}
	if len(out) > maxMsg {
		return nil, errors.New("message too large")
	}
	return out, nil
}

func wsUpgrade(w http.ResponseWriter, r *http.Request) (*wsConn, error) {
	if !headerHas(r.Header, "Connection", "upgrade") || !headerHas(r.Header, "Upgrade", "websocket") {
		http.Error(w, "websocket upgrade required", http.StatusBadRequest)
		return nil, errors.New("not a websocket request")
	}
	key := r.Header.Get("Sec-WebSocket-Key")
	if key == "" {
		http.Error(w, "missing key", http.StatusBadRequest)
		return nil, errors.New("missing key")
	}
	hj, ok := w.(http.Hijacker)
	if !ok {
		http.Error(w, "hijack unsupported", http.StatusInternalServerError)
		return nil, errors.New("hijack unsupported")
	}
	conn, brw, err := hj.Hijack()
	if err != nil {
		return nil, err
	}
	sum := sha1.Sum([]byte(key + wsGUID))
	accept := base64.StdEncoding.EncodeToString(sum[:])
	// v5_463 BANDWIDTH: permessage-deflate (RFC 7692). Every message is compressed on its own (no context takeover), so it is simple and cheap.
	useDeflate := wantsDeflate(r.Header)
	ext := ""
	if useDeflate {
		ext = "Sec-WebSocket-Extensions: permessage-deflate; server_no_context_takeover; client_no_context_takeover\r\n"
	}
	resp := "HTTP/1.1 101 Switching Protocols\r\n" +
		"Upgrade: websocket\r\n" +
		"Connection: Upgrade\r\n" +
		"Sec-WebSocket-Accept: " + accept + "\r\n" + ext + "\r\n"
	conn.SetWriteDeadline(time.Now().Add(5 * time.Second))
	if _, err := conn.Write([]byte(resp)); err != nil {
		conn.Close()
		return nil, err
	}
	conn.SetWriteDeadline(time.Time{})
	return &wsConn{c: conn, br: brw.Reader, deflate: useDeflate}, nil
}

// readMessage returns the next complete text/binary message. Control frames are handled inline.
func (w *wsConn) readMessage() ([]byte, error) {
	var msg []byte
	compressed := false
	for {
		w.c.SetReadDeadline(time.Now().Add(wsReadTimeout))
		var h [2]byte
		if _, err := io.ReadFull(w.br, h[:]); err != nil {
			return nil, err
		}
		fin := h[0]&0x80 != 0
		op := h[0] & 0x0f
		rsv1 := h[0]&0x40 != 0
		if h[0]&0x30 != 0 || (rsv1 && (!w.deflate || op >= 0x8 || op == 0x0)) {
			return nil, errors.New("unexpected reserved bits")
		}
		masked := h[1]&0x80 != 0
		n := uint64(h[1] & 0x7f)
		if n == 126 {
			var b [2]byte
			if _, err := io.ReadFull(w.br, b[:]); err != nil {
				return nil, err
			}
			n = uint64(binary.BigEndian.Uint16(b[:]))
		} else if n == 127 {
			var b [8]byte
			if _, err := io.ReadFull(w.br, b[:]); err != nil {
				return nil, err
			}
			n = binary.BigEndian.Uint64(b[:])
		}
		if n > maxMsg || uint64(len(msg))+n > maxMsg {
			return nil, errors.New("message too large")
		}
		if !masked {
			return nil, errors.New("client frames must be masked")
		}
		var mask [4]byte
		if _, err := io.ReadFull(w.br, mask[:]); err != nil {
			return nil, err
		}
		payload := make([]byte, n)
		if _, err := io.ReadFull(w.br, payload); err != nil {
			return nil, err
		}
		for i := range payload {
			payload[i] ^= mask[i&3]
		}
		switch op {
		case 0x8: // close
			w.writeFrame(0x8, payload)
			return nil, io.EOF
		case 0x9: // ping
			w.writeFrame(0xA, payload)
			continue
		case 0xA: // pong
			continue
		case 0x0, 0x1, 0x2: // continuation, text, binary
			if op != 0x0 {
				compressed = rsv1
			}
			msg = append(msg, payload...)
			if fin {
				if compressed {
					return inflateMsg(msg)
				}
				return msg, nil
			}
		default:
			return nil, errors.New("unsupported opcode")
		}
	}
}

func (w *wsConn) writeFrame(op byte, payload []byte) error { return w.writeFrameX(op, payload, false) }

func (w *wsConn) writeFrameX(op byte, payload []byte, rsv1 bool) error {
	w.wmu.Lock()
	defer w.wmu.Unlock()
	hdr := make([]byte, 0, 10)
	b0 := 0x80 | op
	if rsv1 {
		b0 |= 0x40
	}
	hdr = append(hdr, b0)
	n := len(payload)
	switch {
	case n < 126:
		hdr = append(hdr, byte(n))
	case n <= 0xffff:
		hdr = append(hdr, 126, byte(n>>8), byte(n))
	default:
		hdr = append(hdr, 127)
		var b [8]byte
		binary.BigEndian.PutUint64(b[:], uint64(n))
		hdr = append(hdr, b[:]...)
	}
	w.c.SetWriteDeadline(time.Now().Add(wsWriteTimeout))
	// one write per frame: two small writes can become two packets and add delay on every update
	_, err := w.c.Write(append(hdr, payload...))
	return err
}

func (w *wsConn) writeText(b []byte) error {
	if w.deflate && len(b) >= 100 {
		if z, err := deflateMsg(b); err == nil && len(z) < len(b) {
			return w.writeFrameX(0x1, z, true)
		}
	}
	return w.writeFrame(0x1, b)
}

func (w *wsConn) ping() error { return w.writeFrame(0x9, nil) }

// close never takes the write lock: closing the socket is what unblocks a stuck write, and the game loop calls this.
func (w *wsConn) close() { w.c.Close() }
