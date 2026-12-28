(() => {
  const CL = (window.ChronoLoom = window.ChronoLoom || {});
  const M = CL.MathUtil;

  const EPOCH_TITLES = [
    '星弦初织', '猎影交错', '星穹巨兽', '裂晶回响', '光幕潮汐',
    '双星降临', '奇点协奏', '无尽织界', '天穹终章'
  ];

  const MAX_BULLETS = 82;
  const MAX_SPARKS = 32;

  class ChronoLoomGame {
    constructor() {
      this.canvas = document.getElementById('game-canvas');
      this.renderer = new CL.Renderer(this.canvas);
      this.audio = new CL.SoundEngine();
      this.particles = new CL.ParticleSystem();
      this.ripples = new CL.SpaceRipples();

      // 物理视口尺寸 & 固定星穹世界半径（电脑与手机共享同一宏大星域！）
      this.viewW = window.innerWidth;
      this.viewH = window.innerHeight;
      this.worldRadius = 920;
      this.isTouchDevice = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
      if (this.isTouchDevice) document.body.classList.add('is-touch');

      // 动态自适应相机：手机小屏自动缩小倍率拉大视野，并平滑跟随光梭
      this.camera = { x: 0, y: 0, zoom: 1 };

      this.themeKey = 'aurora';
      this.state = 'title';
      this.time = 0;
      this.lastFrame = performance.now();
      this.hudSyncAccum = 0;
      this.hudCache = {};

      // 输入状态（屏幕坐标 -> 实时转世界坐标）
      this.inputMode = 'mouse';
      this.pointerScreen = { x: this.viewW * 0.5, y: this.viewH * 0.5 };
      this.pointerActive = false;
      this.activeTouchId = null;
      this.keys = new Set();

      this.demoAngle = 0;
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
        anomalyPill: document.getElementById('anomaly-pill'),
        waveBarFill: document.getElementById('wave-bar-fill'),
        relicTray: document.getElementById('relic-tray'),
        bossBar: document.getElementById('boss-bar'),
        bossName: document.getElementById('boss-name'),
        bossPhase: document.getElementById('boss-phase'),
        bossFill: document.getElementById('boss-fill'),
        buffBar: document.getElementById('buff-bar'),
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
        bannerDesc: document.getElementById('banner-desc'),
        titleOverlay: document.getElementById('title-overlay'),
        relicOverlay: document.getElementById('relic-overlay'),
        relicChoices: document.getElementById('relic-choices'),
        btnRerollRelic: document.getElementById('btn-reroll-relic'),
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
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        angle: 0,
        radius: 11,
        hp: 4,
        maxHp: 4,
        invuln: 1.0
      };
      this.camera.x = 0;
      this.camera.y = 0;

      this.trail = [];
      this.enemies = [];
      this.bullets = [];
      this.sparks = [];
      this.pickups = [];
      this.props = []; // 星耀陨核 & 共鸣星碑
      this.decoys = []; // 相位残影
      this.pendingEchoes = [];
      this.boss = null;
      this.particles.clear();
      this.ripples.clear();

      this.score = 0;
      this.wave = 1;
      this.waveQuota = 10;
      this.waveProgress = 0;
      this.anomaly = CL.ANOMALIES[0];
      this.spawnTimer = 0.55;
      this.propTimer = 3.5;
      this.spiritTimer = 9.0;

      this.combo = 0;
      this.comboTimer = 0;
      this.comboMaxTime = 4.4;
      this.snapCooldown = 0;
      this.snapMaxCooldown = 2.5;

      this.hitStop = 0;
      this.shake = 0;
      this.damageFlash = 0;
      this.dilateTimer = 0;
      this.freezeTimer = 0;
      this.overclockTimer = 0;
      this.bannerTimer = 0;

      this.relics = {};
      this.rerollsLeft = 2;
      this.wingLoopCounter = 0;
      this.stats = {
        kills: 0,
        loops: 0,
        maxLoopCapture: 0
      };
      this.hudCache = {};
    }

    relicLevel(id) {
      return this.relics[id] || 0;
    }

    get threadMaxAge() {
      const base = this.overclockTimer > 0 ? 4.8 : 3.6;
      return base * (1 + this.relicLevel('silk') * 0.3);
    }

    get threadMaxPoints() {
      return Math.min(130, Math.round(92 * (1 + this.relicLevel('silk') * 0.25)));
    }

    get playerBaseSpeed() {
      let spd = 460 * (1 + this.relicLevel('silk') * 0.08);
      if (this.overclockTimer > 0) spd *= 1.24;
      if (this.anomaly && this.anomaly.id === 'overdrive') spd *= 1.14;
      return spd;
    }

    get effectiveSnapMaxCd() {
      if (this.overclockTimer > 0) return 0.15;
      const factor = this.anomaly && this.anomaly.id === 'overdrive' ? 0.65 : 1;
      return this.snapMaxCooldown * factor;
    }

    // 屏幕坐标 <-> 世界坐标精准转换
    screenToWorld(sx, sy) {
      return {
        x: (sx - this.viewW * 0.5) / this.camera.zoom + this.camera.x,
        y: (sy - this.viewH * 0.5) / this.camera.zoom + this.camera.y
      };
    }

    computeTargetZoom() {
      // 关键自洽适配：确保手机窄屏也能拥有至少 ~740 世界单位的宽阔短边视野，电脑大屏则保持精致 1.0 倍
      const minSide = Math.min(this.viewW, this.viewH);
      return M.clamp(minSide / 740, 0.54, 1.02);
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

      // 切后台/锁屏自动暂停，避免手机回来瞬间暴冲或卡顿
      document.addEventListener('visibilitychange', () => {
        if (document.hidden && this.state === 'playing') {
          this.pauseGame();
        }
      });

      this.canvas.addEventListener('mousemove', (e) => {
        this.inputMode = 'mouse';
        this.pointerActive = true;
        this.pointerScreen.x = e.clientX;
        this.pointerScreen.y = e.clientY;
      });

      this.canvas.addEventListener('mousedown', (e) => {
        if (e.button === 0 && this.state === 'playing') {
          this.audio.init();
          this.triggerEchoSnap();
        }
      });

      // 移动端丝滑触控（单指拖动 + 上移 36px 防手指遮挡 + 双指/独立按钮折跃）
      const enableTouchUI = () => {
        this.isTouchDevice = true;
        if (!document.body.classList.contains('is-touch')) {
          document.body.classList.add('is-touch');
          this.handleResize();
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
          this.pointerActive = true;
          this.pointerScreen.x = t.clientX;
          this.pointerScreen.y = Math.max(24, t.clientY - 36);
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
            this.pointerActive = true;
            this.pointerScreen.x = t.clientX;
            this.pointerScreen.y = Math.max(24, t.clientY - 36);
            break;
          }
        }
      }, { passive: false });

      const clearTouch = (e) => {
        for (let i = 0; i < e.changedTouches.length; i++) {
          if (e.changedTouches[i].identifier === this.activeTouchId) {
            this.activeTouchId = null;
            this.pointerActive = false;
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
        if (code === 'KeyM') this.toggleMute();
      });

      window.addEventListener('keyup', (e) => this.keys.delete(e.code));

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
      this.dom.btnRerollRelic.addEventListener('click', () => {
        if (this.rerollsLeft > 0 && this.state === 'relic') {
          this.rerollsLeft--;
          this.audio.playGraze();
          this.renderRelicCards();
        }
      });

      document.getElementById('btn-codex').addEventListener('click', () => {
        this.dom.titleOverlay.classList.add('hidden');
        this.dom.codexOverlay.classList.remove('hidden');
      });
      document.getElementById('btn-close-codex').addEventListener('click', () => {
        this.dom.codexOverlay.classList.add('hidden');
        if (this.state === 'title') this.dom.titleOverlay.classList.remove('hidden');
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
      this.viewW = window.innerWidth;
      this.viewH = window.innerHeight;
      // 手机端 DPR 限 1.5，兼顾清晰度与零卡顿；桌面端最高 2
      const maxDpr = this.isTouchDevice ? 1.5 : 2;
      this.dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
      this.canvas.width = Math.floor(this.viewW * this.dpr);
      this.canvas.height = Math.floor(this.viewH * this.dpr);
      this.renderer.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      this.camera.zoom = this.computeTargetZoom();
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
      this.dom.btnMute.textContent = muted ? '静' : '音';
    }

    startGame() {
      this.audio.init();
      this.resetRunState();
      this.state = 'playing';
      this.hideAllOverlays();
      this.dom.hud.classList.remove('hidden');
      this.dom.bottomHud.classList.remove('hidden');
      if (this.dom.mobileSnapBtn) this.dom.mobileSnapBtn.classList.remove('hidden');
      this.pointerScreen.x = this.viewW * 0.5;
      this.pointerScreen.y = this.viewH * 0.5;
      this.pointerActive = false;
      this.startWave(1);
      this.syncHUD(true);
    }

    pauseGame() {
      this.state = 'paused';
      this.dom.pauseStats.innerHTML =
        `当前星纪：<strong>第 ${this.wave} 纪</strong>（${this.anomaly.name}）<br>` +
        `共鸣星尘：<strong>${this.score.toLocaleString()}</strong><br>` +
        `完成闭环：<strong>${this.stats.loops}</strong> &nbsp;|&nbsp; 湮灭构体：<strong>${this.stats.kills}</strong>`;
      this.dom.pauseOverlay.classList.remove('hidden');
    }

    resumeGame() {
      this.dom.pauseOverlay.classList.add('hidden');
      this.state = 'playing';
      this.lastFrame = performance.now();
    }

    showBanner(sub, title, desc = '', duration = 2.6) {
      this.dom.bannerSub.textContent = sub;
      this.dom.bannerTitle.textContent = title;
      this.dom.bannerDesc.textContent = desc;
      this.dom.banner.classList.remove('hidden');
      this.bannerTimer = duration;
    }

    pickAnomaly(waveNum) {
      if (waveNum === 1) {
        // 第一纪从较友好的天象随机抽，立刻带来随机乐趣
        const starter = ['calm', 'meteor', 'spirit'];
        const id = starter[Math.floor(Math.random() * starter.length)];
        return CL.ANOMALIES.find((a) => a.id === id) || CL.ANOMALIES[0];
      }
      const others = CL.ANOMALIES.filter((a) => a.id !== this.anomaly.id);
      return others[Math.floor(Math.random() * others.length)] || CL.ANOMALIES[0];
    }

    startWave(waveNum) {
      this.wave = waveNum;
      this.waveProgress = 0;
      this.props.length = 0;
      const isBossWave = waveNum % 3 === 0;
      this.waveQuota = isBossWave ? 1 : Math.round(10 + waveNum * 4.5);
      this.anomaly = this.pickAnomaly(waveNum);
      this.spawnTimer = 0.5;
      this.propTimer = 2.5;
      this.spiritTimer = this.anomaly.id === 'spirit' ? 3.2 : 11.0;

      const label = EPOCH_TITLES[(waveNum - 1) % EPOCH_TITLES.length];
      this.audio.playFanfare(isBossWave);

      if (isBossWave) {
        // 第 3/6/9 纪随机或轮换在星蚀构体与双子星渊之间登场
        const spawnTwin = waveNum === 6 || (waveNum > 6 && Math.random() < 0.5);
        const bx = this.player.x;
        const by = M.clamp(this.player.y - 260, -this.worldRadius + 240, this.worldRadius - 240);
        this.boss = spawnTwin
          ? new CL.TwinBoss(bx, by, waveNum)
          : new CL.EclipseBoss(bx, by, waveNum);
        this.ripples.add(this.boss.x, this.boss.y, 380, 24);
        this.particles.addRing(this.boss.x, this.boss.y, 280, '#ff5b7f', 4, 0.7);
        this.showBanner(
          `第 ${waveNum} 纪 · 天象：${this.anomaly.name}`,
          `${this.boss.name}降临`,
          spawnTwin ? '同时将双星核心套入同一闭环可触发双倍湮灭！' : '先以闭环剥离外环星核，核心暴露后一举重创！',
          3.2
        );
      } else {
        this.boss = null;
        this.showBanner(
          `第 ${waveNum} 纪 · ${this.anomaly.tag}：${this.anomaly.name}`,
          label,
          this.anomaly.desc,
          2.8
        );
        this.spawnPackNearPlayer('mote', 4);
        if (this.anomaly.id === 'obelisk') {
          this.spawnWorldProp('obelisk');
          this.spawnWorldProp('obelisk');
        } else if (this.anomaly.id === 'meteor') {
          this.spawnWorldProp('meteor');
        }
      }
      this.syncHUD(true);
    }

    openRelicChoice() {
      const choices = CL.pickRelicChoices(this.relics, 3);
      if (choices.length === 0) {
        this.startWave(this.wave + 1);
        return;
      }
      this.state = 'relic';
      this.renderRelicCards();
      this.dom.relicOverlay.classList.remove('hidden');
    }

    renderRelicCards() {
      const choices = CL.pickRelicChoices(this.relics, 3);
      this.dom.relicChoices.innerHTML = '';
      choices.forEach((relic) => {
        const nextLvl = (this.relics[relic.id] || 0) + 1;
        const card = document.createElement('button');
        card.className = `relic-card rarity-${relic.rarityClass || 'common'}`;
        card.innerHTML = `
          <div class="relic-icon">${relic.icon}</div>
          <div class="relic-name">${relic.name}</div>
          <div class="relic-rarity ${relic.rarityClass || ''}">${relic.rarity}</div>
          <div class="relic-desc">${relic.desc(nextLvl)}</div>
          <div class="relic-level">等级 ${nextLvl} / ${relic.maxLevel}</div>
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
          this.syncHUD(true);
        });
        this.dom.relicChoices.appendChild(card);
      });

      this.dom.btnRerollRelic.textContent = `↻ 重铸星盘（剩余 ${this.rerollsLeft} 次）`;
      this.dom.btnRerollRelic.disabled = this.rerollsLeft <= 0;
    }

    addShake(amount) {
      this.shake = Math.min(18, Math.max(this.shake, amount));
    }

    spawnBullet(x, y, vx, vy, color = '#d59bff', radius = 5.5) {
      if (this.bullets.length >= MAX_BULLETS) this.bullets.shift();
      this.bullets.push({ x, y, vx, vy, color, radius, life: 6.5, grazed: false });
    }

    spawnSpark(x, y) {
      if (this.sparks.length >= MAX_SPARKS) this.sparks.shift();
      const ang = Math.random() * Math.PI * 2;
      this.sparks.push({ x, y, vx: Math.cos(ang) * 240, vy: Math.sin(ang) * 240, life: 3.0 });
    }

    spawnPickup(x, y, forcedKind = null) {
      if (this.pickups.length >= 6) this.pickups.shift();
      let kind = forcedKind;
      if (!kind) {
        const r = Math.random();
        if (this.player.hp < this.player.maxHp && r < 0.36) kind = 'aether';
        else if (r < 0.58) kind = 'freeze';
        else if (r < 0.8) kind = 'overclock';
        else kind = 'magnet';
      }
      this.pickups.push({ x, y, kind, life: 14.0 });
    }

    spawnWorldProp(kind) {
      if (this.props.length >= 4) return;
      const ang = Math.random() * Math.PI * 2;
      const dist = M.rand(170, 440);
      let x = this.player.x + Math.cos(ang) * dist;
      let y = this.player.y + Math.sin(ang) * dist;
      const d = Math.hypot(x, y);
      if (d > this.worldRadius - 120) {
        x = (x / d) * (this.worldRadius - 120);
        y = (y / d) * (this.worldRadius - 120);
      }
      this.props.push({ kind, x, y, radius: kind === 'meteor' ? 20 : 18, life: 18 });
      this.particles.addRing(x, y, 70, kind === 'meteor' ? '#ffb55a' : '#5ef2ff', 2, 0.45);
    }

    // 在玩家当前视野周围的合理环形区刷怪（既不贴脸也不远到找不着）
    spawnPositionNearPlayer() {
      const minDist = 300;
      const maxDist = 520;
      for (let tries = 0; tries < 6; tries++) {
        const a = Math.random() * Math.PI * 2;
        const d = M.rand(minDist, maxDist);
        const x = this.player.x + Math.cos(a) * d;
        const y = this.player.y + Math.sin(a) * d;
        if (Math.hypot(x, y) < this.worldRadius - 50) return { x, y };
      }
      const a = Math.random() * Math.PI * 2;
      const r = M.rand(120, this.worldRadius - 90);
      return { x: Math.cos(a) * r, y: Math.sin(a) * r };
    }

    spawnPackNearPlayer(type, count) {
      const anchor = this.spawnPositionNearPlayer();
      for (let i = 0; i < count; i++) {
        if (this.enemies.length >= 24) break;
        const x = anchor.x + M.rand(-52, 52);
        const y = anchor.y + M.rand(-52, 52);
        this.enemies.push(new CL.Enemy(type, x, y, this.wave));
      }
    }

    spawnWaveContent(dt) {
      // 场内天象机关刷新
      if (this.anomaly.id === 'meteor' || this.anomaly.id === 'obelisk') {
        this.propTimer -= dt;
        if (this.propTimer <= 0) {
          this.propTimer = this.anomaly.id === 'meteor' ? 5.2 : 7.5;
          this.spawnWorldProp(this.anomaly.id);
        }
      }

      // 随机奇遇：流光星灵刷新
      this.spiritTimer -= dt;
      if (this.spiritTimer <= 0) {
        this.spiritTimer = this.anomaly.id === 'spirit' ? M.rand(7, 10) : M.rand(16, 22);
        const hasSpirit = this.enemies.some((e) => e.type === 'spirit');
        if (!hasSpirit && !this.boss) {
          const pos = this.spawnPositionNearPlayer();
          this.enemies.push(new CL.Enemy('spirit', pos.x, pos.y, this.wave));
          this.particles.addText(this.player.x, this.player.y - 44, '✦ 流光星灵现身！速去围捕 ✦', '#ffe875', 1.05);
        }
      }

      this.spawnTimer -= dt;
      if (this.spawnTimer > 0) return;

      if (this.boss) {
        if (this.enemies.length < 5) this.spawnPackNearPlayer('mote', 3);
        this.spawnTimer = 4.6;
        return;
      }

      const maxActive = Math.min(22, 9 + this.wave * 2);
      if (this.enemies.length >= maxActive) {
        this.spawnTimer = 0.7;
        return;
      }

      const roll = Math.random();
      if (this.wave === 1) {
        if (roll < 0.76) this.spawnPackNearPlayer('mote', M.randInt(3, 5));
        else this.spawnPackNearPlayer('seeker', 1);
      } else if (this.wave === 2) {
        if (roll < 0.42) this.spawnPackNearPlayer('mote', M.randInt(3, 5));
        else if (roll < 0.68) this.spawnPackNearPlayer('seeker', M.randInt(1, 2));
        else if (roll < 0.85) this.spawnPackNearPlayer('weaver', 1);
        else this.spawnPackNearPlayer('splitter', 1);
      } else {
        if (roll < 0.34) this.spawnPackNearPlayer('mote', M.randInt(4, 6));
        else if (roll < 0.56) this.spawnPackNearPlayer('seeker', M.randInt(1, 2));
        else if (roll < 0.74) this.spawnPackNearPlayer('weaver', 1);
        else if (roll < 0.90) this.spawnPackNearPlayer('splitter', M.randInt(1, 2));
        else this.spawnPackNearPlayer('aegis', 1);
      }

      this.spawnTimer = Math.max(0.95, 2.25 - this.wave * 0.12);
    }

    // ---------------------------------------------------------
    // 时间弦采样与闭环坍缩
    // ---------------------------------------------------------
    recordTrailPoint() {
      const p = this.player;
      const now = this.time;

      if (this.trail.length === 0) {
        this.trail.push({ x: p.x, y: p.y, t: now });
        return;
      }

      const prev = this.trail[this.trail.length - 1];
      const d = M.dist(prev.x, prev.y, p.x, p.y);
      if (d < 13) return;

      const curr = { x: p.x, y: p.y, t: now };

      if (this.trail.length >= 6) {
        const checkLimit = this.trail.length - 5;
        for (let i = checkLimit; i >= 0; i--) {
          const inter = M.segmentIntersect(prev, curr, this.trail[i], this.trail[i + 1]);
          if (inter) {
            const poly = [{ x: inter.x, y: inter.y }, ...this.trail.slice(i + 1)];
            const metrics = M.polygonMetrics(poly);
            if (metrics.area >= 1300 && poly.length >= 5) {
              this.triggerLoopCollapse(poly, metrics, false);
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

    triggerChainLightning(cx, cy, count) {
      const sorted = this.enemies
        .slice()
        .sort((a, b) => M.distSq(a.x, a.y, cx, cy) - M.distSq(b.x, b.y, cx, cy))
        .slice(0, count);
      let prevX = cx;
      let prevY = cy;
      for (let i = 0; i < sorted.length; i++) {
        const e = sorted[i];
        if (M.dist(prevX, prevY, e.x, e.y) > 460) break;
        this.particles.addBolt(prevX, prevY, e.x, e.y, '#5ef2ff');
        prevX = e.x;
        prevY = e.y;
        this.damageEnemy(e, 1, 'loop');
      }
    }

    triggerLoopCollapse(poly, metrics, isSnapLoop = false) {
      const theme = CL.THEMES[this.themeKey] || CL.THEMES.aurora;
      const { cx, cy, circularity, radius, bounds } = metrics;
      const singLvl = this.relicLevel('singularity');

      // 1. 引力奇点吸怪
      if (singLvl > 0) {
        const pullR = radius + 125 + singLvl * 50;
        for (let i = 0; i < this.enemies.length; i++) {
          const e = this.enemies[i];
          if (M.dist(e.x, e.y, cx, cy) < pullR && !M.pointInOrNearPolygon(e.x, e.y, poly, 16, bounds)) {
            e.x = M.lerp(e.x, cx, 0.62);
            e.y = M.lerp(e.y, cy, 0.62);
          }
        }
      }

      // 2. 判定环内敌怪
      const hitEnemies = [];
      for (let i = 0; i < this.enemies.length; i++) {
        const e = this.enemies[i];
        if (M.pointInOrNearPolygon(e.x, e.y, poly, e.radius + 12, bounds)) {
          hitEnemies.push(e);
        }
      }

      // 3. 判定环内场内机关（星耀陨核 / 共鸣星碑）
      let propTriggered = 0;
      for (let i = this.props.length - 1; i >= 0; i--) {
        const pr = this.props[i];
        if (M.pointInOrNearPolygon(pr.x, pr.y, poly, pr.radius + 14, bounds)) {
          propTriggered++;
          if (pr.kind === 'meteor') {
            this.props.splice(i, 1);
            this.particles.addRing(pr.x, pr.y, 280, '#ffb55a', 5, 0.6);
            this.particles.burst(pr.x, pr.y, '#ffd97d', 28, 120, 380);
            this.particles.addText(pr.x, pr.y - 24, '✦ 陨核星爆 ✦', '#ffb55a', 1.3);
            this.ripples.add(pr.x, pr.y, 320, 26);
            for (let j = this.enemies.length - 1; j >= 0; j--) {
              if (M.dist(this.enemies[j].x, this.enemies[j].y, pr.x, pr.y) <= 280) {
                this.damageEnemy(this.enemies[j], 2, 'loop');
              }
            }
            for (let j = this.bullets.length - 1; j >= 0; j--) {
              if (M.dist(this.bullets[j].x, this.bullets[j].y, pr.x, pr.y) <= 280) {
                this.bullets.splice(j, 1);
              }
            }
          } else if (pr.kind === 'obelisk') {
            this.particles.addRing(pr.x, pr.y, 160, '#5ef2ff', 3.5, 0.45);
            this.particles.addText(pr.x, pr.y - 24, '⚡ 星碑雷链 ⚡', '#5ef2ff', 1.2);
            this.triggerChainLightning(pr.x, pr.y, 5);
          }
        }
      }

      // 4. 吞噬敌方弹幕
      let eatenBullets = 0;
      for (let i = this.bullets.length - 1; i >= 0; i--) {
        const b = this.bullets[i];
        if (M.pointInOrNearPolygon(b.x, b.y, poly, b.radius + 10, bounds)) {
          eatenBullets++;
          this.particles.burst(b.x, b.y, '#5ef2ff', 4, 50, 140, 1.5, 3);
          this.bullets.splice(i, 1);
        }
      }

      // 5. 自动圈取异宝
      for (let i = this.pickups.length - 1; i >= 0; i--) {
        const pk = this.pickups[i];
        if (M.pointInOrNearPolygon(pk.x, pk.y, poly, 22, bounds)) {
          this.collectPickup(pk);
          this.pickups.splice(i, 1);
        }
      }

      // 6. Boss 判定（兼容星蚀构体与双子星渊）
      let bossHits = 0;
      if (this.boss) {
        if (this.boss.kind === 'twin') {
          const hit0 = M.pointInOrNearPolygon(this.boss.cores[0].x, this.boss.cores[0].y, poly, 34, bounds);
          const hit1 = M.pointInOrNearPolygon(this.boss.cores[1].x, this.boss.cores[1].y, poly, 34, bounds);
          if (hit0 && hit1) {
            bossHits += 2;
            const dead = this.boss.damageTwin(5, -1, true, this);
            if (dead) this.onBossDefeated();
          } else if (hit0 || hit1) {
            bossHits += 1;
            const dead = this.boss.damageTwin(3, hit0 ? 0 : 1, false, this);
            if (dead) this.onBossDefeated();
          }
        } else {
          for (let i = 0; i < this.boss.nodes.length; i++) {
            const n = this.boss.nodes[i];
            if (n.alive && M.pointInOrNearPolygon(n.x, n.y, poly, n.radius + 14, bounds)) {
              this.boss.damageNode(n, this);
              bossHits++;
            }
          }
          if (this.boss && M.pointInOrNearPolygon(this.boss.x, this.boss.y, poly, this.boss.radius * 0.72, bounds)) {
            const dmg = this.boss.isExposed ? 6 + Math.min(4, hitEnemies.length) : 2;
            const dead = this.boss.damageCore(dmg, this);
            bossHits++;
            if (dead) this.onBossDefeated();
          }
        }
      }

      const totalCaptured = hitEnemies.length + bossHits + propTriggered;
      const activeImpact = totalCaptured > 0 || eatenBullets > 0;

      this.particles.addCollapse(
        poly,
        cx,
        cy,
        activeImpact ? theme.accent1 : 'rgba(180,210,255,0.2)',
        activeImpact ? theme.accent3 : 'rgba(180,210,255,0.42)',
        activeImpact ? 0.42 : 0.24
      );
      this.particles.implodeBurst(poly, cx, cy, activeImpact ? theme.accent3 : theme.accent1, activeImpact ? 20 : 8);
      this.ripples.add(cx, cy, Math.max(190, radius * 1.9), activeImpact ? -22 : -8);

      if (!activeImpact) {
        this.audio.playGraze();
        return;
      }

      this.stats.loops++;
      this.stats.maxLoopCapture = Math.max(this.stats.maxLoopCapture, totalCaptured);

      const perfectRing = circularity >= 0.72 && totalCaptured >= 2;
      this.combo = Math.min(30, this.combo + Math.max(1, totalCaptured));
      this.comboTimer = this.comboMaxTime;

      const loopPower = totalCaptured >= 3 || perfectRing ? 2 : 1;
      const novaLvl = this.relicLevel('chainNova');
      let novaSpawned = 0;
      const novaCap = 3 + novaLvl * 2;

      for (let i = 0; i < hitEnemies.length; i++) {
        const target = hitEnemies[i];
        const killed = this.damageEnemy(target, loopPower, 'loop');
        if (killed && novaLvl > 0 && novaSpawned < novaCap) {
          this.spawnSpark(target.x, target.y);
          novaSpawned++;
        }
      }

      if (eatenBullets > 0) {
        this.addScore(eatenBullets * 90 * this.scoreMultiplier);
        this.particles.addText(cx, cy + 26, `吞噬弹幕 ×${eatenBullets}`, '#5ef2ff', 0.95);
      }

      // 星运罗盘与单环高连杀异宝惊喜掉落
      const fortuneLvl = this.relicLevel('fortuneStar');
      const calmBoost = this.anomaly.id === 'calm' ? 1.15 : 1;
      if (totalCaptured >= 2 || isSnapLoop || perfectRing) {
        const bonus = Math.round(
          totalCaptured * totalCaptured * 95 * (perfectRing ? 1.5 : 1) * calmBoost *
          (1 + fortuneLvl * 0.12 * totalCaptured) * this.scoreMultiplier
        );
        this.addScore(bonus);
        let headline = isSnapLoop ? `折跃合围 ×${totalCaptured}` : `星环坍缩 ×${totalCaptured}`;
        if (perfectRing) headline = `✦ 完美星环 ×${totalCaptured} ✦`;
        this.particles.addText(cx, cy - 16, headline, '#ffd97d', Math.min(1.5, 1.05 + totalCaptured * 0.08));
      }

      // 单环 ≥ 5 目标或星运罗盘触发随机异宝掉落
      const dropChance = (totalCaptured >= 5 ? 0.55 : totalCaptured >= 3 ? 0.12 : 0) * (1 + fortuneLvl * 0.35);
      if (dropChance > 0 && Math.random() < dropChance) {
        this.spawnPickup(cx, cy);
      }

      // 雷弦连锁星纹
      const thunderLvl = this.relicLevel('thunderArc');
      if (thunderLvl > 0 && (perfectRing || totalCaptured >= 3)) {
        this.triggerChainLightning(cx, cy, 2 + thunderLvl);
      }

      // 极光护翼星纹：每累计 N 次有效闭环回血/净化
      const wingLvl = this.relicLevel('auroraWing');
      if (wingLvl > 0) {
        this.wingLoopCounter++;
        const need = Math.max(4, 7 - wingLvl * 2);
        if (this.wingLoopCounter >= need) {
          this.wingLoopCounter = 0;
          this.particles.addRing(this.player.x, this.player.y, 220, '#5ef2ff', 4, 0.55);
          if (this.player.hp < this.player.maxHp) {
            this.player.hp++;
            this.particles.addText(this.player.x, this.player.y - 34, '✧ 极光护翼 · 护盾修复 +1 ✧', '#5ef2ff', 1.15);
          } else {
            this.addScore(500 * this.scoreMultiplier);
            this.particles.addText(this.player.x, this.player.y - 34, '✧ 极光净化波 ✧', '#5ef2ff', 1.1);
          }
          for (let j = this.bullets.length - 1; j >= 0; j--) {
            if (M.dist(this.bullets[j].x, this.bullets[j].y, this.player.x, this.player.y) < 220) {
              this.bullets.splice(j, 1);
            }
          }
        }
      }

      this.hitStop = Math.max(this.hitStop, Math.min(0.09, 0.03 + totalCaptured * 0.012));
      this.addShake(Math.min(13, 3.5 + totalCaptured * 2));
      this.particles.addRing(cx, cy, Math.max(110, radius * 1.4), theme.accent1, 3.5, 0.45);
      if (totalCaptured >= 3) {
        this.particles.addRing(cx, cy, Math.max(150, radius * 1.85), theme.accent3, 2.2, 0.58);
      }
      this.audio.playLoopCollapse(totalCaptured, this.combo, perfectRing);

      // 余音双弦星纹
      const harmonicLvl = this.relicLevel('harmonic');
      if (harmonicLvl > 0 && this.pendingEchoes.length < 4) {
        this.pendingEchoes.push({
          cx,
          cy,
          radius: Math.max(95, radius * (0.85 + harmonicLvl * 0.25)),
          delay: 0.55,
          timer: 0.55
        });
      }

      this.snapCooldown = Math.max(0, this.snapCooldown - 0.65);
    }

    // ---------------------------------------------------------
    // 时弦折跃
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
      const slashWidth = prismLvl > 0 ? 46 : 26;

      this.particles.addSlash(startX, startY, endX, endY, theme.accent1, prismLvl > 0 ? 18 : 11, 0.34);
      this.ripples.add((startX + endX) * 0.5, (startY + endY) * 0.5, 220, 18);

      // 相位残影星纹：在起点留下诱饵吸引怪群并在消散时爆炸
      const decoyLvl = this.relicLevel('phantomDecoy');
      if (decoyLvl > 0) {
        if (this.decoys.length >= 3) this.decoys.shift();
        this.decoys.push({ x: startX, y: startY, life: 2.2 + decoyLvl * 0.6 });
      }

      let kills = 0;
      for (let i = this.enemies.length - 1; i >= 0; i--) {
        const e = this.enemies[i];
        if (M.pointToSegmentDist(e.x, e.y, startX, startY, endX, endY) <= slashWidth + e.radius) {
          if (this.damageEnemy(e, 1, 'snap')) kills++;
        }
      }

      for (let i = this.bullets.length - 1; i >= 0; i--) {
        const b = this.bullets[i];
        if (M.pointToSegmentDist(b.x, b.y, startX, startY, endX, endY) <= slashWidth + b.radius + 6) {
          this.bullets.splice(i, 1);
        }
      }

      if (this.boss) {
        if (this.boss.kind === 'twin') {
          for (let i = 0; i < 2; i++) {
            const c = this.boss.cores[i];
            if (M.pointToSegmentDist(c.x, c.y, startX, startY, endX, endY) <= slashWidth + c.radius) {
              const dead = this.boss.damageTwin(2, i, false, this);
              kills++;
              if (dead) { this.onBossDefeated(); break; }
            }
          }
        } else {
          for (let i = 0; i < this.boss.nodes.length; i++) {
            const n = this.boss.nodes[i];
            if (n.alive && M.pointToSegmentDist(n.x, n.y, startX, startY, endX, endY) <= slashWidth + n.radius) {
              this.boss.damageNode(n, this);
              kills++;
            }
          }
          if (this.boss && M.pointToSegmentDist(this.boss.x, this.boss.y, startX, startY, endX, endY) <= slashWidth + this.boss.radius) {
            const dead = this.boss.damageCore(this.boss.isExposed ? 4 : 1, this);
            kills++;
            if (dead) this.onBossDefeated();
          }
        }
      }

      if (prismLvl > 0) {
        const count = 2 + prismLvl * 2;
        for (let i = 0; i < count; i++) {
          const t = (i + 1) / (count + 1);
          this.spawnSpark(M.lerp(startX, endX, t), M.lerp(startY, endY, t));
        }
      }

      // 强行收口合围判定
      const snapPoly = this.trail.map((pt) => ({ x: pt.x, y: pt.y }));
      const snapMetrics = M.polygonMetrics(snapPoly);
      const prevKills = this.stats.kills;
      if (snapPoly.length >= 6 && snapMetrics.area >= 2200) {
        this.triggerLoopCollapse(snapPoly, snapMetrics, true);
      }
      const loopKills = this.stats.kills - prevKills;

      this.particles.burst(startX, startY, theme.accent2, 12, 70, 210);
      this.player.x = endX;
      this.player.y = endY;
      this.player.invuln = Math.max(this.player.invuln, 0.4 + this.relicLevel('aegisWeave') * 0.14);
      this.particles.burst(endX, endY, theme.accent3, 14, 80, 240);
      this.particles.addRing(endX, endY, 72, theme.accent3, 2.5, 0.34);

      this.trail = [{ x: endX, y: endY, t: this.time }];

      const totalHit = kills + loopKills;
      this.audio.playEchoSnap(totalHit);
      this.addShake(totalHit > 0 ? 7 : 3.5);

      if (totalHit > 0 || this.overclockTimer > 0) {
        this.snapCooldown = 0;
        if (totalHit > 0) this.particles.addText(endX, endY - 26, '折跃刷新 ⚡', '#5ef2ff', 0.95);
      } else {
        this.snapCooldown = this.effectiveSnapMaxCd;
      }
    }

    get scoreMultiplier() {
      return 1 + Math.min(4.5, this.combo * 0.15);
    }

    addScore(points) {
      this.score += Math.round(points);
      if (this.score > this.bestScore) {
        this.bestScore = this.score;
        try {
          localStorage.setItem('chrono_loom_best', String(this.bestScore));
        } catch (_) {}
      }
    }

    damageEnemy(enemy, dmg, source) {
      const idx = this.enemies.indexOf(enemy);
      if (idx === -1) return false;

      enemy.hp -= dmg;
      enemy.hitFlash = 1;
      if (enemy.hp > 0) {
        this.particles.burst(enemy.x, enemy.y, '#ffffff', 8, 60, 180);
        this.particles.addText(enemy.x, enemy.y - 20, '破盾！', '#ffd97d', 0.92);
        this.audio.playHit(1.25);
        return false;
      }

      this.enemies.splice(idx, 1);
      this.stats.kills++;
      if (!this.boss && enemy.type !== 'spirit') this.waveProgress++;

      const pts = enemy.score * this.scoreMultiplier * (source === 'loop' ? 1.25 : 1);
      this.addScore(pts);
      this.particles.burst(enemy.x, enemy.y, enemy.color, 14, 80, 260);
      this.ripples.add(enemy.x, enemy.y, 120, 10);

      // 流光星灵捕获大奖！
      if (enemy.type === 'spirit') {
        this.particles.addRing(enemy.x, enemy.y, 180, '#ffe875', 4, 0.6);
        this.particles.addText(enemy.x, enemy.y - 28, '✦ 捕获流光星灵！天降异宝 ✦', '#ffe875', 1.25);
        this.audio.playPickup();
        this.spawnPickup(enemy.x, enemy.y);
      }

      // 裂变晶体机制
      if (enemy.type === 'splitter' && source !== 'loop') {
        for (let k = 0; k < 3; k++) {
          if (this.enemies.length >= 26) break;
          const a = (k * Math.PI * 2) / 3 + Math.random() * 0.4;
          const child = new CL.Enemy('mote', enemy.x + Math.cos(a) * 18, enemy.y + Math.sin(a) * 18, this.wave);
          child.vx = Math.cos(a) * 190;
          child.vy = Math.sin(a) * 190;
          this.enemies.push(child);
        }
        this.particles.addText(enemy.x, enemy.y - 14, '裂变！需以闭环湮灭', '#5effb8', 0.85);
      }

      // 锚点壁垒掉星髓
      if (enemy.type === 'aegis') {
        this.spawnPickup(enemy.x, enemy.y, 'aether');
      }

      if (!this.boss && this.waveProgress >= this.waveQuota) {
        this.completeWave();
      }
      return true;
    }

    onBossDefeated() {
      if (!this.boss) return;
      const bx = this.boss.x;
      const by = this.boss.y;
      const tier = this.boss.tier;
      this.addScore(3800 * tier * this.scoreMultiplier);
      this.particles.burst(bx, by, '#ffd97d', 42, 120, 420, 3, 6.5);
      this.particles.burst(bx, by, '#ff5b7f', 30, 90, 340, 2.5, 5.5);
      this.particles.addRing(bx, by, 380, '#ffd97d', 6, 0.85);
      this.particles.addRing(bx, by, 260, '#5ef2ff', 4, 0.65);
      this.ripples.add(bx, by, 440, 34);
      this.addShake(16);
      this.hitStop = 0.14;
      this.audio.playFanfare(false);

      this.bullets.length = 0;
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + 1);
      this.boss = null;
      this.completeWave();
    }

    completeWave() {
      this.bullets.length = 0;
      this.enemies.length = 0;
      this.props.length = 0;
      this.trail = [{ x: this.player.x, y: this.player.y, t: this.time }];
      this.openRelicChoice();
    }

    collectPickup(pk) {
      const spec = CL.PICKUP_TYPES[pk.kind] || CL.PICKUP_TYPES.aether;
      this.audio.playPickup();
      this.particles.burst(pk.x, pk.y, spec.color, 20, 80, 240);
      this.particles.addRing(pk.x, pk.y, 150, spec.color, 3, 0.5);

      if (pk.kind === 'aether') {
        if (this.player.hp < this.player.maxHp) {
          this.player.hp++;
          this.particles.addText(pk.x, pk.y - 18, '星髓结晶 · 护盾 +1', spec.color, 1.15);
        } else {
          this.addScore(700 * this.scoreMultiplier);
          this.particles.addText(pk.x, pk.y - 18, '星髓过载 +700', spec.color, 1.15);
        }
      } else if (pk.kind === 'freeze') {
        this.freezeTimer = Math.max(this.freezeTimer, 3.8);
        this.particles.addText(pk.x, pk.y - 18, '时流沙漏 · 全屏凝滞！', spec.color, 1.2);
      } else if (pk.kind === 'overclock') {
        this.overclockTimer = Math.max(this.overclockTimer, 6.0);
        this.snapCooldown = 0;
        this.particles.addText(pk.x, pk.y - 18, '虹光超频 · 无限折跃！', spec.color, 1.2);
      } else if (pk.kind === 'magnet') {
        const tx = this.player.x + Math.cos(this.player.angle) * 140;
        const ty = this.player.y + Math.sin(this.player.angle) * 140;
        for (let i = 0; i < this.enemies.length; i++) {
          const e = this.enemies[i];
          if (M.dist(e.x, e.y, this.player.x, this.player.y) < 520) {
            e.x = M.lerp(e.x, tx, 0.72);
            e.y = M.lerp(e.y, ty, 0.72);
          }
        }
        this.particles.addRing(tx, ty, 200, spec.color, 3, 0.5);
        this.particles.addText(tx, ty - 20, '聚星磁核 · 敌群聚拢！', spec.color, 1.2);
      }
      this.syncHUD(true);
    }

    damagePlayer() {
      if (this.player.invuln > 0) return;
      this.player.hp--;
      this.player.invuln = 1.5;
      this.combo = Math.floor(this.combo * 0.4);
      this.damageFlash = 1.0;
      this.addShake(12);
      this.hitStop = 0.07;
      this.audio.playDamage();
      this.ripples.add(this.player.x, this.player.y, 260, 26);
      this.particles.burst(this.player.x, this.player.y, '#ff5b7f', 24, 90, 300);
      this.particles.addRing(this.player.x, this.player.y, 170, '#ff5b7f', 4, 0.45);

      for (let i = this.bullets.length - 1; i >= 0; i--) {
        if (M.dist(this.bullets[i].x, this.bullets[i].y, this.player.x, this.player.y) < 180) {
          this.bullets.splice(i, 1);
        }
      }
      for (let i = 0; i < this.enemies.length; i++) {
        const e = this.enemies[i];
        const d = M.dist(e.x, e.y, this.player.x, this.player.y) || 1;
        if (d < 190) {
          e.vx = ((e.x - this.player.x) / d) * 340;
          e.vy = ((e.y - this.player.y) / d) * 340;
        }
      }

      this.syncHUD(true);
      if (this.player.hp <= 0) this.triggerGameOver();
    }

    triggerGameOver() {
      this.state = 'gameover';
      this.dom.hud.classList.add('hidden');
      this.dom.bottomHud.classList.add('hidden');
      if (this.dom.mobileSnapBtn) this.dom.mobileSnapBtn.classList.add('hidden');

      let rank = '星尘初醒';
      if (this.score >= 45000) rank = '永恒织界者';
      else if (this.score >= 25000) rank = '星穹司律';
      else if (this.score >= 12000) rank = '时弦大师';
      else if (this.score >= 4000) rank = '极光织手';

      this.dom.gameoverRank.textContent = rank;
      this.dom.finalScore.textContent = this.score.toLocaleString();
      this.dom.finalBest.textContent = this.bestScore.toLocaleString();
      this.dom.finalWave.textContent = `第 ${this.wave} 纪`;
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
    // 相机平滑跟随 + 自动演示 + 游戏主循环
    // ---------------------------------------------------------
    updateCamera(dt) {
      const targetZoom = this.computeTargetZoom();
      this.camera.zoom = M.lerp(this.camera.zoom, targetZoom, Math.min(1, dt * 6));

      // 稍微向光梭行进方向前瞻，提升绕敌与拉扯视野
      const lookX = this.player.x + this.player.vx * 0.16;
      const lookY = this.player.y + this.player.vy * 0.16;

      // 计算安全钳位，避免相机越出星穹结界太远看到过多空黑边
      const visHalfW = (this.viewW * 0.5) / this.camera.zoom;
      const visHalfH = (this.viewH * 0.5) / this.camera.zoom;
      const boundX = Math.max(0, this.worldRadius + 90 - visHalfW);
      const boundY = Math.max(0, this.worldRadius + 90 - visHalfH);

      const clampedX = M.clamp(lookX, -boundX, boundX);
      const clampedY = M.clamp(lookY, -boundY, boundY);

      this.camera.x = M.lerp(this.camera.x, clampedX, Math.min(1, dt * 6.5));
      this.camera.y = M.lerp(this.camera.y, clampedY, Math.min(1, dt * 6.5));
    }

    updateDemo(dt) {
      this.demoAngle += dt * 1.1;
      const rx = 380;
      const ry = 270;
      const tx = Math.sin(this.demoAngle * 1.25) * rx;
      const ty = Math.sin(this.demoAngle * 1.9 + 0.6) * ry;
      this.player.angle = Math.atan2(ty - this.player.y, tx - this.player.x);
      this.player.x = M.lerp(this.player.x, tx, Math.min(1, dt * 8));
      this.player.y = M.lerp(this.player.y, ty, Math.min(1, dt * 8));
      this.camera.x = M.lerp(this.camera.x, 0, Math.min(1, dt * 4));
      this.camera.y = M.lerp(this.camera.y, 0, Math.min(1, dt * 4));
      this.camera.zoom = M.lerp(this.camera.zoom, this.computeTargetZoom(), Math.min(1, dt * 4));

      const prev = this.trail[this.trail.length - 1];
      if (!prev || M.dist(prev.x, prev.y, this.player.x, this.player.y) >= 13) {
        this.trail.push({ x: this.player.x, y: this.player.y, t: this.time });
      }
      while (this.trail.length > 82) this.trail.shift();

      if (Math.random() < dt * 0.75) {
        const theme = CL.THEMES[this.themeKey] || CL.THEMES.aurora;
        this.particles.addRing(this.player.x, this.player.y, 170, theme.accent1, 2.5, 0.8);
        this.particles.burst(this.player.x, this.player.y, theme.accent3, 6, 40, 140, 1.5, 3.2);
        this.ripples.add(this.player.x, this.player.y, 240, -14);
      }
      this.ripples.update(dt);
      this.particles.update(dt);
    }

    updatePlayer(dt) {
      const p = this.player;
      const maxSpeed = this.playerBaseSpeed;

      if (this.inputMode === 'keyboard') {
        let ix = 0, iy = 0;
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
      } else if (this.pointerActive) {
        const targetW = this.screenToWorld(this.pointerScreen.x, this.pointerScreen.y);
        const dx = targetW.x - p.x;
        const dy = targetW.y - p.y;
        const d = Math.hypot(dx, dy);
        if (d > 4) {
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
      } else {
        p.vx *= Math.pow(0.004, dt);
        p.vy *= Math.pow(0.004, dt);
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;

      // 限制在圆形星穹结界内
      const maxR = this.worldRadius - p.radius - 8;
      const distC = Math.hypot(p.x, p.y);
      if (distC > maxR) {
        p.x = (p.x / distC) * maxR;
        p.y = (p.y / distC) * maxR;
      }

      if (p.invuln > 0) p.invuln = Math.max(0, p.invuln - dt);

      this.recordTrailPoint();
      this.pruneTrail();
    }

    triggerGraze(x, y) {
      this.audio.playGraze();
      this.addScore(45 * this.scoreMultiplier);
      this.particles.burst(x, y, '#5ef2ff', 4, 40, 110, 1.5, 2.5);
      const dilateLvl = this.relicLevel('chronoDilate');
      if (dilateLvl > 0) {
        this.dilateTimer = Math.max(this.dilateTimer, 0.7 + dilateLvl * 0.28);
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
      if (this.freezeTimer > 0) this.freezeTimer = Math.max(0, this.freezeTimer - rawDt);
      if (this.overclockTimer > 0) this.overclockTimer = Math.max(0, this.overclockTimer - rawDt);

      const worldDt = this.freezeTimer > 0 ? rawDt * 0.08 : this.dilateTimer > 0 ? rawDt * 0.54 : rawDt;

      this.shake = Math.max(0, this.shake - rawDt * 28);
      this.damageFlash = Math.max(0, this.damageFlash - rawDt * 2.6);
      if (this.snapCooldown > 0) this.snapCooldown = Math.max(0, this.snapCooldown - rawDt);

      if (this.combo > 0) {
        this.comboTimer -= rawDt;
        if (this.comboTimer <= 0) this.combo = 0;
      }

      this.updatePlayer(rawDt);
      this.updateCamera(rawDt);
      this.spawnWaveContent(worldDt);

      // 更新场内机关
      for (let i = this.props.length - 1; i >= 0; i--) {
        this.props[i].life -= worldDt;
        if (this.props[i].life <= 0) this.props.splice(i, 1);
      }

      // 更新相位残影诱饵
      for (let i = this.decoys.length - 1; i >= 0; i--) {
        const d = this.decoys[i];
        d.life -= rawDt;
        if (d.life <= 0) {
          this.decoys.splice(i, 1);
          this.particles.addRing(d.x, d.y, 145, '#b983ff', 3.5, 0.45);
          this.particles.burst(d.x, d.y, '#b983ff', 18, 90, 260);
          this.audio.playHit(1.3);
          for (let j = this.enemies.length - 1; j >= 0; j--) {
            if (M.dist(this.enemies[j].x, this.enemies[j].y, d.x, d.y) <= 145) {
              this.damageEnemy(this.enemies[j], 1, 'loop');
            }
          }
        }
      }

      // 余音双弦
      for (let i = this.pendingEchoes.length - 1; i >= 0; i--) {
        const echo = this.pendingEchoes[i];
        echo.timer -= worldDt;
        if (echo.timer <= 0) {
          this.pendingEchoes.splice(i, 1);
          const theme = CL.THEMES[this.themeKey] || CL.THEMES.aurora;
          this.particles.addRing(echo.cx, echo.cy, echo.radius, theme.accent3, 3.2, 0.45);
          this.ripples.add(echo.cx, echo.cy, echo.radius * 1.4, 18);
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

      // 敌怪追踪目标（有相位残影时吸引普通怪群）
      const aggroTarget = this.decoys.length > 0 ? this.decoys[this.decoys.length - 1] : this.player;

      for (let i = this.enemies.length - 1; i >= 0; i--) {
        const e = this.enemies[i];
        e.update(worldDt, e.type === 'spirit' ? this.player : aggroTarget, this);
        if (e.type === 'spirit' && e.escapeLife <= 0) {
          this.particles.burst(e.x, e.y, '#ffe875', 10, 40, 140);
          this.enemies.splice(i, 1);
          continue;
        }
        if (e.spawnAlpha < 0.85 || e.type === 'spirit') continue;

        const d = M.dist(e.x, e.y, this.player.x, this.player.y);
        if (d < e.radius + this.player.radius - 2) {
          this.damagePlayer();
        } else if (!e.grazed && d < e.radius + this.player.radius + 20) {
          e.grazed = true;
          this.triggerGraze(this.player.x, this.player.y);
        }
      }

      // Boss 更新与碰撞
      if (this.boss) {
        this.boss.update(worldDt, this.player, this);
        if (this.boss.kind === 'twin') {
          for (let i = 0; i < 2; i++) {
            const c = this.boss.cores[i];
            if (M.dist(c.x, c.y, this.player.x, this.player.y) < c.radius + this.player.radius) {
              this.damagePlayer();
            }
          }
        } else {
          if (M.dist(this.boss.x, this.boss.y, this.player.x, this.player.y) < this.boss.radius + this.player.radius) {
            this.damagePlayer();
          }
          for (let i = 0; i < this.boss.nodes.length; i++) {
            const n = this.boss.nodes[i];
            if (n.alive && M.dist(n.x, n.y, this.player.x, this.player.y) < n.radius + this.player.radius) {
              this.damagePlayer();
            }
          }
          if (this.boss.beamState === 'fire') {
            const maxLen = this.worldRadius * 2.1;
            for (let i = 0; i < 4; i++) {
              const a = this.boss.beamAngle + (i * Math.PI) / 2;
              const d = M.pointToSegmentDist(
                this.player.x, this.player.y,
                this.boss.x, this.boss.y,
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
      }

      // 敌方弹幕
      for (let i = this.bullets.length - 1; i >= 0; i--) {
        const b = this.bullets[i];
        b.x += b.vx * worldDt;
        b.y += b.vy * worldDt;
        b.life -= worldDt;
        if (b.life <= 0 || Math.hypot(b.x, b.y) > this.worldRadius + 40) {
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

      // 追踪星火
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
          if (bestD < target.radius + 9) {
            this.damageEnemy(target, 1, 'spark');
            this.sparks.splice(i, 1);
            continue;
          }
        } else if (this.boss) {
          const tx = this.boss.kind === 'twin' ? this.boss.cores[0].x : this.boss.x;
          const ty = this.boss.kind === 'twin' ? this.boss.cores[0].y : this.boss.y;
          const a = Math.atan2(ty - s.y, tx - s.x);
          s.vx += (Math.cos(a) * 460 - s.vx) * Math.min(1, rawDt * 8);
          s.vy += (Math.sin(a) * 460 - s.vy) * Math.min(1, rawDt * 8);
          if (M.dist(s.x, s.y, tx, ty) < 38) {
            const dead = this.boss.kind === 'twin'
              ? this.boss.damageTwin(1, 0, false, this)
              : this.boss.damageCore(1, this);
            this.sparks.splice(i, 1);
            if (dead) this.onBossDefeated();
            continue;
          }
        }
        s.x += s.vx * rawDt;
        s.y += s.vy * rawDt;
      }

      // 场内异宝
      for (let i = this.pickups.length - 1; i >= 0; i--) {
        const pk = this.pickups[i];
        pk.life -= rawDt;
        if (pk.life <= 0) {
          this.pickups.splice(i, 1);
          continue;
        }
        const d = M.dist(pk.x, pk.y, this.player.x, this.player.y);
        if (d < 130) {
          pk.x = M.lerp(pk.x, this.player.x, rawDt * 6.5);
          pk.y = M.lerp(pk.y, this.player.y, rawDt * 6.5);
        }
        if (d < 26) {
          this.collectPickup(pk);
          this.pickups.splice(i, 1);
        }
      }

      this.ripples.update(rawDt);
      this.particles.update(rawDt);

      // 节流同步 DOM（每 70ms 最多一次，彻底消除手机端 DOM 重排卡顿）
      this.hudSyncAccum += rawDt;
      if (this.hudSyncAccum >= 0.07) {
        this.hudSyncAccum = 0;
        this.syncHUD(false);
      }
    }

    syncHUD(force = false) {
      const c = this.hudCache;

      // 护盾格
      const hpKey = `${this.player.hp}/${this.player.maxHp}`;
      if (force || c.hpKey !== hpKey) {
        c.hpKey = hpKey;
        if (this.dom.hpPips.childElementCount !== this.player.maxHp) {
          this.dom.hpPips.innerHTML = '';
          for (let i = 0; i < this.player.maxHp; i++) {
            const pip = document.createElement('div');
            pip.className = 'hp-pip';
            this.dom.hpPips.appendChild(pip);
          }
        }
        const children = this.dom.hpPips.children;
        for (let i = 0; i < children.length; i++) {
          children[i].classList.toggle('active', i < this.player.hp);
        }
      }

      // 星纪与天象
      const waveText = `第 ${this.wave} 纪`;
      if (force || c.waveText !== waveText) {
        c.waveText = waveText;
        this.dom.waveDisplay.textContent = waveText;
      }
      const anomText = `天象 · ${this.anomaly.name}`;
      if (force || c.anomText !== anomText) {
        c.anomText = anomText;
        this.dom.anomalyPill.textContent = anomText;
      }

      const wavePct = this.boss
        ? Math.round((1 - this.boss.hp / this.boss.maxHp) * 100)
        : Math.min(100, Math.round((this.waveProgress / Math.max(1, this.waveQuota)) * 100));
      if (force || c.wavePct !== wavePct) {
        c.wavePct = wavePct;
        this.dom.waveBarFill.style.width = `${wavePct}%`;
      }

      // 星纹栏
      const relicKeys = Object.keys(this.relics);
      const relicSig = relicKeys.map((k) => `${k}:${this.relics[k]}`).join(',');
      if (force || c.relicSig !== relicSig) {
        c.relicSig = relicSig;
        this.dom.relicTray.innerHTML = '';
        relicKeys.forEach((id) => {
          const def = CL.RELIC_POOL.find((r) => r.id === id);
          if (!def) return;
          const chip = document.createElement('div');
          chip.className = 'relic-chip';
          chip.textContent = def.icon;
          chip.title = `${def.name} ${this.relics[id]} 级`;
          this.dom.relicTray.appendChild(chip);
        });
      }

      // Boss 血条
      if (this.boss) {
        if (c.bossVis !== true) {
          c.bossVis = true;
          this.dom.bossBar.classList.remove('hidden');
        }
        const bName = this.boss.name;
        if (c.bName !== bName) { c.bName = bName; this.dom.bossName.textContent = bName; }
        const bPct = Math.round((this.boss.hp / this.boss.maxHp) * 100);
        if (c.bPct !== bPct) { c.bPct = bPct; this.dom.bossFill.style.width = `${bPct}%`; }
        const bPhase = this.boss.getStatusText();
        if (c.bPhase !== bPhase) { c.bPhase = bPhase; this.dom.bossPhase.textContent = bPhase; }
      } else if (c.bossVis !== false) {
        c.bossVis = false;
        this.dom.bossBar.classList.add('hidden');
      }

      // 临时异宝增益栏
      const buffs = [];
      if (this.freezeTimer > 0) buffs.push(`时流凝滞 ${this.freezeTimer.toFixed(1)}秒`);
      if (this.overclockTimer > 0) buffs.push(`虹光超频 ${this.overclockTimer.toFixed(1)}秒`);
      const buffSig = buffs.join('|');
      if (force || c.buffSig !== buffSig) {
        c.buffSig = buffSig;
        this.dom.buffBar.innerHTML = buffs.map((b) => `<span class="buff-tag">${b}</span>`).join('');
      }

      // 分数与连击
      if (force || c.score !== this.score) {
        c.score = this.score;
        this.dom.scoreDisplay.textContent = this.score.toLocaleString();
      }
      if (this.combo > 1) {
        if (c.comboVis !== true) {
          c.comboVis = true;
          this.dom.comboBadge.classList.remove('hidden');
        }
        const multTxt = `×${this.scoreMultiplier.toFixed(2)}`;
        if (c.multTxt !== multTxt) { c.multTxt = multTxt; this.dom.comboMult.textContent = multTxt; }
        const tagTxt = `${this.combo} 连击共鸣`;
        if (c.tagTxt !== tagTxt) { c.tagTxt = tagTxt; this.dom.comboTag.textContent = tagTxt; }
        const ctPct = Math.max(0, Math.round((this.comboTimer / this.comboMaxTime) * 100));
        if (c.ctPct !== ctPct) { c.ctPct = ctPct; this.dom.comboTimerFill.style.width = `${ctPct}%`; }
      } else if (c.comboVis !== false) {
        c.comboVis = false;
        this.dom.comboBadge.classList.add('hidden');
      }

      // 折跃冷却与弦长度
      const maxCd = Math.max(0.15, this.effectiveSnapMaxCd);
      const cdRatio = M.clamp(1 - this.snapCooldown / maxCd, 0, 1);
      const dashOffset = (94.25 * (1 - cdRatio)).toFixed(1);
      if (force || c.dashOffset !== dashOffset) {
        c.dashOffset = dashOffset;
        this.dom.snapRingFg.style.strokeDashoffset = dashOffset;
      }

      const ready = this.snapCooldown <= 0 && this.trail.length >= 5;
      if (force || c.ready !== ready) {
        c.ready = ready;
        this.dom.snapPill.classList.toggle('ready', ready);
        if (this.dom.mobileSnapBtn) {
          this.dom.mobileSnapBtn.classList.toggle('ready', ready);
          this.dom.mobileSnapBtn.classList.toggle('cooldown', !ready);
        }
      }

      const snapStatus = this.snapCooldown > 0
        ? `冷却中 ${this.snapCooldown.toFixed(1)} 秒`
        : this.trail.length < 5
          ? '移动编织时间弦以激活'
          : '就绪！闪回弦尾并强行闭环';
      if (force || c.snapStatus !== snapStatus) {
        c.snapStatus = snapStatus;
        this.dom.snapStatus.textContent = snapStatus;
      }

      if (this.dom.mobileSnapLabel) {
        const mLbl = this.snapCooldown > 0 ? `${this.snapCooldown.toFixed(1)}秒` : '折跃';
        if (force || c.mLbl !== mLbl) {
          c.mLbl = mLbl;
          this.dom.mobileSnapLabel.textContent = mLbl;
        }
      }

      const threadPct = Math.min(100, Math.round((this.trail.length / this.threadMaxPoints) * 100));
      if (force || c.threadPct !== threadPct) {
        c.threadPct = threadPct;
        this.dom.threadFill.style.width = `${threadPct}%`;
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
