(function (window) {
  "use strict";

  const { CONFIG, DroneEnemy } = window.PM;

  // Legend (24 columns x 15 rows = 960 x 600 at 40px tiles):
  // '#' = Wall
  // '.' = Open path
  // 'S' = Start
  // 'E' = Exit
  // '*' = Data Shard (optional bonus / progress)
  // 'K' = Key (opens all 'G' gates in the level)
  // 'G' = Locked Gate
  // 'H' = Horizontal Patrol Drone
  // 'V' = Vertical Patrol Drone
  // 'F' = Fast Horizontal Patrol Drone
  // 'T' = Teleporter Pad (pairs 2 pads)

  const RAW_LEVELS = [
    // Level 1: Intro Maze (wide, clear, guaranteed open path S -> E)
    [
      "########################",
      "#S........*............#",
      "#.######..####..######.#",
      "#.#....#..#..#..#....#.#",
      "#.#..*....#..#..#.*..#.#",
      "#.#..######..#..####.#.#",
      "#.#..........#.......#.#",
      "#.#########..######..#.#",
      "#.........#..#....#..#.#",
      "#.######..#..#.*..#..#.#",
      "#.#..*....#..#....#..#.#",
      "#.#..######..######..#.#",
      "#.#..................#.#",
      "#.........*...........E#",
      "########################"
    ],

    // Level 2: Firewall Patrols
    [
      "########################",
      "#S...#.................#",
      "#.#..#.####..H...####..#",
      "#.#..#....#......#..*..#",
      "#.#..###..######.#..##.#",
      "#....*....#...*..#.....#",
      "###.####..#.####.####..#",
      "#...#..#..#..H...#.....#",
      "#.#.#..#..######.#.###.#",
      "#.#.*..#.........#..*..#",
      "#.####.####.####.####..#",
      "#......#..H.#..#.......#",
      "#.####.#..###..#.#####.#",
      "#.*..#........*..#....E#",
      "########################"
    ],

    // Level 3: Keys & Locked Gates
    [
      "########################",
      "#S...#.......#K..#....E#",
      "#.##.#..###..#...#.##.G#",
      "#..#.#..#.#..#.V.#.##.##",
      "##.#.#..#.#..#...#..*..#",
      "#..#.#..*.*..#.###.###.#",
      "#..#.#..###..#...#.....#",
      "#..#..H......#...####..#",
      "#..#######...#..V...#..#",
      "#K.#.....#...#####..#..#",
      "#..#.##..#...#...*..#..#",
      "#.*#..#..#####...####..#",
      "#.###.#........H.#..*..#",
      "#.....#..*.......#.....#",
      "########################"
    ],

    // Level 4: Teleporter Relay
    [
      "########################",
      "#S...#..*...#....#..*..#",
      "#.##.#.####.#.##.#.###.#",
      "#..#.#....#.#.#..#...#.#",
      "##.#.####.#.#.#.####.#.#",
      "#..#...T#.#.#.#..*...#.#",
      "#..####.#.#.#.######.#.#",
      "#...H...#...#....H...#.#",
      "#.#####.####.######..#.#",
      "#.*...#..K.#.T....#..#.#",
      "###.#.####.#.####.#..#.#",
      "#...#....#.#.#..V.#..#.#",
      "#.######.#.#.#....G..#.#",
      "#......#.*.#.#..*....#E#",
      "########################"
    ],

    // Level 5: Core Gauntlet
    [
      "########################",
      "#S..#..K.#....H...#...K#",
      "#.#.#.##.#.######.#.##.#",
      "#.#.#..*.#.#..T.#.#.*..#",
      "#.#.####.#.#.##.#.####.#",
      "#.#..F...#.#..V.#..F...#",
      "#.######.#.####.#.####.#",
      "#..*...#.#......#.#..*.#",
      "###.##.#.####.###.#.##.#",
      "#...#..#..T.#...#.#..#.#",
      "#.###.#####.#.V.#.##.#.#",
      "#.*.#.....#.#...#..*.#.#",
      "#.#######.#.###.####.G.#",
      "#....F....#...*.....#E.#",
      "########################"
    ]
  ];

  const LEVEL_META = [
    {
      spawnInterval: 3.0,
      packetSpeed: 85,
      deliveryTarget: 4,
      dropLimit: 12,
      timeLimit: 180,
      hint: "Easy start! Click routers to switch arrows. Match packet colour to destination!"
    },
    {
      spawnInterval: 2.6,
      packetSpeed: 90,
      linkCapacity: 3,
      hasVirus: true,
      deliveryTarget: 6,
      dropLimit: 12,
      timeLimit: 180,
      hint: "VIRUS slows one link. Plenty of time and capacity — relax and route!"
    },
    {
      spawnInterval: 2.0,
      packetSpeed: 105,
      colours: 3,
      hasOfflineLinks: true,
      deliveryTarget: 8,
      dropLimit: 12,
      timeLimit: 150,
      hint: "3 colours! Watch for WARNING -> OFFLINE links."
    },
    {
      spawnInterval: 1.8,
      packetSpeed: 110,
      hasFirewall: true,
      hasPriority: true,
      deliveryTarget: 10,
      dropLimit: 12,
      timeLimit: 150,
      hint: "Firewall nodes open & close. Priority packets score +2!"
    },
    {
      spawnInterval: 1.6,
      packetSpeed: 115,
      colours: 4,
      hasBursts: true,
      hasVirus: true,
      hasOfflineLinks: true,
      hasFirewall: true,
      hasPriority: true,
      deliveryTarget: 12,
      dropLimit: 12,
      timeLimit: 150,
      hint: "FINAL: 4 colours, bursts, virus, offline links & firewalls!"
    }
  ];

  function parseLevel(index) {
    const safeIndex = Math.max(0, Math.min(RAW_LEVELS.length - 1, index));
    const meta = LEVEL_META[safeIndex] || LEVEL_META[0];
    const rows = RAW_LEVELS[safeIndex];
    const T = CONFIG.TILE;

    const walls = [];
    const shards = [];
    const keys = [];
    const gates = [];
    const teleporters = [];
    const drones = [];
    let start = { x: T * 1.5, y: T * 1.5 };
    let exit = { x: T * 22.5, y: T * 13.5, col: 22, row: 13 };

    const grid = [];

    for (let r = 0; r < rows.length; r++) {
      const rowArr = [];
      const line = rows[r];
      for (let c = 0; c < line.length; c++) {
        const ch = line[c];
        const cx = c * T + T / 2;
        const cy = r * T + T / 2;
        rowArr.push(ch);

        if (ch === "#") {
          walls.push({ col: c, row: r });
        } else if (ch === "S") {
          start = { x: cx, y: cy, col: c, row: r };
        } else if (ch === "E") {
          exit = { x: cx, y: cy, col: c, row: r };
        } else if (ch === "*") {
          shards.push({ x: cx, y: cy, collected: false });
        } else if (ch === "K") {
          keys.push({ x: cx, y: cy, collected: false });
        } else if (ch === "G") {
          gates.push({ col: c, row: r, open: false });
        } else if (ch === "T") {
          teleporters.push({ x: cx, y: cy, col: c, row: r });
        } else if (ch === "H") {
          drones.push(new DroneEnemy(cx, cy, "h", CONFIG.DRONE_SPEED));
        } else if (ch === "V") {
          drones.push(new DroneEnemy(cx, cy, "v", CONFIG.DRONE_SPEED));
        } else if (ch === "F") {
          drones.push(new DroneEnemy(cx, cy, "h", CONFIG.DRONE_FAST_SPEED));
        }
      }
      grid.push(rowArr);
    }

    const nodes = [];
    const links = [];

    nodes.push({
      id: "src",
      type: "source",
      x: start.x,
      y: start.y,
      color: CONFIG.COLORS.PLAYER,
      label: "SRC"
    });

    // Level 2: 2 sources
    if (safeIndex === 1) {
      nodes.push({
        id: "src_2",
        type: "source",
        x: CONFIG.TILE * 1.5,
        y: CONFIG.TILE * 13.5,
        color: CONFIG.COLORS.PLAYER,
        label: "SRC2"
      });
    }

    const destColor = CONFIG.COLORS.DEST_COLORS[safeIndex % CONFIG.COLORS.DEST_COLORS.length];
    nodes.push({
      id: "dst",
      type: "destination",
      x: exit.x,
      y: exit.y,
      color: destColor,
      label: "DST"
    });

    // Level 1: 1 source, 2 coloured destinations
    if (safeIndex === 0) {
      nodes.push({
        id: "dst_2",
        type: "destination",
        x: CONFIG.TILE * 22.5,
        y: CONFIG.TILE * 2.5,
        color: CONFIG.COLORS.DEST_COLORS[1],
        label: "DST2"
      });
    }

    // Level 3: 3 coloured destinations
    if (safeIndex === 2) {
      nodes.push({
        id: "dst_2",
        type: "destination",
        x: CONFIG.TILE * 22.5,
        y: CONFIG.TILE * 13.5,
        color: CONFIG.COLORS.DEST_COLORS[0],
        label: "DST2"
      });
      nodes.push({
        id: "dst_3",
        type: "destination",
        x: CONFIG.TILE * 1.5,
        y: CONFIG.TILE * 13.5,
        color: CONFIG.COLORS.DEST_COLORS[1],
        label: "DST3"
      });
    }

    const routerIds = [];
    for (let i = 0; i < teleporters.length; i++) {
      const id = "rtr_tp_" + i;
      routerIds.push(id);
      nodes.push({
        id,
        type: "router",
        x: teleporters[i].x,
        y: teleporters[i].y,
        color: CONFIG.COLORS.TELEPORT,
        label: "R" + (i + 1)
      });
    }

    for (let i = 0; i < keys.length; i++) {
      const id = "rtr_key_" + i;
      routerIds.push(id);
      nodes.push({
        id,
        type: "router",
        x: keys[i].x,
        y: keys[i].y,
        color: CONFIG.COLORS.KEY,
        label: "K" + (i + 1)
      });
    }

    if (routerIds.length === 0) {
      links.push({ from: "src", to: "dst", color: CONFIG.COLORS.LINK });
      if (safeIndex === 0) {
        links.push({ from: "src", to: "dst_2", color: CONFIG.COLORS.DEST_COLORS[1] });
      }
    } else {
      links.push({ from: "src", to: routerIds[0], color: CONFIG.COLORS.LINK });
      for (let i = 0; i < routerIds.length - 1; i++) {
        links.push({ from: routerIds[i], to: routerIds[i + 1], color: CONFIG.COLORS.LINK });
      }
      links.push({ from: routerIds[routerIds.length - 1], to: "dst", color: destColor });
    }

    if (safeIndex === 1) {
      links.push({ from: "src_2", to: routerIds.length > 0 ? routerIds[0] : "dst", color: CONFIG.COLORS.LINK });
    }

    const virus = meta.hasVirus && links.length > 0
      ? { linkIndex: 0, factor: 0.45 }
      : null;

    const offlineState = meta.hasOfflineLinks && links.length > 1
      ? { timer: 4.0, phase: "IDLE", linkIndex: 1 }
      : null;

    // Level 5: 4 coloured destinations
    if (safeIndex === 4) {
      nodes.push({
        id: "dst_2",
        type: "destination",
        x: CONFIG.TILE * 22.5,
        y: CONFIG.TILE * 1.5,
        color: CONFIG.COLORS.DEST_COLORS[0],
        label: "DST2"
      });
      nodes.push({
        id: "dst_3",
        type: "destination",
        x: CONFIG.TILE * 1.5,
        y: CONFIG.TILE * 13.5,
        color: CONFIG.COLORS.DEST_COLORS[1],
        label: "DST3"
      });
      nodes.push({
        id: "dst_4",
        type: "destination",
        x: CONFIG.TILE * 22.5,
        y: CONFIG.TILE * 13.5,
        color: CONFIG.COLORS.DEST_COLORS[2],
        label: "DST4"
      });
    }

    // Give each router candidate outgoing links so players can cycle them
    const allNodeIds = nodes.map((n) => n.id);
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      if (n.type === "router") {
        const candidates = allNodeIds.filter((id) => id !== n.id && id !== "src");
        // Prefer the next sequential link target as the initial outgoing route
        const linked = links.find((l) => l.from === n.id);
        if (linked && candidates.indexOf(linked.to) !== -1) {
          n.outIndex = candidates.indexOf(linked.to);
        } else {
          n.outIndex = 0;
        }
        n.outLinks = candidates;
        if (meta.hasFirewall) {
          n.isFirewall = true;
          n.fwOpen = true;
          n.fwTimer = 3.0 + (i % 2) * 1.5;
        }
      }
    }

    return {
      index: safeIndex,
      total: RAW_LEVELS.length,
      grid,
      walls,
      start,
      exit,
      shards,
      keys,
      gates,
      teleporters,
      drones,
      nodes,
      links,
      meta,
      virus,
      offlineState
    };
  }

  window.PM = window.PM || {};
  window.PM.LEVEL_COUNT = RAW_LEVELS.length;
  window.PM.parseLevel = parseLevel;
})(window);
