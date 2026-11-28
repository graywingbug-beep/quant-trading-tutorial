/* 量化交易训练营 · 应用主逻辑（路由 / 进度 / 测验 / 搜索） */
(function () {
  'use strict';

  const Q = window.QUANT || { chapters: [], stages: [], labs: [], glossary: [], articles: [], badges: [] };
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = (n, d = 1) => Number(n).toFixed(d);

  /* ---------------- 状态 ---------------- */
  const KEY = 'quantquest.v1';
  const defaultState = () => ({
    done: {}, quiz: {}, labs: {}, xp: 0, badges: [],
    theme: 'ink', last: '', streak: 0, lastDay: '', notes: {}, visits: 0
  });
  let S = load();

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return defaultState();
      return Object.assign(defaultState(), JSON.parse(raw));
    } catch (e) { return defaultState(); }
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* 隐私模式 */ }
  }
  const LEVELS = [
    { min: 0, name: '学徒' }, { min: 220, name: '见习分析师' }, { min: 520, name: '策略研究员' },
    { min: 1000, name: '组合经理' }, { min: 1800, name: '量化大师' }
  ];
  function levelOf(xp) {
    let i = 0;
    for (let k = 0; k < LEVELS.length; k++) if (xp >= LEVELS[k].min) i = k;
    return { i, ...LEVELS[i], next: LEVELS[i + 1] || null };
  }

  /* ---------------- 通用 UI ---------------- */
  let toastTimer;
  function toast(html, ms = 2600) {
    const t = $('#toast');
    t.innerHTML = html; t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), ms);
  }
  function addXP(n, why) {
    S.xp += n;
    save(); paintHUD();
    toast(`<b>+${n} XP</b> ${why || ''}`);
    checkBadges();
  }
  function paintHUD() {
    $('#xpNum').textContent = S.xp;
    const lv = levelOf(S.xp);
    $('#lvlChip').textContent = `Lv.${lv.i + 1} ${lv.name}`;
    $('#lvlChip').title = lv.next ? `距离「${lv.next.name}」还差 ${lv.next.min - S.xp} XP` : '已达最高段位';
  }
  function today() { return new Date().toISOString().slice(0, 10); }
  function touchDay() {
    const d = today();
    if (S.lastDay === d) return;
    const y = new Date(Date.now() - 864e5).toISOString().slice(0, 10);
    S.streak = S.lastDay === y ? S.streak + 1 : 1;
    S.lastDay = d; save();
  }

  function confetti() {
    const cv = $('#confetti'); if (!cv) return;
    const ctx = cv.getContext('2d');
    cv.width = innerWidth; cv.height = innerHeight;
    const colors = ['#f6b73c', '#58d3b0', '#7aa2ff', '#ff8fa3', '#ffe3a3'];
    const parts = Array.from({ length: 90 }, () => ({
      x: innerWidth / 2 + (Math.random() - .5) * 260,
      y: innerHeight * .45 + (Math.random() - .5) * 60,
      vx: (Math.random() - .5) * 12, vy: -Math.random() * 13 - 3,
      g: .35 + Math.random() * .2, s: 4 + Math.random() * 6,
      c: colors[Math.floor(Math.random() * colors.length)], r: Math.random() * 6, vr: (Math.random() - .5) * .3
    }));
    let t0 = performance.now();
    (function loop(t) {
      const dt = Math.min(32, t - t0); t0 = t;
      ctx.clearRect(0, 0, cv.width, cv.height);
      let alive = false;
      for (const p of parts) {
        p.vy += p.g; p.x += p.vx * dt / 16; p.y += p.vy * dt / 16; p.r += p.vr;
        if (p.y < cv.height + 30) alive = true;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r);
        ctx.fillStyle = p.c; ctx.globalAlpha = .9;
        ctx.fillRect(-p.s / 2, -p.s / 2, p.s, p.s * .62); ctx.restore();
      }
      if (alive) requestAnimationFrame(loop); else ctx.clearRect(0, 0, cv.width, cv.height);
    })(performance.now());
  }

  /* ---------------- 徽章 ---------------- */
  const BADGES = [
    { id: 'first', name: '第一步', icon: '🌱', desc: '完成第 1 章', test: () => !!S.done.ch01 },
    { id: 'data', name: '数据炼金', icon: '🧪', desc: '完成数据处理章节', test: () => !!S.done.ch03 },
    { id: 'backtest', name: '回测侦探', icon: '🔍', desc: '完成回测章节', test: () => !!S.done.ch05 },
    { id: 'tech', name: '指标工匠', icon: '📐', desc: '完成技术指标章节', test: () => !!S.done.ch06 },
    { id: 'factor', name: '因子猎人', icon: '🧭', desc: '完成因子章节', test: () => !!S.done.ch07 },
    { id: 'risk', name: '风控守门员', icon: '🛡️', desc: '完成组合与资金管理', test: () => !!S.done.ch10 },
    { id: 'labrat', name: '实验狂人', icon: '⚗️', desc: '体验 5 个实验室', test: () => Object.keys(S.labs).length >= 5 },
    { id: 'quiz', name: '答题高手', icon: '🎯', desc: '章节测验平均正确率≥80%', test: quizMaster },
    { id: 'streak', name: '三日不辍', icon: '🔥', desc: '连续学习 3 天', test: () => S.streak >= 3 },
    { id: 'grad', name: '毕业证书', icon: '🎓', desc: '完成全部 14 章', test: () => Q.chapters.every(c => S.done[c.id]) }
  ];
  function quizMaster() {
    const ks = Object.keys(S.quiz); if (ks.length < 5) return false;
    const tot = ks.reduce((a, k) => a + S.quiz[k].score, 0);
    const max = ks.reduce((a, k) => a + S.quiz[k].total, 0);
    return max > 0 && tot / max >= .8;
  }
  function checkBadges() {
    let got = false;
    for (const b of BADGES) {
      if (!S.badges.includes(b.id) && b.test()) {
        S.badges.push(b.id); got = true;
        toast(`<b>获得徽章</b> ${b.icon} ${b.name}`);
      }
    }
    if (got) { save(); confetti(); }
  }

  /* ---------------- 路由 ---------------- */
  const routes = {
    home: renderHome, roadmap: renderRoadmap, lab: renderLabPage,
    quiz: renderQuizPage, map: renderMapPage, glossary: renderGlossaryPage,
    lesson: renderLesson, about: renderAbout
  };
  function parseHash() {
    const h = (location.hash || '#/home').replace(/^#\/?/, '');
    const [name, arg] = h.split('/');
    return { name: name || 'home', arg: arg || '' };
  }
  function nav(name) {
    $$('#mainnav a').forEach(a => a.classList.toggle('active', a.dataset.nav === name));
  }
  function route() {
    const { name, arg } = parseHash();
    const fn = routes[name] || renderHome;
    const view = $('#view');
    if (window.__qqScroll) {
      window.removeEventListener('scroll', window.__qqScroll);
      window.__qqScroll = null;
    }
    $('#readbarFill').style.width = '0';
    view.innerHTML = ''; view.classList.remove('view-enter');
    void view.offsetWidth; view.classList.add('view-enter');
    nav(name === 'lesson' ? 'roadmap' : name);
    fn(view, arg);
    window.scrollTo(0, 0);
    $('#mainnav').classList.remove('open');
    if (name === 'lesson') S.last = arg, save();
  }
  window.addEventListener('hashchange', route);

  /* ---------------- 首页 ---------------- */
  function chapterById(id) { return Q.chapters.find(c => c.id === id); }
  function chapterIndex(id) { return Q.chapters.findIndex(c => c.id === id); }
  function stageChapters(st) { return Q.chapters.filter(c => c.stage === st.id); }
  function stagePct(st) {
    const cs = stageChapters(st); if (!cs.length) return 0;
    return Math.round(cs.filter(c => S.done[c.id]).length / cs.length * 100);
  }
  const totalMin = Q.chapters.reduce((a, c) => a + c.minutes, 0);

  function renderHome(view) {
    const doneCount = Q.chapters.filter(c => S.done[c.id]).length;
    const next = Q.chapters.find(c => !S.done[c.id]) || Q.chapters[0];
    const pct = Q.chapters.length ? Math.round(doneCount / Q.chapters.length * 100) : 0;
    view.innerHTML = `
      <section class="hero">
        <div>
          <div class="eyebrow">QUANT QUEST · 零基础量化交易</div>
          <h1>把市场的噪音，<br>变成<span class="hl">可验证的策略</span>。</h1>
          <p class="lede">这不是又一份“指标大全”。你会沿着一条 14 章的路线，从认识市场、清洗数据、写第一段回测，走到因子、组合、风控与实盘。每一章都有互动实验和闯关测验——像打游戏一样，把抽象概念变成手上的工具。</p>
          <div class="hero-actions">
            <a class="btn" href="#/lesson/${next.id}">${doneCount ? '继续学习' : '开始第一课'} · ${esc(next.title)} →</a>
            <a class="btn ghost" href="#/roadmap">查看完整地图</a>
          </div>
          <div class="hero-meta">
            <div><b>${Q.chapters.length}</b>章系统课程</div>
            <div><b>${Q.labs.length}</b>个互动实验室</div>
            <div><b>${Q.articles.length}</b>篇源资料索引</div>
            <div><b>~${Math.round(totalMin / 60)}h</b>建议学时</div>
          </div>
        </div>
        <div class="mascot-wrap">
          <div class="orbit"><span>μ</span><span>σ</span><span>α</span></div>
          ${mascotSVG()}
          <div class="mascot-bubble"><b>小Q</b>：别急着下单。先学会<b>度量风险</b>，再谈收益。你的进度我会记着。</div>
        </div>
      </section>

      <div class="stats-strip">
        <div><b>${pct}%</b><span>课程完成度</span></div>
        <div><b>${S.xp}</b><span>累计经验 XP</span></div>
        <div><b>${S.streak}</b><span>连续学习天数</span></div>
        <div><b>${S.badges.length}/${BADGES.length}</b><span>已解锁徽章</span></div>
      </div>

      <div class="today">
        <div class="card today-main">
          <div class="eyebrow">TODAY'S QUEST</div>
          <h2 style="margin:.3em 0 .2em">${esc(next.title)}</h2>
          <p class="muted">${esc(next.summary)}</p>
          <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-top:14px">
            <a class="btn" href="#/lesson/${next.id}">进入第 ${next.n} 章</a>
            <span class="pill">${next.minutes} 分钟</span>
            <span class="pill gold">+${next.xp} XP</span>
          </div>
        </div>
        <div class="today-side">
          <div class="card">
            <div class="eyebrow">HOW TO LEARN</div>
            <h3 style="margin:.4em 0 .6em">三步学习法</h3>
            <div class="method"><h4>1 · 先动手，再看公式</h4><p>每个概念都配一个可拖动的实验，先建立直觉。</p></div>
            <div class="method" style="margin-top:12px"><h4>2 · 用自己的话复述</h4><p>每章末尾的「一句话检验」，说不清就是没学会。</p></div>
            <div class="method" style="margin-top:12px"><h4>3 · 在错误中迭代</h4><p>测验做错不可怕，错题解析才是真正的教材。</p></div>
          </div>
        </div>
      </div>

      <div class="section-head">
        <div><div class="eyebrow">THE PATH</div><h2>五个阶段，一条主线</h2>
        <div class="sub">从「知道市场是什么」到「能独立完成一次可信的回测」。阶段按依赖关系排列，不建议跳级。</div></div>
        <a class="btn ghost small" href="#/roadmap">展开路线图</a>
      </div>
      <div class="stage-grid">
        ${Q.stages.map((st, i) => `
          <a class="stage-card" href="#/roadmap">
            <div class="num">STAGE ${String(i + 1).padStart(2, '0')}</div>
            <h3>${esc(st.name)}</h3>
            <p>${esc(st.goal)}</p>
            <div class="bar"><i style="width:${stagePct(st)}%"></i></div>
          </a>`).join('')}
      </div>

      <div class="section-head">
        <div><div class="eyebrow">ACHIEVEMENTS</div><h2>成就墙</h2>
        <div class="sub">完成章节、玩转实验室、连续学习都会解锁徽章。它们不能换钱，但能证明你真的动过手。</div></div>
        <span class="pill">${S.badges.length}/${BADGES.length} 已解锁</span>
      </div>
      <div class="badge-grid">
        ${BADGES.map(b => `<div class="badge ${S.badges.includes(b.id) ? 'on' : ''}" title="${esc(b.desc)}">
          <span class="ico">${b.icon}</span><b>${esc(b.name)}</b><span>${esc(b.desc)}</span>
        </div>`).join('')}
      </div>

      <div class="section-head">
        <div><div class="eyebrow">CHAPTERS</div><h2>课程目录</h2>
        <div class="sub">每章 20–35 分钟，包含概念、公式、代码、案例与 3–6 道测验题。</div></div>
        <span class="pill">${doneCount}/${Q.chapters.length} 已完成</span>
      </div>
      <div class="lesson-grid">
        ${Q.chapters.map(c => lessonCard(c)).join('')}
      </div>

      <div class="section-head">
        <div><div class="eyebrow">SANDBOX</div><h2>先玩，再懂</h2>
        <div class="sub">这几个实验台对应课程里最容易“以为自己懂了”的地方。拖动参数，看结论怎么变。</div></div>
        <a class="btn ghost small" href="#/lab">全部实验</a>
      </div>
      <div class="lab-grid">
        ${Q.labs.slice(0, 3).map(l => labCard(l)).join('')}
      </div>
    `;
  }

  function mascotSVG() {
    return `<svg class="mascot" viewBox="0 0 300 320" role="img" aria-label="小Q：一只盯着行情的机器人">
      <defs>
        <linearGradient id="mg1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1d2c4d"/><stop offset="1" stop-color="#0d1526"/></linearGradient>
        <linearGradient id="mg2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f6b73c"/><stop offset="1" stop-color="#d98a12"/></linearGradient>
      </defs>
      <ellipse cx="150" cy="300" rx="86" ry="12" fill="#000" opacity=".35"/>
      <rect x="96" y="40" width="108" height="40" rx="12" fill="url(#mg1)" stroke="#2c4470"/>
      <path d="M150 40V24" stroke="#f6b73c" stroke-width="4" stroke-linecap="round"/><circle cx="150" cy="18" r="7" fill="#f6b73c"/>
      <rect x="58" y="76" width="184" height="126" rx="26" fill="url(#mg1)" stroke="#2c4470" stroke-width="2"/>
      <rect x="74" y="92" width="152" height="94" rx="14" fill="#070d19" stroke="#1d3050"/>
      <path d="M88 158 L112 132 L132 146 L156 112 L176 126 L206 96" fill="none" stroke="#58d3b0" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="206" cy="96" r="5" fill="#f6b73c"/>
      <circle cx="104" cy="169" r="6" fill="#f6b73c"/><circle cx="196" cy="169" r="6" fill="#f6b73c"/>
      <path d="M132 186 h36" stroke="#f6b73c" stroke-width="5" stroke-linecap="round"/>
      <rect x="82" y="208" width="136" height="66" rx="18" fill="url(#mg1)" stroke="#2c4470" stroke-width="2"/>
      <text x="150" y="252" text-anchor="middle" font-family="Georgia,serif" font-size="34" font-weight="700" fill="#f6b73c">Q</text>
      <path d="M58 130 h-18 M242 130 h18" stroke="#2c4470" stroke-width="8" stroke-linecap="round"/>
      <circle cx="40" cy="130" r="9" fill="#58d3b0"/><circle cx="260" cy="130" r="9" fill="#58d3b0"/>
    </svg>`;
  }

  function lessonCard(c) {
    const done = !!S.done[c.id];
    const q = S.quiz[c.id];
    return `<a class="lesson-card ${done ? 'is-done' : ''}" href="#/lesson/${c.id}">
      ${done ? '<span class="done">已完成</span>' : ''}
      <div class="top"><span class="idx">CH ${String(c.n).padStart(2, '0')}</span>
        <span class="pill ${c.level === '入门' ? 'mint' : c.level === '进阶' ? 'gold' : 'red'}">${c.level}</span></div>
      <h3>${esc(c.title)}</h3>
      <p>${esc(c.summary)}</p>
      <div class="meta"><span>${c.minutes} min</span><span>+${c.xp} XP</span>${q ? `<span>测验 ${q.score}/${q.total}</span>` : ''}</div>
    </a>`;
  }

  /* ---------------- 路线图 ---------------- */
  function renderRoadmap(view) {
    const doneCount = Q.chapters.filter(c => S.done[c.id]).length;
    view.innerHTML = `
      <div class="page-head">
        <div class="eyebrow">ROADMAP</div>
        <h1>学习地图</h1>
        <p>14 章、5 个阶段。每一阶段都有一个“能力目标”——达到它，再进入下一阶段。点击任意章节直接开始。</p>
        <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:16px">
          <span class="pill gold">${doneCount}/${Q.chapters.length} 章完成</span>
          <span class="pill">约 ${Math.round(totalMin / 60)} 小时</span>
          <span class="pill">建议节奏：每天 1 章</span>
        </div>
      </div>
      <div class="roadmap">
        ${Q.stages.map((st, i) => {
          const cs = stageChapters(st); const pct = stagePct(st);
          return `<section class="stage" data-done="${pct === 100 ? 1 : 0}">
            <div class="stage-head">
              <h2>${String(i + 1).padStart(2, '0')} · ${esc(st.name)}</h2>
              <span class="goal">${esc(st.goal)}</span>
              <span class="pill ${pct === 100 ? 'mint' : ''}">${pct}%</span>
            </div>
            <div class="lesson-row">
              ${cs.map(c => `<a class="lesson-mini ${S.done[c.id] ? 'is-done' : ''} ${S.last === c.id ? 'is-active' : ''}" href="#/lesson/${c.id}">
                <span class="dot"></span><span><b>${esc(c.title)}</b><small>CH${String(c.n).padStart(2, '0')} · ${c.minutes} min</small></span>
              </a>`).join('')}
            </div>
          </section>`;
        }).join('')}
      </div>
      <div class="section-head"><div><div class="eyebrow">MILESTONES</div><h2>能力里程碑</h2></div></div>
      <div class="grid g3">
        ${[
          ['能读懂行情', '说清 K 线、复权、T+1、涨跌停与交易成本，能判断一份数据能不能用。'],
          ['能写回测', '把想法翻译成“信号→仓位→成交”，并知道自己的回测可能在哪里骗自己。'],
          ['能评价策略', '用年化、波动、夏普、最大回撤、换手率与容量，而不是只看总收益。'],
          ['能控风险', '按波动率与相关性分配仓位，设止损与最大回撤线，算得清破产概率。'],
          ['能独立研究', '读得懂券商金工报告，能复现一个因子或事件策略，并做样本外检验。']
        ].map(([t, d], i) => `<div class="card"><div class="eyebrow">MILESTONE ${i + 1}</div><h3 style="margin:.4em 0 .4em">${t}</h3><p class="muted" style="margin:0;font-size:13.5px">${d}</p></div>`).join('')}
      </div>
    `;
  }

  /* ---------------- 课文 ---------------- */
  function renderLesson(view, id) {
    const c = chapterById(id);
    if (!c) { view.innerHTML = '<div class="page-head"><h1>找不到这一章</h1><p><a class="btn" href="#/roadmap">返回地图</a></p></div>'; return; }
    const i = chapterIndex(id);
    const prev = Q.chapters[i - 1], next = Q.chapters[i + 1];
    const done = !!S.done[c.id];
    const st = Q.stages.find(s => s.id === c.stage);
    view.innerHTML = `
      <div class="lesson-layout">
        <article>
          <header class="lesson-head">
            <div class="lesson-kicker">
              <span class="eyebrow">CH ${String(c.n).padStart(2, '0')} · ${esc(st ? st.name : '')}</span>
              <span class="pill ${c.level === '入门' ? 'mint' : c.level === '进阶' ? 'gold' : 'red'}">${c.level}</span>
              <span class="pill">${c.minutes} 分钟</span>
              <span class="pill gold">+${c.xp} XP</span>
            </div>
            <h1>${esc(c.title)}</h1>
            <p class="muted" style="font-size:15px;margin:0">${esc(c.subtitle || c.summary)}</p>
          </header>
          <div class="objectives">
            <h4>学完这一章，你应该能够</h4>
            <ul>${c.objectives.map(o => `<li>${esc(o)}</li>`).join('')}</ul>
          </div>
          <div class="prose" id="prose">${c.html}</div>
          ${c.takeaways && c.takeaways.length ? `<div class="takeaways"><h4>带走这几句话</h4><ul>${c.takeaways.map(t => `<li>${esc(t)}</li>`).join('')}</ul></div>` : ''}
          <div id="lessonQuiz"></div>
          <div class="lesson-end-actions">
            <button class="btn" id="markDone">${done ? '✓ 已标记完成' : '标记本章完成'} ${done ? '' : `(+${c.xp} XP)`}</button>
            <a class="btn ghost" href="#/lab">去实验室验证</a>
          </div>
          <div class="lesson-foot">
            ${prev ? `<a class="btn ghost small" href="#/lesson/${prev.id}">← ${esc(prev.title)}</a>` : '<span></span>'}
            ${next ? `<a class="btn ghost small" href="#/lesson/${next.id}">${esc(next.title)} →</a>` : '<span></span>'}
          </div>
        </article>
        <aside class="toc-side">
          <div class="toc-title">本章目录</div>
          <div id="toc"></div>
          <div class="side-progress">
            <div class="ring" id="ring" style="--p:0"><b id="ringTxt">0%</b></div>
            <div class="muted small">阅读进度</div>
          </div>
          <div style="margin-top:16px"><a class="small muted" href="#/roadmap">← 返回学习地图</a></div>
        </aside>
      </div>
    `;

    // TOC + section ids
    const prose = $('#prose');
    const heads = $$('h2', prose);
    heads.forEach((h, k) => {
      h.id = `s-${k + 1}`;
      h.dataset.n = String(k + 1).padStart(2, '0');
    });
    $('#toc').innerHTML = heads.map(h => `<a href="#" data-sec="${h.id}">${esc(h.textContent)}</a>`).join('') ||
      '<div class="muted small">本章无小节</div>';
    $('#toc').onclick = (e) => {
      const a = e.target.closest('a[data-sec]');
      if (!a) return;
      e.preventDefault();
      const el = document.getElementById(a.dataset.sec);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };

    // 挂载互动实验
    $$('.widget[data-lab]', prose).forEach(w => {
      const id = w.dataset.lab;
      const body = $('.widget-body', w);
      if (!body || !window.LABS || !window.LABS[id]) return;
      body.innerHTML = '';
      try { window.LABS[id](body); } catch (err) {
        body.innerHTML = `<div class="callout warn"><p>实验加载失败：${esc(err.message)}</p></div>`;
      }
    });

    // 章节测验
    const quizBox = $('#lessonQuiz');
    if (c.quiz && c.quiz.length) {
      quizBox.innerHTML = `<div class="quiz-block">
        <div class="quiz-head"><b>章节测验</b><span>${c.quiz.length} 题 · 答对 +5 XP</span></div>
        <div class="quiz-body" id="quizBody"></div>
        <div class="quiz-score" id="quizScore"></div>
      </div>`;
      mountQuiz($('#quizBody'), c.quiz, {
        id: c.id,
        onFinish: (score, total) => {
          const prevBest = S.quiz[c.id];
          if (!prevBest || score > prevBest.score) {
            S.quiz[c.id] = { score, total, at: Date.now() };
            save(); checkBadges();
          }
          $('#quizScore').innerHTML = `<span>本次得分 <b style="color:var(--accent)">${score}/${total}</b> · 最佳 ${Math.max(score, prevBest ? prevBest.score : 0)}/${total}</span>
            <button class="btn small ghost" id="retryQuiz">再试一次</button>`;
          $('#retryQuiz').onclick = () => { quizBox.querySelector('.quiz-body').innerHTML = ''; renderLesson($('#view'), id); };
        }
      });
    }

    $('#markDone').onclick = () => {
      if (!S.done[c.id]) {
        S.done[c.id] = Date.now(); S.xp += c.xp; save();
        confetti(); paintHUD(); checkBadges();
        toast(`<b>完成第 ${c.n} 章</b> +${c.xp} XP`);
        $('#markDone').textContent = '✓ 已标记完成';
        $('#markDone').classList.add('done');
        if (next) toast(`下一章：<b>${esc(next.title)}</b>`, 3200);
      } else {
        toast('这一章已经完成啦');
      }
    };

    // 阅读进度
    const ring = $('#ring'), ringTxt = $('#ringTxt');
    const onScroll = () => {
      const r = prose.getBoundingClientRect();
      const total = r.height - innerHeight * .5;
      const p = Math.max(0, Math.min(1, (innerHeight * .4 - r.top) / Math.max(1, total)));
      $('#readbarFill').style.width = `${Math.round(p * 100)}%`;
      ring.style.setProperty('--p', Math.round(p * 100));
      ringTxt.textContent = `${Math.round(p * 100)}%`;
      // active TOC
      let active = null;
      for (const h of heads) if (h.getBoundingClientRect().top < 140) active = h;
      $$('#toc a').forEach(a => a.classList.toggle('active', active && a.dataset.sec === active.id));
    };
    window.removeEventListener('scroll', window.__qqScroll || (() => {}));
    window.__qqScroll = onScroll;
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }

  /* ---------------- 测验引擎 ---------------- */
  function mountQuiz(root, questions, opts) {
    const state = { answered: 0, score: 0 };
    root.innerHTML = questions.map((q, qi) => `
      <div class="q-item" data-q="${qi}">
        <div class="q-stem"><span class="qno">Q${qi + 1}</span>${esc(q.q)}</div>
        <div class="q-opts">
          ${q.opts.map((o, oi) => `<button class="q-opt" data-qi="${qi}" data-oi="${oi}"><span class="k">${'ABCDEF'[oi]}</span><span>${esc(o)}</span></button>`).join('')}
        </div>
        <div class="q-explain">${esc(q.why || '')}</div>
      </div>`).join('');

    root.onclick = (e) => {
      const btn = e.target.closest('.q-opt'); if (!btn) return;
      const qi = +btn.dataset.qi, oi = +btn.dataset.oi;
      const item = root.querySelector(`.q-item[data-q="${qi}"]`);
      if (item.dataset.done) return;
      item.dataset.done = '1';
      const q = questions[qi];
      const optEls = $$('.q-opt', item);
      optEls.forEach(o => o.disabled = true);
      const correct = oi === q.a;
      if (correct) { btn.classList.add('correct'); state.score++; }
      else { btn.classList.add('wrong'); optEls[q.a].classList.add('correct'); }
      item.querySelector('.q-explain').classList.add('show');
      state.answered++;
      if (state.answered === questions.length) {
        if (opts && opts.onFinish) opts.onFinish(state.score, questions.length);
        if (state.score / questions.length >= .8) confetti();
      }
      save();
    };
  }

  /* ---------------- 实验室页 ---------------- */
  function labCard(l) {
    return `<a class="card lab-card" href="#/lab/${l.id}" data-lab="${l.id}">
      <div class="lab-ico">${l.icon || '⚗️'}</div>
      <h3>${esc(l.name)}</h3>
      <p>${esc(l.desc)}</p>
      <div class="go">打开实验 →</div>
    </a>`;
  }
  function renderLabPage(view, arg) {
    view.innerHTML = `
      <div class="page-head">
        <div class="eyebrow">SANDBOX</div>
        <h1>策略实验室</h1>
        <p>所有实验都在本地浏览器里运行，参数随便拖，不会影响任何真实账户。目标是建立“参数—结果”的肌肉记忆：你会亲眼看到，同一个策略换个参数，结论可以完全相反。</p>
        <div style="display:flex;gap:10px;margin-top:14px;flex-wrap:wrap">
          <span class="pill gold">${Object.keys(S.labs).length}/${Q.labs.length} 已体验</span>
          <span class="pill">无需联网</span>
        </div>
      </div>
      <div class="lab-grid">${Q.labs.map(l => labCard(l)).join('')}</div>
    `;
    if (arg) {
      const l = Q.labs.find(x => x.id === arg);
      if (l) openLab(l.id);
    }
  }

  /* ---------------- 测验页 ---------------- */
  function allQuestions() {
    return Q.chapters.flatMap(c => (c.quiz || []).map(q => ({ ...q, from: c.title })));
  }
  function renderQuizPage(view) {
    const qs = allQuestions();
    const best = Math.max(0, ...Object.values(S.quiz).map(x => x.total ? x.score / x.total : 0));
    view.innerHTML = `
      <div class="quiz-hero">
        <div>
          <div class="eyebrow">CHALLENGE</div>
          <h1>闯关测验</h1>
          <p class="muted">从全部 ${qs.length} 道题中随机抽 20 道。答对一题 +5 XP，正确率 80% 以上解锁「答题高手」。做错不扣分，但请把解析读完。</p>
        </div>
        ${mascotSVG().replace('class="mascot"', 'class="mascot" style="width:180px"')}
      </div>
      <div class="quiz-stats">
        <div class="quiz-stat"><b>${Object.keys(S.quiz).length}</b><span>已完成的章节测验</span></div>
        <div class="quiz-stat"><b>${Math.round(best * 100)}%</b><span>单章最佳正确率</span></div>
        <div class="quiz-stat"><b>${S.xp}</b><span>累计 XP</span></div>
      </div>
      <div style="display:flex;gap:10px;flex-wrap:wrap;margin:10px 0 24px">
        <button class="btn" id="startExam">开始随机测验（20 题）</button>
        <a class="btn ghost" href="#/roadmap">先补课</a>
      </div>
      <div id="examArea"></div>
      <div class="section-head"><div><div class="eyebrow">CHAPTER QUIZZES</div><h2>按章练习</h2></div></div>
      <div class="grid g3">
        ${Q.chapters.map(c => `<a class="card hoverable" href="#/lesson/${c.id}">
          <div class="eyebrow">CH ${String(c.n).padStart(2, '0')}</div>
          <h3 style="font-size:16px;margin:.4em 0 .3em">${esc(c.title)}</h3>
          <div class="muted small">${(c.quiz || []).length} 题 ${S.quiz[c.id] ? `· 最佳 ${S.quiz[c.id].score}/${S.quiz[c.id].total}` : '· 未作答'}</div>
        </a>`).join('')}
      </div>
    `;
    $('#startExam').onclick = () => startExam();
    function startExam() {
      const pick = shuffle(qs).slice(0, Math.min(20, qs.length));
      const area = $('#examArea');
      area.innerHTML = `<div class="quiz-block">
        <div class="quiz-head"><b>随机挑战 · ${pick.length} 题</b><span>满分 ${pick.length * 5} XP</span></div>
        <div class="quiz-body" id="examBody"></div>
        <div class="quiz-score" id="examScore"></div>
      </div>`;
      mountQuiz($('#examBody'), pick, {
        onFinish: (score, total) => {
          const xp = score * 5;
          S.xp += xp; S.exam = { score, total, at: Date.now() }; save(); paintHUD(); checkBadges();
          $('#examScore').innerHTML = `<span>得分 <b style="color:var(--accent)">${score}/${total}</b> · 获得 ${xp} XP</span>
            <button class="btn small ghost" id="again">再来一轮</button>`;
          $('#again').onclick = startExam;
          if (score / total >= .8) { confetti(); toast('<b>漂亮！</b>正确率超过 80%'); }
        }
      });
    }
  }

  function shuffle(a) {
    const b = a.slice();
    for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; }
    return b;
  }

  /* ---------------- 词典 ---------------- */
  function renderGlossaryPage(view) {
    view.innerHTML = `
      <div class="page-head">
        <div class="eyebrow">GLOSSARY</div>
        <h1>量化词典</h1>
        <p>遇到看不懂的词，先来这里。每个词条都给一个“人话解释”，而不是复制教科书。</p>
      </div>
      <div class="glossary-search">
        <input id="glossaryInput" type="search" placeholder="搜索术语，如：夏普、回撤、协整、隐含波动率……">
        <span class="pill" id="termCount">${Q.glossary.length} 个词条</span>
      </div>
      <div class="glossary-list" id="glossaryList"></div>
    `;
    const list = $('#glossaryList');
    function paint(kw = '') {
      const k = kw.trim().toLowerCase();
      const arr = Q.glossary.filter(g => !k || (g.term + (g.en || '') + g.def).toLowerCase().includes(k));
      list.innerHTML = arr.map(g => `<div class="term"><b>${esc(g.term)}<span class="en">${esc(g.en || '')}</span></b><p>${esc(g.def)}</p></div>`).join('') ||
        '<div class="muted" style="padding:20px">没有找到这个词，换个说法试试。</div>';
      $('#termCount').textContent = `${arr.length} 个词条`;
    }
    paint();
    $('#glossaryInput').oninput = (e) => paint(e.target.value);
  }

  /* ---------------- 知识星图 ---------------- */
  function renderMapPage(view) {
    const cats = ['全部', ...Array.from(new Set(Q.articles.map(a => a.category)))];
    view.innerHTML = `
      <div class="page-head">
        <div class="eyebrow">KNOWLEDGE MAP</div>
        <h1>知识星图</h1>
        <p>这里索引了源项目全部 177 篇有正文的资料。课程是“主干”，这些文章是“枝叶”——想深入某个主题时，按分类筛选，点开可回到原文（需联网访问 GitHub）。</p>
      </div>
      <div class="map-filters" id="mapFilters">
        ${cats.map((c, i) => `<button class="quiz-tab ${i === 0 ? 'active' : ''}" data-cat="${esc(c)}">${esc(c)}</button>`).join('')}
      </div>
      <div class="map-grid" id="mapGrid"></div>
    `;
    function paint(cat) {
      const arr = Q.articles.filter(a => cat === '全部' || a.category === cat);
      $('#mapGrid').innerHTML = arr.map(a => `<a class="map-item" href="https://github.com/apachecn/quant-learning/blob/master/docs/${encodeURIComponent(a.file)}" target="_blank" rel="noopener" title="打开原文">
        <div class="tagline">${esc(a.category)} · ${esc(a.difficulty || '')}</div>
        <b>${esc(a.title)}</b>
        <span>${esc(a.one_line)}</span>
      </a>`).join('');
    }
    paint('全部');
    $('#mapFilters').onclick = (e) => {
      const b = e.target.closest('button'); if (!b) return;
      $$('#mapFilters button').forEach(x => x.classList.toggle('active', x === b));
      paint(b.dataset.cat);
    };
  }

  function renderAbout(view) {
    view.innerHTML = `<div class="page-head"><div class="eyebrow">ABOUT</div><h1>关于本站</h1>
      <p>本网站是一门面向零基础学习者的量化交易互动课程，内容依据开源项目 <a href="https://github.com/apachecn/quant-learning" target="_blank" rel="noopener">apachecn/quant-learning</a> 整理，并重新组织为 14 章的学习路径。</p>
      <div class="grid g2" style="margin-top:30px">
        <div class="card"><h3>课程设计</h3><p class="muted small">先建立风险与数据的直觉，再学策略。所有公式都配可操作的实验；所有策略都强调失效条件与回测偏差。</p></div>
        <div class="card"><h3>免责声明</h3><p class="muted small">本站内容仅用于学习与研究，不构成投资建议。历史回测不代表未来收益，任何策略都可能亏损。</p></div>
        <div class="card"><h3>离线使用</h3><p class="muted small">整个站点是纯静态文件，直接双击 index.html 即可，无需联网、无需安装。学习进度保存在当前浏览器。</p></div>
        <div class="card"><h3>许可</h3><p class="muted small">源项目采用 CC BY-NC-SA 4.0；本站为学习用途的二次整理。</p></div>
      </div></div>`;
  }

  /* ---------------- 搜索 ---------------- */
  function buildSearchIndex() {
    const idx = [];
    Q.chapters.forEach(c => idx.push({ t: c.title, s: `第 ${c.n} 章 · ${c.summary}`, href: `#/lesson/${c.id}`, k: 'chapter' }));
    Q.glossary.forEach(g => idx.push({ t: g.term, s: g.def, href: '#/glossary', k: 'term' }));
    Q.articles.forEach(a => idx.push({ t: a.title, s: a.one_line, href: `https://github.com/apachecn/quant-learning/blob/master/docs/${encodeURIComponent(a.file)}`, k: 'article', ext: true }));
    return idx;
  }
  let SIDX = null;
  function openSearch() {
    if (!SIDX) SIDX = buildSearchIndex();
    $('#searchPanel').hidden = false;
    const inp = $('#searchInput');
    inp.value = ''; inp.focus(); paintSearch('');
  }
  function closeSearch() { $('#searchPanel').hidden = true; }
  function paintSearch(q) {
    const k = q.trim().toLowerCase();
    const arr = SIDX.filter(x => !k || (x.t + x.s).toLowerCase().includes(k)).slice(0, 20);
    const box = $('#searchResults');
    box.innerHTML = arr.length ? arr.map((x, i) => `<a href="${x.href}" class="${i === 0 ? 'sel' : ''}" ${x.ext ? 'target="_blank" rel="noopener"' : ''}>
      <b>${esc(x.t)}</b><span>${esc((x.s || '').slice(0, 80))}</span></a>`).join('')
      : '<div class="empty">没有结果，试试「夏普」「回测」「布林」。</div>';
    box.querySelectorAll('a').forEach(a => a.onclick = () => closeSearch());
  }
  function initSearch() {
    $('#searchBtn').onclick = openSearch;
    $('#searchInput').oninput = (e) => paintSearch(e.target.value);
    $('#searchPanel').onclick = (e) => { if (e.target.id === 'searchPanel') closeSearch(); };
    document.addEventListener('keydown', (e) => {
      const tag = (e.target.tagName || '').toLowerCase();
      if (e.key === '/' && tag !== 'input' && tag !== 'textarea') { e.preventDefault(); openSearch(); }
      if (e.key === 'Escape') { closeSearch(); closeLab(); }
      if (!$('#searchPanel').hidden) {
        const links = $$('#searchResults a');
        let i = links.findIndex(a => a.classList.contains('sel'));
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault();
          links.forEach(a => a.classList.remove('sel'));
          i = (i + (e.key === 'ArrowDown' ? 1 : links.length - 1)) % Math.max(1, links.length);
          if (links[i]) { links[i].classList.add('sel'); links[i].scrollIntoView({ block: 'nearest' }); }
        }
        if (e.key === 'Enter' && links[i]) { links[i].click(); if (links[i].target) closeSearch(); }
      }
    });
  }

  /* ---------------- 实验室弹层 ---------------- */
  let activeLab = null;
  function openLab(id) {
    const l = Q.labs.find(x => x.id === id); if (!l) return;
    activeLab = l;
    const body = $('#labBody');
    body.innerHTML = `<button class="icon-btn lab-close" id="labClose" aria-label="关闭">✕</button>
      <h2 class="lab-title">${l.icon} ${esc(l.name)}</h2>
      <div class="lab-sub">${esc(l.desc)}</div>
      <div id="labMount"></div>`;
    $('#labPanel').hidden = false;
    document.body.style.overflow = 'hidden';
    $('#labClose').onclick = closeLab;
    if (!S.labs[id]) { S.labs[id] = Date.now(); S.xp += 10; save(); paintHUD(); checkBadges(); }
    try { window.LABS[id]($('#labMount')); }
    catch (err) { $('#labMount').innerHTML = `<div class="callout warn"><p>实验加载失败：${esc(err.message)}</p></div>`; }
  }
  function closeLab() {
    $('#labPanel').hidden = true;
    document.body.style.overflow = '';
    activeLab = null;
    if (parseHash().name === 'lab' && parseHash().arg) history.replaceState(null, '', '#/lab');
  }

  /* ---------------- 启动 ---------------- */
  function boot() {
    const qs = new URLSearchParams(location.search);
    if (qs.get('theme') === 'paper' || qs.get('theme') === 'ink') S.theme = qs.get('theme');
    document.documentElement.dataset.theme = S.theme === 'paper' ? 'paper' : 'ink';
    paintHUD(); touchDay(); checkBadges();
    initSearch();
    $('#themeBtn').onclick = () => {
      S.theme = S.theme === 'paper' ? 'ink' : 'paper'; save();
      document.documentElement.dataset.theme = S.theme;
    };
    $('#menuBtn').onclick = () => $('#mainnav').classList.toggle('open');
    $('#labPanel').onclick = (e) => { if (e.target.id === 'labPanel') closeLab(); };
    const skip = $('#skipLink');
    if (skip) skip.onclick = (e) => { e.preventDefault(); $('#view').focus(); $('#view').scrollIntoView(); };
    route();
  }
  document.addEventListener('DOMContentLoaded', boot);
  if (document.readyState === 'interactive' || document.readyState === 'complete') boot();
})();
