WORLD OF ASCENSION - current state (v5_201; ground shader v5_261; animations v5_322; animation level of detail v5_331)
Full version history: CHANGELOG.txt

RUN / BUILD
  build.bat       builds web/game.js from web-src/client/ (needs Node.js), then WorldOfEly.exe (needs Go: https://go.dev/dl/)
  node tools/build_client.js [--check]   stitches web-src/client/*.js into web/game.js.  EDIT THE PARTS IN web-src/client/, NOT web/game.js (it is regenerated)
  run-lan.bat     starts it for a LAN (edit your admin e-mail inside)
  node tools/check_constants.js   run BEFORE every build: the constants shared by server and client must agree
  node tools/class_sim.js [level] class comparison from the real skill tables

SERVER LIST: directory.go answers GET /api/status (live players, version) for woa-server-list; listreg.go can add this server to the list by itself at start-up (the list is servers.json on GitHub). Read SERVER_LIST.txt

PLAYER DATA / UPDATING: all accounts, levels and gear are in a separate data folder (-data), not in the game files. Read UPDATING.txt before updating a live server.

FILES
  main.go static.go ws.go    server start-up, static files (everything in web/ is embedded), websocket
  game.go                    world, monsters, PvP rules + damage, chat commands, message handling
  worldboss.go               (v5_571) World Boss events every 4 h, individual rewards, shared locking chests, data/worldboss.json
  leaderboard.go             (v5_570) weekly Level / Boss damage / Arena wins boards, saved in data/leaderboard.json
  party.go friends.go clans.go  parties, friends, clans     accounts.go mail.go offline.go coupons.go   accounts / mail / whispers / coupons
  web/index.html             markup + CSS only
  web-src/client/*.js        SOURCE of the client game, 10 parts: 01_core (constants, classes, skills, player, world) 02_combat 03_items_forge_bag 04_input_wardrobe 05_render2d 06_render3d 07_hud 08_network_social 09_chat_ui 10_main_loop  (+ 03_pets: pet eggs, hatching, combining; 03_quests: quests, quest NPCs, world locks)
                             (one closure on purpose: they share state, so they are stitched, not separate modules)
  web/game.js                GENERATED from the parts above (the whole client game)
  web/fx3d.js                3D sky (clouds, auroras, stars, per-world celestial bodies), fog + ground mist, glow sprites, level-up light pillars (off switch: ?fx3=0)
  web/three-compat.js        keeps a newer Three.js looking like r128 (see THREE_UPGRADE.txt)
  web/trees3d.js             real tree models (v5_321): swaps the primitive tree props of the 3D scenery for the Quaternius tree pack in web/trees/ (trees.json, trees.bin, tex/); RECIPES = which prop gets which trees; ?trees=0 turns it off; tools/make_trees.py rebuilds the pack from the OBJ files
  web/skillfx3d.js           (v5_327; spell sprites removed v5_329) skill cast effects: Attack Slashes meshes only (web/skillfx/); ?skfx=0 turns it off; tools/make_skillfx.py rebuilds the slashes
  web/pets3d.js              3D pet models (PET3D.make(species, class)): chicken, dragon, fairy, phoenix, tiger, wolf + class effects
  web/vrm3d.js              VRM 1.0 loader + rig for the Cultivator avatars (web/Cultivator_He.vrm, web/Cultivator_She.vrm) and the Night Blade avatars (web/NightBlade_He.vrm, web/NightBlade_She.vrm) and the Iron Guardian avatars (web/IronGuardian_He.vrm, web/IronGuardian_She.vrm) and the Storm Archer avatars (web/StormArcher_He.vrm, web/StormArcher_She.vrm) and the Spirit Summoner avatars (web/SpiritSummoner_He.vrm, web/SpiritSummoner_She.vrm); the class outfits (v5_371 Cultivator Ronin; v5_372 Night Blade Ninja, Iron Guardian Gladiator, Storm Archer Robin, Spirit Summoner Mage; Wardrobe > Outfit): web/*_Ronin.vrm, *_Ninja.vrm, *_Gladiator.vrm, *_Robin.vrm, *_Mage.vrm, made by tools/make_ronin.py and tools/make_outfits.py (+ outfit_lib.py)
                             (older note: the Cultivator Ronin outfit: web/Cultivator_He_Ronin.vrm, web/Cultivator_She_Ronin.vrm, made by tools/make_ronin.py; weapons (v5_317): web/weapons/Sword|Dagger|Hammer|Bow|Staff.glb, mounted on the VRM hands, hold angles in WSPEC; ?vrm=0 hides all avatars (v5_300: the old built-in 3D bodies are deleted, models3d.js keeps only the animation rig)
  web/anim3d.js + web/anims/   (v5_322) the 82 moves of the Universal Animation Library 1 + 2 (Quaternius, CC0) on the VRM avatars: locomotion, jump, dodge, per-class attacks, skills, hit, death, mining, potion, and /emotes (type /emotes). ?anim=0 = the old procedural moves. (v5_330) every skill and signature skill has its own cast move (SKILL in anim3d.js), all 82 clips are in use. node tools/test_skillmoves.js checks them. tools/bake_anims.py rebuilds web/anims from the two library folders
                             (v5_331) slower phones: cheaper maths + ANIM3D.due() thins out the poses of OTHER players (stride by distance / device / frame time; attacks, hits and dodges are never thinned), off-screen players are hidden, far monsters and peer pets animate every 2nd frame on a weak device. ?alod=0 turns the thinning off. node tools/test_anim_lod.js, test_vrm_lod.js, bench_anim3d.js
  web/NPC_*.vrm               (v5_393) hub NPCs (Gatekeeper He/She, Smith He/She, Potion Merchant) on the player VRM bodies in simple outfits, made by tools/make_npc_outfits.py; drawn by npc3 in 06_render3d.js
  (v5_394) quest task kinds mine / egg / hatch / pet / forge / gear: documented at the top of 03_quests.js, used in 03_quests_story.js
  web-src/client/03_quests_story.js  (v5_392) the 59 story quests ("Eternity's Embrace"), 3-5 per world before each seal quest; edit the lists there
  web/models3d.js audio.js tutorial.js sw.js manifest.json

CLASSES (passives; skills are in web/game.js: CLB, CLS_GEN, NB_T, SKILLS)
  Cultivator       all-rounder: +5% crit, +20% max Qi, +10% DEF.  Ranged qi spells, heals, melee strikes.  PvP reach 420
  Night Blade      assassin: +10% crit, -10% max HP.  Teleport, poison, blade storm, lifesteal.            PvP reach 440
  Iron Guardian    tank: +25% max HP, +40% DEF, +10% speed, -35% PvP damage from melee range.  Melee only. PvP reach 260
                   Iron Charge closes gaps; War Cry taunts monsters and shares an ATK buff with the party.
  Storm Archer     marksman: +15% crit, +10% speed.  Longest range (normal attack 460).                    PvP reach 560
  Spirit Summoner  summoner: +62.5% max Qi, -5% max HP, half cooldowns.  Wolves, spirits, soul heals.      PvP reach 480
  Every class: 3 starters at level 1, then a new skill every 5 levels (200 per class). Switch class in the Skill Book (K).
  SIGNATURE SKILLS (v5_160): every class also gets a unique skill with its own mechanic at Lv 25 / 50 / 100 / 200 / 300 / 500 / 750 / 1000 (40 in all, SIGD in web/game.js). Details: CHANGELOG.txt, top of v5_160.

PARTY: Rift party (simple raid) up to 5 players, Dungeon party (boss raid) up to 15 players (v5_572)
  /invite name [rift|dungeon]  /accept /decline /leave /kick /leader /disband  /ptype rift|dungeon (leader switches the type)
  Heals heal nearby party mates for half; War Cry / Might share half their ATK buff; Iron Guardian War Cry taunts monsters.

RIFT RUNS (v5_573, lobbies v5_574)  Menu > Rift or /rift = the "Raid Party" window. 65 rifts, one per 20 boss levels (Lv 20 ... 900, 1020 ... 1400). Instanced boss run for up to 5 players. Needs the PS shown and 1 Raid Ticket per member (3 a day).
  Create a Raid opens a lobby that is listed under its rift: anybody who fits joins by tapping it (no approval; Private = password, Clan = clan mates), the leader can kick, set Auto-Start and press Start. Kill the boss within 10 minutes; the reward depends on your damage share.
  v5_575: a run is played on its own STRIP map: 5 monster groups of 24 (levels climbing to nearly the boss level), then the boss arena; DEF raised for a team of 5, big boss HP, minions keep appearing round the fighting boss (riftstrip.go).
  Files: rift.go (rifts, run), riftstrip.go (strip map), riftlobby.go (lobbies), rift_test.go, web-src/client/04_rift.js (window, fits phones), data/rift.json (tickets).
  TICKET SHOP + TRADE (v5_594): Raids window > ticket button. Coins buy up to 5 Rift + 2 Dungeon Tickets a week (price rises with each; resets Monday 00:00 UTC), and tickets can be put into the trade window (a player can receive 7 Rift + 2 Dungeon a week by trade). raidshop.go, raidshop_test.go; the limits are constants at the top of raidshop.go.

DUNGEON RAIDS (v5_586)  Menu > Rift > Dungeon tab, or /dungeon. The big brother of the Rift: 26 dungeons, one per 50 boss levels (Lv 50 ... 900, 1050 ... 1400), up to 15 players (a Dungeon party), 7 groups of 42 monsters, a MEDIUM BOSS in the middle group (group 4) that must fall before that group counts as cleared,
  a much bigger final boss, 45 minutes, and bigger rewards (top 5 damage, last hit, medium boss bonus, first clear). Same lobbies / invites / tickets as the Rifts (one Raid Ticket, 3 a day). Code: the same files as the Rift (rift.go dg* constants, riftstrip.go dgGeo, riftlobby.go, dungeon_test.go).

PVP
  Modes: Peaceful / Lawful / Hostile / Carnal (rule table: pvpCanHit in game.go = pvpRule in web/game.js). The safe hub is no-PvP.
  Server checks: mode, reach per class (pvpHitRange + slack), hit tokens, per-hit cap, defence curve, level compression.
  Level compression: a level lead counts for at most 100 levels (pvpMaxGap / PVP_MAX_GAP), so a high level player cannot one-shot a low level one.
  Damage numbers, stats and gear are still reported by the client (see "Known limits").

CONSTANTS THAT MUST MATCH (checked by tools/check_constants.js)
  pvpMult/PVP_MULT  pvpCapGap/PVP_CAP_GAP  pvpMaxGap/PVP_MAX_GAP  pDef*/PDEF_*  arenaR/ARENA_R  monLose, monLeash, bossLose, bossLeash / MON_*, BOSS_*
  Also keep equal by hand: pvpHitRange (game.go) with the class reaches, pvpCanHit with pvpRule, worldDefs with WORLDS.

BUILDINGS (v5_172)  15 building kinds (cottages, halls, pagodas, skyscrapers, domes, round towers, yurts, obelisks, ziggurats, windmills, crystal spires, longhouses, lighthouses, wells), a different architecture per world (CUL in web/game.js),
                    villages / hamlets / lone tall landmarks / downtowns scattered over each map. Solid; watchtowers, ziggurat tiers and wells can be jumped onto.

KNOWN LIMITS
  - The client decides its own damage, loot and stats; the server caps and range-checks but does not recompute damage. A modified client can cheat within those caps.
  - Root effects do not exist yet. Slow exists only as the 10% 'got hit' slow (v5_277).
  - Skills 9-200 of a class repeat the same 8 skill types with scaling numbers (the 8 signature skills per class are the exception).
