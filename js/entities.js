(() => {
  const CL = (window.ChronoLoom = window.ChronoLoom || {});
  const { rand, clamp } = CL.MathUtil;

  const ENEMY_SPECS = {
    mote: {
      radius: 13,
      hp: 1,
      speed: 108,
      score: 120,
      color: '#5ef2ff',
      glow: '#2a8cff'
    },
    seeker: {
      radius: 15,
      hp: 1,
      speed: 130,
      score: 240,
      color: '#ff6492',
      glow: '#ff2a6d'
    },
    weaver: {
      radius: 18,
      hp: 1,
      speed: 78,
      score: 300,
      color: '#c48aff',
      glow: '#8b4dff'
    },
    splitter: {
      radius: 17,
      hp: 1,
      speed: 92,
      score: 280,
      color: '#5effb8',
      glow: '#00c47d'
    },
    aegis: {
      radius: 22,
      hp: 2,
      speed: 64,
      score: 450,
      color: '#ffd97d',
      glow: '#ff9d2e'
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
      this.speed = spec.speed * (0.94 + Math.min(0.45, (waveScale - 1) * 0.065));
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
    }

    update(dt, player, game) {
      this.age += dt;
      this.spawnAlpha = Math.min(1, this.spawnAlpha + dt * 2.8);
      if (this.hitFlash > 0) this.hitFlash = Math.max(0, this.hitFlash - dt * 5);

      const dx = player.x - this.x;
      const dy = player.y - this.y;
      const d = Math.hypot(dx, dy) || 1;
      const nx = dx / d;
      const ny = dy / d;

      if (this.type === 'mote') {
        const perpX = -ny;
        const perpY = nx;
        const sway = Math.sin(this.age * 3.8 + this.spin) * 0.42;
        this.vx += ((nx + perpX * sway) * this.speed - this.vx) * Math.min(1, dt * 4.5);
        this.vy += ((ny + perpY * sway) * this.speed - this.vy) * Math.min(1, dt * 4.5);
        this.angle = Math.atan2(this.vy, this.vx);
      } else if (this.type === 'seeker') {
        this.stateTimer -= dt;
        if (this.state === 'chase') {
          this.vx += (nx * this.speed - this.vx) * Math.min(1, dt * 3.5);
          this.vy += (ny * this.speed - this.vy) * Math.min(1, dt * 3.5);
          this.angle = Math.atan2(dy, dx);
          if (this.stateTimer <= 0 && d < 390) {
            this.state = 'charge';
            this.stateTimer = 0.68;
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
            const dashSpd = this.speed * 3.45;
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
            this.stateTimer = rand(1.4, 2.4);
          }
        }
      } else if (this.type === 'weaver') {
        this.angle += dt * 1.4;
        const desiredDist = 250;
        const radial = d > desiredDist + 40 ? 1 : d < desiredDist - 40 ? -0.6 : 0;
        const orbit = this.spin >= 0 ? 1 : -1;
        const tx = (nx * radial - ny * orbit * 0.85) * this.speed;
        const ty = (ny * radial + nx * orbit * 0.85) * this.speed;
        this.vx += (tx - this.vx) * Math.min(1, dt * 3.2);
        this.vy += (ty - this.vy) * Math.min(1, dt * 3.2);

        this.stateTimer -= dt;
        if (this.stateTimer <= 0 && this.spawnAlpha >= 0.95) {
          this.stateTimer = rand(2.3, 3.2);
          const count = 4;
          const base = Math.atan2(dy, dx);
          for (let i = 0; i < count; i++) {
            const a = base + (i * Math.PI * 2) / count;
            game.spawnBullet(this.x, this.y, Math.cos(a) * 145, Math.sin(a) * 145, '#d59bff');
          }
        }
      } else if (this.type === 'splitter') {
        this.angle += dt * this.spin;
        this.vx += (nx * this.speed - this.vx) * Math.min(1, dt * 3.4);
        this.vy += (ny * this.speed - this.vy) * Math.min(1, dt * 3.4);
      } else if (this.type === 'aegis') {
        this.angle += dt * 0.85;
        this.vx += (nx * this.speed - this.vx) * Math.min(1, dt * 2.5);
        this.vy += (ny * this.speed - this.vy) * Math.min(1, dt * 2.5);
      }

      this.x += this.vx * dt;
      this.y += this.vy * dt;

      // 保持在星域边界内柔和回弹
      const pad = 26;
      if (this.x < pad) { this.x = pad; this.vx = Math.abs(this.vx) * 0.6; }
      if (this.x > game.width - pad) { this.x = game.width - pad; this.vx = -Math.abs(this.vx) * 0.6; }
      if (this.y < pad) { this.y = pad; this.vy = Math.abs(this.vy) * 0.6; }
      if (this.y > game.height - pad) { this.y = game.height - pad; this.vy = -Math.abs(this.vy) * 0.6; }
    }
  }

  // Boss：星蚀构体（Eclipse Architect）
  class EclipseBoss {
    constructor(x, y, wave) {
      this.x = x;
      this.y = y;
      this.targetX = x;
      this.targetY = y;
      this.radius = 42;
      this.tier = Math.max(1, Math.floor(wave / 3));
      this.maxHp = 18 + (this.tier - 1) * 10;
      this.hp = this.maxHp;
      this.angle = 0;
      this.age = 0;
      this.hitFlash = 0;
      this.exposedTimer = 0;
      this.shootTimer = 1.6;
      this.moveTimer = 3.2;
      this.beamTimer = 5.5;
      this.beamState = 'idle'; // idle | telegraph | fire
      this.beamAngle = 0;
      this.beamPhaseTimer = 0;
      this.orbitRadius = 92;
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
          radius: 15,
          hp: 1,
          alive: true,
          hitFlash: 0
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

    update(dt, player, game) {
      this.age += dt;
      this.angle += dt * (this.isExposed ? 1.8 : 0.72);
      if (this.hitFlash > 0) this.hitFlash = Math.max(0, this.hitFlash - dt * 5);

      // 优雅漂移至战场中区
      this.moveTimer -= dt;
      if (this.moveTimer <= 0) {
        this.moveTimer = rand(3.2, 4.6);
        this.targetX = rand(game.width * 0.25, game.width * 0.75);
        this.targetY = rand(game.height * 0.24, game.height * 0.74);
      }
      this.x += (this.targetX - this.x) * Math.min(1, dt * 1.15);
      this.y += (this.targetY - this.y) * Math.min(1, dt * 1.15);

      // 更新外环星核节点
      const orbitPulse = this.orbitRadius + Math.sin(this.age * 2.2) * 10;
      for (let i = 0; i < this.nodes.length; i++) {
        const n = this.nodes[i];
        if (!n.alive) continue;
        if (n.hitFlash > 0) n.hitFlash = Math.max(0, n.hitFlash - dt * 5);
        const a = this.angle + n.offsetAngle;
        n.x = this.x + Math.cos(a) * orbitPulse;
        n.y = this.y + Math.sin(a) * orbitPulse;
      }

      // 若星核暴露倒计时归零，重新凝聚外环星核
      if (this.isExposed) {
        this.exposedTimer -= dt;
        if (this.exposedTimer <= 0) {
          this.spawnNodes();
          game.particles.addRing(this.x, this.y, 160, '#ff6b98', 3, 0.55);
          game.particles.addText(this.x, this.y - 60, '外环星核重聚！', '#ff8aa8', 1.1);
        }
      }

      // 弹幕节律
      this.shootTimer -= dt;
      if (this.shootTimer <= 0) {
        this.shootTimer = this.isExposed ? 1.05 : 1.55;
        const petals = 6 + this.tier;
        for (let i = 0; i < petals; i++) {
          const a = this.angle * 1.4 + (i * Math.PI * 2) / petals;
          game.spawnBullet(this.x, this.y, Math.cos(a) * 155, Math.sin(a) * 155, '#ff779d', 6.5);
        }
      }

      // 十字星光激光扫射（带充分预警）
      if (this.beamState === 'idle') {
        this.beamTimer -= dt;
        if (this.beamTimer <= 0) {
          this.beamState = 'telegraph';
          this.beamPhaseTimer = 1.25;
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
      this.hp -= realDmg;
      this.hitFlash = 1;
      game.particles.burst(this.x, this.y, this.isExposed ? '#ffd97d' : '#ff6b98', 18, 90, 280);
      game.particles.addText(
        this.x + rand(-24, 24),
        this.y - 44,
        this.isExposed ? `-${realDmg} 破核！` : `-${realDmg}`,
        this.isExposed ? '#ffd97d' : '#ff9db8',
        this.isExposed ? 1.25 : 0.95
      );
      if (this.hp <= 0) {
        this.hp = 0;
        return true;
      }
      return false;
    }

    damageNode(node, game) {
      if (!node.alive) return false;
      node.alive = false;
      game.particles.burst(node.x, node.y, '#ffd97d', 24, 90, 320);
      game.particles.addRing(node.x, node.y, 75, '#ffd97d', 2.5, 0.38);
      game.warpGrid.impulse(node.x, node.y, 180, 180);
      if (this.aliveNodeCount === 0) {
        this.exposedTimer = 7.5;
        game.particles.addRing(this.x, this.y, 240, '#5ef2ff', 4, 0.65);
        game.particles.addText(this.x, this.y - 68, '星蚀核心暴露！立即合围！', '#ffd97d', 1.35);
        game.audio.playFanfare(false);
        game.hitStop = Math.max(game.hitStop, 0.09);
      }
      return true;
    }
  }

  CL.ENEMY_SPECS = ENEMY_SPECS;
  CL.Enemy = Enemy;
  CL.EclipseBoss = EclipseBoss;
})();
