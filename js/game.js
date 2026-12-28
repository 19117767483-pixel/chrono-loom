(() => {
  const CL = (window.ChronoLoom = window.ChronoLoom || {});
  const M = CL.MathUtil;

  const EPOCH_TITLES = [
    '星弦初织', '猎影交错', '日蚀初临', '裂晶回响', '光幕潮汐',
    '星蚀再现', '奇点协奏', '无尽织界', '天穹终章'
  ];

  class ChronoLoomGame {
    constructor() {
      this.canvas = document.getElementById('game-canvas');
      this.renderer = new CL.Renderer(this.canvas);
      this.audio = new CL.SoundEngine();
      this.particles = new CL.ParticleSystem();

      this.width = window.innerWidth;
      this.height = window.innerHeight;
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.warpGrid = new CL.WarpGrid(this.width, this.height, 56);

      this.themeKey = 'aurora';
      this.state = 'title'; // title | playing | relic | paused | gameover
      this.time = 0;
      this.lastFrame = performance.now();

      // 输入状态
      this.inputMode = 'mouse';
      this.mouse = { x: this.width * 0.5, y: this.height * 0.5 };
      this.keys = new Set();

      // 演示模式 AI
      this.demoAngle = 0;

      // 游戏数据
      this.bestScore = Number(localStorage.getItem('chrono_loom_best') || 0);
      this.resetRunState();
      this.cacheDOM();
      this.bindEvents();
      this.handleResize();
      this.applyTheme('aurora');
      this.updateBestDisplays();

      requestAnimationFrame((now) => this.loop(now));
    }

    cacheDOM() {
      this.dom = {
        hud: document.getElementById('hud'),
        bottomHud: document.getElementById('bottom-hud'),
        hpPips: document.getElementById('hp-pips'),
        waveDisplay: document.getElementById('wave-display'),
        waveBarFill: document.getElementById('wave-bar-fill'),
        relicTray: document.getElementById('relic-tray'),
        bossBar: document.getElementById('boss-bar'),
        bossName: document.getElementById('boss-name'),
        bossPhase: document.getElementById('boss-phase'),
        bossFill: document.getElementById('boss-fill'),
        scoreDisplay: document.getElementById('score-display'),
        comboBadge: document.getElementById('combo-badge'),
        comboMult: document.getElementById('combo-mult'),
        comboTag: document.getElementById('combo-tag'),
        comboTimerFill: document.getElementById('combo-timer-fill'),
        snapPill: document.getElementById('snap-pill'),
        snapRingFg: document.getElementById('snap-ring-fg'),
        snapStatus: document.getElementById('snap-status'),
        threadFill: document.getElementById('thread-fill'),
        mobileSnapBtn: document.getElementById('btn-mobile-snap'),
        mobileSnapLabel: document.getElementById('mobile-snap-label'),
        banner: document.getElementById('banner'),
        bannerSub: document.getElementById('banner-sub'),
        bannerTitle: document.getElementById('banner-title'),
        titleOverlay: document.getElementById('title-overlay'),
        relicOverlay: document.getElementById('relic-overlay'),
        relicChoices: document.getElementById('relic-choices'),
        pauseOverlay: document.getElementById('pause-overlay'),
        pauseStats: document.getElementById('pause-stats'),
        codexOverlay: document.getElementById('codex-overlay'),
        gameoverOverlay: document.getElementById('gameover-overlay'),
        gameoverRank: document.getElementById('gameover-rank'),
        finalScore: document.getElementById('final-score'),
        finalBest: document.getElementById('final-best'),
        finalWave: document.getElementById('final-wave'),
        finalMaxLoop: document.getElementById('final-max-loop'),
        finalLoops: document.getElementById('final-loops'),
        finalKills: document.getElementById('final-kills'),
        bestScoreTitle: document.getElementById('best-score-title'),
        btnMute: document.getElementById('btn-mute')
      };
    }

    resetRunState() {
      this.player = {
        x: this.width * 0.5,
        y: this.height * 0.5,
        vx: 0,
        vy: 0,
        angle: 0,
        radius: 10,
        hp: 4,
        maxHp: 4,
        invuln: 1.0
      };
      this.trail = [];
      this.enemies = [];
      this.bullets = [];
      this.sparks = [];
      this.pickups = [];
      this.pendingEchoes = [];
      this.boss = null;
      this.particles.clear();

      this.score = 0;
      this.wave = 1;
      this.waveQuota = 10;
      this.waveProgress = 0;
      this.spawnTimer = 0.6;
      this.combo = 0;
      this.comboTimer = 0;
      this.comboMaxTime = 4.2;
      this.snapCooldown = 0;
      this.snapMaxCooldown = 2.6;

      this.hitStop = 0;
      this.shake = 0;
      this.damageFlash = 0;
      this.dilateTimer = 0;
      this.bannerTimer = 0;

      this.relics = {};
      this.stats = {
        kills: 0,
        loops: 0,
        maxLoopCapture: 0
      };
    }

    relicLevel(id) {
      return this.relics[id] || 0;
    }

    get threadMaxAge() {
      return 3.5 * (1 + this.relicLevel('silk') * 0.32);
    }

    get threadMaxPoints() {
      return Math.round(135 * (1 + this.relicLevel('silk') * 0.32));
    }

    get playerBaseSpeed() {
      return 435 * (1 + this.relicLevel('silk') * 0.08);
    }

    applyTheme(key) {
      if (!CL.THEMES[key]) return;
      this.themeKey = key;
      const t = CL.THEMES[key];
      const root = document.documentElement.style;
      root.setProperty('--accent-1', t.accent1);
      root.setProperty('--accent-2', t.accent2);
      root.setProperty('--accent-3', t.accent3);

      document.querySelectorAll('.theme-chip').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.theme === key);
      });
    }

    bindEvents() {
      window.addEventListener('resize', () => this.handleResize());

      this.canvas.addEventListener('mousemove', (e) => {
        this.inputMode = 'mouse';
        this.mouse.x = e.clientX;
        this.mouse.y = e.clientY;
      });

      this.canvas.addEventListener('mousedown', (e) => {
        if (e.button === 0 && this.state === 'playing') {
          this.audio.init();
          this.triggerEchoSnap();
        }
      });

      // 触摸支持（单指拖动操控 + 上方偏移防遮挡 + 独立按钮/双指折跃）
      this.activeTouchId = null;
      const enableTouchUI = () => {
        if (!document.body.classList.contains('is-touch')) {
          document.body.classList.add('is-touch');
        }
      };

      this.canvas.addEventListener('touchstart', (e) => {
        enableTouchUI();
        if (this.state !== 'playing') return;
        e.preventDefault();
        this.audio.init();
        if (this.activeTouchId === null && e.changedTouches.length > 0) {
          const t = e.changedTouches[0];
          this.activeTouchId = t.identifier;
          this.inputMode = 'mouse';
          this.mouse.x = t.clientX;
          this.mouse.y = Math.max(24, t.clientY - 34);
        } else if (e.touches.length >= 2) {
          this.triggerEchoSnap();
        }
      }, { passive: false });

      this.canvas.addEventListener('touchmove', (e) => {
        if (this.state !== 'playing') return;
        e.preventDefault();
        for (let i = 0; i < e.touches.length; i++) {
          const t = e.touches[i];
          if (t.identifier === this.activeTouchId || this.activeTouchId === null) {
            this.activeTouchId = t.identifier;
            this.inputMode = 'mouse';
            this.mouse.x = t.clientX;
            this.mouse.y = Math.max(24, t.clientY - 34);
            break;
          }
        }
      }, { passive: false });

      const clearTouch = (e) => {
        for (let i = 0; i < e.changedTouches.length; i++) {
          if (e.changedTouches[i].identifier === this.activeTouchId) {
            this.activeTouchId = null;
            break;
          }
        }
      };
      this.canvas.addEventListener('touchend', clearTouch, { passive: true });
      this.canvas.addEventListener('touchcancel', clearTouch, { passive: true });

      if (this.dom.mobileSnapBtn) {
        this.dom.mobileSnapBtn.addEventListener('touchstart', (e) => {
          e.preventDefault();
          e.stopPropagation();
          enableTouchUI();
          if (this.state === 'playing') {
            this.audio.init();
            this.triggerEchoSnap();
          }
        }, { passive: false });
        this.dom.mobileSnapBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          if (this.state === 'playing') {
            this.audio.init();
            this.triggerEchoSnap();
          }
        });
      }

      window.addEventListener('keydown', (e) => {
        const code = e.code;
        if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)) {
          this.keys.add(code);
          this.inputMode = 'keyboard';
        }
        if ((code === 'Space' || code === 'ShiftLeft' || code === 'ShiftRight') && this.state === 'playing') {
          e.preventDefault();
          this.audio.init();
          this.triggerEchoSnap();
        }
        if (code === 'Escape') {
          if (this.state === 'playing') this.pauseGame();
          else if (this.state === 'paused') this.resumeGame();
        }
        if (code === 'KeyM') {
          this.toggleMute();
        }
      });

      window.addEventListener('keyup', (e) => {
        this.keys.delete(e.code);
      });

      // UI 按钮事件
      document.querySelectorAll('.theme-chip').forEach((btn) => {
        btn.addEventListener('click', () => this.applyTheme(btn.dataset.theme));
      });

      document.getElementById('btn-start').addEventListener('click', () => this.startGame());
      document.getElementById('btn-retry').addEventListener('click', () => this.startGame());
      document.getElementById('btn-restart-pause').addEventListener('click', () => this.startGame());
      document.getElementById('btn-resume').addEventListener('click', () => this.resumeGame());
      document.getElementById('btn-pause').addEventListener('click', () => {
        if (this.state === 'playing') this.pauseGame();
        else if (this.state === 'paused') this.resumeGame();
      });
      document.getElementById('btn-mute').addEventListener('click', () => this.toggleMute());

      document.getElementById('btn-codex').addEventListener('click', () => {
        this.dom.titleOverlay.classList.add('hidden');
        this.dom.codexOverlay.classList.remove('hidden');
      });
      document.getElementById('btn-close-codex').addEventListener('click', () => {
        this.dom.codexOverlay.classList.add('hidden');
        if (this.state === 'title') {
          this.dom.titleOverlay.classList.remove('hidden');
        }
      });

      const backToTitle = () => {
        this.state = 'title';
        this.resetRunState();
        this.hideAllOverlays();
        this.dom.hud.classList.add('hidden');
        this.dom.bottomHud.classList.add('hidden');
        if (this.dom.mobileSnapBtn) this.dom.mobileSnapBtn.classList.add('hidden');
        this.dom.titleOverlay.classList.remove('hidden');
      };
      document.getElementById('btn-menu-pause').addEventListener('click', backToTitle);
      document.getElementById('btn-back-menu').addEventListener('click', backToTitle);
    }

    handleResize() {
      this.width = window.innerWidth;
      this.height = window.innerHeight;
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.canvas.width = Math.floor(this.width * this.dpr);
      this.canvas.height = Math.floor(this.height * this.dpr);
      this.renderer.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      this.warpGrid.resize(this.width, this.height);
    }

    hideAllOverlays() {
      this.dom.titleOverlay.classList.add('hidden');
      this.dom.relicOverlay.classList.add('hidden');
      this.dom.pauseOverlay.classList.add('hidden');
      this.dom.codexOverlay.classList.add('hidden');
      this.dom.gameoverOverlay.classList.add('hidden');
    }

    toggleMute() {
      this.audio.init();
      const muted = this.audio.toggleMute();
      this.dom.btnMute.classList.toggle('muted', muted);
      this.dom.btnMute.textContent = muted ? '×' : '♪';
    }

    startGame() {
      this.audio.init();
      this.resetRunState();
      this.state = 'playing';
      this.hideAllOverlays();
      this.dom.hud.classList.remove('hidden');
      this.dom.bottomHud.classList.remove('hidden');
      if (this.dom.mobileSnapBtn) this.dom.mobileSnapBtn.classList.remove('hidden');
      this.mouse.x = this.player.x;
      this.mouse.y = this.player.y;
      this.startWave(1);
      this.syncHUD();
    }

    pauseGame() {
      this.state = 'paused';
      this.dom.pauseStats.innerHTML =
        `当前星纪：<strong>${M.toRoman(this.wave)}</strong> &nbsp;|&nbsp; 分数：<strong>${this.score.toLocaleString()}</strong><br>` +
        `已完成闭环：<strong>${this.stats.loops}</strong> &nbsp;|&nbsp; 湮灭构体：<strong>${this.stats.kills}</strong>`;
      this.dom.pauseOverlay.classList.remove('hidden');
    }

    resumeGame() {
      this.dom.pauseOverlay.classList.add('hidden');
      this.state = 'playing';
      this.lastFrame = performance.now();
    }

    showBanner(sub, title, duration = 2.1) {
      this.dom.bannerSub.textContent = sub;
      this.dom.bannerTitle.textContent = title;
      this.dom.banner.classList.remove('hidden');
      this.bannerTimer = duration;
    }

    startWave(waveNum) {
      this.wave = waveNum;
      this.waveProgress = 0;
      const isBossWave = waveNum % 3 === 0;
      this.waveQuota = isBossWave ? 1 : Math.round(9 + waveNum * 4.5);
      this.spawnTimer = 0.55;

      const label = EPOCH_TITLES[(waveNum - 1) % EPOCH_TITLES.length];
      this.showBanner(`EPOCH ${M.toRoman(waveNum)}`, isBossWave ? '星蚀构体降临' : label, 2.3);
      this.audio.playFanfare(isBossWave);

      if (isBossWave) {
        this.boss = new CL.EclipseBoss(this.width * 0.5, this.height * 0.28, waveNum);
        this.warpGrid.impulse(this.boss.x, this.boss.y, 340, 260);
        this.particles.addRing(this.boss.x, this.boss.y, 300, '#ff5b7f', 4, 0.7);
        this.dom.bossBar.classList.remove('hidden');
      } else {
        this.boss = null;
        this.dom.bossBar.classList.add('hidden');
        // 开波预刷一小群微光碎屑，开局 1 秒即刻进入爽快节奏
        this.spawnPack('mote', 4);
      }
      this.syncHUD();
    }

    openRelicChoice() {
      const choices = CL.pickRelicChoices(this.relics, 3);
      if (choices.length === 0) {
        this.startWave(this.wave + 1);
        return;
      }

      this.state = 'relic';
      this.dom.relicChoices.innerHTML = '';
      choices.forEach((relic) => {
        const nextLvl = (this.relics[relic.id] || 0) + 1;
        const card = document.createElement('button');
        card.className = 'relic-card';
        card.innerHTML = `
          <div class="relic-icon">${relic.icon}</div>
          <div class="relic-name">${relic.name}</div>
          <div class="relic-en">${relic.en}</div>
          <div class="relic-desc">${relic.desc(nextLvl)}</div>
          <div class="relic-level">LV.${nextLvl} / ${relic.maxLevel}</div>
        `;
        card.addEventListener('click', () => {
          this.relics[relic.id] = nextLvl;
          if (relic.id === 'aegisWeave') {
            this.player.maxHp += 1;
            this.player.hp = Math.min(this.player.maxHp, this.player.hp + 1);
          }
          this.audio.playPickup();
          this.dom.relicOverlay.classList.add('hidden');
          this.state = 'playing';
          this.lastFrame = performance.now();
          this.startWave(this.wave + 1);
          this.syncHUD();
        });
        this.dom.relicChoices.appendChild(card);
      });
      this.dom.relicOverlay.classList.remove('hidden');
    }

    addShake(amount) {
      this.shake = Math.min(20, Math.max(this.shake, amount));
    }

    spawnBullet(x, y, vx, vy, color = '#d59bff', radius = 5.5) {
      this.bullets.push({ x, y, vx, vy, color, radius, life: 7.0, grazed: false });
    }

    spawnSpark(x, y) {
      const ang = Math.random() * Math.PI * 2;
      this.sparks.push({
        x,
        y,
        vx: Math.cos(ang) * 240,
        vy: Math.sin(ang) * 240,
        life: 3.2
      });
    }

    spawnPickup(x, y) {
      this.pickups.push({ x, y, life: 12.0 });
    }

    spawnEdgePosition() {
      const margin = 36;
      const side = Math.floor(Math.random() * 4);
      if (side === 0) return { x: M.rand(margin, this.width - margin), y: margin };
      if (side === 1) return { x: this.width - margin, y: M.rand(margin, this.height - margin) };
      if (side === 2) return { x: M.rand(margin, this.width - margin), y: this.height - margin };
      return { x: margin, y: M.rand(margin, this.height - margin) };
    }

    spawnPack(type, count) {
      const anchor = this.spawnEdgePosition();
      for (let i = 0; i < count; i++) {
        const ox = M.clamp(anchor.x + M.rand(-45, 45), 32, this.width - 32);
        const oy = M.clamp(anchor.y + M.rand(-45, 45), 32, this.height - 32);
        this.enemies.push(new CL.Enemy(type, ox, oy, this.wave));
      }
    }

    spawnWaveEnemies(dt) {
      this.spawnTimer -= dt;
      if (this.spawnTimer > 0) return;

      if (this.boss) {
        // Boss 战期间定时补充少量微光碎屑作为玩家刷连击和刷新折跃的弹药
        if (this.enemies.length < 5) {
          this.spawnPack('mote', 3);
        }
        this.spawnTimer = 4.6;
        return;
      }

      const maxActive = Math.min(24, 9 + this.wave * 2);
      if (this.enemies.length >= maxActive) {
        this.spawnTimer = 0.7;
        return;
      }

      const roll = Math.random();
      if (this.wave === 1) {
        if (roll < 0.75) this.spawnPack('mote', M.randInt(3, 5));
        else this.spawnPack('seeker', 1);
      } else if (this.wave === 2) {
        if (roll < 0.42) this.spawnPack('mote', M.randInt(3, 5));
        else if (roll < 0.68) this.spawnPack('seeker', M.randInt(1, 2));
        else if (roll < 0.85) this.spawnPack('weaver', 1);
        else this.spawnPack('splitter', 1);
      } else {
        if (roll < 0.34) this.spawnPack('mote', M.randInt(4, 6));
        else if (roll < 0.56) this.spawnPack('seeker', M.randInt(1, 2));
        else if (roll < 0.74) this.spawnPack('weaver', 1);
        else if (roll < 0.90) this.spawnPack('splitter', M.randInt(1, 2));
        else this.spawnPack('aegis', 1);
      }

      this.spawnTimer = Math.max(0.95, 2.35 - this.wave * 0.14);
    }

    // ---------------------------------------------------------
    // 核心玩法一：时间弦采样与自交闭环坍缩
    // ---------------------------------------------------------
    recordTrailPoint() {
      const p = this.player;
      const now = this.time;

      if (this.trail.length === 0) {
        this.trail.push({ x: p.x, y: p.y, t: now });
        return;
      }

      const prev = this.trail[this.trail.length - 1];
      const dist = M.dist(prev.x, prev.y, p.x, p.y);
      if (dist < 11) return;

      const curr = { x: p.x, y: p.y, t: now };

      // 检测新段 (prev -> curr) 是否与较早的弦段自交
      if (this.trail.length >= 7) {
        const checkLimit = this.trail.length - 6;
        for (let i = checkLimit; i >= 0; i--) {
          const inter = M.segmentIntersect(prev, curr, this.trail[i], this.trail[i + 1]);
          if (inter) {
            const poly = [
              { x: inter.x, y: inter.y },
              ...this.trail.slice(i + 1),
              { x: inter.x, y: inter.y }
            ];
            poly.pop(); // 移除重复首尾点
            const metrics = M.polygonMetrics(poly);
            if (metrics.area >= 1200 && poly.length >= 5) {
              this.triggerLoopCollapse(poly, metrics, false);
              // 闭环后消耗旧弦，保留当前光梭位置重新织弦
              this.trail = [{ x: p.x, y: p.y, t: now }];
              return;
            }
          }
        }
      }

      this.trail.push(curr);
    }

    pruneTrail() {
      const cutoff = this.time - this.threadMaxAge;
      while (this.trail.length > 0 && (this.trail[0].t < cutoff || this.trail.length > this.threadMaxPoints)) {
        this.trail.shift();
      }
    }

    triggerLoopCollapse(poly, metrics, isSnapLoop = false) {
      const theme = CL.THEMES[this.themeKey] || CL.THEMES.aurora;
      const { cx, cy, circularity, radius } = metrics;
      const singLvl = this.relicLevel('singularity');

      // 1. 引力奇点星纹：把环外附近敌人吸入环内
      if (singLvl > 0) {
        const pullR = radius + 110 + singLvl * 45;
        for (let i = 0; i < this.enemies.length; i++) {
          const e = this.enemies[i];
          const d = M.dist(e.x, e.y, cx, cy);
          if (d < pullR && !M.pointInOrNearPolygon(e.x, e.y, poly, 16)) {
            e.x = M.lerp(e.x, cx, 0.58);
            e.y = M.lerp(e.y, cy, 0.58);
          }
        }
      }

      // 2. 收集环内敌人、弹幕、Boss 节点与星髓
      const hitEnemies = [];
      for (let i = 0; i < this.enemies.length; i++) {
        const e = this.enemies[i];
        if (M.pointInOrNearPolygon(e.x, e.y, poly, e.radius + 10)) {
          hitEnemies.push(e);
        }
      }

      let eatenBullets = 0;
      for (let i = this.bullets.length - 1; i >= 0; i--) {
        const b = this.bullets[i];
        if (M.pointInOrNearPolygon(b.x, b.y, poly, b.radius + 10)) {
          eatenBullets++;
          this.particles.burst(b.x, b.y, '#5ef2ff', 5, 50, 160, 1.5, 3);
          this.bullets.splice(i, 1);
        }
      }

      // 环内自动吸取星髓
      for (let i = this.pickups.length - 1; i >= 0; i--) {
        const pk = this.pickups[i];
        if (M.pointInOrNearPolygon(pk.x, pk.y, poly, 20)) {
          this.collectPickup(pk);
          this.pickups.splice(i, 1);
        }
      }

      // Boss 节点与核心检测
      let bossHits = 0;
      if (this.boss) {
        for (let i = 0; i < this.boss.nodes.length; i++) {
          const n = this.boss.nodes[i];
          if (n.alive && M.pointInOrNearPolygon(n.x, n.y, poly, n.radius + 14)) {
            this.boss.damageNode(n, this);
            bossHits++;
          }
        }
        if (M.pointInOrNearPolygon(this.boss.x, this.boss.y, poly, this.boss.radius * 0.7)) {
          const dmg = this.boss.isExposed ? 6 + Math.min(4, hitEnemies.length) : 2;
          const dead = this.boss.damageCore(dmg, this);
          bossHits++;
          if (dead) this.onBossDefeated();
        }
      }

      const totalCaptured = hitEnemies.length + bossHits;
      const activeImpact = totalCaptured > 0 || eatenBullets > 0;

      // 视觉坍缩残影与网格波纹
      this.particles.addCollapse(
        poly,
        cx,
        cy,
        activeImpact ? theme.accent1 : 'rgba(180,210,255,0.22)',
        activeImpact ? theme.accent3 : 'rgba(180,210,255,0.45)',
        activeImpact ? 0.44 : 0.26
      );
      this.particles.implodeBurst(poly, cx, cy, activeImpact ? theme.accent3 : theme.accent1, activeImpact ? 30 : 12);
      this.warpGrid.impulse(cx, cy, Math.max(180, radius * 2.1), activeImpact ? -310 : -110);

      if (!activeImpact) {
        // 空闭环仅播放轻柔泛音
        this.audio.playGraze();
        return;
      }

      // 命中结算！
      this.stats.loops++;
      this.stats.maxLoopCapture = Math.max(this.stats.maxLoopCapture, totalCaptured);

      const perfectRing = circularity >= 0.72 && totalCaptured >= 2;
      this.combo = Math.min(25, this.combo + Math.max(1, totalCaptured));
      this.comboTimer = this.comboMaxTime;

      // 击杀目标：单环多杀可一击击穿 Aegis 护盾，且 Splitter 闭环击杀不分裂
      const loopPower = totalCaptured >= 3 || perfectRing ? 2 : 1;
      for (let i = 0; i < hitEnemies.length; i++) {
        this.damageEnemy(hitEnemies[i], loopPower, 'loop');
      }

      // 吞噬弹幕的额外奖励与净化冲击波
      if (eatenBullets > 0) {
        const bonus = eatenBullets * 85 * this.scoreMultiplier;
        this.addScore(bonus);
        this.particles.addText(cx, cy + 26, `吞噬弹幕 ×${eatenBullets}`, '#5ef2ff', 0.95);
      }

      // 连环多杀加成
      if (totalCaptured >= 2 || isSnapLoop || perfectRing) {
        const bonus = Math.round(totalCaptured * totalCaptured * 90 * (perfectRing ? 1.5 : 1) * this.scoreMultiplier);
        this.addScore(bonus);
        let headline = isSnapLoop ? `折跃合围 ×${totalCaptured}` : `星环坍缩 ×${totalCaptured}`;
        if (perfectRing) headline = `✦ 完美星环 ×${totalCaptured} ✦`;
        this.particles.addText(cx, cy - 16, headline, '#ffd97d', Math.min(1.55, 1.05 + totalCaptured * 0.08));
      }

      // 顿帧、震屏、冲击波、音乐和弦
      this.hitStop = Math.max(this.hitStop, Math.min(0.11, 0.035 + totalCaptured * 0.015));
      this.addShake(Math.min(14, 4 + totalCaptured * 2.2));
      this.particles.addRing(cx, cy, Math.max(110, radius * 1.45), theme.accent1, 3.5, 0.48);
      if (totalCaptured >= 3) {
        this.particles.addRing(cx, cy, Math.max(150, radius * 1.9), theme.accent3, 2.2, 0.62);
      }
      this.audio.playLoopCollapse(totalCaptured, this.combo, perfectRing);

      // 余音双弦星纹：0.55s 后原地二次共振
      const harmonicLvl = this.relicLevel('harmonic');
      if (harmonicLvl > 0) {
        this.pendingEchoes.push({
          cx,
          cy,
          radius: Math.max(90, radius * (0.75 + harmonicLvl * 0.25)),
          delay: 0.55,
          timer: 0.55
        });
      }

      // 若在本次闭环中捕获敌怪，略微缩减折跃冷却
      this.snapCooldown = Math.max(0, this.snapCooldown - 0.65);
    }

    // ---------------------------------------------------------
    // 核心玩法二：时弦折跃（Echo Snap）——闪回斩裂 + 强行合围
    // ---------------------------------------------------------
    triggerEchoSnap() {
      if (this.snapCooldown > 0 || this.trail.length < 5) return;

      const theme = CL.THEMES[this.themeKey] || CL.THEMES.aurora;
      const startX = this.player.x;
      const startY = this.player.y;
      const tail = this.trail[0];
      const endX = tail.x;
      const endY = tail.y;

      const prismLvl = this.relicLevel('prismBlade');
      const slashWidth = prismLvl > 0 ? 44 : 24;

      // 弦刃视觉与空间网格撕裂
      this.particles.addSlash(startX, startY, endX, endY, theme.accent1, prismLvl > 0 ? 20 : 12, 0.36);
      this.warpGrid.lineImpulse(startX, startY, endX, endY, 130, 220);

      let kills = 0;

      // 1. 斩裂弦刃沿途所有敌人与弹幕
      for (let i = this.enemies.length - 1; i >= 0; i--) {
        const e = this.enemies[i];
        const d = M.pointToSegmentDist(e.x, e.y, startX, startY, endX, endY);
        if (d <= slashWidth + e.radius) {
          if (this.damageEnemy(e, 1, 'snap')) kills++;
        }
      }

      for (let i = this.bullets.length - 1; i >= 0; i--) {
        const b = this.bullets[i];
        const d = M.pointToSegmentDist(b.x, b.y, startX, startY, endX, endY);
        if (d <= slashWidth + b.radius + 6) {
          this.particles.burst(b.x, b.y, theme.accent1, 4, 40, 140, 1.5, 3);
          this.bullets.splice(i, 1);
        }
      }

      if (this.boss) {
        for (let i = 0; i < this.boss.nodes.length; i++) {
          const n = this.boss.nodes[i];
          if (n.alive && M.pointToSegmentDist(n.x, n.y, startX, startY, endX, endY) <= slashWidth + n.radius) {
            this.boss.damageNode(n, this);
            kills++;
          }
        }
        if (M.pointToSegmentDist(this.boss.x, this.boss.y, startX, startY, endX, endY) <= slashWidth + this.boss.radius) {
          const dead = this.boss.damageCore(this.boss.isExposed ? 4 : 1, this);
          kills++;
          if (dead) this.onBossDefeated();
        }
      }

      // 折光斩波星纹：垂直两侧释放追踪星火
      if (prismLvl > 0) {
        const count = 2 + prismLvl * 2;
        for (let i = 0; i < count; i++) {
          const t = (i + 1) / (count + 1);
          this.spawnSpark(M.lerp(startX, endX, t), M.lerp(startY, endY, t));
        }
      }

      // 2. 强行收口检测：若已有轨迹与这条折跃弦构成足够大的闭合多边形，立刻触发「折跃合围」闭环坍缩！
      const snapPoly = this.trail.map((pt) => ({ x: pt.x, y: pt.y }));
      const snapMetrics = M.polygonMetrics(snapPoly);
      const prevKills = this.stats.kills;
      if (snapPoly.length >= 6 && snapMetrics.area >= 2200) {
        this.triggerLoopCollapse(snapPoly, snapMetrics, true);
      }
      const loopKills = this.stats.kills - prevKills;

      // 3. 光梭瞬移至弦尾并进入相移无敌帧
      this.particles.burst(startX, startY, theme.accent2, 14, 70, 220);
      this.player.x = endX;
      this.player.y = endY;
      this.player.invuln = Math.max(this.player.invuln, 0.38 + this.relicLevel('aegisWeave') * 0.14);
      this.particles.burst(endX, endY, theme.accent3, 18, 90, 260);
      this.particles.addRing(endX, endY, 70, theme.accent3, 2.5, 0.34);

      this.trail = [{ x: endX, y: endY, t: this.time }];

      const totalHit = kills + loopKills;
      this.audio.playEchoSnap(totalHit);
      this.addShake(totalHit > 0 ? 7.5 : 3.5);

      if (totalHit > 0) {
        // 击杀瞬间重置折跃冷却，鼓励行云流水连招！
        this.snapCooldown = 0;
        this.particles.addText(endX, endY - 26, '折跃刷新 ⚡', '#5ef2ff', 0.95);
      } else {
        this.snapCooldown = this.snapMaxCooldown;
      }
    }

    get scoreMultiplier() {
      return 1 + Math.min(4, this.combo * 0.15);
    }

    addScore(points) {
      this.score += Math.round(points);
      if (this.score > this.bestScore) {
        this.bestScore = this.score;
        localStorage.setItem('chrono_loom_best', String(this.bestScore));
      }
    }

    damageEnemy(enemy, dmg, source) {
      const idx = this.enemies.indexOf(enemy);
      if (idx === -1) return false;

      enemy.hp -= dmg;
      enemy.hitFlash = 1;
      if (enemy.hp > 0) {
        this.particles.burst(enemy.x, enemy.y, '#ffffff', 10, 60, 190);
        this.particles.addText(enemy.x, enemy.y - 20, '破盾！', '#ffd97d', 0.9);
        this.audio.playHit(1.25);
        return false;
      }

      // 击杀处理
      this.enemies.splice(idx, 1);
      this.stats.kills++;
      if (!this.boss) this.waveProgress++;

      const pts = enemy.score * this.scoreMultiplier * (source === 'loop' ? 1.25 : 1);
      this.addScore(pts);
      this.particles.burst(enemy.x, enemy.y, enemy.color, 18, 80, 290);
      this.warpGrid.impulse(enemy.x, enemy.y, 125, 115);

      // 裂变晶体机制：只有非闭环（例如折跃弦刃）击杀时才会分裂！
      if (enemy.type === 'splitter' && source !== 'loop') {
        for (let k = 0; k < 3; k++) {
          const a = (k * Math.PI * 2) / 3 + Math.random() * 0.4;
          const child = new CL.Enemy('mote', enemy.x + Math.cos(a) * 18, enemy.y + Math.sin(a) * 18, this.wave);
          child.vx = Math.cos(a) * 200;
          child.vy = Math.sin(a) * 200;
          this.enemies.push(child);
        }
        this.particles.addText(enemy.x, enemy.y - 14, '裂变！需用闭环湮灭', '#5effb8', 0.85);
      }

      // 锚点壁垒被摧毁掉落星髓
      if (enemy.type === 'aegis') {
        this.spawnPickup(enemy.x, enemy.y);
      }

      // 超新星链星纹：环杀爆出追踪星火
      const novaLvl = this.relicLevel('chainNova');
      if (novaLvl > 0 && source === 'loop') {
        for (let k = 0; k < 1 + novaLvl; k++) {
          this.spawnSpark(enemy.x, enemy.y);
        }
      }

      // 检测波次完成
      if (!this.boss && this.waveProgress >= this.waveQuota) {
        this.completeWave();
      }
      return true;
    }

    onBossDefeated() {
      if (!this.boss) return;
      const bx = this.boss.x;
      const by = this.boss.y;
      this.addScore(3500 * this.boss.tier * this.scoreMultiplier);
      this.particles.burst(bx, by, '#ffd97d', 70, 120, 480, 3, 7);
      this.particles.burst(bx, by, '#ff5b7f', 45, 90, 380, 2.5, 6);
      this.particles.addRing(bx, by, 420, '#ffd97d', 6, 0.9);
      this.particles.addRing(bx, by, 300, '#5ef2ff', 4, 0.72);
      this.warpGrid.impulse(bx, by, 520, 460);
      this.addShake(18);
      this.hitStop = 0.16;
      this.audio.playFanfare(false);

      // 清空场上弹幕并恢复 1 点护盾
      this.bullets.length = 0;
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + 1);
      this.boss = null;
      this.dom.bossBar.classList.add('hidden');
      this.completeWave();
    }

    completeWave() {
      // 清空残余敌方弹幕，柔和过渡到星纹选择
      this.bullets.length = 0;
      this.enemies.forEach((e) => this.particles.burst(e.x, e.y, e.color, 10, 60, 180));
      this.enemies.length = 0;
      this.trail = [{ x: this.player.x, y: this.player.y, t: this.time }];
      this.openRelicChoice();
    }

    collectPickup(pk) {
      this.audio.playPickup();
      this.particles.burst(pk.x, pk.y, '#ffd97d', 24, 80, 240);
      this.particles.addRing(pk.x, pk.y, 130, '#ffd97d', 3, 0.5);
      if (this.player.hp < this.player.maxHp) {
        this.player.hp++;
        this.particles.addText(pk.x, pk.y - 16, '星环护盾 +1', '#ffd97d', 1.15);
      } else {
        this.addScore(600 * this.scoreMultiplier);
        this.particles.addText(pk.x, pk.y - 16, '星髓过载 +600', '#ffd97d', 1.15);
      }
      this.syncHUD();
    }

    damagePlayer() {
      if (this.player.invuln > 0) return;
      this.player.hp--;
      this.player.invuln = 1.45;
      this.combo = Math.floor(this.combo * 0.4);
      this.damageFlash = 1.0;
      this.addShake(13);
      this.hitStop = 0.08;
      this.audio.playDamage();
      this.warpGrid.impulse(this.player.x, this.player.y, 260, 280);
      this.particles.burst(this.player.x, this.player.y, '#ff5b7f', 32, 90, 320);
      this.particles.addRing(this.player.x, this.player.y, 160, '#ff5b7f', 4, 0.45);

      // 震退近身敌怪与弹幕，避免连续秒杀
      for (let i = this.bullets.length - 1; i >= 0; i--) {
        if (M.dist(this.bullets[i].x, this.bullets[i].y, this.player.x, this.player.y) < 160) {
          this.bullets.splice(i, 1);
        }
      }
      for (let i = 0; i < this.enemies.length; i++) {
        const e = this.enemies[i];
        const d = M.dist(e.x, e.y, this.player.x, this.player.y) || 1;
        if (d < 170) {
          e.vx = ((e.x - this.player.x) / d) * 320;
          e.vy = ((e.y - this.player.y) / d) * 320;
        }
      }

      this.syncHUD();
      if (this.player.hp <= 0) {
        this.triggerGameOver();
      }
    }

    triggerGameOver() {
      this.state = 'gameover';
      this.dom.hud.classList.add('hidden');
      this.dom.bottomHud.classList.add('hidden');
      if (this.dom.mobileSnapBtn) this.dom.mobileSnapBtn.classList.add('hidden');

      let rank = '星尘初醒';
      if (this.score >= 40000) rank = '永恒织界者';
      else if (this.score >= 22000) rank = '星穹司律';
      else if (this.score >= 10000) rank = '时弦大师';
      else if (this.score >= 3500) rank = '极光织手';

      this.dom.gameoverRank.textContent = rank;
      this.dom.finalScore.textContent = this.score.toLocaleString();
      this.dom.finalBest.textContent = this.bestScore.toLocaleString();
      this.dom.finalWave.textContent = M.toRoman(this.wave);
      this.dom.finalMaxLoop.textContent = String(this.stats.maxLoopCapture);
      this.dom.finalLoops.textContent = String(this.stats.loops);
      this.dom.finalKills.textContent = String(this.stats.kills);
      this.updateBestDisplays();
      this.dom.gameoverOverlay.classList.remove('hidden');
    }

    updateBestDisplays() {
      if (this.dom.bestScoreTitle) {
        this.dom.bestScoreTitle.textContent = this.bestScore.toLocaleString();
      }
    }

    // ---------------------------------------------------------
    // 更新与主循环
    // ---------------------------------------------------------
    updateDemo(dt) {
      // 主菜单背景自动优雅画利萨如曲线，周期性自然闭环并绽放星云！
      this.demoAngle += dt * 1.15;
      const cx = this.width * 0.5;
      const cy = this.height * 0.5;
      const rx = Math.min(this.width * 0.42, 460);
      const ry = Math.min(this.height * 0.38, 340);
      const tx = cx + Math.sin(this.demoAngle * 1.25) * rx;
      const ty = cy + Math.sin(this.demoAngle * 1.9 + 0.6) * ry;
      this.player.angle = Math.atan2(ty - this.player.y, tx - this.player.x);
      this.player.x = M.lerp(this.player.x, tx, Math.min(1, dt * 8));
      this.player.y = M.lerp(this.player.y, ty, Math.min(1, dt * 8));

      const prev = this.trail[this.trail.length - 1];
      if (!prev || M.dist(prev.x, prev.y, this.player.x, this.player.y) >= 12) {
        this.trail.push({ x: this.player.x, y: this.player.y, t: this.time });
      }
      while (this.trail.length > 96) this.trail.shift();

      // 周期性释放璀璨的星象波纹与星尘
      if (Math.random() < dt * 0.85) {
        const theme = CL.THEMES[this.themeKey] || CL.THEMES.aurora;
        this.particles.addRing(this.player.x, this.player.y, 170, theme.accent1, 2.5, 0.85);
        this.particles.burst(this.player.x, this.player.y, theme.accent3, 8, 40, 150, 1.5, 3.5);
        this.warpGrid.impulse(this.player.x, this.player.y, 240, -180);
      }
      this.warpGrid.update(dt);
      this.particles.update(dt);
    }

    updatePlayer(dt) {
      const p = this.player;
      const maxSpeed = this.playerBaseSpeed;

      if (this.inputMode === 'keyboard') {
        let ix = 0;
        let iy = 0;
        if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) iy -= 1;
        if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) iy += 1;
        if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) ix -= 1;
        if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) ix += 1;
        const len = Math.hypot(ix, iy);
        if (len > 0) {
          ix /= len;
          iy /= len;
          p.vx += (ix * maxSpeed - p.vx) * Math.min(1, dt * 15);
          p.vy += (iy * maxSpeed - p.vy) * Math.min(1, dt * 15);
          p.angle = Math.atan2(p.vy, p.vx);
        } else {
          p.vx *= Math.pow(0.002, dt);
          p.vy *= Math.pow(0.002, dt);
        }
      } else {
        const dx = this.mouse.x - p.x;
        const dy = this.mouse.y - p.y;
        const d = Math.hypot(dx, dy);
        if (d > 3) {
          const desiredSpd = Math.min(maxSpeed, d * 9.5);
          const tvx = (dx / d) * desiredSpd;
          const tvy = (dy / d) * desiredSpd;
          p.vx += (tvx - p.vx) * Math.min(1, dt * 18);
          p.vy += (tvy - p.vy) * Math.min(1, dt * 18);
          p.angle = Math.atan2(dy, dx);
        } else {
          p.vx *= Math.pow(0.001, dt);
          p.vy *= Math.pow(0.001, dt);
        }
      }

      p.x = M.clamp(p.x + p.vx * dt, 18, this.width - 18);
      p.y = M.clamp(p.y + p.vy * dt, 18, this.height - 18);
      if (p.invuln > 0) p.invuln = Math.max(0, p.invuln - dt);

      this.recordTrailPoint();
      this.pruneTrail();
    }

    triggerGraze(x, y) {
      this.audio.playGraze();
      this.addScore(45 * this.scoreMultiplier);
      this.particles.burst(x, y, '#5ef2ff', 5, 40, 120, 1.5, 2.5);
      const dilateLvl = this.relicLevel('chronoDilate');
      if (dilateLvl > 0) {
        this.dilateTimer = Math.max(this.dilateTimer, 0.65 + dilateLvl * 0.25);
      }
    }

    updatePlaying(rawDt) {
      if (this.hitStop > 0) {
        this.hitStop -= rawDt;
        this.shake = Math.max(0, this.shake - rawDt * 24);
        return;
      }

      if (this.bannerTimer > 0) {
        this.bannerTimer -= rawDt;
        if (this.bannerTimer <= 0) this.dom.banner.classList.add('hidden');
      }

      if (this.dilateTimer > 0) this.dilateTimer = Math.max(0, this.dilateTimer - rawDt);
      const worldDt = this.dilateTimer > 0 ? rawDt * 0.56 : rawDt;

      this.shake = Math.max(0, this.shake - rawDt * 28);
      this.damageFlash = Math.max(0, this.damageFlash - rawDt * 2.6);
      if (this.snapCooldown > 0) this.snapCooldown = Math.max(0, this.snapCooldown - rawDt);

      if (this.combo > 0) {
        this.comboTimer -= rawDt;
        if (this.comboTimer <= 0) this.combo = 0;
      }

      // 玩家不受局部时缓减速（享受子弹时间优势！）
      this.updatePlayer(rawDt);

      // 刷怪
      this.spawnWaveEnemies(worldDt);

      // 更新滞后余音双弦（Harmonic Echo）
      for (let i = this.pendingEchoes.length - 1; i >= 0; i--) {
        const echo = this.pendingEchoes[i];
        echo.timer -= worldDt;
        if (echo.timer <= 0) {
          this.pendingEchoes.splice(i, 1);
          const theme = CL.THEMES[this.themeKey] || CL.THEMES.aurora;
          this.particles.addRing(echo.cx, echo.cy, echo.radius, theme.accent3, 3.2, 0.45);
          this.warpGrid.impulse(echo.cx, echo.cy, echo.radius * 1.4, 210);
          this.audio.playHit(1.45);
          for (let j = this.enemies.length - 1; j >= 0; j--) {
            if (M.dist(this.enemies[j].x, this.enemies[j].y, echo.cx, echo.cy) <= echo.radius) {
              this.damageEnemy(this.enemies[j], 1, 'loop');
            }
          }
          for (let j = this.bullets.length - 1; j >= 0; j--) {
            if (M.dist(this.bullets[j].x, this.bullets[j].y, echo.cx, echo.cy) <= echo.radius) {
              this.bullets.splice(j, 1);
            }
          }
        }
      }

      // 更新敌人与擦弹/碰撞检测
      for (let i = this.enemies.length - 1; i >= 0; i--) {
        const e = this.enemies[i];
        e.update(worldDt, this.player, this);
        if (e.spawnAlpha < 0.85) continue;

        const d = M.dist(e.x, e.y, this.player.x, this.player.y);
        if (d < e.radius + this.player.radius - 2) {
          this.damagePlayer();
        } else if (!e.grazed && d < e.radius + this.player.radius + 20) {
          e.grazed = true;
          this.triggerGraze(this.player.x, this.player.y);
        }
      }

      // 更新 Boss
      if (this.boss) {
        this.boss.update(worldDt, this.player, this);
        const bd = M.dist(this.boss.x, this.boss.y, this.player.x, this.player.y);
        if (bd < this.boss.radius + this.player.radius) {
          this.damagePlayer();
        }
        // 外环节点碰撞
        for (let i = 0; i < this.boss.nodes.length; i++) {
          const n = this.boss.nodes[i];
          if (n.alive && M.dist(n.x, n.y, this.player.x, this.player.y) < n.radius + this.player.radius) {
            this.damagePlayer();
          }
        }
        // 激光命中判定
        if (this.boss.beamState === 'fire') {
          const maxLen = Math.hypot(this.width, this.height);
          for (let i = 0; i < 4; i++) {
            const a = this.boss.beamAngle + (i * Math.PI) / 2;
            const d = M.pointToSegmentDist(
              this.player.x,
              this.player.y,
              this.boss.x,
              this.boss.y,
              this.boss.x + Math.cos(a) * maxLen,
              this.boss.y + Math.sin(a) * maxLen
            );
            if (d < this.player.radius + 7) {
              this.damagePlayer();
              break;
            }
          }
        }
      }

      // 更新敌方弹幕
      for (let i = this.bullets.length - 1; i >= 0; i--) {
        const b = this.bullets[i];
        b.x += b.vx * worldDt;
        b.y += b.vy * worldDt;
        b.life -= worldDt;
        if (b.life <= 0 || b.x < -30 || b.x > this.width + 30 || b.y < -30 || b.y > this.height + 30) {
          this.bullets.splice(i, 1);
          continue;
        }
        const d = M.dist(b.x, b.y, this.player.x, this.player.y);
        if (d < b.radius + this.player.radius - 2) {
          this.bullets.splice(i, 1);
          this.damagePlayer();
        } else if (!b.grazed && d < b.radius + this.player.radius + 18) {
          b.grazed = true;
          this.triggerGraze(b.x, b.y);
        }
      }

      // 更新友方追踪星火
      for (let i = this.sparks.length - 1; i >= 0; i--) {
        const s = this.sparks[i];
        s.life -= rawDt;
        if (s.life <= 0) {
          this.sparks.splice(i, 1);
          continue;
        }
        let target = null;
        let bestD = Infinity;
        for (let j = 0; j < this.enemies.length; j++) {
          const d = M.dist(s.x, s.y, this.enemies[j].x, this.enemies[j].y);
          if (d < bestD) { bestD = d; target = this.enemies[j]; }
        }
        if (target) {
          const a = Math.atan2(target.y - s.y, target.x - s.x);
          s.vx += (Math.cos(a) * 460 - s.vx) * Math.min(1, rawDt * 8);
          s.vy += (Math.sin(a) * 460 - s.vy) * Math.min(1, rawDt * 8);
          if (bestD < target.radius + 8) {
            this.damageEnemy(target, 1, 'spark');
            this.sparks.splice(i, 1);
            continue;
          }
        } else if (this.boss) {
          const a = Math.atan2(this.boss.y - s.y, this.boss.x - s.x);
          s.vx += (Math.cos(a) * 460 - s.vx) * Math.min(1, rawDt * 8);
          s.vy += (Math.sin(a) * 460 - s.vy) * Math.min(1, rawDt * 8);
          if (M.dist(s.x, s.y, this.boss.x, this.boss.y) < this.boss.radius + 8) {
            const dead = this.boss.damageCore(1, this);
            this.sparks.splice(i, 1);
            if (dead) this.onBossDefeated();
            continue;
          }
        }
        s.x += s.vx * rawDt;
        s.y += s.vy * rawDt;
      }

      // 更新星髓拾取物
      for (let i = this.pickups.length - 1; i >= 0; i--) {
        const pk = this.pickups[i];
        pk.life -= rawDt;
        if (pk.life <= 0) {
          this.pickups.splice(i, 1);
          continue;
        }
        const d = M.dist(pk.x, pk.y, this.player.x, this.player.y);
        if (d < 110) {
          pk.x = M.lerp(pk.x, this.player.x, rawDt * 6);
          pk.y = M.lerp(pk.y, this.player.y, rawDt * 6);
        }
        if (d < 24) {
          this.collectPickup(pk);
          this.pickups.splice(i, 1);
        }
      }

      this.warpGrid.update(rawDt);
      this.particles.update(rawDt);
      this.syncHUD();
    }

    syncHUD() {
      // HP 格
      if (this.dom.hpPips.childElementCount !== this.player.maxHp) {
        this.dom.hpPips.innerHTML = '';
        for (let i = 0; i < this.player.maxHp; i++) {
          const pip = document.createElement('div');
          pip.className = 'hp-pip';
          this.dom.hpPips.appendChild(pip);
        }
      }
      Array.from(this.dom.hpPips.children).forEach((el, idx) => {
        el.classList.toggle('active', idx < this.player.hp);
      });

      this.dom.waveDisplay.textContent = M.toRoman(this.wave);
      const wavePct = this.boss
        ? (1 - this.boss.hp / this.boss.maxHp) * 100
        : Math.min(100, (this.waveProgress / Math.max(1, this.waveQuota)) * 100);
      this.dom.waveBarFill.style.width = `${wavePct.toFixed(1)}%`;

      // 星纹栏
      const ownedKeys = Object.keys(this.relics);
      if (this.dom.relicTray.childElementCount !== ownedKeys.length) {
        this.dom.relicTray.innerHTML = '';
        ownedKeys.forEach((id) => {
          const def = CL.RELIC_POOL.find((r) => r.id === id);
          if (!def) return;
          const chip = document.createElement('div');
          chip.className = 'relic-chip';
          chip.textContent = def.icon;
          chip.title = `${def.name} Lv.${this.relics[id]}`;
          this.dom.relicTray.appendChild(chip);
        });
      }

      // Boss 血条
      if (this.boss) {
        this.dom.bossBar.classList.remove('hidden');
        this.dom.bossFill.style.width = `${((this.boss.hp / this.boss.maxHp) * 100).toFixed(1)}%`;
        this.dom.bossPhase.textContent = this.boss.isExposed
          ? `CORE EXPOSED · ${this.boss.exposedTimer.toFixed(1)}s`
          : `ORBITAL NODES: ${this.boss.aliveNodeCount}`;
      } else {
        this.dom.bossBar.classList.add('hidden');
      }

      // 分数与连击
      this.dom.scoreDisplay.textContent = this.score.toLocaleString();
      if (this.combo > 1) {
        this.dom.comboBadge.classList.remove('hidden');
        this.dom.comboMult.textContent = `×${this.scoreMultiplier.toFixed(2)}`;
        this.dom.comboTag.textContent = `${this.combo} RESONANCE`;
        this.dom.comboTimerFill.style.width = `${Math.max(0, (this.comboTimer / this.comboMaxTime) * 100).toFixed(1)}%`;
      } else {
        this.dom.comboBadge.classList.add('hidden');
      }

      // 底部折跃冷却与弦长度
      const cdRatio = 1 - this.snapCooldown / this.snapMaxCooldown;
      const circumference = 94.25;
      this.dom.snapRingFg.style.strokeDashoffset = (circumference * (1 - cdRatio)).toFixed(2);
      const ready = this.snapCooldown <= 0 && this.trail.length >= 5;
      this.dom.snapPill.classList.toggle('ready', ready);
      this.dom.snapStatus.textContent = this.snapCooldown > 0
        ? `冷却中 ${this.snapCooldown.toFixed(1)}s`
        : this.trail.length < 5
          ? '移动编织时间弦以激活'
          : '就绪！左键 / 空格瞬间闪回斩裂';

      const threadPct = Math.min(100, (this.trail.length / this.threadMaxPoints) * 100);
      this.dom.threadFill.style.width = `${threadPct.toFixed(1)}%`;

      if (this.dom.mobileSnapBtn && this.dom.mobileSnapLabel) {
        this.dom.mobileSnapBtn.classList.toggle('ready', ready);
        this.dom.mobileSnapBtn.classList.toggle('cooldown', !ready);
        this.dom.mobileSnapLabel.textContent = this.snapCooldown > 0
          ? `${this.snapCooldown.toFixed(1)}s`
          : '折跃';
      }
    }

    loop(now) {
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrame) / 1000));
      this.lastFrame = now;

      if (this.state === 'title') {
        this.time += dt;
        this.updateDemo(dt);
      } else if (this.state === 'playing') {
        this.time += dt;
        this.updatePlaying(dt);
      }

      this.renderer.render(this);
      requestAnimationFrame((t) => this.loop(t));
    }
  }

  window.addEventListener('DOMContentLoaded', () => {
    window.__chronoLoom = new ChronoLoomGame();
  });
})();
