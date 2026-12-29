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
    // Level 1: Intro Maze
    [
      "########################",
      "#S....#...*....#.......#",
      "#.##..#..####..#..###..#",
      "#..#..#.....#..#....#..#",
      "##.#..####..#..###..#..#",
      "#..#.....#..#..*....#..#",
      "#..####..#..######..#..#",
      "#.....#..#..........#..#",
      "####..#..####..###..#..#",
      "#..*..#.....#..#.#..#..#",
      "#..#######..#..#.#..#..#",
      "#........#..#..#.#..*..#",
      "#.#####..#..#..#.#.###.#",
      "#.....#..*..#....#....E#",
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

  function parseLevel(index) {
    const safeIndex = Math.max(0, Math.min(RAW_LEVELS.length - 1, index));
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
      drones
    };
  }

  window.PM = window.PM || {};
  window.PM.LEVEL_COUNT = RAW_LEVELS.length;
  window.PM.parseLevel = parseLevel;
})(window);
