(() => {
  const CL = (window.ChronoLoom = window.ChronoLoom || {});
  const { rand, dist } = CL.MathUtil;

  const ENEMY_SPECS = {
    mote: {
      name: '微光碎屑',
      radius: 14,
      hp: 1,
      speed: 118,
      score: 120,
      color: '#5ef2ff',
      glow: '#2a8cff'
    },
    seeker: {
      name: '猎手棱锥',
      radius: 16,
      hp: 1,
      speed: 142,
      score: 240,
      color: '#ff6492',
      glow: '#ff2a6d'
    },
    weaver: {
      name: '折跃星环',
      radius: 19,
      hp: 1,
      speed: 86,
      score: 300,
      color: '#c48aff',
      glow: '#8b4dff'
    },
    splitter: {
      name: '裂变晶体',
      radius: 18,
      hp: 1,
      speed: 98,
      score: 280,
      color: '#5effb8',
      glow: '#00c47d'
    },
    aegis: {
      name: '锚点壁垒',
      radius: 23,
      hp: 2,
      speed: 70,
      score: 480,
      color: '#ffd97d',
      glow: '#ff9d2e'
    },
    spirit: {
      name: '流光星灵',
      radius: 15,
      hp: 1,
      speed: 185,
      score: 900,
      color: '#ffe875',
      glow: '#ffae34'
    }
  };

  class Enemy {
    constructor(type, x, y, waveScale = 1) {
      const spec = ENEMY_SPECS[type];
      this.type = type;
      this.x = x;
      this.y = y;
      this.vx = 0;
      this.vy = 0;
      this.radius = spec.radius;
      this.hp = spec.hp;
      this.maxHp = spec.hp;
      this.speed = spec.speed * (0.94 + Math.min(0.42, (waveScale - 1) * 0.055));
      this.score = spec.score;
      this.color = spec.color;
      this.glow = spec.glow;
      this.angle = Math.random() * Math.PI * 2;
      this.spin = rand(-2.2, 2.2);
      this.age = 0;
      this.spawnAlpha = 0;
      this.hitFlash = 0;
      this.grazed = false;
      this.state = 'chase';
      this.stateTimer = rand(1.1, 2.2);
      this.dashDirX = 0;
      this.dashDirY = 0;
      this.escapeLife = type === 'spirit' ? 16.0 : 9999;
    }

    update(dt, target, game) {
      this.age += dt;
      this.spawnAlpha = Math.min(1, this.spawnAlpha + dt * 2.8);
      if (this.hitFlash > 0) this.hitFlash = Math.max(0, this.hitFlash - dt * 5);

      const speedBoost = game.anomaly && game.anomaly.id === 'overdrive' ? 1.16 : 1;
      const effSpeed = this.speed * speedBoost;

      const dx = target.x - this.x;
      const dy = target.y - this.y;
      const d = Math.hypot(dx, dy) || 1;
      const nx = dx / d;
      const ny = dy / d;

      if (this.type === 'spirit') {
        // 金色流光星灵：遇玩家灵巧逃窜，但沿星域边界弧线游走，鼓励拦截围捕
        this.escapeLife -= dt;
        this.angle += dt * 4.5;
        let tx = 0;
        let ty = 0;
        if (d < 340) {
          tx = (-nx + -ny * 0.55) * effSpeed;
          ty = (-ny + nx * 0.55) * effSpeed;
        } else {
          const orbit = this.spin >= 0 ? 1 : -1;
          tx = (-ny * orbit) * effSpeed * 0.72;
          ty = (nx * orbit) * effSpeed * 0.72;
        }
        // 避免冲出星域边界
        const distCenter = Math.hypot(this.x, this.y);
        if (distCenter > game.worldRadius - 140) {
          tx -= (this.x / (distCenter || 1)) * effSpeed * 1.1;
          ty -= (this.y / (distCenter || 1)) * effSpeed * 1.1;
        }
        this.vx += (tx - this.vx) * Math.min(1, dt * 5);
        this.vy += (ty - this.vy) * Math.min(1, dt * 5);
      } else if (this.type === 'mote') {
        const sway = Math.sin(this.age * 3.8 + this.spin) * 0.42;
        this.vx += ((nx - ny * sway) * effSpeed - this.vx) * Math.min(1, dt * 4.5);
        this.vy += ((ny + nx * sway) * effSpeed - this.vy) * Math.min(1, dt * 4.5);
        this.angle = Math.atan2(this.vy, this.vx);
      } else if (this.type === 'seeker') {
        this.stateTimer -= dt;
        if (this.state === 'chase') {
          this.vx += (nx * effSpeed - this.vx) * Math.min(1, dt * 3.5);
          this.vy += (ny * effSpeed - this.vy) * Math.min(1, dt * 3.5);
          this.angle = Math.atan2(dy, dx);
          if (this.stateTimer <= 0 && d < 420) {
            this.state = 'charge';
            this.stateTimer = 0.7;
            this.dashDirX = nx;
            this.dashDirY = ny;
          }
        } else if (this.state === 'charge') {
          this.vx *= Math.pow(0.05, dt);
          this.vy *= Math.pow(0.05, dt);
          this.angle = Math.atan2(dy, dx);
          this.dashDirX = nx;
          this.dashDirY = ny;
          if (this.stateTimer <= 0) {
            this.state = 'dash';
            this.stateTimer = 0.52;
            const dashSpd = effSpeed * 3.3;
            this.vx = this.dashDirX * dashSpd;
            this.vy = this.dashDirY * dashSpd;
          }
        } else if (this.state === 'dash') {
          if (this.stateTimer <= 0) {
            this.state = 'recover';
            this.stateTimer = 0.55;
          }
        } else {
          this.vx *= Math.pow(0.06, dt);
          this.vy *= Math.pow(0.06, dt);
          if (this.stateTimer <= 0) {
            this.state = 'chase';
            this.stateTimer = rand(1.4, 2.3);
          }
        }
      } else if (this.type === 'weaver') {
        this.angle += dt * 1.4;
        const desiredDist = 270;
        const radial = d > desiredDist + 45 ? 1 : d < desiredDist - 45 ? -0.6 : 0;
        const orbit = this.spin >= 0 ? 1 : -1;
        const tx = (nx * radial - ny * orbit * 0.85) * effSpeed;
        const ty = (ny * radial + nx * orbit * 0.85) * effSpeed;
        this.vx += (tx - this.vx) * Math.min(1, dt * 3.2);
        this.vy += (ty - this.vy) * Math.min(1, dt * 3.2);

        this.stateTimer -= dt;
        if (this.stateTimer <= 0 && this.spawnAlpha >= 0.95 && d < 680) {
          this.stateTimer = rand(2.4, 3.3);
          const count = 4;
          const base = Math.atan2(dy, dx);
          for (let i = 0; i < count; i++) {
            const a = base + (i * Math.PI * 2) / count;
            game.spawnBullet(this.x, this.y, Math.cos(a) * 155, Math.sin(a) * 155, '#d59bff');
          }
        }
      } else if (this.type === 'splitter') {
        this.angle += dt * this.spin;
        this.vx += (nx * effSpeed - this.vx) * Math.min(1, dt * 3.4);
        this.vy += (ny * effSpeed - this.vy) * Math.min(1, dt * 3.4);
      } else if (this.type === 'aegis') {
        this.angle += dt * 0.85;
        this.vx += (nx * effSpeed - this.vx) * Math.min(1, dt * 2.5);
        this.vy += (ny * effSpeed - this.vy) * Math.min(1, dt * 2.5);
      }

      // 中心引力潮天象：轻微将普通敌怪拉向星域中心聚堆
      if (game.anomaly && game.anomaly.id === 'vortex' && this.type !== 'spirit') {
        const dc = Math.hypot(this.x, this.y) || 1;
        if (dc > 90) {
          this.vx -= (this.x / dc) * 42 * dt;
          this.vy -= (this.y / dc) * 42 * dt;
        }
      }

      this.x += this.vx * dt;
      this.y += this.vy * dt;

      // 限制在圆形星穹结界内柔和回弹
      const maxR = game.worldRadius - this.radius - 14;
      const distC = Math.hypot(this.x, this.y);
      if (distC > maxR) {
        const rx = this.x / distC;
        const ry = this.y / distC;
        this.x = rx * maxR;
        this.y = ry * maxR;
        const dot = this.vx * rx + this.vy * ry;
        if (dot > 0) {
          this.vx -= 1.6 * dot * rx;
          this.vy -= 1.6 * dot * ry;
        }
      }
    }
  }

  // Boss 形态一：星蚀构体（外环星核 + 暴露窗口 + 十字激光）
  class EclipseBoss {
    constructor(x, y, wave) {
      this.kind = 'eclipse';
      this.name = '星蚀构体';
      this.x = x;
      this.y = y;
      this.targetX = x;
      this.targetY = y;
      this.radius = 44;
      this.tier = Math.max(1, Math.floor(wave / 3));
      this.maxHp = 20 + (this.tier - 1) * 10;
      this.hp = this.maxHp;
      this.angle = 0;
      this.age = 0;
      this.hitFlash = 0;
      this.exposedTimer = 0;
      this.shootTimer = 1.6;
      this.moveTimer = 3.2;
      this.beamTimer = 5.4;
      this.beamState = 'idle';
      this.beamAngle = 0;
      this.beamPhaseTimer = 0;
      this.orbitRadius = 96;
      this.nodes = [];
      this.spawnNodes();
    }

    spawnNodes() {
      this.nodes.length = 0;
      const count = Math.min(6, 3 + this.tier);
      for (let i = 0; i < count; i++) {
        const ang = (i * Math.PI * 2) / count;
        this.nodes.push({
          offsetAngle: ang,
          x: this.x + Math.cos(ang) * this.orbitRadius,
          y: this.y + Math.sin(ang) * this.orbitRadius,
          radius: 16,
          alive: true
        });
      }
    }

    get aliveNodeCount() {
      let c = 0;
      for (let i = 0; i < this.nodes.length; i++) if (this.nodes[i].alive) c++;
      return c;
    }

    get isExposed() {
      return this.aliveNodeCount === 0;
    }

    getStatusText() {
      return this.isExposed
        ? `星核暴露 · 剩余 ${this.exposedTimer.toFixed(1)} 秒`
        : `外环星核剩余 ${this.aliveNodeCount} 枚`;
    }

    update(dt, player, game) {
      this.age += dt;
      this.angle += dt * (this.isExposed ? 1.8 : 0.72);
      if (this.hitFlash > 0) this.hitFlash = Math.max(0, this.hitFlash - dt * 5);

      this.moveTimer -= dt;
      if (this.moveTimer <= 0) {
        this.moveTimer = rand(3.2, 4.5);
        const a = Math.random() * Math.PI * 2;
        const r = rand(120, Math.min(420, game.worldRadius * 0.45));
        this.targetX = Math.cos(a) * r;
        this.targetY = Math.sin(a) * r;
      }
      this.x += (this.targetX - this.x) * Math.min(1, dt * 1.1);
      this.y += (this.targetY - this.y) * Math.min(1, dt * 1.1);

      const orbitPulse = this.orbitRadius + Math.sin(this.age * 2.2) * 10;
      for (let i = 0; i < this.nodes.length; i++) {
        const n = this.nodes[i];
        if (!n.alive) continue;
        const a = this.angle + n.offsetAngle;
        n.x = this.x + Math.cos(a) * orbitPulse;
        n.y = this.y + Math.sin(a) * orbitPulse;
      }

      if (this.isExposed) {
        this.exposedTimer -= dt;
        if (this.exposedTimer <= 0) {
          this.spawnNodes();
          game.particles.addRing(this.x, this.y, 170, '#ff6b98', 3, 0.55);
          game.particles.addText(this.x, this.y - 62, '外环星核重聚！', '#ff8aa8', 1.1);
        }
      }

      this.shootTimer -= dt;
      if (this.shootTimer <= 0) {
        this.shootTimer = this.isExposed ? 1.15 : 1.65;
        const petals = 6 + this.tier;
        for (let i = 0; i < petals; i++) {
          const a = this.angle * 1.3 + (i * Math.PI * 2) / petals;
          game.spawnBullet(this.x, this.y, Math.cos(a) * 165, Math.sin(a) * 165, '#ff779d', 6.5);
        }
      }

      if (this.beamState === 'idle') {
        this.beamTimer -= dt;
        if (this.beamTimer <= 0) {
          this.beamState = 'telegraph';
          this.beamPhaseTimer = 1.3;
          this.beamAngle = Math.atan2(player.y - this.y, player.x - this.x);
        }
      } else if (this.beamState === 'telegraph') {
        this.beamPhaseTimer -= dt;
        if (this.beamPhaseTimer <= 0) {
          this.beamState = 'fire';
          this.beamPhaseTimer = 0.62;
          game.addShake(7);
          game.audio.playHit(0.65);
        }
      } else if (this.beamState === 'fire') {
        this.beamPhaseTimer -= dt;
        this.beamAngle += dt * 0.28;
        if (this.beamPhaseTimer <= 0) {
          this.beamState = 'idle';
          this.beamTimer = rand(4.8, 6.2);
        }
      }
    }

    damageCore(amount, game) {
      const realDmg = this.isExposed ? amount : Math.max(1, Math.round(amount * 0.35));
      this.hp = Math.max(0, this.hp - realDmg);
      this.hitFlash = 1;
      game.particles.burst(this.x, this.y, this.isExposed ? '#ffd97d' : '#ff6b98', 14, 90, 260);
      game.particles.addText(
        this.x + rand(-24, 24),
        this.y - 46,
        this.isExposed ? `-${realDmg} 破核重创！` : `-${realDmg}`,
        this.isExposed ? '#ffd97d' : '#ff9db8',
        this.isExposed ? 1.25 : 0.95
      );
      return this.hp <= 0;
    }

    damageNode(node, game) {
      if (!node.alive) return false;
      node.alive = false;
      game.particles.burst(node.x, node.y, '#ffd97d', 18, 90, 280);
      game.particles.addRing(node.x, node.y, 75, '#ffd97d', 2.5, 0.38);
      game.ripples.add(node.x, node.y, 180, 16);
      if (this.aliveNodeCount === 0) {
        this.exposedTimer = 7.8;
        game.particles.addRing(this.x, this.y, 240, '#5ef2ff', 4, 0.65);
        game.particles.addText(this.x, this.y - 68, '星蚀核心暴露！立即合围！', '#ffd97d', 1.3);
        game.audio.playFanfare(false);
        game.hitStop = Math.max(game.hitStop, 0.08);
      }
      return true;
    }
  }

  // Boss 形态二：双子星渊（双星互联，同环双杀触发双倍湮灭！）
  class TwinBoss {
    constructor(x, y, wave) {
      this.kind = 'twin';
      this.name = '双子星渊';
      this.x = x;
      this.y = y;
      this.radius = 34;
      this.tier = Math.max(1, Math.floor(wave / 3));
      this.maxHp = 22 + (this.tier - 1) * 11;
      this.hp = this.maxHp;
      this.age = 0;
      this.orbitAngle = 0;
      this.sepDist = 140;
      this.hitFlash = 0;
      this.shootTimer = 1.5;
      this.dashTimer = 4.2;
      this.nodes = []; // 兼容通用字段
      this.beamState = 'idle';
      this.cores = [
        { x: x - 120, y, radius: 30, color: '#5ef2ff', hitFlash: 0 },
        { x: x + 120, y, radius: 30, color: '#ff6b98', hitFlash: 0 }
      ];
    }

    get isExposed() {
      return true;
    }

    getStatusText() {
      return '同环封杀双星触发 2 倍双星湮灭！';
    }

    update(dt, player, game) {
      this.age += dt;
      this.orbitAngle += dt * 0.95;
      if (this.hitFlash > 0) this.hitFlash = Math.max(0, this.hitFlash - dt * 5);

      // 质心缓慢逼近玩家保持中距拉扯
      const dx = player.x - this.x;
      const dy = player.y - this.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d > 210) {
        this.x += (dx / d) * 82 * dt;
        this.y += (dy / d) * 82 * dt;
      }

      const maxR = game.worldRadius - 210;
      const dc = Math.hypot(this.x, this.y);
      if (dc > maxR) {
        this.x = (this.x / dc) * maxR;
        this.y = (this.y / dc) * maxR;
      }

      // 双星呼吸张合，方便玩家找准时机一口气包圆两个核心！
      this.sepDist = 115 + Math.sin(this.age * 1.45) * 48;
      this.cores[0].x = this.x + Math.cos(this.orbitAngle) * this.sepDist;
      this.cores[0].y = this.y + Math.sin(this.orbitAngle) * this.sepDist;
      this.cores[1].x = this.x - Math.cos(this.orbitAngle) * this.sepDist;
      this.cores[1].y = this.y - Math.sin(this.orbitAngle) * this.sepDist;

      for (let i = 0; i < 2; i++) {
        if (this.cores[i].hitFlash > 0) this.cores[i].hitFlash = Math.max(0, this.cores[i].hitFlash - dt * 5);
      }

      this.shootTimer -= dt;
      if (this.shootTimer <= 0) {
        this.shootTimer = 1.45;
        for (let i = 0; i < 2; i++) {
          const c = this.cores[i];
          const base = Math.atan2(player.y - c.y, player.x - c.x);
          for (let k = -1; k <= 1; k++) {
            const a = base + k * 0.32;
            game.spawnBullet(c.x, c.y, Math.cos(a) * 160, Math.sin(a) * 160, c.color, 6);
          }
        }
      }
    }

    damageTwin(amount, coreIdx, isBoth, game) {
      const realDmg = isBoth ? amount * 2 : amount;
      this.hp = Math.max(0, this.hp - realDmg);
      this.hitFlash = 1;
      if (coreIdx === -1) {
        this.cores[0].hitFlash = 1;
        this.cores[1].hitFlash = 1;
      } else if (this.cores[coreIdx]) {
        this.cores[coreIdx].hitFlash = 1;
      }
      const fx = coreIdx >= 0 ? this.cores[coreIdx].x : this.x;
      const fy = coreIdx >= 0 ? this.cores[coreIdx].y : this.y;
      game.particles.burst(fx, fy, isBoth ? '#ffd97d' : '#5ef2ff', isBoth ? 24 : 12, 90, 290);
      game.particles.addText(
        fx,
        fy - 44,
        isBoth ? `✦ 双星湮灭 -${realDmg} ✦` : `-${realDmg}`,
        isBoth ? '#ffd97d' : '#a8efff',
        isBoth ? 1.35 : 1.0
      );
      return this.hp <= 0;
    }
  }

  CL.ENEMY_SPECS = ENEMY_SPECS;
  CL.Enemy = Enemy;
  CL.EclipseBoss = EclipseBoss;
  CL.TwinBoss = TwinBoss;
})();
