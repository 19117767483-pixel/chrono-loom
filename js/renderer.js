(() => {
  const CL = (window.ChronoLoom = window.ChronoLoom || {});

  class Renderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.stars = [];
      this.initStars(150);
    }

    initStars(count) {
      this.stars = [];
      for (let i = 0; i < count; i++) {
        this.stars.push({
          rx: Math.random(),
          ry: Math.random(),
          size: Math.random() * 1.8 + 0.4,
          alpha: Math.random() * 0.65 + 0.2,
          twinkle: Math.random() * 2.5 + 0.8,
          phase: Math.random() * Math.PI * 2,
          depth: Math.random() * 0.7 + 0.3
        });
      }
    }

    render(game) {
      const ctx = this.ctx;
      const w = game.width;
      const h = game.height;
      const theme = CL.THEMES[game.themeKey] || CL.THEMES.aurora;

      ctx.save();

      // 屏幕震动偏移
      if (game.shake > 0.1) {
        const sx = (Math.random() - 0.5) * game.shake * 2;
        const sy = (Math.random() - 0.5) * game.shake * 2;
        ctx.translate(sx, sy);
      }

      this.drawBackdrop(ctx, w, h, game, theme);
      this.drawWarpGrid(ctx, game.warpGrid, theme);
      this.drawAstrolabe(ctx, w, h, game.time, theme);

      // 绘制滞后余音环预警（Harmonic Echo）
      for (let i = 0; i < game.pendingEchoes.length; i++) {
        this.drawPendingEcho(ctx, game.pendingEchoes[i], theme);
      }

      // 绘制多边形坍缩残影
      for (let i = 0; i < game.particles.collapses.length; i++) {
        this.drawCollapse(ctx, game.particles.collapses[i]);
      }

      // 绘制星髓拾取物
      for (let i = 0; i < game.pickups.length; i++) {
        this.drawPickup(ctx, game.pickups[i], game.time);
      }

      // 绘制时间弦与折跃预览线
      this.drawThread(ctx, game, theme);

      // 绘制友方追踪星火
      for (let i = 0; i < game.sparks.length; i++) {
        this.drawSpark(ctx, game.sparks[i], theme);
      }

      // 绘制敌方弹幕
      for (let i = 0; i < game.bullets.length; i++) {
        this.drawBullet(ctx, game.bullets[i]);
      }

      // 绘制普通敌人
      for (let i = 0; i < game.enemies.length; i++) {
        this.drawEnemy(ctx, game.enemies[i], game.time);
      }

      // 绘制 Boss
      if (game.boss) {
        this.drawBoss(ctx, game.boss, game.time, w, h);
      }

      // 绘制弦刃光痕
      for (let i = 0; i < game.particles.slashes.length; i++) {
        this.drawSlash(ctx, game.particles.slashes[i]);
      }

      // 绘制光梭（玩家）
      this.drawPlayer(ctx, game.player, game, theme);

      // 绘制冲击波与粒子
      this.drawParticles(ctx, game.particles);

      // 绘制浮动得分 / 共鸣文字
      this.drawFloatTexts(ctx, game.particles.floatTexts);

      // 局部时缓（擦弹）边缘微晕特效
      if (game.dilateTimer > 0) {
        const a = Math.min(0.28, game.dilateTimer * 0.35);
        const vig = ctx.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.25, w * 0.5, h * 0.5, Math.max(w, h) * 0.65);
        vig.addColorStop(0, 'rgba(94, 242, 255, 0)');
        vig.addColorStop(1, `rgba(94, 242, 255, ${a})`);
        ctx.fillStyle = vig;
        ctx.fillRect(0, 0, w, h);
      }

      // 受击闪红暗角
      if (game.damageFlash > 0) {
        const vig = ctx.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.2, w * 0.5, h * 0.5, Math.max(w, h) * 0.7);
        vig.addColorStop(0, 'rgba(255, 45, 95, 0)');
        vig.addColorStop(1, `rgba(255, 45, 95, ${game.damageFlash * 0.48})`);
        ctx.fillStyle = vig;
        ctx.fillRect(0, 0, w, h);
      }

      ctx.restore();
    }

    drawBackdrop(ctx, w, h, game, theme) {
      const grad = ctx.createRadialGradient(w * 0.5, h * 0.45, 20, w * 0.5, h * 0.5, Math.hypot(w, h) * 0.62);
      grad.addColorStop(0, theme.bgInner);
      grad.addColorStop(1, theme.bgOuter);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // 视差星辰
      const px = (game.player.x / Math.max(1, w) - 0.5) * 26;
      const py = (game.player.y / Math.max(1, h) - 0.5) * 26;
      for (let i = 0; i < this.stars.length; i++) {
        const s = this.stars[i];
        const x = (s.rx * w - px * s.depth + w) % w;
        const y = (s.ry * h - py * s.depth + h) % h;
        const alpha = s.alpha * (0.6 + 0.4 * Math.sin(game.time * s.twinkle + s.phase));
        ctx.fillStyle = `rgba(225, 242, 255, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(x, y, s.size, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    drawWarpGrid(ctx, grid, theme) {
      ctx.save();
      ctx.strokeStyle = theme.grid;
      ctx.lineWidth = 1;
      const { cols, rows, nodes } = grid;

      ctx.beginPath();
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const n = nodes[r * cols + c];
          if (c < cols - 1) {
            const nr = nodes[r * cols + c + 1];
            ctx.moveTo(n.x, n.y);
            ctx.lineTo(nr.x, nr.y);
          }
          if (r < rows - 1) {
            const nb = nodes[(r + 1) * cols + c];
            ctx.moveTo(n.x, n.y);
            ctx.lineTo(nb.x, nb.y);
          }
        }
      }
      ctx.stroke();
      ctx.restore();
    }

    // 精密星象仪同心圆与星刻装饰
    drawAstrolabe(ctx, w, h, time, theme) {
      const cx = w * 0.5;
      const cy = h * 0.5;
      const baseR = Math.min(w, h) * 0.34;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.strokeStyle = theme.astrolabe;
      ctx.lineWidth = 1;

      const rings = [baseR * 0.55, baseR, baseR * 1.38];
      rings.forEach((r, idx) => {
        ctx.save();
        ctx.rotate(time * (idx % 2 === 0 ? 0.045 : -0.032));
        ctx.setLineDash(idx === 1 ? [8, 12] : []);
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.stroke();

        // 精细刻度
        const ticks = idx === 0 ? 12 : 24;
        ctx.setLineDash([]);
        for (let t = 0; t < ticks; t++) {
          const a = (t * Math.PI * 2) / ticks;
          const len = t % 3 === 0 ? 10 : 4;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * (r - len), Math.sin(a) * (r - len));
          ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
          ctx.stroke();
        }
        ctx.restore();
      });

      ctx.restore();
    }

    drawThread(ctx, game, theme) {
      const trail = game.trail;
      if (trail.length < 2) return;

      const tail = trail[0];
      const head = trail[trail.length - 1];

      // 折跃准备就绪且弦足够长时，绘制淡雅的“弦尾锚点”与虚线折跃弦预览
      if (trail.length >= 6 && game.snapCooldown <= 0) {
        ctx.save();
        ctx.setLineDash([5, 7]);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(head.x, head.y);
        ctx.lineTo(tail.x, tail.y);
        ctx.stroke();
        ctx.setLineDash([]);

        // 锚点菱形光标
        ctx.translate(tail.x, tail.y);
        ctx.rotate(game.time * 2.4);
        ctx.strokeStyle = theme.accent3;
        ctx.lineWidth = 1.6;
        ctx.strokeRect(-5, -5, 10, 10);
        ctx.restore();
      }

      // 主时间弦：双层辉光渐变笔触
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      const grad = ctx.createLinearGradient(tail.x, tail.y, head.x, head.y);
      grad.addColorStop(0, 'rgba(94, 242, 255, 0.06)');
      grad.addColorStop(0.28, theme.threadStart);
      grad.addColorStop(0.72, theme.threadMid);
      grad.addColorStop(1, theme.threadEnd);

      // 外层柔光
      ctx.strokeStyle = grad;
      ctx.lineWidth = 10;
      ctx.globalAlpha = 0.22;
      ctx.beginPath();
      ctx.moveTo(trail[0].x, trail[0].y);
      for (let i = 1; i < trail.length; i++) {
        ctx.lineTo(trail[i].x, trail[i].y);
      }
      ctx.stroke();

      // 内层锐利光丝
      ctx.globalAlpha = 0.95;
      ctx.lineWidth = 3.2;
      ctx.shadowColor = theme.threadStart;
      ctx.shadowBlur = 14;
      ctx.stroke();

      // 核心白金高光丝
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.lineWidth = 1.1;
      ctx.shadowBlur = 0;
      ctx.stroke();

      ctx.restore();
    }

    drawCollapse(ctx, c) {
      const t = 1 - c.life / c.maxLife;
      const shrink = 1 - Math.pow(t, 2.2);
      const alpha = Math.max(0, 1 - t);
      if (c.poly.length < 3) return;

      ctx.save();
      ctx.beginPath();
      for (let i = 0; i < c.poly.length; i++) {
        const px = c.cx + (c.poly[i].x - c.cx) * shrink;
        const py = c.cy + (c.poly[i].y - c.cy) * shrink;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();

      ctx.globalAlpha = alpha * 0.45;
      ctx.fillStyle = c.fillColor;
      ctx.fill();

      ctx.globalAlpha = alpha * 0.95;
      ctx.strokeStyle = c.strokeColor;
      ctx.lineWidth = 2.5 + (1 - shrink) * 3;
      ctx.shadowColor = c.strokeColor;
      ctx.shadowBlur = 18;
      ctx.stroke();

      // 中心奇点闪耀
      ctx.fillStyle = '#ffffff';
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.arc(c.cx, c.cy, 4 + (1 - shrink) * 14, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }

    drawPendingEcho(ctx, echo, theme) {
      const progress = 1 - echo.timer / echo.delay;
      ctx.save();
      ctx.strokeStyle = theme.accent3;
      ctx.lineWidth = 1.6;
      ctx.setLineDash([6, 6]);
      ctx.globalAlpha = 0.35 + progress * 0.5;
      ctx.beginPath();
      ctx.arc(echo.cx, echo.cy, echo.radius * (1.12 - progress * 0.2), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    drawSlash(ctx, s) {
      const alpha = Math.max(0, s.life / s.maxLife);
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = s.color;
      ctx.shadowColor = s.color;
      ctx.shadowBlur = 22;
      ctx.globalAlpha = alpha * 0.7;
      ctx.lineWidth = s.width * alpha;
      ctx.beginPath();
      ctx.moveTo(s.x1, s.y1);
      ctx.lineTo(s.x2, s.y2);
      ctx.stroke();

      ctx.strokeStyle = '#ffffff';
      ctx.globalAlpha = alpha;
      ctx.lineWidth = Math.max(1.5, s.width * 0.32 * alpha);
      ctx.stroke();
      ctx.restore();
    }

    drawPlayer(ctx, player, game, theme) {
      ctx.save();
      ctx.translate(player.x, player.y);

      // 无敌闪烁 / 相移光环
      if (player.invuln > 0) {
        ctx.save();
        ctx.strokeStyle = theme.accent1;
        ctx.lineWidth = 2;
        ctx.globalAlpha = 0.5 + 0.4 * Math.sin(game.time * 28);
        ctx.beginPath();
        ctx.arc(0, 0, player.radius + 11, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // 擦弹光圈指示
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(0, 0, player.radius + 16, 0, Math.PI * 2);
      ctx.stroke();

      // 外旋星轮
      ctx.save();
      ctx.rotate(game.time * 2.6);
      ctx.strokeStyle = theme.accent1;
      ctx.lineWidth = 1.8;
      ctx.shadowColor = theme.accent1;
      ctx.shadowBlur = 16;
      ctx.beginPath();
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2;
        ctx.moveTo(Math.cos(a) * 14, Math.sin(a) * 14);
        ctx.lineTo(Math.cos(a + 0.5) * 8, Math.sin(a + 0.5) * 8);
      }
      ctx.stroke();
      ctx.restore();

      // 光梭主体菱晶
      ctx.rotate(player.angle);
      ctx.fillStyle = '#ffffff';
      ctx.shadowColor = theme.accent1;
      ctx.shadowBlur = 22;
      ctx.beginPath();
      ctx.moveTo(13, 0);
      ctx.lineTo(-4, 7.5);
      ctx.lineTo(-9, 0);
      ctx.lineTo(-4, -7.5);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = theme.accent3;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();
    }

    drawEnemy(ctx, e, time) {
      ctx.save();
      ctx.globalAlpha = e.spawnAlpha;
      ctx.translate(e.x, e.y);

      const color = e.hitFlash > 0.1 ? '#ffffff' : e.color;
      ctx.shadowColor = e.glow;
      ctx.shadowBlur = 16;

      if (e.type === 'mote') {
        ctx.rotate(e.angle);
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(e.radius, 0);
        ctx.lineTo(0, e.radius * 0.65);
        ctx.lineTo(-e.radius * 0.8, 0);
        ctx.lineTo(0, -e.radius * 0.65);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(2, 0, 2.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (e.type === 'seeker') {
        // 蓄力预警瞄准线
        if (e.state === 'charge') {
          ctx.save();
          ctx.strokeStyle = 'rgba(255, 91, 127, 0.55)';
          ctx.setLineDash([6, 6]);
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(e.dashDirX * 260, e.dashDirY * 260);
          ctx.stroke();
          ctx.restore();
        }
        ctx.rotate(e.angle);
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(e.radius * 1.25, 0);
        ctx.lineTo(-e.radius * 0.9, e.radius * 0.85);
        ctx.lineTo(-e.radius * 0.45, 0);
        ctx.lineTo(-e.radius * 0.9, -e.radius * 0.85);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#ffd5e4';
        ctx.lineWidth = 1.3;
        ctx.stroke();
      } else if (e.type === 'weaver') {
        ctx.rotate(e.angle);
        ctx.strokeStyle = color;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = (i * Math.PI) / 3;
          const px = Math.cos(a) * e.radius;
          const py = Math.sin(a) * e.radius;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.stroke();

        ctx.fillStyle = 'rgba(196, 138, 255, 0.25)';
        ctx.fill();

        ctx.rotate(-e.angle * 2);
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(0, 0, 5 + Math.sin(time * 6) * 1.2, 0, Math.PI * 2);
        ctx.fill();
      } else if (e.type === 'splitter') {
        ctx.rotate(e.angle);
        ctx.fillStyle = 'rgba(94, 255, 184, 0.24)';
        ctx.strokeStyle = color;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        for (let i = 0; i < 8; i++) {
          const a = (i * Math.PI) / 4;
          const r = i % 2 === 0 ? e.radius : e.radius * 0.62;
          const px = Math.cos(a) * r;
          const py = Math.sin(a) * r;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (e.type === 'aegis') {
        ctx.rotate(e.angle);
        // 外层圣盾环（hp > 1 时显示）
        if (e.hp > 1) {
          ctx.strokeStyle = '#fff0b3';
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.arc(0, 0, e.radius + 6, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.fillStyle = 'rgba(255, 217, 125, 0.26)';
        ctx.strokeStyle = color;
        ctx.lineWidth = 2.4;
        const s = e.radius * 0.82;
        ctx.strokeRect(-s, -s, s * 2, s * 2);
        ctx.fillRect(-s, -s, s * 2, s * 2);

        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = color;
        ctx.fillRect(-5, -5, 10, 10);
      }

      ctx.restore();
    }

    drawBoss(ctx, boss, time, w, h) {
      ctx.save();

      // 十字激光预警与发射
      if (boss.beamState !== 'idle') {
        const maxLen = Math.hypot(w, h);
        for (let i = 0; i < 4; i++) {
          const a = boss.beamAngle + (i * Math.PI) / 2;
          const ex = boss.x + Math.cos(a) * maxLen;
          const ey = boss.y + Math.sin(a) * maxLen;
          ctx.save();
          if (boss.beamState === 'telegraph') {
            ctx.strokeStyle = 'rgba(255, 91, 127, 0.45)';
            ctx.setLineDash([10, 10]);
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(boss.x, boss.y);
            ctx.lineTo(ex, ey);
            ctx.stroke();
          } else {
            ctx.strokeStyle = '#ff4d79';
            ctx.shadowColor = '#ff4d79';
            ctx.shadowBlur = 24;
            ctx.lineWidth = 18;
            ctx.globalAlpha = 0.72;
            ctx.beginPath();
            ctx.moveTo(boss.x, boss.y);
            ctx.lineTo(ex, ey);
            ctx.stroke();
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 5;
            ctx.globalAlpha = 0.95;
            ctx.stroke();
          }
          ctx.restore();
        }
      }

      // 外环轨道线
      ctx.strokeStyle = boss.isExposed ? 'rgba(94, 242, 255, 0.25)' : 'rgba(255, 107, 152, 0.34)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([6, 8]);
      ctx.beginPath();
      ctx.arc(boss.x, boss.y, boss.orbitRadius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // 绘制公转星核节点
      for (let i = 0; i < boss.nodes.length; i++) {
        const n = boss.nodes[i];
        if (!n.alive) continue;
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 217, 125, 0.35)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(boss.x, boss.y);
        ctx.lineTo(n.x, n.y);
        ctx.stroke();

        ctx.translate(n.x, n.y);
        ctx.rotate(time * 3);
        ctx.fillStyle = '#ffd97d';
        ctx.shadowColor = '#ff8a5b';
        ctx.shadowBlur = 18;
        ctx.beginPath();
        ctx.moveTo(n.radius, 0);
        ctx.lineTo(0, n.radius);
        ctx.lineTo(-n.radius, 0);
        ctx.lineTo(0, -n.radius);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // Boss 核心曼陀罗
      ctx.translate(boss.x, boss.y);
      ctx.rotate(boss.angle);

      const coreColor = boss.hitFlash > 0.1 ? '#ffffff' : boss.isExposed ? '#5ef2ff' : '#ff5b7f';
      ctx.shadowColor = coreColor;
      ctx.shadowBlur = 28;

      // 护盾壳（未暴露时）
      if (!boss.isExposed) {
        ctx.strokeStyle = 'rgba(255, 217, 125, 0.7)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, boss.radius + 11, 0, Math.PI * 2);
        ctx.stroke();
      }

      // 八芒星外瓣
      ctx.fillStyle = boss.isExposed ? 'rgba(94, 242, 255, 0.25)' : 'rgba(255, 77, 121, 0.28)';
      ctx.strokeStyle = coreColor;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      for (let i = 0; i < 16; i++) {
        const a = (i * Math.PI) / 8;
        const r = i % 2 === 0 ? boss.radius : boss.radius * 0.62;
        const px = Math.cos(a) * r;
        const py = Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 日蚀之眼
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, 0, 12 + Math.sin(time * 8) * 2, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }

    drawBullet(ctx, b) {
      ctx.save();
      ctx.fillStyle = b.color;
      ctx.shadowColor = b.color;
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.radius * 0.45, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    drawSpark(ctx, s, theme) {
      ctx.save();
      ctx.fillStyle = theme.accent3;
      ctx.shadowColor = theme.accent3;
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.arc(s.x, s.y, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    drawPickup(ctx, p, time) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(time * 2.5);
      const pulse = 1 + Math.sin(time * 7) * 0.14;
      ctx.scale(pulse, pulse);

      ctx.strokeStyle = '#ffd97d';
      ctx.fillStyle = 'rgba(255, 224, 130, 0.32)';
      ctx.shadowColor = '#ffd97d';
      ctx.shadowBlur = 18;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -12);
      ctx.lineTo(10, 0);
      ctx.lineTo(0, 12);
      ctx.lineTo(-10, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, 0, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    drawParticles(ctx, ps) {
      ctx.save();
      for (let i = 0; i < ps.rings.length; i++) {
        const r = ps.rings[i];
        const alpha = Math.max(0, r.life / r.maxLife);
        ctx.strokeStyle = r.color;
        ctx.globalAlpha = alpha * 0.85;
        ctx.lineWidth = r.lineWidth * alpha;
        ctx.shadowColor = r.color;
        ctx.shadowBlur = 14;
        ctx.beginPath();
        ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
        ctx.stroke();
      }

      for (let i = 0; i < ps.particles.length; i++) {
        const p = ps.particles[i];
        const alpha = Math.max(0, p.life / p.maxLife);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color;
        ctx.shadowColor = p.color;
        ctx.shadowBlur = 10;
        if (p.shape === 'diamond') {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(Math.PI / 4);
          const s = p.size * (0.5 + 0.5 * alpha);
          ctx.fillRect(-s, -s, s * 2, s * 2);
          ctx.restore();
        } else {
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * alpha, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    drawFloatTexts(ctx, list) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let i = 0; i < list.length; i++) {
        const f = list[i];
        const alpha = Math.min(1, (f.life / f.maxLife) * 1.6);
        ctx.globalAlpha = Math.max(0, alpha);
        ctx.font = `700 ${Math.round(15 * f.scale)}px "Segoe UI", "PingFang SC", sans-serif`;
        ctx.fillStyle = f.color;
        ctx.shadowColor = f.color;
        ctx.shadowBlur = 12;
        ctx.fillText(f.text, f.x, f.y);
      }
      ctx.restore();
    }
  }

  CL.Renderer = Renderer;
})();
