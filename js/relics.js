(() => {
  const CL = (window.ChronoLoom = window.ChronoLoom || {});

  // 三套星域配色主题
  CL.THEMES = {
    aurora: {
      name: '星穹极光',
      bgInner: '#0d1a42',
      bgOuter: '#040816',
      grid: 'rgba(94, 242, 255, 0.09)',
      astrolabe: 'rgba(155, 215, 255, 0.12)',
      threadStart: '#5ef2ff',
      threadMid: '#a580ff',
      threadEnd: '#ffd97d',
      accent1: '#5ef2ff',
      accent2: '#b983ff',
      accent3: '#ffd97d'
    },
    eclipse: {
      name: '绯红日蚀',
      bgInner: '#280c24',
      bgOuter: '#09040d',
      grid: 'rgba(255, 102, 146, 0.095)',
      astrolabe: 'rgba(255, 174, 134, 0.12)',
      threadStart: '#ff6b98',
      threadMid: '#ff9d5c',
      threadEnd: '#ffe699',
      accent1: '#ff6b98',
      accent2: '#ff9d5c',
      accent3: '#ffe699'
    },
    solstice: {
      name: '鎏金圣殿',
      bgInner: '#1e192f',
      bgOuter: '#060711',
      grid: 'rgba(255, 217, 125, 0.09)',
      astrolabe: 'rgba(255, 224, 155, 0.13)',
      threadStart: '#ffe082',
      threadMid: '#64ffda',
      threadEnd: '#ffffff',
      accent1: '#ffe082',
      accent2: '#64ffda',
      accent3: '#fff2b2'
    }
  };

  // 随机天象法则（每纪随机激活一种，大幅提升每局变化与策略性）
  CL.ANOMALIES = [
    {
      id: 'calm',
      name: '星海澄明',
      tag: '常态星象',
      desc: '星穹平稳，适合自由拉扯编织巨环，所有闭环额外获得 15% 共鸣分。'
    },
    {
      id: 'meteor',
      name: '陨核星雨',
      tag: '天象异变',
      desc: '星域不时降落「星耀陨核」，将其套入闭环即可引爆大范围净化冲击波！'
    },
    {
      id: 'vortex',
      name: '中心引力潮',
      tag: '天象异变',
      desc: '星域中心产生柔和引力漩涡，自动将敌群向内聚拢，极易触发多连环封杀！'
    },
    {
      id: 'spirit',
      name: '流光星灵季',
      tag: '奇遇天象',
      desc: '金色逃逸星灵频频现身！成功将其套入闭环必掉稀有异宝与海量星尘。'
    },
    {
      id: 'obelisk',
      name: '共鸣星碑阵',
      tag: '奇遇天象',
      desc: '星域竖起导电星碑，将星碑圈入星环即可释放连锁星雷劈击周围敌怪！'
    },
    {
      id: 'overdrive',
      name: '星脉过载',
      tag: '狂潮天象',
      desc: '全员航速提升、折跃冷却缩短 35%，节奏飙升，爽快高速收割！'
    }
  ];

  // 场内随机掉落异宝定义
  CL.PICKUP_TYPES = {
    aether: {
      name: '星髓结晶',
      color: '#ffd97d',
      desc: '修复 1 格星环护盾（满盾转为高额星尘）'
    },
    freeze: {
      name: '时流沙漏',
      color: '#5ef2ff',
      desc: '冻结全屏敌怪与弹幕 3.8 秒'
    },
    overclock: {
      name: '虹光超频',
      color: '#d28eff',
      desc: '6 秒内折跃零冷却、织弦疾速延伸'
    },
    magnet: {
      name: '聚星磁核',
      color: '#5effb8',
      desc: '将周围敌群聚拢一团，方便一环尽收'
    }
  };

  // 11 种星纹构筑池（带品质分类与权重随机）
  CL.RELIC_POOL = [
    {
      id: 'singularity',
      icon: '◉',
      name: '引力奇点',
      rarity: '史诗 · 聚怪',
      rarityClass: 'epic',
      weight: 8,
      maxLevel: 3,
      desc: (lvl) => `闭环坍缩瞬间释放引力潮汐，将环外 ${125 + lvl * 50} 范围内敌怪强行吸进环内湮灭。`
    },
    {
      id: 'harmonic',
      icon: '◎',
      name: '余音双弦',
      rarity: '史诗 · 爆发',
      rarityClass: 'epic',
      weight: 8,
      maxLevel: 3,
      desc: (lvl) => `闭环引爆 0.55 秒后在原地触发共振余波，造成 ${85 + lvl * 25}% 范围的二次粉碎。`
    },
    {
      id: 'silk',
      icon: '∞',
      name: '星穹长绸',
      rarity: '普通 · 机动',
      rarityClass: 'common',
      weight: 12,
      maxLevel: 3,
      desc: (lvl) => `时间弦存续时间与最大长度 +${30 * lvl}%，光梭巡航速度提升 ${8 * lvl}%。`
    },
    {
      id: 'prismBlade',
      icon: '✦',
      name: '折光斩波',
      rarity: '稀有 · 折跃',
      rarityClass: 'rare',
      weight: 10,
      maxLevel: 3,
      desc: (lvl) => `时弦折跃的弦刃宽度翻倍，并沿途绽放 ${2 + lvl * 2} 枚追踪星火自动索敌。`
    },
    {
      id: 'chainNova',
      icon: '✹',
      name: '超新星链',
      rarity: '稀有 · 连锁',
      rarityClass: 'rare',
      weight: 10,
      maxLevel: 3,
      desc: (lvl) => `被闭环湮灭的敌怪有概率迸发追踪星火（每环上限 ${3 + lvl * 2} 枚），引发连环爆破。`
    },
    {
      id: 'chronoDilate',
      icon: '⌛',
      name: '时停凝视',
      rarity: '稀有 · 容错',
      rarityClass: 'rare',
      weight: 9,
      maxLevel: 3,
      desc: (lvl) => `惊险擦过敌怪或弹幕时自动触发 ${0.7 + lvl * 0.28} 秒子弹时间，并大幅提升连击分。`
    },
    {
      id: 'aegisWeave',
      icon: '❖',
      name: '圣盾织甲',
      rarity: '稀有 · 续航',
      rarityClass: 'rare',
      weight: 9,
      maxLevel: 2,
      desc: (lvl) => `立即修复 1 格护盾并使最大护盾上限 +1（累计 +${lvl}），相移无敌时间延长。`
    },
    {
      id: 'phantomDecoy',
      icon: '◈',
      name: '相位残影',
      rarity: '史诗 · 战术',
      rarityClass: 'epic',
      weight: 7,
      maxLevel: 3,
      desc: (lvl) => `每次触发时弦折跃，都在起点留下存在 ${2.2 + lvl * 0.6} 秒的星光诱饵吸引敌人并在消散时爆炸！`
    },
    {
      id: 'auroraWing',
      icon: '✧',
      name: '极光护翼',
      rarity: '史诗 · 续航',
      rarityClass: 'epic',
      weight: 7,
      maxLevel: 2,
      desc: (lvl) => `每累计完成 ${Math.max(4, 7 - lvl * 2)} 次有效闭环，自动迸发净化光环并修复 1 格受损护盾。`
    },
    {
      id: 'fortuneStar',
      icon: '★',
      name: '星运罗盘',
      rarity: '普通 · 奇遇',
      rarityClass: 'common',
      weight: 11,
      maxLevel: 3,
      desc: (lvl) => `场内异宝掉落概率提升 ${35 * lvl}%，且每多封杀 1 个目标，额外共鸣倍率再提高 ${12 * lvl}%。`
    },
    {
      id: 'thunderArc',
      icon: '⚡',
      name: '雷弦连锁',
      rarity: '稀有 · 爆发',
      rarityClass: 'rare',
      weight: 9,
      maxLevel: 3,
      desc: (lvl) => `完美星环或单环封杀 ≥3 目标时，自动劈出 ${2 + lvl} 道星穹落雷轰击周围敌怪！`
    }
  ];

  CL.pickRelicChoices = function pickRelicChoices(ownedMap, count = 3) {
    const pool = CL.RELIC_POOL.filter((r) => (ownedMap[r.id] || 0) < r.maxLevel);
    const chosen = [];
    const avail = pool.slice();
    while (chosen.length < count && avail.length > 0) {
      const totalW = avail.reduce((s, r) => s + (r.weight || 10), 0);
      let roll = Math.random() * totalW;
      let idx = 0;
      for (let i = 0; i < avail.length; i++) {
        roll -= avail[i].weight || 10;
        if (roll <= 0) {
          idx = i;
          break;
        }
      }
      chosen.push(avail.splice(idx, 1)[0]);
    }
    return chosen;
  };
})();
