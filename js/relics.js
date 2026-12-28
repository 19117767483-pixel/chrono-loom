(() => {
  const CL = (window.ChronoLoom = window.ChronoLoom || {});

  // 配色主题定义（视觉氛围随主题实时切换）
  CL.THEMES = {
    aurora: {
      name: '星穹极光',
      bgInner: '#0c1638',
      bgOuter: '#040714',
      grid: 'rgba(94, 242, 255, 0.085)',
      astrolabe: 'rgba(155, 215, 255, 0.11)',
      threadStart: '#5ef2ff',
      threadMid: '#9d7bff',
      threadEnd: '#ffd97d',
      loopFill: 'rgba(94, 242, 255, 0.18)',
      accent1: '#5ef2ff',
      accent2: '#b983ff',
      accent3: '#ffd97d'
    },
    eclipse: {
      name: '绯红日蚀',
      bgInner: '#240b22',
      bgOuter: '#08040c',
      grid: 'rgba(255, 96, 138, 0.09)',
      astrolabe: 'rgba(255, 168, 130, 0.11)',
      threadStart: '#ff6b98',
      threadMid: '#ff9d5c',
      threadEnd: '#ffe699',
      loopFill: 'rgba(255, 107, 152, 0.2)',
      accent1: '#ff6b98',
      accent2: '#ff9d5c',
      accent3: '#ffe699'
    },
    solstice: {
      name: '鎏金圣殿',
      bgInner: '#1b1629',
      bgOuter: '#060710',
      grid: 'rgba(255, 217, 125, 0.085)',
      astrolabe: 'rgba(255, 224, 155, 0.12)',
      threadStart: '#ffe082',
      threadMid: '#64ffda',
      threadEnd: '#ffffff',
      loopFill: 'rgba(255, 224, 130, 0.19)',
      accent1: '#ffe082',
      accent2: '#64ffda',
      accent3: '#fff2b2'
    }
  };

  // 星纹遗物系统（Roguelite 构筑）
  CL.RELIC_POOL = [
    {
      id: 'singularity',
      icon: '◉',
      name: '引力奇点',
      en: 'SINGULARITY WELL',
      maxLevel: 3,
      desc: (lvl) => `闭环坍缩瞬间释放引力潮汐，将环外 ${110 + lvl * 45}px 内的敌怪强行拉入湮灭。`
    },
    {
      id: 'harmonic',
      icon: '◎',
      name: '余音双弦',
      en: 'HARMONIC ECHO',
      maxLevel: 3,
      desc: (lvl) => `闭环引爆 0.55 秒后在原地再度触发共振余波，造成 ${75 + lvl * 25}% 范围的二次粉碎。`
    },
    {
      id: 'silk',
      icon: '∞',
      name: '星穹长绸',
      en: 'SILK INFINITY',
      maxLevel: 3,
      desc: (lvl) => `时间弦存续时间与可编织长度 +${32 * lvl}%，且光梭巡航速度提升 ${8 * lvl}%。`
    },
    {
      id: 'prismBlade',
      icon: '✦',
      name: '折光斩波',
      en: 'PRISM CHORD',
      maxLevel: 3,
      desc: (lvl) => `时弦折跃的弦刃宽度翻倍，并向两侧绽放 ${2 + lvl * 2} 道穿透星光斩波。`
    },
    {
      id: 'chainNova',
      icon: '✹',
      name: '超新星链',
      en: 'CHAIN SUPERNOVA',
      maxLevel: 3,
      desc: (lvl) => `被闭环湮灭的敌怪会向外迸发 ${1 + lvl} 枚追踪星火，自动引燃周边目标。`
    },
    {
      id: 'chronoDilate',
      icon: '⌛',
      name: '时停凝视',
      en: 'CHRONO DILATE',
      maxLevel: 3,
      desc: (lvl) => `高速擦过敌怪或弹幕时自动触发 ${0.65 + lvl * 0.25}s 局部时缓，并额外获得星尘倍率。`
    },
    {
      id: 'aegisWeave',
      icon: '❖',
      name: '圣盾织甲',
      en: 'AEGIS WEAVE',
      maxLevel: 2,
      desc: (lvl) => `立即修复 1 格护盾并使最大护盾上限 +1（当前加成 +${lvl}），同时无敌相移时长增加。`
    }
  ];

  CL.pickRelicChoices = function pickRelicChoices(ownedMap, count = 3) {
    const candidates = CL.RELIC_POOL.filter((r) => (ownedMap[r.id] || 0) < r.maxLevel);
    const shuffled = candidates.slice().sort(() => Math.random() - 0.5);
    return shuffled.slice(0, count);
  };
})();
