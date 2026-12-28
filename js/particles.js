(() => {
  const CL = (window.ChronoLoom = window.ChronoLoom || {});
  const { rand } = CL.MathUtil;

  class ParticleSystem {
    constructor() {
      this.particles = [];
      this.rings = [];
      this.floatTexts = [];
      this.slashes = [];
      this.collapses = [];
    }

    clear() {
      this.particles.length = 0;
      this.rings.length = 0;
      this.floatTexts.length = 0;
      this.slashes.length = 0;
      this.collapses.length = 0;
    }

    burst(x, y, color, count = 18, speedMin = 80, speedMax = 320, sizeMin = 2, sizeMax = 5) {
      for (let i = 0; i < count; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = rand(speedMin, speedMax);
        this.particles.push({
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          life: rand(0.32, 0.78),
          maxLife: 0.78,
          size: rand(sizeMin, sizeMax),
          color,
          shape: Math.random() < 0.45 ? 'diamond' : 'circle',
          drag: rand(0.03, 0.14)
        });
      }
    }

    // 坍缩向心汇聚星尘
    implodeBurst(poly, cx, cy, color, count = 26) {
      if (!poly || poly.length < 3) return;
      for (let i = 0; i < count; i++) {
        const p = poly[Math.floor(Math.random() * poly.length)];
        const dx = cx - p.x;
        const dy = cy - p.y;
        this.particles.push({
          x: p.x + rand(-8, 8),
          y: p.y + rand(-8, 8),
          vx: dx * rand(2.6, 4.4),
          vy: dy * rand(2.6, 4.4),
          life: rand(0.24, 0.42),
          maxLife: 0.42,
          size: rand(2.2, 4.8),
          color,
          shape: 'diamond',
          drag: 0.55
        });
      }
    }

    addRing(x, y, maxRadius, color, lineWidth = 3, duration = 0.45) {
      this.rings.push({
        x,
        y,
        r: 8,
        maxR: maxRadius,
        color,
        lineWidth,
        life: duration,
        maxLife: duration
      });
    }

    addSlash(x1, y1, x2, y2, color, width = 10, duration = 0.34) {
      this.slashes.push({ x1, y1, x2, y2, color, width, life: duration, maxLife: duration });
    }

    // 多边形坍缩视觉残影（优雅收缩成奇点）
    addCollapse(poly, cx, cy, fillColor, strokeColor, duration = 0.42) {
      this.collapses.push({
        poly: poly.map((p) => ({ x: p.x, y: p.y })),
        cx,
        cy,
        fillColor,
        strokeColor,
        life: duration,
        maxLife: duration
      });
    }

    addText(x, y, text, color = '#ffd97d', scale = 1) {
      this.floatTexts.push({
        x,
        y,
        vy: -46,
        text,
        color,
        scale,
        life: 1.05,
        maxLife: 1.05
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
        const ease = 1 - Math.pow(1 - t, 3);
        r.r = 8 + (r.maxR - 8) * ease;
      }

      for (let i = this.slashes.length - 1; i >= 0; i--) {
        this.slashes[i].life -= dt;
        if (this.slashes[i].life <= 0) this.slashes.splice(i, 1);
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
