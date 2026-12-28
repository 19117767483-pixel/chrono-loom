(() => {
  const CL = (window.ChronoLoom = window.ChronoLoom || {});

  const MathUtil = {
    clamp(v, min, max) {
      return v < min ? min : v > max ? max : v;
    },

    lerp(a, b, t) {
      return a + (b - a) * t;
    },

    dist(x1, y1, x2, y2) {
      return Math.hypot(x2 - x1, y2 - y1);
    },

    distSq(x1, y1, x2, y2) {
      const dx = x2 - x1;
      const dy = y2 - y1;
      return dx * dx + dy * dy;
    },

    rand(min, max) {
      return min + Math.random() * (max - min);
    },

    randInt(min, max) {
      return Math.floor(min + Math.random() * (max - min + 1));
    },

    // 线段 AB 与 CD 是否相交
    segmentIntersect(a, b, c, d) {
      const rx = b.x - a.x;
      const ry = b.y - a.y;
      const sx = d.x - c.x;
      const sy = d.y - c.y;
      const denom = rx * sy - ry * sx;
      if (Math.abs(denom) < 1e-6) return null;

      const qpx = c.x - a.x;
      const qpy = c.y - a.y;
      const t = (qpx * sy - qpy * sx) / denom;
      const u = (qpx * ry - qpy * rx) / denom;

      if (t >= 0 && t <= 1 && u >= 0 && u <= 1) {
        return { x: a.x + t * rx, y: a.y + t * ry, t, u };
      }
      return null;
    },

    // 点 P 到线段 AB 的最短距离
    pointToSegmentDist(px, py, ax, ay, bx, by) {
      const dx = bx - ax;
      const dy = by - ay;
      const lenSq = dx * dx + dy * dy;
      if (lenSq < 1e-6) return Math.hypot(px - ax, py - ay);
      let t = ((px - ax) * dx + (py - ay) * dy) / lenSq;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const cx = ax + t * dx;
      const cy = ay + t * dy;
      return Math.hypot(px - cx, py - cy);
    },

    // 射线法判断点是否在多边形内
    pointInPolygon(x, y, poly) {
      let inside = false;
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const xi = poly[i].x, yi = poly[i].y;
        const xj = poly[j].x, yj = poly[j].y;
        const intersect =
          yi > y !== yj > y &&
          x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-9) + xi;
        if (intersect) inside = !inside;
      }
      return inside;
    },

    // 带 AABB 包围盒快速筛选的多边形命中判定（大幅降低移动端 CPU 开销）
    pointInOrNearPolygon(x, y, poly, margin = 12, bounds = null) {
      if (bounds) {
        if (
          x < bounds.minX - margin ||
          x > bounds.maxX + margin ||
          y < bounds.minY - margin ||
          y > bounds.maxY + margin
        ) {
          return false;
        }
      }
      if (this.pointInPolygon(x, y, poly)) return true;
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        if (this.pointToSegmentDist(x, y, poly[j].x, poly[j].y, poly[i].x, poly[i].y) <= margin) {
          return true;
        }
      }
      return false;
    },

    // 多边形面积、周长、质心、圆度与包围盒
    polygonMetrics(poly) {
      let area2 = 0;
      let cx = 0;
      let cy = 0;
      let perimeter = 0;
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      const n = poly.length;
      if (n < 3) {
        return {
          area: 0, cx: 0, cy: 0, perimeter: 0, circularity: 0, radius: 0,
          bounds: { minX: 0, maxX: 0, minY: 0, maxY: 0 }
        };
      }

      for (let i = 0; i < n; i++) {
        const p1 = poly[i];
        const p2 = poly[(i + 1) % n];
        if (p1.x < minX) minX = p1.x;
        if (p1.x > maxX) maxX = p1.x;
        if (p1.y < minY) minY = p1.y;
        if (p1.y > maxY) maxY = p1.y;
        const cross = p1.x * p2.y - p2.x * p1.y;
        area2 += cross;
        cx += (p1.x + p2.x) * cross;
        cy += (p1.y + p2.y) * cross;
        perimeter += Math.hypot(p2.x - p1.x, p2.y - p1.y);
      }

      const area = Math.abs(area2) * 0.5;
      if (Math.abs(area2) > 1e-4) {
        cx /= 3 * area2;
        cy /= 3 * area2;
      } else {
        cx = (minX + maxX) * 0.5;
        cy = (minY + maxY) * 0.5;
      }

      const circularity = perimeter > 1 ? Math.min(1, (4 * Math.PI * area) / (perimeter * perimeter)) : 0;
      const radius = Math.sqrt(area / Math.PI);
      return {
        area, cx, cy, perimeter, circularity, radius,
        bounds: { minX, maxX, minY, maxY }
      };
    }
  };

  // 轻量化波纹冲击队列：替代全屏大网格物理模拟，手机端 60fps 零卡顿同时保留空间扭曲质感
  class SpaceRipples {
    constructor() {
      this.ripples = [];
    }

    clear() {
      this.ripples.length = 0;
    }

    add(x, y, maxRadius, strength = 18) {
      if (this.ripples.length >= 10) this.ripples.shift();
      this.ripples.push({
        x,
        y,
        r: 12,
        maxR: maxRadius,
        strength,
        life: 0.65,
        maxLife: 0.65
      });
    }

    update(dt) {
      for (let i = this.ripples.length - 1; i >= 0; i--) {
        const rp = this.ripples[i];
        rp.life -= dt;
        if (rp.life <= 0) {
          this.ripples.splice(i, 1);
          continue;
        }
        const t = 1 - rp.life / rp.maxLife;
        rp.r = 12 + (rp.maxR - 12) * (1 - Math.pow(1 - t, 2.6));
      }
    }

    // 计算某世界坐标受空间波纹影响的偏移量
    sampleOffset(wx, wy) {
      let ox = 0;
      let oy = 0;
      for (let i = 0; i < this.ripples.length; i++) {
        const rp = this.ripples[i];
        const dx = wx - rp.x;
        const dy = wy - rp.y;
        const dSq = dx * dx + dy * dy;
        const band = 130;
        if (dSq < (rp.r + band) * (rp.r + band) && dSq > 4) {
          const d = Math.sqrt(dSq);
          const diff = Math.abs(d - rp.r);
          if (diff < band) {
            const fade = (1 - diff / band) * (rp.life / rp.maxLife);
            const push = fade * rp.strength;
            ox += (dx / d) * push;
            oy += (dy / d) * push;
          }
        }
      }
      return { ox, oy };
    }
  }

  CL.MathUtil = MathUtil;
  CL.SpaceRipples = SpaceRipples;
})();
