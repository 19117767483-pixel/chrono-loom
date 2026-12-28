(() => {
  const CL = (window.ChronoLoom = window.ChronoLoom || {});

  // 高性能折光渲染引擎：零 ctx.shadowBlur，改用叠加多层光晕 + 相机视口裁切，手机 60FPS 零卡顿
  class Renderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d', { alpha: false });
      this.stars = [];
      this.initStars(120);
    }

    initStars(count) {
      this.stars = [];
      for (let i = 0; i < count; i++) {
        this.stars.push({
          rx: Math.random(),
          ry: Math.random(),
          size: Math.random() * 1.7 + 0.5,
          alpha: Math.random() * 0.6 + 0.2,
          twinkle: Math.random() * 2.2 + 0.7,
          phase: Math.random() * Math.PI * 2,
          depth: Math.random() * 0.6 + 0.25
        });
      }
    }

    render(game) {
      const ctx = this.ctx;
      const vw = game.viewW;
      const vh = game.viewH;
      const theme = CL.THEMES[game.themeKey] || CL.THEMES.aurora;

      ctx.save();
      this.drawBackdrop(ctx, vw, vh, game, theme);

      // 进入世界相机空间（自动适配电脑大屏与手机自适应缩放视野）
      ctx.save();
      let sx = 0, sy = 0;
      if (game.shake > 0.15) {
        sx = (Math.random() - 0.5) * game.shake * 2;
        sy = (Math.random() - 0.5) * game.shake * 2;
      }
      ctx.translate(vw * 0.5 + sx, vh * 0.5 + sy);
      ctx.scale(game.camera.zoom, game.camera.zoom);
      ctx.translate(-game.camera.x, -game.camera.y);

      this.drawWorldGrid(ctx, game, theme);
      this.drawArenaBoundary(ctx, game, theme);
      this.drawAstrolabe(ctx, game.time, game.worldRadius, theme);

      // 天象中心漩涡视觉
      if (game.anomaly && game.anomaly.id === 'vortex') {
        this.drawVortexEffect(ctx, game.time, theme);
      }

      // 场内特殊交互机关（星耀陨核 / 共鸣星碑）
      for (let i = 0; i < game.props.length; i++) {
        this.drawProp(ctx, game.props[i], game.time);
      }

      // 相位残影诱饵
      for (let i = 0; i < game.decoys.length; i++) {
        this.drawDecoy(ctx, game.decoys[i], game.time, theme);
      }

      // 余音双弦滞后预警
      for (let i = 0; i < game.pendingEchoes.length; i++) {
        this.drawPendingEcho(ctx, game.pendingEchoes[i], theme);
      }

      // 多边形坍缩残影
      for (let i = 0; i < game.particles.collapses.length; i++) {
        this.drawCollapse(ctx, game.particles.collapses[i]);
      }

      // 场内异宝
      for (let i = 0; i < game.pickups.length; i++) {
        this.drawPickup(ctx, game.pickups[i], game.time);
      }

      // 主时间弦与折跃虚线
      this.drawThread(ctx, game, theme);

      // 追踪星火
      for (let i = 0; i < game.sparks.length; i++) {
        this.drawSpark(ctx, game.sparks[i], theme);
      }

      // 敌方弹幕
      this.drawBullets(ctx, game.bullets);

      // 敌怪（带视口裁切）
      const visHalfW = (vw * 0.5) / game.camera.zoom + 90;
      const visHalfH = (vh * 0.5) / game.camera.zoom + 90;
      for (let i = 0; i < game.enemies.length; i++) {
        const e = game.enemies[i];
        if (Math.abs(e.x - game.camera.x) > visHalfW || Math.abs(e.y - game.camera.y) > visHalfH) continue;
        this.drawEnemy(ctx, e, game.time);
      }

      // Boss
      if (game.boss) {
        this.drawBoss(ctx, game.boss, game.time, game.worldRadius);
      }

      // 弦刃光痕与雷弦电弧
      for (let i = 0; i < game.particles.slashes.length; i++) {
        this.drawSlash(ctx, game.particles.slashes[i]);
      }
      for (let i = 0; i < game.particles.bolts.length; i++) {
        this.drawBolt(ctx, game.particles.bolts[i]);
      }

      // 光梭（玩家）
      this.drawPlayer(ctx, game.player, game, theme);

      // 冲击波与粒子
      this.drawParticles(ctx, game.particles);

      // 浮动中文文字
      this.drawFloatTexts(ctx, game.particles.floatTexts);

      ctx.restore(); // 退出相机世界空间

      // 屏幕空间特效：边缘方位引导（指示屏幕外 Boss / 星灵 / 异宝）
      if (game.state === 'playing') {
        this.drawOffscreenIndicators(ctx, game, vw, vh);
      }

      // 时缓 / 时停 / 超频 / 受击的屏幕氛围边缘晕染
      this.drawScreenOverlays(ctx, game, vw, vh);

      ctx.restore();
    }

    drawBackdrop(ctx, w, h, game, theme) {
      const grad = ctx.createRadialGradient(w * 0.5, h * 0.45, 20, w * 0.5, h * 0.5, Math.hypot(w, h) * 0.65);
      grad.addColorStop(0, theme.bgInner);
      grad.addColorStop(1, theme.bgOuter);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // 随相机移动的视差深空星辰
      const camX = game.camera.x * 0.14;
      const camY = game.camera.y * 0.14;
      for (let i = 0; i < this.stars.length; i++) {
        const s = this.stars[i];
        let x = (s.rx * w - camX * s.depth) % w;
        let y = (s.ry * h - camY * s.depth) % h;
        if (x < 0) x += w;
        if (y < 0) y += h;
        const alpha = s.alpha * (0.62 + 0.38 * Math.sin(game.time * s.twinkle + s.phase));
        ctx.fillStyle = `rgba(225, 242, 255, ${alpha.toFixed(2)})`;
        ctx.fillRect(x, y, s.size, s.size);
      }
    }

    // 仅绘制当前可见视野内的世界星穹网格（支持波纹形变且性能极高）
    drawWorldGrid(ctx, game, theme) {
      const spacing = 80;
      const halfW = (game.viewW * 0.5) / game.camera.zoom + spacing;
      const halfH = (game.viewH * 0.5) / game.camera.zoom + spacing;
      const minX = Math.floor((game.camera.x - halfW) / spacing) * spacing;
      const maxX = Math.ceil((game.camera.x + halfW) / spacing) * spacing;
      const minY = Math.floor((game.camera.y - halfH) / spacing) * spacing;
      const maxY = Math.ceil((game.camera.y + halfH) / spacing) * spacing;

      ctx.save();
      ctx.strokeStyle = theme.grid;
      ctx.lineWidth = 1.2;
      ctx.beginPath();

      const hasRipples = game.ripples.ripples.length > 0;
      if (!hasRipples) {
        for (let x = minX; x <= maxX; x += spacing) {
          ctx.moveTo(x, minY);
          ctx.lineTo(x, maxY);
        }
        for (let y = minY; y <= maxY; y += spacing) {
          ctx.moveTo(minX, y);
          ctx.lineTo(maxX, y);
        }
      } else {
        // 有冲击波纹时采样折线，营造空间弯曲感
        for (let x = minX; x <= maxX; x += spacing) {
          let first = true;
          for (let y = minY; y <= maxY; y += spacing) {
            const o = game.ripples.sampleOffset(x, y);
            if (first) { ctx.moveTo(x + o.ox, y + o.oy); first = false; }
            else ctx.lineTo(x + o.ox, y + o.oy);
          }
        }
        for (let y = minY; y <= maxY; y += spacing) {
          let first = true;
          for (let x = minX; x <= maxX; x += spacing) {
            const o = game.ripples.sampleOffset(x, y);
            if (first) { ctx.moveTo(x + o.ox, y + o.oy); first = false; }
            else ctx.lineTo(x + o.ox, y + o.oy);
          }
        }
      }
      ctx.stroke();
      ctx.restore();
    }

    drawArenaBoundary(ctx, game, theme) {
      const r = game.worldRadius;
      ctx.save();
      // 外层柔光结界
      ctx.strokeStyle = theme.accent1;
      ctx.globalAlpha = 0.16;
      ctx.lineWidth = 16;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();

      // 内层锐利结界环
      ctx.globalAlpha = 0.65;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();

      // 旋转虚线警示环
      ctx.rotate(game.time * 0.04);
      ctx.setLineDash([18, 22]);
      ctx.strokeStyle = theme.accent3;
      ctx.globalAlpha = 0.35;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, r - 14, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    drawAstrolabe(ctx, time, worldRadius, theme) {
      ctx.save();
      ctx.strokeStyle = theme.astrolabe;
      ctx.lineWidth = 1.2;
      const rings = [worldRadius * 0.24, worldRadius * 0.52, worldRadius * 0.78];
      for (let idx = 0; idx < rings.length; idx++) {
        const r = rings[idx];
        ctx.save();
        ctx.rotate(time * (idx % 2 === 0 ? 0.04 : -0.028));
        ctx.setLineDash(idx === 1 ? [12, 16] : []);
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.stroke();

        ctx.setLineDash([]);
        const ticks = idx === 0 ? 12 : 24;
        ctx.beginPath();
        for (let t = 0; t < ticks; t++) {
          const a = (t * Math.PI * 2) / ticks;
          const len = t % 3 === 0 ? 14 : 6;
          ctx.moveTo(Math.cos(a) * (r - len), Math.sin(a) * (r - len));
          ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    }

    drawVortexEffect(ctx, time, theme) {
      ctx.save();
      ctx.rotate(-time * 0.6);
      ctx.strokeStyle = theme.accent2;
      ctx.globalAlpha = 0.22;
      ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        const startA = (i * Math.PI * 2) / 3;
        ctx.arc(0, 0, 120 + i * 65, startA, startA + 1.4);
        ctx.stroke();
      }
      ctx.restore();
    }

    drawProp(ctx, prop, time) {
      ctx.save();
      ctx.translate(prop.x, prop.y);
      const pulse = 1 + Math.sin(time * 5 + prop.x) * 0.1;

      if (prop.kind === 'meteor') {
        // 星耀陨核：外圈柔光 + 炙热晶体
        ctx.fillStyle = 'rgba(255, 168, 76, 0.2)';
        ctx.beginPath();
        ctx.arc(0, 0, prop.radius * 1.7 * pulse, 0, Math.PI * 2);
        ctx.fill();

        ctx.rotate(time * 1.6);
        ctx.fillStyle = '#ffb55a';
        ctx.strokeStyle = '#fff1b8';
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = (i * Math.PI) / 3;
          const r = i % 2 === 0 ? prop.radius : prop.radius * 0.72;
          if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
          else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (prop.kind === 'obelisk') {
        // 共鸣星碑：导电菱柱
        ctx.strokeStyle = 'rgba(94, 242, 255, 0.28)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(0, 0, prop.radius * 1.9 * pulse, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = 'rgba(94, 242, 255, 0.28)';
        ctx.strokeStyle = '#5ef2ff';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(0, -prop.radius * 1.25);
        ctx.lineTo(prop.radius * 0.8, 0);
        ctx.lineTo(0, prop.radius * 1.25);
        ctx.lineTo(-prop.radius * 0.8, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    drawDecoy(ctx, d, time, theme) {
      const alpha = Math.min(1, d.life / 0.5);
      ctx.save();
      ctx.translate(d.x, d.y);
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = theme.accent2;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 22 + Math.sin(time * 12) * 4, 0, Math.PI * 2);
      ctx.stroke();

      ctx.rotate(time * 4);
      ctx.fillStyle = 'rgba(185, 131, 255, 0.55)';
      ctx.beginPath();
      ctx.moveTo(12, 0);
      ctx.lineTo(0, 9);
      ctx.lineTo(-12, 0);
      ctx.lineTo(0, -9);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    drawThread(ctx, game, theme) {
      const trail = game.trail;
      if (trail.length < 2) return;

      const tail = trail[0];
      const head = trail[trail.length - 1];

      // 折跃就绪时绘制弦尾锚点与收网虚线
      if (trail.length >= 5 && game.snapCooldown <= 0) {
        ctx.save();
        ctx.setLineDash([7, 8]);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(head.x, head.y);
        ctx.lineTo(tail.x, tail.y);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.translate(tail.x, tail.y);
        ctx.rotate(game.time * 2.6);
        ctx.strokeStyle = theme.accent3;
        ctx.lineWidth = 2;
        ctx.strokeRect(-6, -6, 12, 12);
        ctx.restore();
      }

      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      const isOverclock = game.overclockTimer > 0;
      const grad = ctx.createLinearGradient(tail.x, tail.y, head.x, head.y);
      grad.addColorStop(0, 'rgba(94, 242, 255, 0.08)');
      grad.addColorStop(0.28, isOverclock ? '#ff79c6' : theme.threadStart);
      grad.addColorStop(0.7, isOverclock ? '#5ef2ff' : theme.threadMid);
      grad.addColorStop(1, isOverclock ? '#fff08a' : theme.threadEnd);

      ctx.beginPath();
      ctx.moveTo(trail[0].x, trail[0].y);
      for (let i = 1; i < trail.length; i++) {
        ctx.lineTo(trail[i].x, trail[i].y);
      }

      // 多层光晕替代 shadowBlur：外观极炫且零 GPU 模糊开销
      ctx.strokeStyle = grad;
      ctx.globalAlpha = 0.22;
      ctx.lineWidth = isOverclock ? 16 : 12;
      ctx.stroke();

      ctx.globalAlpha = 0.95;
      ctx.lineWidth = isOverclock ? 4.4 : 3.4;
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.88)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.restore();
    }

    drawCollapse(ctx, c) {
      const t = 1 - c.life / c.maxLife;
      const shrink = 1 - Math.pow(t, 2.1);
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

      ctx.globalAlpha = alpha * 0.36;
      ctx.fillStyle = c.fillColor;
      ctx.fill();

      ctx.globalAlpha = alpha * 0.92;
      ctx.strokeStyle = c.strokeColor;
      ctx.lineWidth = 3 + (1 - shrink) * 3.5;
      ctx.stroke();

      // 奇点白光
      ctx.fillStyle = '#ffffff';
      ctx.globalAlpha = alpha * 0.9;
      ctx.beginPath();
      ctx.arc(c.cx, c.cy, 5 + (1 - shrink) * 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    drawPendingEcho(ctx, echo, theme) {
      const progress = 1 - echo.timer / echo.delay;
      ctx.save();
      ctx.strokeStyle = theme.accent3;
      ctx.lineWidth = 2;
      ctx.setLineDash([7, 7]);
      ctx.globalAlpha = 0.35 + progress * 0.55;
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
      ctx.globalAlpha = alpha * 0.35;
      ctx.lineWidth = s.width * 2.1 * alpha;
      ctx.beginPath();
      ctx.moveTo(s.x1, s.y1);
      ctx.lineTo(s.x2, s.y2);
      ctx.stroke();

      ctx.globalAlpha = alpha * 0.95;
      ctx.lineWidth = s.width * 0.7 * alpha;
      ctx.stroke();

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(1.8, s.width * 0.28 * alpha);
      ctx.stroke();
      ctx.restore();
    }

    drawBolt(ctx, bolt) {
      const alpha = Math.max(0, bolt.life / bolt.maxLife);
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(bolt.pts[0].x, bolt.pts[0].y);
      for (let i = 1; i < bolt.pts.length; i++) {
        ctx.lineTo(bolt.pts[i].x, bolt.pts[i].y);
      }
      ctx.strokeStyle = bolt.color;
      ctx.globalAlpha = alpha * 0.45;
      ctx.lineWidth = 8;
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.globalAlpha = alpha;
      ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.restore();
    }

    drawPlayer(ctx, player, game, theme) {
      ctx.save();
      ctx.translate(player.x, player.y);

      // 外围柔光晕
      ctx.fillStyle = game.overclockTimer > 0 ? 'rgba(210, 142, 255, 0.24)' : 'rgba(94, 242, 255, 0.16)';
      ctx.beginPath();
      ctx.arc(0, 0, 26, 0, Math.PI * 2);
      ctx.fill();

      // 无敌相移光环
      if (player.invuln > 0) {
        ctx.strokeStyle = theme.accent1;
        ctx.lineWidth = 2.2;
        ctx.globalAlpha = 0.5 + 0.4 * Math.sin(game.time * 26);
        ctx.beginPath();
        ctx.arc(0, 0, player.radius + 13, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      // 擦弹提示环
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.15)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(0, 0, player.radius + 18, 0, Math.PI * 2);
      ctx.stroke();

      // 外旋星轮
      ctx.save();
      ctx.rotate(game.time * 2.6);
      ctx.strokeStyle = theme.accent1;
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2;
        ctx.moveTo(Math.cos(a) * 15, Math.sin(a) * 15);
        ctx.lineTo(Math.cos(a + 0.5) * 9, Math.sin(a + 0.5) * 9);
      }
      ctx.stroke();
      ctx.restore();

      // 光梭主体菱晶
      ctx.rotate(player.angle);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(14, 0);
      ctx.lineTo(-4, 8);
      ctx.lineTo(-10, 0);
      ctx.lineTo(-4, -8);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = theme.accent3;
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.restore();
    }

    drawEnemy(ctx, e, time) {
      ctx.save();
      ctx.globalAlpha = e.spawnAlpha;
      ctx.translate(e.x, e.y);

      const color = e.hitFlash > 0.1 ? '#ffffff' : e.color;

      // 轻量外光晕替代 shadowBlur
      ctx.fillStyle = e.glow;
      ctx.globalAlpha = e.spawnAlpha * 0.2;
      ctx.beginPath();
      ctx.arc(0, 0, e.radius * 1.55, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = e.spawnAlpha;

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
        if (e.state === 'charge') {
          ctx.strokeStyle = 'rgba(255, 91, 127, 0.58)';
          ctx.setLineDash([7, 7]);
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(e.dashDirX * 280, e.dashDirY * 280);
          ctx.stroke();
          ctx.setLineDash([]);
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
        ctx.lineWidth = 1.4;
        ctx.stroke();
      } else if (e.type === 'weaver') {
        ctx.rotate(e.angle);
        ctx.strokeStyle = color;
        ctx.lineWidth = 2.5;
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
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(0, 0, 5 + Math.sin(time * 6) * 1.2, 0, Math.PI * 2);
        ctx.fill();
      } else if (e.type === 'splitter') {
        ctx.rotate(e.angle);
        ctx.fillStyle = 'rgba(94, 255, 184, 0.26)';
        ctx.strokeStyle = color;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        for (let i = 0; i < 8; i++) {
          const a = (i * Math.PI) / 4;
          const r = i % 2 === 0 ? e.radius : e.radius * 0.62;
          if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
          else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (e.type === 'aegis') {
        ctx.rotate(e.angle);
        if (e.hp > 1) {
          ctx.strokeStyle = '#fff0b3';
          ctx.lineWidth = 2.8;
          ctx.beginPath();
          ctx.arc(0, 0, e.radius + 6, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.fillStyle = 'rgba(255, 217, 125, 0.28)';
        ctx.strokeStyle = color;
        ctx.lineWidth = 2.5;
        const s = e.radius * 0.82;
        ctx.strokeRect(-s, -s, s * 2, s * 2);
        ctx.fillRect(-s, -s, s * 2, s * 2);
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = color;
        ctx.fillRect(-5, -5, 10, 10);
      } else if (e.type === 'spirit') {
        // 金色流光星灵（四角流星星芒）
        ctx.rotate(e.angle);
        ctx.fillStyle = '#ffe875';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        for (let i = 0; i < 8; i++) {
          const a = (i * Math.PI) / 4;
          const r = i % 2 === 0 ? e.radius * 1.2 : e.radius * 0.42;
          if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
          else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      ctx.restore();
    }

    drawBoss(ctx, boss, time, worldRadius) {
      ctx.save();

      if (boss.kind === 'twin') {
        // 双子星渊：绘制两星之间的引力脉冲连弦
        const c0 = boss.cores[0];
        const c1 = boss.cores[1];
        ctx.strokeStyle = 'rgba(255, 217, 125, 0.45)';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(c0.x, c0.y);
        ctx.lineTo(c1.x, c1.y);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.8;
        ctx.stroke();

        for (let i = 0; i < 2; i++) {
          const c = boss.cores[i];
          ctx.save();
          ctx.translate(c.x, c.y);
          ctx.fillStyle = c.color;
          ctx.globalAlpha = 0.22;
          ctx.beginPath();
          ctx.arc(0, 0, c.radius * 1.7, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1;

          ctx.rotate(time * (i === 0 ? 1.8 : -1.8));
          ctx.fillStyle = c.hitFlash > 0.1 ? '#ffffff' : 'rgba(255,255,255,0.16)';
          ctx.strokeStyle = c.hitFlash > 0.1 ? '#ffffff' : c.color;
          ctx.lineWidth = 3;
          ctx.beginPath();
          for (let k = 0; k < 12; k++) {
            const a = (k * Math.PI) / 6;
            const r = k % 2 === 0 ? c.radius : c.radius * 0.65;
            if (k === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
            else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
          }
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(0, 0, 9, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        ctx.restore();
        return;
      }

      // 星蚀构体
      if (boss.beamState !== 'idle') {
        const maxLen = worldRadius * 2.1;
        for (let i = 0; i < 4; i++) {
          const a = boss.beamAngle + (i * Math.PI) / 2;
          const ex = boss.x + Math.cos(a) * maxLen;
          const ey = boss.y + Math.sin(a) * maxLen;
          if (boss.beamState === 'telegraph') {
            ctx.strokeStyle = 'rgba(255, 91, 127, 0.52)';
            ctx.setLineDash([12, 12]);
            ctx.lineWidth = 2.4;
            ctx.beginPath();
            ctx.moveTo(boss.x, boss.y);
            ctx.lineTo(ex, ey);
            ctx.stroke();
            ctx.setLineDash([]);
          } else {
            ctx.strokeStyle = 'rgba(255, 77, 121, 0.35)';
            ctx.lineWidth = 26;
            ctx.beginPath();
            ctx.moveTo(boss.x, boss.y);
            ctx.lineTo(ex, ey);
            ctx.stroke();
            ctx.strokeStyle = '#ff4d79';
            ctx.lineWidth = 12;
            ctx.stroke();
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 4;
            ctx.stroke();
          }
        }
      }

      ctx.strokeStyle = boss.isExposed ? 'rgba(94, 242, 255, 0.25)' : 'rgba(255, 107, 152, 0.36)';
      ctx.lineWidth = 1.8;
      ctx.setLineDash([7, 8]);
      ctx.beginPath();
      ctx.arc(boss.x, boss.y, boss.orbitRadius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      for (let i = 0; i < boss.nodes.length; i++) {
        const n = boss.nodes[i];
        if (!n.alive) continue;
        ctx.strokeStyle = 'rgba(255, 217, 125, 0.36)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(boss.x, boss.y);
        ctx.lineTo(n.x, n.y);
        ctx.stroke();

        ctx.save();
        ctx.translate(n.x, n.y);
        ctx.rotate(time * 3);
        ctx.fillStyle = 'rgba(255, 217, 125, 0.24)';
        ctx.beginPath();
        ctx.arc(0, 0, n.radius * 1.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffd97d';
        ctx.beginPath();
        ctx.moveTo(n.radius, 0);
        ctx.lineTo(0, n.radius);
        ctx.lineTo(-n.radius, 0);
        ctx.lineTo(0, -n.radius);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      ctx.translate(boss.x, boss.y);
      ctx.rotate(boss.angle);

      const coreColor = boss.hitFlash > 0.1 ? '#ffffff' : boss.isExposed ? '#5ef2ff' : '#ff5b7f';
      ctx.fillStyle = boss.isExposed ? 'rgba(94, 242, 255, 0.18)' : 'rgba(255, 77, 121, 0.2)';
      ctx.beginPath();
      ctx.arc(0, 0, boss.radius * 1.65, 0, Math.PI * 2);
      ctx.fill();

      if (!boss.isExposed) {
        ctx.strokeStyle = 'rgba(255, 217, 125, 0.78)';
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.arc(0, 0, boss.radius + 11, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.fillStyle = boss.isExposed ? 'rgba(94, 242, 255, 0.28)' : 'rgba(255, 77, 121, 0.3)';
      ctx.strokeStyle = coreColor;
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      for (let i = 0; i < 16; i++) {
        const a = (i * Math.PI) / 8;
        const r = i % 2 === 0 ? boss.radius : boss.radius * 0.62;
        if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, 0, 12 + Math.sin(time * 8) * 2, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }

    drawBullets(ctx, bullets) {
      if (bullets.length === 0) return;
      ctx.save();
      for (let i = 0; i < bullets.length; i++) {
        const b = bullets[i];
        ctx.fillStyle = b.color;
        ctx.globalAlpha = 0.26;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.radius * 1.9, 0, Math.PI * 2);
        ctx.fill();

        ctx.globalAlpha = 1;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.radius * 0.45, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    drawSpark(ctx, s, theme) {
      ctx.save();
      ctx.fillStyle = theme.accent3;
      ctx.globalAlpha = 0.3;
      ctx.beginPath();
      ctx.arc(s.x, s.y, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.arc(s.x, s.y, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    drawPickup(ctx, p, time) {
      const spec = CL.PICKUP_TYPES[p.kind] || CL.PICKUP_TYPES.aether;
      ctx.save();
      ctx.translate(p.x, p.y);
      const pulse = 1 + Math.sin(time * 7) * 0.14;

      // 柔和外圈
      ctx.fillStyle = spec.color;
      ctx.globalAlpha = 0.2;
      ctx.beginPath();
      ctx.arc(0, 0, 22 * pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;

      ctx.save();
      ctx.rotate(time * 2.5);
      ctx.scale(pulse, pulse);
      ctx.strokeStyle = spec.color;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(0, -13);
      ctx.lineTo(11, 0);
      ctx.lineTo(0, 13);
      ctx.lineTo(-11, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, 0, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // 下方中文简称小标，一眼识宝
      ctx.font = '600 11px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = spec.color;
      ctx.fillText(spec.name, 0, 26);
      ctx.restore();
    }

    drawParticles(ctx, ps) {
      ctx.save();
      for (let i = 0; i < ps.rings.length; i++) {
        const r = ps.rings[i];
        const alpha = Math.max(0, r.life / r.maxLife);
        ctx.strokeStyle = r.color;
        ctx.globalAlpha = alpha * 0.82;
        ctx.lineWidth = r.lineWidth * alpha;
        ctx.beginPath();
        ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
        ctx.stroke();
      }

      for (let i = 0; i < ps.particles.length; i++) {
        const p = ps.particles[i];
        const alpha = Math.max(0, p.life / p.maxLife);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color;
        const s = p.size * (0.45 + 0.55 * alpha);
        if (p.shape === 'diamond') {
          ctx.fillRect(p.x - s, p.y - s, s * 2, s * 2);
        } else {
          ctx.beginPath();
          ctx.arc(p.x, p.y, s, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    drawFloatTexts(ctx, list) {
      if (list.length === 0) return;
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let i = 0; i < list.length; i++) {
        const f = list[i];
        const alpha = Math.min(1, (f.life / f.maxLife) * 1.6);
        ctx.globalAlpha = Math.max(0, alpha);
        ctx.font = `700 ${Math.round(16 * f.scale)}px "PingFang SC", "Microsoft YaHei", sans-serif`;
        // 深色描边替代 shadowBlur，既清晰又极快
        ctx.strokeStyle = 'rgba(4, 8, 22, 0.85)';
        ctx.lineWidth = 3.5;
        ctx.strokeText(f.text, f.x, f.y);
        ctx.fillStyle = f.color;
        ctx.fillText(f.text, f.x, f.y);
      }
      ctx.restore();
    }

    // 边缘方位引导：把屏幕视野外的 Boss、逃逸星灵与异宝清晰标在屏幕边缘
    drawOffscreenIndicators(ctx, game, vw, vh) {
      const targets = [];
      if (game.boss) {
        targets.push({ x: game.boss.x, y: game.boss.y, color: '#ff5b7f', label: game.boss.name });
      }
      for (let i = 0; i < game.enemies.length; i++) {
        if (game.enemies[i].type === 'spirit') {
          targets.push({ x: game.enemies[i].x, y: game.enemies[i].y, color: '#ffe875', label: '星灵' });
        }
      }
      for (let i = 0; i < game.pickups.length; i++) {
        const spec = CL.PICKUP_TYPES[game.pickups[i].kind] || CL.PICKUP_TYPES.aether;
        targets.push({ x: game.pickups[i].x, y: game.pickups[i].y, color: spec.color, label: spec.name });
      }

      const margin = 34;
      for (let i = 0; i < targets.length; i++) {
        const t = targets[i];
        const sx = (t.x - game.camera.x) * game.camera.zoom + vw * 0.5;
        const sy = (t.y - game.camera.y) * game.camera.zoom + vh * 0.5;
        if (sx >= 24 && sx <= vw - 24 && sy >= 24 && sy <= vh - 24) continue;

        const ang = Math.atan2(sy - vh * 0.5, sx - vw * 0.5);
        const ix = CL.MathUtil.clamp(sx, margin, vw - margin);
        const iy = CL.MathUtil.clamp(sy, margin + 48, vh - margin - 48);

        ctx.save();
        ctx.translate(ix, iy);
        ctx.save();
        ctx.rotate(ang);
        ctx.fillStyle = t.color;
        ctx.beginPath();
        ctx.moveTo(10, 0);
        ctx.lineTo(-6, 6);
        ctx.lineTo(-3, 0);
        ctx.lineTo(-6, -6);
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        ctx.font = '700 11px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = t.color;
        ctx.fillText(t.label, 0, 18);
        ctx.restore();
      }
    }

    drawScreenOverlays(ctx, game, vw, vh) {
      if (game.freezeTimer > 0) {
        const a = Math.min(0.28, game.freezeTimer * 0.25);
        const vig = ctx.createRadialGradient(vw * 0.5, vh * 0.5, Math.min(vw, vh) * 0.25, vw * 0.5, vh * 0.5, Math.max(vw, vh) * 0.68);
        vig.addColorStop(0, 'rgba(94, 242, 255, 0)');
        vig.addColorStop(1, `rgba(94, 242, 255, ${a})`);
        ctx.fillStyle = vig;
        ctx.fillRect(0, 0, vw, vh);
      } else if (game.dilateTimer > 0) {
        const a = Math.min(0.22, game.dilateTimer * 0.28);
        const vig = ctx.createRadialGradient(vw * 0.5, vh * 0.5, Math.min(vw, vh) * 0.25, vw * 0.5, vh * 0.5, Math.max(vw, vh) * 0.68);
        vig.addColorStop(0, 'rgba(185, 131, 255, 0)');
        vig.addColorStop(1, `rgba(185, 131, 255, ${a})`);
        ctx.fillStyle = vig;
        ctx.fillRect(0, 0, vw, vh);
      }

      if (game.damageFlash > 0) {
        const vig = ctx.createRadialGradient(vw * 0.5, vh * 0.5, Math.min(vw, vh) * 0.2, vw * 0.5, vh * 0.5, Math.max(vw, vh) * 0.7);
        vig.addColorStop(0, 'rgba(255, 45, 95, 0)');
        vig.addColorStop(1, `rgba(255, 45, 95, ${game.damageFlash * 0.48})`);
        ctx.fillStyle = vig;
        ctx.fillRect(0, 0, vw, vh);
      }
    }
  }

  CL.Renderer = Renderer;
})();
