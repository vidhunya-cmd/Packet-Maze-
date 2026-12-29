(function (window) {
  "use strict";

  const { CONFIG } = window.PM;

  class PacketPlayer {
    constructor(x, y) {
      this.x = x;
      this.y = y;
      this.radius = CONFIG.PLAYER_RADIUS;
      this.speed = CONFIG.PLAYER_SPEED;
      this.teleportCooldown = 0;
      this.trail = [];
    }

    reset(x, y) {
      this.x = x;
      this.y = y;
      this.teleportCooldown = 0;
      this.trail = [];
    }

    updateTrail(dt) {
      if (this.teleportCooldown > 0) {
        this.teleportCooldown = Math.max(0, this.teleportCooldown - dt);
      }
      this.trail.push({ x: this.x, y: this.y, life: 0.22 });
      if (this.trail.length > 14) {
        this.trail.shift();
      }
      for (let i = this.trail.length - 1; i >= 0; i--) {
        this.trail[i].life -= dt;
        if (this.trail[i].life <= 0) {
          this.trail.splice(i, 1);
        }
      }
    }

    draw(ctx, time) {
      // Soft trail
      for (let i = 0; i < this.trail.length; i++) {
        const t = this.trail[i];
        const alpha = (t.life / 0.22) * 0.28;
        ctx.beginPath();
        ctx.arc(t.x, t.y, this.radius * 0.65, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(0, 229, 255, " + alpha.toFixed(3) + ")";
        ctx.fill();
      }

      const pulse = Math.sin(time * 7) * 1.4;
      ctx.save();
      ctx.translate(this.x, this.y);

      // Outer glow ring
      ctx.beginPath();
      ctx.arc(0, 0, this.radius + 3 + pulse, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(0, 229, 255, 0.18)";
      ctx.fill();

      // Diamond packet body
      const r = this.radius;
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.lineTo(r, 0);
      ctx.lineTo(0, r);
      ctx.lineTo(-r, 0);
      ctx.closePath();
      ctx.fillStyle = CONFIG.COLORS.PLAYER;
      ctx.fill();

      // Bright core
      ctx.beginPath();
      ctx.arc(0, 0, 3.8, 0, Math.PI * 2);
      ctx.fillStyle = CONFIG.COLORS.PLAYER_CORE;
      ctx.fill();

      ctx.restore();
    }
  }

  class DroneEnemy {
    constructor(x, y, axis, speed) {
      this.x = x;
      this.y = y;
      this.startX = x;
      this.startY = y;
      this.axis = axis; // "h" or "v"
      this.dir = 1;
      this.speed = speed || CONFIG.DRONE_SPEED;
      this.radius = CONFIG.DRONE_RADIUS;
    }

    reset() {
      this.x = this.startX;
      this.y = this.startY;
      this.dir = 1;
    }

    update(dt, isBlockedFn) {
      const step = this.speed * this.dir * dt;
      const nextX = this.axis === "h" ? this.x + step : this.x;
      const nextY = this.axis === "v" ? this.y + step : this.y;

      if (isBlockedFn(nextX, nextY, this.radius)) {
        this.dir *= -1;
      } else {
        this.x = nextX;
        this.y = nextY;
      }
    }

    draw(ctx, time) {
      ctx.save();
      ctx.translate(this.x, this.y);
      ctx.rotate(time * 2.2);

      // Threat halo
      ctx.beginPath();
      ctx.arc(0, 0, this.radius + 3, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255, 61, 90, 0.2)";
      ctx.fill();

      // Rotating square firewall drone
      const s = this.radius * 0.85;
      ctx.fillStyle = CONFIG.COLORS.DRONE;
      ctx.fillRect(-s, -s, s * 2, s * 2);

      // Inner core
      ctx.fillStyle = CONFIG.COLORS.DRONE_CORE;
      ctx.beginPath();
      ctx.arc(0, 0, 3.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }
  }

  class Particle {
    constructor(x, y, vx, vy, color, life, size) {
      this.x = x;
      this.y = y;
      this.vx = vx;
      this.vy = vy;
      this.color = color;
      this.life = life;
      this.maxLife = life;
      this.size = size || 3;
    }

    update(dt) {
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      this.life -= dt;
      this.vx *= 0.94;
      this.vy *= 0.94;
    }

    draw(ctx) {
      if (this.life <= 0) return;
      const alpha = Math.max(0, this.life / this.maxLife);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = this.color;
      ctx.fillRect(this.x - this.size / 2, this.y - this.size / 2, this.size, this.size);
      ctx.globalAlpha = 1;
    }
  }

  class LinkPacket {
    constructor(ax, ay, bx, by, color, speed, targetId, hops, maxHops, linkKey, priority) {
      this.ax = ax;
      this.ay = ay;
      this.bx = bx;
      this.by = by;
      this.color = color;
      this.speed = speed || CONFIG.NET_PACKET_SPEED;
      this.targetId = targetId || null;
      this.hops = hops || 0;
      this.maxHops = maxHops || CONFIG.MAX_PACKET_HOPS;
      this.linkKey = linkKey || null;
      this.priority = Boolean(priority);
      const dx = bx - ax;
      const dy = by - ay;
      this.length = Math.max(1, Math.hypot(dx, dy));
      this.progress = 0;
      this.x = ax;
      this.y = ay;
      this.done = false;
    }

    update(dt) {
      this.progress += (this.speed / this.length) * dt;
      if (this.progress >= 1) {
        this.progress = 1;
        this.done = true;
      }
      this.x = this.ax + (this.bx - this.ax) * this.progress;
      this.y = this.ay + (this.by - this.ay) * this.progress;
    }

    draw(ctx) {
      ctx.save();
      ctx.translate(this.x, this.y);
      ctx.shadowColor = this.color;
      ctx.shadowBlur = this.priority ? 18 : 12;

      ctx.beginPath();
      ctx.arc(0, 0, 8, 0, Math.PI * 2);
      ctx.fillStyle = this.color;
      ctx.globalAlpha = 0.32;
      ctx.fill();
      ctx.globalAlpha = 1;

      ctx.beginPath();
      ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = this.color;
      ctx.fill();

      ctx.shadowBlur = 0;
      ctx.beginPath();
      ctx.arc(0, 0, 1.9, 0, Math.PI * 2);
      ctx.fillStyle = "#ffffff";
      ctx.fill();

      if (this.priority) {
        ctx.strokeStyle = "#ffca28";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, 9.5, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  window.PM = window.PM || {};
  window.PM.PacketPlayer = PacketPlayer;
  window.PM.DroneEnemy = DroneEnemy;
  window.PM.Particle = Particle;
  window.PM.LinkPacket = LinkPacket;
})(window);
