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

    toRoman(num) {
      const pairs = [
        [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'],
        [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']
      ];
      let n = Math.max(1, Math.floor(num));
      let out = '';
      for (const [val, sym] of pairs) {
        while (n >= val) {
          out += sym;
          n -= val;
        }
      }
      return out;
    },

    // 线段 AB 与 CD 是否相交，返回交点 { x, y, t, u } 或 null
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

    // 点是否在多边形内，或距边小于 margin（提升手感容错）
    pointInOrNearPolygon(x, y, poly, margin = 12) {
      if (this.pointInPolygon(x, y, poly)) return true;
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        if (this.pointToSegmentDist(x, y, poly[j].x, poly[j].y, poly[i].x, poly[i].y) <= margin) {
          return true;
        }
      }
      return false;
    },

    // 多边形面积、周长、质心与圆度（等周商 4πA/P²）
    polygonMetrics(poly) {
      let area2 = 0;
      let cx = 0;
      let cy = 0;
      let perimeter = 0;
      const n = poly.length;
      if (n < 3) return { area: 0, cx: 0, cy: 0, perimeter: 0, circularity: 0, radius: 0 };

      for (let i = 0; i < n; i++) {
        const p1 = poly[i];
        const p2 = poly[(i + 1) % n];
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
        cx = poly.reduce((s, p) => s + p.x, 0) / n;
        cy = poly.reduce((s, p) => s + p.y, 0) / n;
      }

      const circularity = perimeter > 1 ? Math.min(1, (4 * Math.PI * area) / (perimeter * perimeter)) : 0;
      const radius = Math.sqrt(area / Math.PI);
      return { area, cx, cy, perimeter, circularity, radius };
    }
  };

  // 弹性星穹网格：对闭环坍缩、折跃冲击波实时做出物理形变与涟漪反馈
  class WarpGrid {
    constructor(width, height, spacing = 54) {
      this.spacing = spacing;
      this.resize(width, height);
    }

    resize(width, height) {
      this.width = width;
      this.height = height;
      this.cols = Math.ceil(width / this.spacing) + 2;
      this.rows = Math.ceil(height / this.spacing) + 2;
      this.nodes = [];
      for (let r = 0; r < this.rows; r++) {
        for (let c = 0; c < this.cols; c++) {
          const x = c * this.spacing;
          const y = r * this.spacing;
          this.nodes.push({ bx: x, by: y, x, y, vx: 0, vy: 0 });
        }
      }
    }

    // 施加径向推力或引力坍缩（strength > 0 推开，< 0 向内坍缩）
    impulse(cx, cy, radius, strength) {
      const rSq = radius * radius;
      for (let i = 0; i < this.nodes.length; i++) {
        const n = this.nodes[i];
        const dx = n.x - cx;
        const dy = n.y - cy;
        const dSq = dx * dx + dy * dy;
        if (dSq < rSq && dSq > 1) {
          const d = Math.sqrt(dSq);
          const falloff = 1 - d / radius;
          const f = falloff * falloff * strength;
          n.vx += (dx / d) * f;
          n.vy += (dy / d) * f;
        }
      }
    }

    // 沿线段施加波动
    lineImpulse(ax, ay, bx, by, radius, strength) {
      for (let i = 0; i < this.nodes.length; i++) {
        const n = this.nodes[i];
        const d = MathUtil.pointToSegmentDist(n.x, n.y, ax, ay, bx, by);
        if (d < radius) {
          const falloff = 1 - d / radius;
          const angle = Math.atan2(by - ay, bx - ax) + Math.PI * 0.5;
          const sign = ((n.x - ax) * (by - ay) - (n.y - ay) * (bx - ax)) >= 0 ? 1 : -1;
          n.vx += Math.cos(angle) * sign * falloff * strength;
          n.vy += Math.sin(angle) * sign * falloff * strength;
        }
      }
    }

    update(dt) {
      const spring = 28;
      const damp = Math.pow(0.08, dt);
      for (let i = 0; i < this.nodes.length; i++) {
        const n = this.nodes[i];
        const fx = (n.bx - n.x) * spring;
        const fy = (n.by - n.y) * spring;
        n.vx = (n.vx + fx * dt) * damp;
        n.vy = (n.vy + fy * dt) * damp;
        n.x += n.vx * dt;
        n.y += n.vy * dt;
      }
    }
  }

  CL.MathUtil = MathUtil;
  CL.WarpGrid = WarpGrid;
})();
