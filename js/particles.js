(() => {
  const CL = (window.ChronoLoom = window.ChronoLoom || {});
  const { rand } = CL.MathUtil;

  const MAX_PARTICLES = 210;
  const MAX_RINGS = 26;
  const MAX_TEXTS = 22;

  class ParticleSystem {
    constructor() {
      this.particles = [];
      this.rings = [];
      this.floatTexts = [];
      this.slashes = [];
      this.collapses = [];
      this.bolts = [];
    }

    clear() {
      this.particles.length = 0;
      this.rings.length = 0;
      this.floatTexts.length = 0;
      this.slashes.length = 0;
      this.collapses.length = 0;
      this.bolts.length = 0;
    }

    burst(x, y, color, count = 14, speedMin = 80, speedMax = 300, sizeMin = 2, sizeMax = 4.6) {
      const allowed = Math.min(count, Math.max(0, MAX_PARTICLES - this.particles.length));
      // 若已满则替换最旧的少量粒子保持新爆发可见
      const actualCount = allowed > 0 ? allowed : Math.min(6, count);
      if (allowed === 0 && this.particles.length >= actualCount) {
        this.particles.splice(0, actualCount);
      }

      for (let i = 0; i < actualCount; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = rand(speedMin, speedMax);
        const life = rand(0.28, 0.68);
        this.particles.push({
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          life,
          maxLife: life,
          size: rand(sizeMin, sizeMax),
          color,
          shape: Math.random() < 0.45 ? 'diamond' : 'circle',
          drag: rand(0.04, 0.14)
        });
      }
    }

    implodeBurst(poly, cx, cy, color, count = 18) {
      if (!poly || poly.length < 3) return;
      const room = Math.max(4, Math.min(count, MAX_PARTICLES - this.particles.length));
      if (this.particles.length + room > MAX_PARTICLES) {
        this.particles.splice(0, this.particles.length + room - MAX_PARTICLES);
      }
      for (let i = 0; i < room; i++) {
        const p = poly[Math.floor(Math.random() * poly.length)];
        const dx = cx - p.x;
        const dy = cy - p.y;
        const life = rand(0.22, 0.38);
        this.particles.push({
          x: p.x + rand(-6, 6),
          y: p.y + rand(-6, 6),
          vx: dx * rand(2.6, 4.2),
          vy: dy * rand(2.6, 4.2),
          life,
          maxLife: life,
          size: rand(2.2, 4.5),
          color,
          shape: 'diamond',
          drag: 0.55
        });
      }
    }

    addRing(x, y, maxRadius, color, lineWidth = 3, duration = 0.45) {
      if (this.rings.length >= MAX_RINGS) this.rings.shift();
      this.rings.push({
        x,
        y,
        r: 10,
        maxR: maxRadius,
        color,
        lineWidth,
        life: duration,
        maxLife: duration
      });
    }

    addSlash(x1, y1, x2, y2, color, width = 10, duration = 0.34) {
      if (this.slashes.length >= 12) this.slashes.shift();
      this.slashes.push({ x1, y1, x2, y2, color, width, life: duration, maxLife: duration });
    }

    // 连锁落雷电弧
    addBolt(x1, y1, x2, y2, color = '#5ef2ff') {
      if (this.bolts.length >= 16) this.bolts.shift();
      const pts = [{ x: x1, y: y1 }];
      const steps = 4;
      for (let i = 1; i < steps; i++) {
        const t = i / steps;
        pts.push({
          x: x1 + (x2 - x1) * t + rand(-22, 22),
          y: y1 + (y2 - y1) * t + rand(-22, 22)
        });
      }
      pts.push({ x: x2, y: y2 });
      this.bolts.push({ pts, color, life: 0.28, maxLife: 0.28 });
    }

    addCollapse(poly, cx, cy, fillColor, strokeColor, duration = 0.4) {
      if (this.collapses.length >= 10) this.collapses.shift();
      // 最多采样 36 个顶点用于残影渲染，保证手机丝滑
      const step = Math.max(1, Math.floor(poly.length / 36));
      const sampled = [];
      for (let i = 0; i < poly.length; i += step) {
        sampled.push({ x: poly[i].x, y: poly[i].y });
      }
      this.collapses.push({
        poly: sampled,
        cx,
        cy,
        fillColor,
        strokeColor,
        life: duration,
        maxLife: duration
      });
    }

    addText(x, y, text, color = '#ffd97d', scale = 1) {
      if (this.floatTexts.length >= MAX_TEXTS) this.floatTexts.shift();
      this.floatTexts.push({
        x,
        y,
        vy: -48,
        text,
        color,
        scale,
        life: 1.0,
        maxLife: 1.0
      });
    }

    update(dt) {
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.life -= dt;
        if (p.life <= 0) {
          this.particles.splice(i, 1);
          continue;
        }
        const damp = Math.pow(p.drag, dt);
        p.vx *= damp;
        p.vy *= damp;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }

      for (let i = this.rings.length - 1; i >= 0; i--) {
        const r = this.rings[i];
        r.life -= dt;
        if (r.life <= 0) {
          this.rings.splice(i, 1);
          continue;
        }
        const t = 1 - r.life / r.maxLife;
        r.r = 10 + (r.maxR - 10) * (1 - Math.pow(1 - t, 3));
      }

      for (let i = this.slashes.length - 1; i >= 0; i--) {
        this.slashes[i].life -= dt;
        if (this.slashes[i].life <= 0) this.slashes.splice(i, 1);
      }

      for (let i = this.bolts.length - 1; i >= 0; i--) {
        this.bolts[i].life -= dt;
        if (this.bolts[i].life <= 0) this.bolts.splice(i, 1);
      }

      for (let i = this.collapses.length - 1; i >= 0; i--) {
        this.collapses[i].life -= dt;
        if (this.collapses[i].life <= 0) this.collapses.splice(i, 1);
      }

      for (let i = this.floatTexts.length - 1; i >= 0; i--) {
        const f = this.floatTexts[i];
        f.life -= dt;
        f.y += f.vy * dt;
        f.vy *= Math.pow(0.25, dt);
        if (f.life <= 0) this.floatTexts.splice(i, 1);
      }
    }
  }

  CL.ParticleSystem = ParticleSystem;
})();
