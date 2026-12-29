# Packet - Maze

A plain JavaScript 2D canvas game (`960 × 600`) with 5 handcrafted maze levels. Guide the data packet from the start node to the exit port while dodging patrolling firewall drones, unlocking gates with keys, collecting data shards, and using teleporter pads.

## Controls
- **Move**: `Arrow Keys` or `WASD`
- **Start / Next Level**: `Enter`, `Space`, or `Click`
- **Reset Level**: `R`
- **Pause / Resume**: `P` or `Esc`

## Project Structure
- `index.html` — Page shell and `960 × 600` canvas
- `style.css` — Minimal centered dark-theme layout
- `js/config.js` — Constants, colors, dimensions, and game states
- `js/input.js` — Keyboard and click input handler
- `js/entities.js` — `PacketPlayer`, `DroneEnemy`, and `Particle`
- `js/levels.js` — 5 ASCII-defined maze levels (`24 × 15` tiles at `40px`)
- `js/game.js` — Game loop, collision, pickups, teleporters, and rendering
- `js/main.js` — Entry point (`requestAnimationFrame`)
- `RULES.md` — Project rules and constraints

## How to Run
Open `index.html` directly in any modern browser. No build step or external libraries required.
