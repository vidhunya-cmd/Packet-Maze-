(function (window) {
  "use strict";

  const CONFIG = {
    WIDTH: 960,
    HEIGHT: 600,
    TILE: 40,
    COLS: 24,
    ROWS: 15,

    PLAYER_RADIUS: 11,
    PLAYER_SPEED: 210,
    DRONE_RADIUS: 12,
    DRONE_SPEED: 75,
    DRONE_FAST_SPEED: 105,
    TELEPORT_COOLDOWN: 0.45,
    DT_CAP: 0.033,
    MAX_LIVES: 5,
    NET_PACKET_INTERVAL: 2.2,
    NET_PACKET_SPEED: 100,
    MAX_PACKET_HOPS: 20,
    LINK_CAPACITY: 4,
    LINK_QUEUE_MAX: 6,
    DELIVERY_TARGET: 6,
    DROP_LIMIT: 12,
    TIME_LIMIT: 150,

    STATES: {
      MENU: "MENU",
      PLAYING: "PLAYING",
      PAUSED: "PAUSED",
      WIN: "WIN",
      LOSE: "LOSE"
    },

    COLORS: {
      BG: "#0b1020",
      GRID: "#131c36",
      WALL_FILL: "#182442",
      WALL_TOP: "#233661",
      WALL_BORDER: "#2e4b82",
      START: "#143554",
      EXIT: "#00e676",
      EXIT_DIM: "#154d39",
      PLAYER: "#00e5ff",
      PLAYER_CORE: "#e0f7fa",
      SHARD: "#ffca28",
      KEY: "#ff8f00",
      GATE: "#7e57c2",
      GATE_BORDER: "#b39ddb",
      TELEPORT: "#d500f9",
      DRONE: "#ff3d5a",
      DRONE_CORE: "#ffd6dc",
      TEXT: "#e2f1ff",
      TEXT_MUTED: "#7ea1c4",
      LINK: "#1f4e7a",
      LINK_GREEN: "#00e676",
      LINK_YELLOW: "#ffca28",
      LINK_RED: "#ff3d5a",
      ROUTER: "#38bdf8",
      DEST_COLORS: ["#00e676", "#ffca28", "#d500f9", "#ff7043"]
    }
  };

  window.PM = window.PM || {};
  window.PM.CONFIG = CONFIG;
})(window);
