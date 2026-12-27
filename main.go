package main

import (
	"embed"
	"flag"
	"fmt"
	"io/fs"
	"log"
	"net"
	"net/http"
	"os"
	"os/exec"
	"os/signal"
	"path/filepath"
	"runtime"
	"strconv"
	"strings"
	"syscall"
	"time"
)

//go:embed web
var webFS embed.FS

func openBrowser(url string) {
	var cmd *exec.Cmd
	switch runtime.GOOS {
	case "windows":
		cmd = exec.Command("rundll32", "url.dll,FileProtocolHandler", url)
	case "darwin":
		cmd = exec.Command("open", url)
	default:
		cmd = exec.Command("xdg-open", url)
	}
	_ = cmd.Start()
}

func main() {
	port := flag.Int("port", 8080, "port to listen on")
	lan := flag.Bool("lan", true, "let friends on your network join (use -lan=false for this computer only)")
	noOpen := flag.Bool("no-browser", false, "do not open the browser automatically")
	smtpHost := flag.String("smtp-host", "", "SMTP server used to email password-reset codes (or ALOTUS_SMTP_HOST)")
	smtpPort := flag.String("smtp-port", "", "SMTP port: 587 (default, STARTTLS) or 465 (TLS) (or ALOTUS_SMTP_PORT)")
	smtpUser := flag.String("smtp-user", "", "SMTP login (or ALOTUS_SMTP_USER)")
	smtpPass := flag.String("smtp-pass", "", "SMTP password / app password (or ALOTUS_SMTP_PASS)")
	smtpFrom := flag.String("smtp-from", "", "From address (or ALOTUS_SMTP_FROM; defaults to the SMTP login)")
	admin := flag.String("admin", "", "comma-separated account emails allowed to use /commands in chat (or ALOTUS_ADMIN)")
	couponNew := flag.Int("coupon-new", 0, "create this many coupon codes, print them and exit (see -coupon-gold, -coupon-note)")
	couponGold := flag.Int("coupon-gold", 100, "gold each new coupon is worth")
	couponNote := flag.String("coupon-note", "", "label saved with the new coupons (e.g. the shop or batch name)")
	dataFlag := flag.String("data", "", "folder for all player data: accounts, saves, friends, coupons (default ./data, or ALOTUS_DATA). Use the same one every time")
	dirID := flag.String("dir-id", "", "room id reported in /api/status: a-z 0-9 - only (or WOA_ROOM_ID; default made from -dir-name)")
	dirName := flag.String("dir-name", "", "server name reported in /api/status (or WOA_SERVER_NAME)")
	dirRegion := flag.String("dir-region", "", "region reported in /api/status, e.g. eu / us / asia (or WOA_REGION)")
	dirMax := flag.Int("dir-max", 0, "capacity reported in /api/status, 0 = not shown (or WOA_MAX_PLAYERS)")
	// v5_457 the Cloudflare directory heartbeat is gone. These old flags are still accepted (so an existing start script does not break) but ignored.
	dirHost := flag.String("dir-host", "", "PUBLIC address players use: domain or public IP (or WOA_PUBLIC_HOST). Needed to register in the server list by itself")
	dirPort := flag.Int("dir-port", 0, "PUBLIC port players use (or WOA_PUBLIC_PORT; default = the port this server listens on; 443 behind https)")
	oldDirToken := flag.String("dir-token", "", "OBSOLETE, ignored (servers are now added in the server list's /admin page)")
	_ = flag.String("dir-url", "", "OBSOLETE, ignored")
	_ = flag.Duration("dir-every", 0, "OBSOLETE, ignored")
	couponList := flag.Bool("coupon-list", false, "list every coupon code and whether it has been used, then exit")
	idleMin := flag.Int("idle-min", 15, "sign out players who are idle (no movement, fighting or chat) for this many minutes, 0 = never (or WOA_IDLE_MIN)")
	flag.Parse()
	if v := os.Getenv("WOA_IDLE_MIN"); v != "" && !flagSet("idle-min") {
		if n, err := strconv.Atoi(strings.TrimSpace(v)); err == nil && n >= 0 {
			*idleMin = n
		}
	}
	if *idleMin >= 0 {
		idleLimit = time.Duration(*idleMin) * time.Minute
	}
	initDataDir(*dataFlag)
	ghRestoreMissing() // v5_274 data files that are missing here (fresh disk on Render free) are fetched from the GitHub backup, if it is set up
	if *couponNew > 0 || *couponList {
		if *couponNew > 0 {
			if *couponNew > couponMaxN || *couponGold < 1 || *couponGold > 1000000 {
				fmt.Printf("-coupon-new must be 1-%d and -coupon-gold 1-1000000\n", couponMaxN)
				os.Exit(1)
			}
			codes, err := genCoupons(*couponNew, int64(*couponGold), *couponNote)
			if err != nil {
				fmt.Println("cannot create coupons:", err)
				os.Exit(1)
			}
			for _, c := range codes {
				fmt.Println(c)
			}
			fmt.Fprintf(os.Stderr, "%d codes worth %d gold each saved to %s\n", len(codes), *couponGold, couponsFile)
			return
		}
		if err := listCoupons(); err != nil {
			fmt.Println("cannot read coupons:", err)
			os.Exit(1)
		}
		return
	}
	for _, e := range strings.Split(*admin+","+os.Getenv("ALOTUS_ADMIN"), ",") {
		if e = strings.ToLower(strings.TrimSpace(e)); e != "" {
			adminSet[e] = true
			fmt.Println("Admin commands enabled for", e)
		}
	}
	mailCfg = mailConfig{
		host: envOr(*smtpHost, "ALOTUS_SMTP_HOST"), port: envOr(*smtpPort, "ALOTUS_SMTP_PORT"),
		user: envOr(*smtpUser, "ALOTUS_SMTP_USER"), pass: envOr(*smtpPass, "ALOTUS_SMTP_PASS"), from: envOr(*smtpFrom, "ALOTUS_SMTP_FROM"),
	}

	sub, err := fs.Sub(webFS, "web")
	if err != nil {
		log.Fatal(err)
	}
	accts = loadAccounts()
	ghStartTimer()
	if abs, err := filepath.Abs(dataDir); err == nil {
		fmt.Println("Player data folder:", abs)
	}
	if len(accts.users) == 0 {
		fmt.Println("  NOTE: no accounts found there. That is normal on a first start. If this is an UPDATE, stop now and put your old data folder here (or start with -data <old folder>).")
	} else {
		fmt.Printf("  %d account(s) loaded\n", len(accts.users))
	}
	offl = loadOffline()
	whist = loadWhisperHist() // v5_708
	frs = loadFriends()
	cls = loadClans() // v5_493
	mkt = loadMarket() // v5_364
	wbs = loadWB()     // v5_571 World Boss events (worldboss.go)
	loadRift()         // v5_573 Raid Tickets of the Rift runs (rift.go)
	riftDefs = append(riftDefs, towerDefs()...)
	lbs = loadLB()     // v5_570 weekly leaderboards (leaderboard.go)
	duels = loadDuels() // v5_647 duel records (duelrecords.go)
	hub := newHub()
	theHub = hub
	go hub.run()
	mux := http.NewServeMux()
	accts.routes(mux)
	mux.HandleFunc("/ws", hub.serveWS)
	mux.HandleFunc("/api/status", statusHandler) // for the server list: name, version, live player count
	mux.Handle("/", newStaticHandler(sub))

	host := "127.0.0.1"
	if *lan {
		host = "0.0.0.0"
	}
	// Try the requested port first; if it is already in use, try the next ones, then let the OS pick a free port.
	var ln net.Listener
	for i := 0; i <= 50; i++ {
		ln, err = net.Listen("tcp", fmt.Sprintf("%s:%d", host, *port+i))
		if err == nil {
			break
		}
	}
	if err != nil {
		ln, err = net.Listen("tcp", host+":0")
	}
	if err != nil {
		log.Fatalf("cannot listen on %s: %v", host, err)
	}
	actual := ln.Addr().(*net.TCPAddr).Port
	if actual != *port {
		fmt.Printf("Port %d is already in use - using port %d instead.\n", *port, actual)
	}
	*port = actual
	setupStatus(*dirID, *dirName, *dirRegion, *dirMax)

	local := fmt.Sprintf("http://localhost:%d", *port)
	fmt.Println("World of Ascension MULTIPLAYER server running")
	fmt.Println("  Build: PvP arena = Arena (World 0) (players only, no monsters)")
	fmt.Println("  Play here:   ", local)
	if *lan {
		if addrs, _ := net.InterfaceAddrs(); addrs != nil {
			for _, a := range addrs {
				if ipn, ok := a.(*net.IPNet); ok && ipn.IP.To4() != nil && !ipn.IP.IsLoopback() {
					fmt.Printf("  On your network: http://%s:%d\n", ipn.IP, *port)
				}
			}
		}
	}
	if mailCfg.enabled() {
		fmt.Println("  Password reset emails: via", mailCfg.host)
	} else {
		fmt.Println("  Password reset emails: NOT configured (codes print in this window). Use -smtp-host, -smtp-user, -smtp-pass.")
	}
	fmt.Println("Close this window or press Ctrl+C to stop.")

	if !*noOpen {
		go func() { time.Sleep(400 * time.Millisecond); openBrowser(local) }()
	}
	if *oldDirToken != "" || os.Getenv("WOA_DIRECTORY_TOKEN") != "" {
		fmt.Println("  Server list: -dir-token / WOA_DIRECTORY_TOKEN is no longer used (see SERVER_LIST.txt: GITHUB_LIST_REPO / GITHUB_LIST_TOKEN)")
	}
	startListRegistration(*dirHost, *dirPort, actual) // v5_458 adds this server to servers.json on GitHub (never removes it)
	// v5_186 Ctrl+C / stop: write every pending account save to disk before exiting
	go func() {
		c := make(chan os.Signal, 1)
		signal.Notify(c, os.Interrupt, syscall.SIGTERM)
		<-c
		accts.flush()
		if lbs != nil {
			lbs.flush() // v5_607 ranking
		}
		if mkt != nil {
			mkt.flush() // v5_608
		}
		if wbs != nil {
			wbs.flush() // v5_608
		}
		duels.flush() // v5_647
		if offl != nil {
			offl.flush() // v5_708 pending whispers, history, friends and clans too
		}
		whist.flush()
		if frs != nil {
			frs.flush()
		}
		if cls != nil {
			cls.flush()
		}
		if ghConfigured() { // v5_274 a deploy / restart sends this signal: push the newest data to GitHub before the disk is lost (the host waits ~30 s)
			done := make(chan struct{})
			go func() {
				if msg, err := ghBackup(); err != nil {
					log.Printf("GitHub backup on shutdown failed: %v", err)
				} else {
					log.Print(msg)
				}
				close(done)
			}()
			select {
			case <-done:
			case <-time.After(20 * time.Second):
			}
		}
		os.Exit(0)
	}()
	log.Fatal(http.Serve(ln, mux))
}

// flagSet reports whether a command-line flag was given explicitly.
func flagSet(name string) bool {
	found := false
	flag.Visit(func(f *flag.Flag) {
		if f.Name == name {
			found = true
		}
	})
	return found
}
