# Packet - Maze

A plain JavaScript 2D canvas game (`960 × 600`) with 5 handcrafted levels, network packet routing, congestion queuing, hazards, and Web Audio sound effects. No external libraries or build step required.

## Controls
- **Start / Restart (MENU, WIN, LOSE)**: `Enter` or click an unlocked level button
- **Click a router**: Cycle its outgoing link arrow
- **Move player packet**: `Arrow Keys` or `WASD`
- **Pause / Resume**: `P` (or click `P` button)
- **Restart Level**: `R` (or click `RESTART` button)
- **Mute / Unmute Audio**: `M`
- **How to Play**: `H` (or click `HOW TO PLAY (H)` on the menu)

## Levels
1. **Level 1** — 1 source, 2 coloured destinations, light traffic, and onboarding hint
2. **Level 2** — 2 sources, lighter link capacity (`1`), and a warned virus that slows one link
3. **Level 3** — 3 colours, faster traffic, and links warning before going offline (one route stays open)
4. **Level 4** — Firewall nodes that open and close, plus gold-ringed priority packets (`+2` score)
5. **Level 5** — 4 colours, traffic bursts, virus, offline links, firewalls, and priority packets

## Features
- Delta-time loop capped at `0.033` s (single `requestAnimationFrame` loop)
- States: `MENU`, `PLAYING`, `PAUSED`, `WIN`, `LOSE`
- Scaled mouse coordinate mapping for router and HUD button clicks
- Link capacity colour coding (`green` / `yellow` / `red`), packet queuing, and full-queue drops
- 20-hop packet expiration
- Glowing packets, traveling link pulses, drop bursts, and Web Audio API beeps (unlocked after user gesture)
- Level select, unlock progression, and best scores persisted in `localStorage` inside `try/catch`

## How to Run
Open `index.html` directly in any modern browser.
