(function (window) {
  "use strict";

  const { CONFIG, InputHandler, PacketPlayer, Particle, LinkPacket, parseLevel, LEVEL_COUNT } = window.PM;

  class Game {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d");
      this.input = new InputHandler(canvas);
      this.state = CONFIG.STATES.MENU;
      this.levelIndex = 0;
      this.level = null;
      this.player = new PacketPlayer(60, 60);
      this.particles = [];
      this.linkPackets = [];
      this.linkQueues = {};
      this.packetSpawnTimer = 0;
      this.packetSpawnCount = 0;
      this.time = 0;
      this.runTime = 0;
      this.resets = 0;
      this.score = 0;
      this.drops = 0;
      this.timeLeft = CONFIG.TIME_LIMIT;
      this.lives = CONFIG.MAX_LIVES;
      this.shakeTime = 0;
      this.pauseBtn = { x: CONFIG.WIDTH - 134, y: 6, w: 34, h: 28 };
      this.restartBtn = { x: CONFIG.WIDTH - 92, y: 6, w: 82, h: 28 };
      this.levelButtons = [];
      for (let i = 0; i < LEVEL_COUNT; i++) {
        this.levelButtons.push({
          index: i,
          x: CONFIG.WIDTH / 2 - (LEVEL_COUNT * 110 - 14) / 2 + i * 110,
          y: CONFIG.HEIGHT / 2 + 88,
          w: 96,
          h: 62
        });
      }
      this.unlocked = 0;
      this.bestScores = new Array(LEVEL_COUNT).fill(0);
      this.audioCtx = null;
      this.muted = false;
      this.showHelp = false;
      this.helpBtn = { x: CONFIG.WIDTH / 2 - 76, y: CONFIG.HEIGHT / 2 + 168, w: 152, h: 32 };
      this.loadProgress();
      this.loadLevel(0);
    }

    loadLevel(index) {
      this.levelIndex = index;
      this.level = parseLevel(index);
      this.player.reset(this.level.start.x, this.level.start.y);
      this.particles = [];
      this.linkPackets = [];
      this.linkQueues = {};
      this.packetSpawnTimer = 0;
      this.packetSpawnCount = 0;
      this.shakeTime = 0;
    }

    spawnDropBurst(x, y) {
      this.spawnBurst(x, y, CONFIG.COLORS.LINK_RED, 16);
      this.spawnBurst(x, y, "#ffffff", 6);
    }

    unlockAudio() {
      try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        if (!this.audioCtx) {
          this.audioCtx = new AudioCtx();
        }
        if (this.audioCtx.state === "suspended") {
          this.audioCtx.resume();
        }
      } catch (err) {
        // Ignore audio errors
      }
    }

    playTone(freqStart, freqEnd, duration, type, volume) {
      if (this.muted) return;
      try {
        this.unlockAudio();
        if (!this.audioCtx) return;
        const now = this.audioCtx.currentTime;
        const osc = this.audioCtx.createOscillator();
        const gain = this.audioCtx.createGain();
        osc.type = type || "sine";
        osc.frequency.setValueAtTime(freqStart, now);
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration);
        gain.gain.setValueAtTime(volume || 0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
        osc.connect(gain);
        gain.connect(this.audioCtx.destination);
        osc.start(now);
        osc.stop(now + duration + 0.02);
      } catch (err) {
        // Ignore audio errors if blocked or unsupported
      }
    }

    playActionBeep() {
      this.playTone(440, 620, 0.07, "triangle", 0.06);
    }

    playDamageBeep() {
      this.playTone(220, 110, 0.16, "sawtooth", 0.06);
    }

    playWinBeep() {
      this.playTone(523, 659, 0.12, "sine", 0.08);
      setTimeout(() => this.playTone(659, 784, 0.14, "sine", 0.08), 110);
      setTimeout(() => this.playTone(784, 1046, 0.22, "sine", 0.09), 230);
    }

    playDeliveryPing() {
      this.playTone(660, 990, 0.14, "sine", 0.08);
    }

    spawnBurst(x, y, color, count) {
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + Math.random() * 0.4;
        const speed = 40 + Math.random() * 110;
        this.particles.push(
          new Particle(
            x,
            y,
            Math.cos(angle) * speed,
            Math.sin(angle) * speed,
            color,
            0.35 + Math.random() * 0.25,
            3 + Math.random() * 2
          )
        );
      }
    }

    isSolidTile(col, row) {
      if (col < 0 || col >= CONFIG.COLS || row < 0 || row >= CONFIG.ROWS) {
        return true;
      }
      if (this.level.grid[row][col] === "#") {
        return true;
      }
      for (let i = 0; i < this.level.gates.length; i++) {
        const g = this.level.gates[i];
        if (!g.open && g.col === col && g.row === row) {
          return true;
        }
      }
      return false;
    }

    collidesWithWorld(x, y, radius) {
      const T = CONFIG.TILE;
      const minCol = Math.floor((x - radius) / T);
      const maxCol = Math.floor((x + radius) / T);
      const minRow = Math.floor((y - radius) / T);
      const maxRow = Math.floor((y + radius) / T);

      for (let r = minRow; r <= maxRow; r++) {
        for (let c = minCol; c <= maxCol; c++) {
          if (this.isSolidTile(c, r)) {
            const rx = c * T;
            const ry = r * T;
            const closestX = Math.max(rx, Math.min(x, rx + T));
            const closestY = Math.max(ry, Math.min(y, ry + T));
            const dx = x - closestX;
            const dy = y - closestY;
            if (dx * dx + dy * dy < radius * radius) {
              return true;
            }
          }
        }
      }
      return false;
    }

    isPointInRect(px, py, rect) {
      return px >= rect.x && px <= rect.x + rect.w && py >= rect.y && py <= rect.y + rect.h;
    }

    loadProgress() {
      try {
        const raw = window.localStorage.getItem("packet_maze_progress");
        if (!raw) return;
        const data = JSON.parse(raw);
        if (typeof data.unlocked === "number") {
          this.unlocked = Math.max(0, Math.min(LEVEL_COUNT - 1, Math.floor(data.unlocked)));
        }
        if (Array.isArray(data.bestScores)) {
          for (let i = 0; i < LEVEL_COUNT; i++) {
            if (typeof data.bestScores[i] === "number" && data.bestScores[i] > 0) {
              this.bestScores[i] = data.bestScores[i];
            }
          }
        }
      } catch (err) {
        // Ignore storage errors (private browsing / quota / disabled)
      }
    }

    saveProgress() {
      try {
        window.localStorage.setItem(
          "packet_maze_progress",
          JSON.stringify({
            unlocked: this.unlocked,
            bestScores: this.bestScores
          })
        );
      } catch (err) {
        // Ignore storage errors
      }
    }

    recordLevelWin() {
      if (this.score > (this.bestScores[this.levelIndex] || 0)) {
        this.bestScores[this.levelIndex] = this.score;
      }
      if (this.levelIndex + 1 < LEVEL_COUNT && this.levelIndex + 1 > this.unlocked) {
        this.unlocked = this.levelIndex + 1;
      }
      this.saveProgress();
    }

    startNewGame(levelIdx) {
      const target = typeof levelIdx === "number" ? levelIdx : 0;
      this.state = CONFIG.STATES.PLAYING;
      this.runTime = 0;
      this.resets = 0;
      this.score = 0;
      this.drops = 0;
      this.timeLeft = CONFIG.TIME_LIMIT;
      this.lives = CONFIG.MAX_LIVES;
      this.loadLevel(target);
    }

    update(dt) {
      this.time += dt;

      if (this.shakeTime > 0) {
        this.shakeTime = Math.max(0, this.shakeTime - dt);
      }

      const click = this.input.getClick();
      const clickedPause = click && this.isPointInRect(click.x, click.y, this.pauseBtn);
      const clickedRestart = click && this.isPointInRect(click.x, click.y, this.restartBtn);

      if (this.input.consume("KeyM")) {
        this.muted = !this.muted;
      }

      if (click || this.input.consume("Enter")) {
        this.unlockAudio();
      }

      // State transitions
      if (this.state === CONFIG.STATES.MENU) {
        this.updateLinkPackets(dt);
        if (this.showHelp) {
          if (click || this.input.consume("KeyH") || this.input.consume("Escape")) {
            this.showHelp = false;
          }
          this.input.clearFrame();
          return;
        }
        if (click && this.isPointInRect(click.x, click.y, this.helpBtn)) {
          this.showHelp = true;
          this.playActionBeep();
          this.input.clearFrame();
          return;
        }
        if (this.input.consume("KeyH")) {
          this.showHelp = true;
          this.input.clearFrame();
          return;
        }
        if (click) {
          for (let i = 0; i < this.levelButtons.length; i++) {
            const btn = this.levelButtons[i];
            if (i <= this.unlocked && this.isPointInRect(click.x, click.y, btn)) {
              this.playActionBeep();
              this.startNewGame(i);
              this.input.clearFrame();
              return;
            }
          }
        }
        if (this.input.consume("Enter")) {
          this.startNewGame(0);
        }
        this.input.clearFrame();
        return;
      }

      if (this.state === CONFIG.STATES.WIN || this.state === CONFIG.STATES.LOSE) {
        this.updateParticles(dt);
        if (this.input.consume("Enter") || click) {
          this.startNewGame();
        }
        this.input.clearFrame();
        return;
      }

      if (this.input.consume("KeyP") || clickedPause) {
        this.state = this.state === CONFIG.STATES.PAUSED ? CONFIG.STATES.PLAYING : CONFIG.STATES.PAUSED;
        this.input.clearFrame();
        return;
      }

      if (this.input.consume("KeyR") || clickedRestart) {
        if (this.state === CONFIG.STATES.PAUSED) {
          this.startNewGame();
        } else {
          this.resets += 1;
          this.timeLeft = CONFIG.TIME_LIMIT;
          this.loadLevel(this.levelIndex);
        }
        this.input.clearFrame();
        return;
      }

      if (this.state === CONFIG.STATES.PAUSED) {
        this.input.clearFrame();
        return;
      }

      // Click a router to cycle its outgoing link
      if (click) {
        const nodes = this.level.nodes || [];
        for (let i = 0; i < nodes.length; i++) {
          const n = nodes[i];
          if (n.type === "router" && n.outLinks && n.outLinks.length > 0) {
            const dx = click.x - n.x;
            const dy = click.y - n.y;
            if (dx * dx + dy * dy <= 18 * 18) {
              n.outIndex = (n.outIndex + 1) % n.outLinks.length;
              this.spawnBurst(n.x, n.y, n.color || CONFIG.COLORS.ROUTER, 8);
              this.playActionBeep();
              break;
            }
          }
        }
      }

      // PLAYING
      this.runTime += dt;
      this.timeLeft = Math.max(0, this.timeLeft - dt);
      this.updateFirewalls(dt);
      this.updateOfflineLinks(dt);
      this.updateLinkPackets(dt);
      if (this.score >= CONFIG.DELIVERY_TARGET) {
        this.recordLevelWin();
        this.playWinBeep();
        this.state = CONFIG.STATES.WIN;
        this.input.clearFrame();
        return;
      }
      if (this.drops >= CONFIG.DROP_LIMIT || this.timeLeft <= 0) {
        this.state = CONFIG.STATES.LOSE;
        this.input.clearFrame();
        return;
      }
      this.updatePlayer(dt);
      this.updateDrones(dt);
      this.checkPickups();
      this.checkTeleporters();
      this.checkExit();
      this.updateParticles(dt);
      this.input.clearFrame();
    }

    updatePlayer(dt) {
      const move = this.input.getMoveVector();
      const stepX = move.dx * this.player.speed * dt;
      const stepY = move.dy * this.player.speed * dt;

      if (stepX !== 0 && !this.collidesWithWorld(this.player.x + stepX, this.player.y, this.player.radius)) {
        this.player.x += stepX;
      }
      if (stepY !== 0 && !this.collidesWithWorld(this.player.x, this.player.y + stepY, this.player.radius)) {
        this.player.y += stepY;
      }

      this.player.updateTrail(dt);
    }

    updateDrones(dt) {
      const blocked = (nx, ny, r) => this.collidesWithWorld(nx, ny, r);
      for (let i = 0; i < this.level.drones.length; i++) {
        const d = this.level.drones[i];
        d.update(dt, blocked);

        const dx = this.player.x - d.x;
        const dy = this.player.y - d.y;
        const minDist = this.player.radius + d.radius - 3;
        if (dx * dx + dy * dy < minDist * minDist) {
          this.resets += 1;
          this.lives -= 1;
          this.shakeTime = 0.25;
          this.playDamageBeep();
          this.spawnBurst(this.player.x, this.player.y, CONFIG.COLORS.DRONE, 18);
          if (this.lives <= 0) {
            this.state = CONFIG.STATES.LOSE;
          } else {
            this.player.reset(this.level.start.x, this.level.start.y);
            for (let j = 0; j < this.level.drones.length; j++) {
              this.level.drones[j].reset();
            }
          }
          break;
        }
      }
    }

    checkPickups() {
      // Shards
      for (let i = 0; i < this.level.shards.length; i++) {
        const s = this.level.shards[i];
        if (!s.collected) {
          const dx = this.player.x - s.x;
          const dy = this.player.y - s.y;
          if (dx * dx + dy * dy < (this.player.radius + 10) * (this.player.radius + 10)) {
            s.collected = true;
            this.spawnBurst(s.x, s.y, CONFIG.COLORS.SHARD, 12);
          }
        }
      }

      // Keys
      let anyKeyPicked = false;
      for (let i = 0; i < this.level.keys.length; i++) {
        const k = this.level.keys[i];
        if (!k.collected) {
          const dx = this.player.x - k.x;
          const dy = this.player.y - k.y;
          if (dx * dx + dy * dy < (this.player.radius + 12) * (this.player.radius + 12)) {
            k.collected = true;
            anyKeyPicked = true;
            this.spawnBurst(k.x, k.y, CONFIG.COLORS.KEY, 16);
          }
        }
      }

      if (anyKeyPicked) {
        const allKeys = this.level.keys.every((k) => k.collected);
        if (allKeys) {
          for (let i = 0; i < this.level.gates.length; i++) {
            const g = this.level.gates[i];
            g.open = true;
            this.spawnBurst(
              g.col * CONFIG.TILE + CONFIG.TILE / 2,
              g.row * CONFIG.TILE + CONFIG.TILE / 2,
              CONFIG.COLORS.GATE_BORDER,
              14
            );
          }
        }
      }
    }

    checkTeleporters() {
      if (this.player.teleportCooldown > 0 || this.level.teleporters.length < 2) {
        return;
      }
      for (let i = 0; i < this.level.teleporters.length; i++) {
        const tp = this.level.teleporters[i];
        const dx = this.player.x - tp.x;
        const dy = this.player.y - tp.y;
        if (dx * dx + dy * dy < 16 * 16) {
          const dest = this.level.teleporters[(i + 1) % this.level.teleporters.length];
          this.spawnBurst(tp.x, tp.y, CONFIG.COLORS.TELEPORT, 14);
          this.player.x = dest.x;
          this.player.y = dest.y;
          this.player.trail = [];
          this.player.teleportCooldown = CONFIG.TELEPORT_COOLDOWN;
          this.spawnBurst(dest.x, dest.y, CONFIG.COLORS.TELEPORT, 14);
          break;
        }
      }
    }

    checkExit() {
      const dx = this.player.x - this.level.exit.x;
      const dy = this.player.y - this.level.exit.y;
      if (dx * dx + dy * dy < 20 * 20) {
        this.spawnBurst(this.level.exit.x, this.level.exit.y, CONFIG.COLORS.EXIT, 26);
        if (this.levelIndex + 1 >= LEVEL_COUNT) {
          this.recordLevelWin();
          this.state = CONFIG.STATES.WIN;
        } else {
          this.recordLevelWin();
          this.loadLevel(this.levelIndex + 1);
          this.state = CONFIG.STATES.PLAYING;
        }
      }
    }

    getLinkCapacity() {
      return (this.level && this.level.meta && this.level.meta.linkCapacity) || CONFIG.LINK_CAPACITY;
    }

    getLinkKey(fromId, toId) {
      return fromId + "->" + toId;
    }

    countActiveOnLink(linkKey) {
      let count = 0;
      for (let i = 0; i < this.linkPackets.length; i++) {
        if (this.linkPackets[i].linkKey === linkKey) {
          count += 1;
        }
      }
      return count;
    }

    updateFirewalls(dt) {
      const nodes = (this.level && this.level.nodes) || [];
      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        if (!n.isFirewall) continue;
        n.fwTimer -= dt;
        if (n.fwTimer <= 0) {
          n.fwOpen = !n.fwOpen;
          n.fwTimer = 3.5;
        }
      }
    }

    tryEnqueueOrSend(fromNode, toNode, color, speed, hops, maxHops, priority) {
      const linkKey = this.getLinkKey(fromNode.id, toNode.id);
      const active = this.countActiveOnLink(linkKey);
      const cap = this.getLinkCapacity();
      if (active < cap) {
        this.linkPackets.push(
          new LinkPacket(
            fromNode.x,
            fromNode.y,
            toNode.x,
            toNode.y,
            color,
            speed,
            toNode.id,
            hops,
            maxHops,
            linkKey,
            priority
          )
        );
        return true;
      }

      if (!this.linkQueues[linkKey]) {
        this.linkQueues[linkKey] = [];
      }
      const q = this.linkQueues[linkKey];
      if (q.length < CONFIG.LINK_QUEUE_MAX) {
        q.push({
          ax: fromNode.x,
          ay: fromNode.y,
          bx: toNode.x,
          by: toNode.y,
          color,
          speed,
          targetId: toNode.id,
          hops,
          maxHops,
          linkKey,
          priority
        });
        return true;
      }

      // Queue is full: drop packet
      if (this.state === CONFIG.STATES.PLAYING) {
        this.drops += 1;
      }
      this.spawnDropBurst(fromNode.x, fromNode.y);
      if (this.state === CONFIG.STATES.PLAYING) {
        this.playDamageBeep();
      }
      return false;
    }

    drainLinkQueue(linkKey) {
      if (!linkKey) return;
      const q = this.linkQueues[linkKey];
      if (!q || q.length === 0) return;
      if (this.countActiveOnLink(linkKey) < this.getLinkCapacity()) {
        const item = q.shift();
        this.linkPackets.push(
          new LinkPacket(
            item.ax,
            item.ay,
            item.bx,
            item.by,
            item.color,
            item.speed,
            item.targetId,
            item.hops,
            item.maxHops,
            item.linkKey,
            item.priority
          )
        );
      }
    }

    updateOfflineLinks(dt) {
      const st = this.level && this.level.offlineState;
      const links = (this.level && this.level.links) || [];
      if (!st || links.length <= 1) return;

      st.timer -= dt;
      if (st.timer <= 0) {
        if (st.phase === "IDLE") {
          st.phase = "WARNING";
          st.timer = 2.5;
        } else if (st.phase === "WARNING") {
          st.phase = "OFFLINE";
          st.timer = 3.0;
        } else {
          st.phase = "IDLE";
          st.timer = 4.0;
          st.linkIndex = (st.linkIndex + 1) % links.length;
        }
      }
    }

    updateLinkPackets(dt) {
      const nodes = this.level.nodes || [];
      const links = this.level.links || [];
      if (links.length === 0) return;

      const nodeMap = {};
      for (let i = 0; i < nodes.length; i++) {
        nodeMap[nodes[i].id] = nodes[i];
      }

      this.packetSpawnTimer -= dt;
      if (this.packetSpawnTimer <= 0) {
        const meta = this.level.meta || {};
        this.packetSpawnTimer = meta.spawnInterval || CONFIG.NET_PACKET_INTERVAL;
        const baseSpeed = meta.packetSpeed || CONFIG.NET_PACKET_SPEED;
        const palette = CONFIG.COLORS.DEST_COLORS;
        const colourCount = meta.colours || palette.length;
        const virusLink = this.level.virus && links[this.level.virus.linkIndex];
        const virusKey = virusLink ? this.getLinkKey(virusLink.from, virusLink.to) : null;

        for (let s = 0; s < nodes.length; s++) {
          const src = nodes[s];
          if (src.type !== "source") continue;
          const outLink = links.find((l) => l.from === src.id) || links[0];
          const target = outLink && nodeMap[outLink.to];
          if (!target) continue;
          const linkKey = this.getLinkKey(src.id, target.id);
          const speed = virusKey && linkKey === virusKey
            ? baseSpeed * this.level.virus.factor
            : baseSpeed;
          const burstCount = meta.hasBursts && this.packetSpawnCount % 4 === 0 ? 2 : 1;
          for (let b = 0; b < burstCount; b++) {
            const color = palette[(Math.floor(this.time * 2) + s + b) % colourCount];
            this.packetSpawnCount += 1;
            const isPriority = Boolean(meta.hasPriority && this.packetSpawnCount % 3 === 0);
            this.tryEnqueueOrSend(src, target, color, speed, 0, CONFIG.MAX_PACKET_HOPS, isPriority);
          }
        }
      }

      for (let i = this.linkPackets.length - 1; i >= 0; i--) {
        const pkt = this.linkPackets[i];
        pkt.update(dt);
        if (pkt.done) {
          const finishedKey = pkt.linkKey;
          const nextHops = pkt.hops + 1;
          const node = pkt.targetId ? nodeMap[pkt.targetId] : null;
          this.linkPackets.splice(i, 1);

          if (node && node.type === "destination") {
            if (this.state === CONFIG.STATES.PLAYING) {
              if (pkt.color === node.color) {
                this.score += pkt.priority ? 2 : 1;
                this.spawnBurst(node.x, node.y, node.color, 14);
                this.playDeliveryPing();
              } else {
                this.drops += 1;
                this.playDamageBeep();
                this.spawnDropBurst(node.x, node.y);
              }
            }
          } else if (nextHops >= pkt.maxHops || !node || node.type !== "router" || !node.outLinks || node.outLinks.length === 0) {
            if (nextHops >= pkt.maxHops) {
              if (this.state === CONFIG.STATES.PLAYING) {
                this.drops += 1;
              }
              this.spawnDropBurst(pkt.x, pkt.y);
            }
          } else {
            const nextId = node.outLinks[node.outIndex % node.outLinks.length];
            const nextNode = nodeMap[nextId];
            if (nextNode) {
              this.tryEnqueueOrSend(node, nextNode, pkt.color, pkt.speed, nextHops, pkt.maxHops, pkt.priority);
            }
          }

          this.drainLinkQueue(finishedKey);
        }
      }
    }

    updateParticles(dt) {
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.update(dt);
        if (p.life <= 0) {
          this.particles.splice(i, 1);
        }
      }
    }

    render() {
      const ctx = this.ctx;
      ctx.save();

      if (this.shakeTime > 0) {
        const mag = 6 * (this.shakeTime / 0.25);
        ctx.translate((Math.random() - 0.5) * mag * 2, (Math.random() - 0.5) * mag * 2);
      }

      // Background
      ctx.fillStyle = CONFIG.COLORS.BG;
      ctx.fillRect(0, 0, CONFIG.WIDTH, CONFIG.HEIGHT);

      this.drawGrid(ctx);
      this.drawLevel(ctx);
      this.drawNetwork(ctx);
      for (let i = 0; i < this.linkPackets.length; i++) {
        this.linkPackets[i].draw(ctx);
      }

      if (this.state !== CONFIG.STATES.MENU) {
        this.player.draw(ctx, this.time);
        for (let i = 0; i < this.particles.length; i++) {
          this.particles[i].draw(ctx);
        }
        this.drawHUD(ctx);
      }

      if (this.state === CONFIG.STATES.MENU) {
        this.drawTitleOverlay(ctx);
      } else if (this.state === CONFIG.STATES.PAUSED) {
        this.drawCenterOverlay(ctx, "PAUSED", "Press P to resume  |  Press R to reset");
      } else if (this.state === CONFIG.STATES.WIN) {
        this.drawCenterOverlay(
          ctx,
          "YOU WIN",
          "Score: " + this.score + "/" + CONFIG.DELIVERY_TARGET + "  |  Drops: " + this.drops + "  |  Enter / R to restart"
        );
      } else if (this.state === CONFIG.STATES.LOSE) {
        this.drawCenterOverlay(
          ctx,
          "GAME OVER",
          "Score: " + this.score + "/" + CONFIG.DELIVERY_TARGET + "  |  Drops: " + this.drops + "/" + CONFIG.DROP_LIMIT + "  |  Enter / R to restart"
        );
      }

      ctx.restore();
    }

    drawGrid(ctx) {
      const T = CONFIG.TILE;
      ctx.strokeStyle = CONFIG.COLORS.GRID;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = 0; x <= CONFIG.WIDTH; x += T) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, CONFIG.HEIGHT);
      }
      for (let y = 0; y <= CONFIG.HEIGHT; y += T) {
        ctx.moveTo(0, y);
        ctx.lineTo(CONFIG.WIDTH, y);
      }
      ctx.stroke();
    }

    drawNetwork(ctx) {
      const nodes = this.level.nodes || [];
      const links = this.level.links || [];
      const nodeMap = {};
      for (let i = 0; i < nodes.length; i++) {
        nodeMap[nodes[i].id] = nodes[i];
      }

      // Draw links between nodes with capacity color (green / yellow / red)
      ctx.save();
      ctx.lineWidth = 2.5;
      ctx.setLineDash([6, 6]);
      ctx.lineDashOffset = -this.time * 24;
      for (let i = 0; i < links.length; i++) {
        const l = links[i];
        const a = nodeMap[l.from];
        const b = nodeMap[l.to];
        if (!a || !b) continue;
        const linkKey = this.getLinkKey(l.from, l.to);
        const active = this.countActiveOnLink(linkKey);
        const queued = this.linkQueues[linkKey] ? this.linkQueues[linkKey].length : 0;
        const ratio = active / this.getLinkCapacity();
        const isVirus = this.level.virus && this.level.virus.linkIndex === i;
        const offSt = this.level.offlineState;
        const isWarn = offSt && offSt.phase === "WARNING" && offSt.linkIndex === i;
        const isOff = offSt && offSt.phase === "OFFLINE" && offSt.linkIndex === i;
        let strokeColor = CONFIG.COLORS.LINK_GREEN;
        if (isOff) {
          strokeColor = "#475569";
        } else if (isWarn) {
          strokeColor = Math.sin(this.time * 12) > 0 ? CONFIG.COLORS.LINK_YELLOW : CONFIG.COLORS.LINK_RED;
        } else if (ratio >= 1 || queued > 0) {
          strokeColor = CONFIG.COLORS.LINK_RED;
        } else if (ratio >= 0.5) {
          strokeColor = CONFIG.COLORS.LINK_YELLOW;
        }
        ctx.strokeStyle = strokeColor;
        ctx.globalAlpha = isOff ? 0.35 : 0.7;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();

        // Subtle traveling link pulse on active links
        if (!isOff) {
          const tPulse = (this.time * 0.55 + i * 0.27) % 1;
          const px = a.x + (b.x - a.x) * tPulse;
          const py = a.y + (b.y - a.y) * tPulse;
          ctx.save();
          ctx.setLineDash([]);
          ctx.fillStyle = strokeColor;
          ctx.shadowColor = strokeColor;
          ctx.shadowBlur = 10;
          ctx.globalAlpha = 0.85;
          ctx.beginPath();
          ctx.arc(px, py, 2.8, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        if (queued > 0 || isVirus || isWarn || isOff) {
          const mx = (a.x + b.x) / 2;
          const my = (a.y + b.y) / 2;
          ctx.setLineDash([]);
          ctx.globalAlpha = 0.92;
          ctx.fillStyle = "#0b1020";
          let label = "+" + queued;
          let bw = 28;
          let fg = CONFIG.COLORS.LINK_RED;
          if (isOff) {
            label = "OFFLINE";
            bw = 64;
            fg = "#94a3b8";
          } else if (isWarn) {
            label = "WARN!";
            bw = 54;
            fg = CONFIG.COLORS.LINK_YELLOW;
          } else if (isVirus) {
            label = queued > 0 ? "VIRUS +" + queued : "VIRUS";
            bw = 58;
            fg = CONFIG.COLORS.TELEPORT;
          }
          ctx.fillRect(mx - bw / 2, my - 9, bw, 18);
          ctx.font = "bold 11px 'Segoe UI', Tahoma, sans-serif";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillStyle = fg;
          ctx.fillText(label, mx, my);
          ctx.setLineDash([6, 6]);
        }
      }
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;

      // Draw sources, routers, and coloured destinations
      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        ctx.save();
        ctx.translate(n.x, n.y);
        if (n.type === "source") {
          ctx.strokeStyle = n.color || CONFIG.COLORS.PLAYER;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(0, 0, 15, 0, Math.PI * 2);
          ctx.stroke();
        } else if (n.type === "router") {
          const fwClosed = n.isFirewall && !n.fwOpen;
          ctx.strokeStyle = n.isFirewall
            ? (fwClosed ? CONFIG.COLORS.LINK_RED : CONFIG.COLORS.LINK_GREEN)
            : (n.color || CONFIG.COLORS.ROUTER);
          ctx.lineWidth = n.isFirewall ? 3 : 2;
          ctx.beginPath();
          ctx.moveTo(0, -14);
          ctx.lineTo(14, 0);
          ctx.lineTo(0, 14);
          ctx.lineTo(-14, 0);
          ctx.closePath();
          ctx.stroke();

          if (fwClosed) {
            ctx.beginPath();
            ctx.moveTo(-7, -7);
            ctx.lineTo(7, 7);
            ctx.moveTo(7, -7);
            ctx.lineTo(-7, 7);
            ctx.stroke();
          }

          // Outgoing link arrow
          if (n.outLinks && n.outLinks.length > 0) {
            const target = nodeMap[n.outLinks[n.outIndex % n.outLinks.length]];
            if (target) {
              const angle = Math.atan2(target.y - n.y, target.x - n.x);
              ctx.rotate(angle);
              ctx.fillStyle = n.color || CONFIG.COLORS.ROUTER;
              ctx.beginPath();
              ctx.moveTo(22, 0);
              ctx.lineTo(13, -5);
              ctx.lineTo(13, 5);
              ctx.closePath();
              ctx.fill();
            }
          }
        } else if (n.type === "destination") {
          ctx.strokeStyle = n.color || CONFIG.COLORS.EXIT;
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(0, 0, 16, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      }
      ctx.restore();
    }

    drawLevel(ctx) {
      const T = CONFIG.TILE;

      // Start tile
      ctx.fillStyle = CONFIG.COLORS.START;
      ctx.fillRect(this.level.start.col * T + 3, this.level.start.row * T + 3, T - 6, T - 6);

      // Exit tile
      const pulse = 0.75 + Math.sin(this.time * 5) * 0.25;
      ctx.fillStyle = CONFIG.COLORS.EXIT_DIM;
      ctx.fillRect(this.level.exit.col * T + 2, this.level.exit.row * T + 2, T - 4, T - 4);
      ctx.strokeStyle = CONFIG.COLORS.EXIT;
      ctx.lineWidth = 2.5;
      ctx.globalAlpha = pulse;
      ctx.strokeRect(this.level.exit.col * T + 6, this.level.exit.row * T + 6, T - 12, T - 12);
      ctx.globalAlpha = 1;

      // Walls
      for (let i = 0; i < this.level.walls.length; i++) {
        const w = this.level.walls[i];
        const x = w.col * T;
        const y = w.row * T;
        ctx.fillStyle = CONFIG.COLORS.WALL_FILL;
        ctx.fillRect(x, y, T, T);
        ctx.fillStyle = CONFIG.COLORS.WALL_TOP;
        ctx.fillRect(x + 2, y + 2, T - 4, T - 8);
        ctx.strokeStyle = CONFIG.COLORS.WALL_BORDER;
        ctx.lineWidth = 1;
        ctx.strokeRect(x + 0.5, y + 0.5, T - 1, T - 1);
      }

      // Locked gates
      for (let i = 0; i < this.level.gates.length; i++) {
        const g = this.level.gates[i];
        if (!g.open) {
          const x = g.col * T;
          const y = g.row * T;
          ctx.fillStyle = CONFIG.COLORS.GATE;
          ctx.fillRect(x + 2, y + 2, T - 4, T - 4);
          ctx.strokeStyle = CONFIG.COLORS.GATE_BORDER;
          ctx.lineWidth = 2;
          ctx.strokeRect(x + 5, y + 5, T - 10, T - 10);
        }
      }

      // Teleporters
      for (let i = 0; i < this.level.teleporters.length; i++) {
        const tp = this.level.teleporters[i];
        ctx.save();
        ctx.translate(tp.x, tp.y);
        ctx.strokeStyle = CONFIG.COLORS.TELEPORT;
        ctx.lineWidth = 2;
        const r = 10 + Math.sin(this.time * 4 + i) * 3;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, 4, 0, Math.PI * 2);
        ctx.fillStyle = CONFIG.COLORS.TELEPORT;
        ctx.fill();
        ctx.restore();
      }

      // Data shards
      for (let i = 0; i < this.level.shards.length; i++) {
        const s = this.level.shards[i];
        if (!s.collected) {
          ctx.save();
          ctx.translate(s.x, s.y + Math.sin(this.time * 4 + i) * 2);
          ctx.rotate(this.time * 2 + i);
          ctx.fillStyle = CONFIG.COLORS.SHARD;
          ctx.fillRect(-5, -5, 10, 10);
          ctx.restore();
        }
      }

      // Keys
      for (let i = 0; i < this.level.keys.length; i++) {
        const k = this.level.keys[i];
        if (!k.collected) {
          ctx.save();
          ctx.translate(k.x, k.y + Math.sin(this.time * 3.5 + i) * 2);
          ctx.fillStyle = CONFIG.COLORS.KEY;
          ctx.beginPath();
          ctx.arc(0, 0, 8, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = CONFIG.COLORS.BG;
          ctx.beginPath();
          ctx.arc(0, 0, 3, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      // Drones
      for (let i = 0; i < this.level.drones.length; i++) {
        this.level.drones[i].draw(ctx, this.time);
      }
    }

    drawHUD(ctx) {
      const shardsGot = this.level.shards.filter((s) => s.collected).length;
      const shardsAll = this.level.shards.length;
      const keysGot = this.level.keys.filter((k) => k.collected).length;
      const keysAll = this.level.keys.length;

      ctx.fillStyle = "rgba(7, 11, 22, 0.78)";
      ctx.fillRect(10, 6, 710, 28);
      ctx.font = "bold 13px 'Segoe UI', Tahoma, sans-serif";
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillStyle = CONFIG.COLORS.TEXT;
      let text = "LVL " + (this.levelIndex + 1) + "/" + LEVEL_COUNT;
      text += "  |  SCORE " + this.score;
      text += "  |  DEL " + this.score;
      text += "  |  TGT " + CONFIG.DELIVERY_TARGET;
      text += "  |  DROPS " + this.drops + "/" + CONFIG.DROP_LIMIT;
      text += "  |  LIVES " + this.lives;
      text += "  |  SHARDS " + shardsGot + "/" + shardsAll;
      if (keysAll > 0) {
        text += "  |  KEYS " + keysGot + "/" + keysAll;
      }
      ctx.fillText(text, 18, 20);

      // Congestion warning if any link is full or has queued packets
      let congested = false;
      const cap = this.getLinkCapacity();
      const links = this.level.links || [];
      for (let i = 0; i < links.length; i++) {
        const linkKey = this.getLinkKey(links[i].from, links[i].to);
        const active = this.countActiveOnLink(linkKey);
        const queued = this.linkQueues[linkKey] ? this.linkQueues[linkKey].length : 0;
        if (active >= cap || queued > 0) {
          congested = true;
          break;
        }
      }
      if (congested) {
        const pulse = 0.65 + Math.sin(this.time * 8) * 0.35;
        ctx.save();
        ctx.globalAlpha = pulse;
        ctx.fillStyle = "rgba(255, 61, 90, 0.22)";
        ctx.fillRect(10, 40, 154, 24);
        ctx.strokeStyle = CONFIG.COLORS.LINK_RED;
        ctx.lineWidth = 1.5;
        ctx.strokeRect(10.5, 40.5, 153, 23);
        ctx.font = "bold 12px 'Segoe UI', Tahoma, sans-serif";
        ctx.textAlign = "center";
        ctx.fillStyle = CONFIG.COLORS.LINK_RED;
        ctx.fillText("⚠ CONGESTION", 87, 52);
        ctx.restore();
      }

      ctx.fillStyle = "rgba(7, 11, 22, 0.72)";
      ctx.fillRect(CONFIG.WIDTH - 220, 6, 78, 28);
      ctx.textAlign = "right";
      ctx.fillStyle = this.timeLeft <= 15 ? CONFIG.COLORS.LINK_RED : CONFIG.COLORS.TEXT_MUTED;
      ctx.fillText(this.timeLeft.toFixed(1) + "s", CONFIG.WIDTH - 150, 20);

      // Clickable P (Pause) button
      const pHover = this.isPointInRect(this.input.mouseX, this.input.mouseY, this.pauseBtn);
      ctx.fillStyle = pHover ? "#1e3a5f" : "rgba(7, 11, 22, 0.85)";
      ctx.fillRect(this.pauseBtn.x, this.pauseBtn.y, this.pauseBtn.w, this.pauseBtn.h);
      ctx.strokeStyle = this.state === CONFIG.STATES.PAUSED ? CONFIG.COLORS.PLAYER : CONFIG.COLORS.WALL_BORDER;
      ctx.lineWidth = 1;
      ctx.strokeRect(this.pauseBtn.x + 0.5, this.pauseBtn.y + 0.5, this.pauseBtn.w - 1, this.pauseBtn.h - 1);
      ctx.textAlign = "center";
      ctx.fillStyle = CONFIG.COLORS.TEXT;
      ctx.fillText("P", this.pauseBtn.x + this.pauseBtn.w / 2, this.pauseBtn.y + this.pauseBtn.h / 2);

      // Clickable Restart button
      const rHover = this.isPointInRect(this.input.mouseX, this.input.mouseY, this.restartBtn);
      ctx.fillStyle = rHover ? "#1e3a5f" : "rgba(7, 11, 22, 0.85)";
      ctx.fillRect(this.restartBtn.x, this.restartBtn.y, this.restartBtn.w, this.restartBtn.h);
      ctx.strokeStyle = CONFIG.COLORS.WALL_BORDER;
      ctx.lineWidth = 1;
      ctx.strokeRect(this.restartBtn.x + 0.5, this.restartBtn.y + 0.5, this.restartBtn.w - 1, this.restartBtn.h - 1);
      ctx.textAlign = "center";
      ctx.fillStyle = CONFIG.COLORS.TEXT;
      ctx.fillText("RESTART", this.restartBtn.x + this.restartBtn.w / 2, this.restartBtn.y + this.restartBtn.h / 2);

      // Level hint (e.g., Level 1 onboarding)
      const hint = this.level.meta && this.level.meta.hint;
      if (hint) {
        ctx.fillStyle = "rgba(7, 11, 22, 0.78)";
        ctx.fillRect(CONFIG.WIDTH / 2 - 260, CONFIG.HEIGHT - 32, 520, 24);
        ctx.font = "600 12px 'Segoe UI', Tahoma, sans-serif";
        ctx.textAlign = "center";
        ctx.fillStyle = CONFIG.COLORS.PLAYER;
        ctx.fillText(hint, CONFIG.WIDTH / 2, CONFIG.HEIGHT - 20);
      }
    }

    drawTitleOverlay(ctx) {
      ctx.fillStyle = "rgba(7, 11, 22, 0.76)";
      ctx.fillRect(0, 0, CONFIG.WIDTH, CONFIG.HEIGHT);

      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = "bold 64px 'Segoe UI', Tahoma, sans-serif";
      ctx.fillStyle = CONFIG.COLORS.PLAYER;
      ctx.fillText("PACKET - MAZE", CONFIG.WIDTH / 2, CONFIG.HEIGHT / 2 - 20);

      const blink = 0.55 + Math.sin(this.time * 4) * 0.45;
      ctx.globalAlpha = blink;
      ctx.font = "600 18px 'Segoe UI', Tahoma, sans-serif";
      ctx.fillStyle = CONFIG.COLORS.TEXT;
      ctx.fillText("Press Enter to Start", CONFIG.WIDTH / 2, CONFIG.HEIGHT / 2 + 46);
      ctx.globalAlpha = 1;

      // Level select buttons with unlock order and best scores
      for (let i = 0; i < this.levelButtons.length; i++) {
        const btn = this.levelButtons[i];
        const locked = i > this.unlocked;
        const hover = !locked && this.isPointInRect(this.input.mouseX, this.input.mouseY, btn);
        ctx.fillStyle = locked
          ? "rgba(15, 23, 42, 0.65)"
          : hover
            ? "rgba(0, 229, 255, 0.22)"
            : "rgba(15, 23, 42, 0.9)";
        ctx.fillRect(btn.x, btn.y, btn.w, btn.h);
        ctx.strokeStyle = locked ? "#334155" : hover ? CONFIG.COLORS.PLAYER : CONFIG.COLORS.WALL_BORDER;
        ctx.lineWidth = hover ? 2 : 1.5;
        ctx.strokeRect(btn.x + 0.5, btn.y + 0.5, btn.w - 1, btn.h - 1);

        ctx.textAlign = "center";
        ctx.font = "bold 16px 'Segoe UI', Tahoma, sans-serif";
        ctx.fillStyle = locked ? "#64748b" : CONFIG.COLORS.TEXT;
        ctx.fillText("LVL " + (i + 1), btn.x + btn.w / 2, btn.y + 22);

        ctx.font = "600 11px 'Segoe UI', Tahoma, sans-serif";
        ctx.fillStyle = locked ? "#475569" : CONFIG.COLORS.SHARD;
        ctx.fillText(
          locked ? "LOCKED" : "BEST: " + (this.bestScores[i] || 0),
          btn.x + btn.w / 2,
          btn.y + 44
        );
      }

      // How to Play button on MENU
      const hHover = this.isPointInRect(this.input.mouseX, this.input.mouseY, this.helpBtn);
      ctx.fillStyle = hHover ? "rgba(0, 229, 255, 0.22)" : "rgba(15, 23, 42, 0.9)";
      ctx.fillRect(this.helpBtn.x, this.helpBtn.y, this.helpBtn.w, this.helpBtn.h);
      ctx.strokeStyle = hHover ? CONFIG.COLORS.PLAYER : CONFIG.COLORS.WALL_BORDER;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(this.helpBtn.x + 0.5, this.helpBtn.y + 0.5, this.helpBtn.w - 1, this.helpBtn.h - 1);
      ctx.textAlign = "center";
      ctx.font = "bold 12px 'Segoe UI', Tahoma, sans-serif";
      ctx.fillStyle = CONFIG.COLORS.TEXT;
      ctx.fillText("HOW TO PLAY (H)", this.helpBtn.x + this.helpBtn.w / 2, this.helpBtn.y + this.helpBtn.h / 2);

      if (this.showHelp) {
        ctx.fillStyle = "rgba(7, 11, 22, 0.94)";
        ctx.fillRect(CONFIG.WIDTH / 2 - 220, CONFIG.HEIGHT / 2 - 120, 440, 240);
        ctx.strokeStyle = CONFIG.COLORS.PLAYER;
        ctx.lineWidth = 2;
        ctx.strokeRect(CONFIG.WIDTH / 2 - 220, CONFIG.HEIGHT / 2 - 120, 440, 240);

        ctx.textAlign = "center";
        ctx.font = "bold 24px 'Segoe UI', Tahoma, sans-serif";
        ctx.fillStyle = CONFIG.COLORS.PLAYER;
        ctx.fillText("HOW TO PLAY", CONFIG.WIDTH / 2, CONFIG.HEIGHT / 2 - 80);

        ctx.font = "500 16px 'Segoe UI', Tahoma, sans-serif";
        ctx.fillStyle = CONFIG.COLORS.TEXT;
        ctx.fillText("Click a router to switch its link", CONFIG.WIDTH / 2, CONFIG.HEIGHT / 2 - 34);
        ctx.fillText("P  —  Pause / Resume", CONFIG.WIDTH / 2, CONFIG.HEIGHT / 2 + 2);
        ctx.fillText("R  —  Restart Level", CONFIG.WIDTH / 2, CONFIG.HEIGHT / 2 + 34);
        ctx.fillText("M  —  Mute / Unmute Audio", CONFIG.WIDTH / 2, CONFIG.HEIGHT / 2 + 66);

        ctx.font = "600 12px 'Segoe UI', Tahoma, sans-serif";
        ctx.fillStyle = CONFIG.COLORS.TEXT_MUTED;
        ctx.fillText("Click anywhere or press H / Esc to close", CONFIG.WIDTH / 2, CONFIG.HEIGHT / 2 + 98);
      }
    }

    drawCenterOverlay(ctx, title, subtitle) {
      ctx.fillStyle = "rgba(7, 11, 22, 0.78)";
      ctx.fillRect(0, 0, CONFIG.WIDTH, CONFIG.HEIGHT);

      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = "bold 46px 'Segoe UI', Tahoma, sans-serif";
      ctx.fillStyle = CONFIG.COLORS.PLAYER;
      ctx.fillText(title, CONFIG.WIDTH / 2, CONFIG.HEIGHT / 2 - 18);

      ctx.font = "500 18px 'Segoe UI', Tahoma, sans-serif";
      ctx.fillStyle = CONFIG.COLORS.TEXT;
      ctx.fillText(subtitle, CONFIG.WIDTH / 2, CONFIG.HEIGHT / 2 + 34);
    }
  }

  window.PM = window.PM || {};
  window.PM.Game = Game;
})(window);
