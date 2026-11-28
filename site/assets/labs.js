/* 量化交易训练营 · 互动实验室（纯 Canvas，无依赖） */
(function () {
  'use strict';
  const LABS = {};
  const $ = (s, r = document) => r.querySelector(s);
  const fmt = (n, d = 2) => (isFinite(n) ? Number(n).toFixed(d) : '—');
  const pct = (n, d = 1) => (isFinite(n) ? (n * 100).toFixed(d) + '%' : '—');

  /* ---------- 工具 ---------- */
  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      let t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function gauss(r) {
    let u = 0, v = 0;
    while (u === 0) u = r();
    while (v === 0) v = r();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }
  function setup(canvas, h) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = canvas.parentElement.clientWidth - 20;
    canvas.style.width = '100%';
    canvas.style.height = h + 'px';
    canvas.width = Math.max(200, w) * dpr;
    canvas.height = h * dpr;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx, w: Math.max(200, w), h };
  }
  function colors() {
    const css = getComputedStyle(document.documentElement);
    const dark = document.documentElement.dataset.theme !== 'paper';
    return {
      grid: dark ? 'rgba(150,175,220,.12)' : 'rgba(60,50,30,.12)',
      text: dark ? '#8fa0c2' : '#5f6b82',
      ink: dark ? '#e9eefb' : '#20293a',
      accent: dark ? '#f6b73c' : '#b45309',
      mint: dark ? '#58d3b0' : '#0f766e',
      blue: dark ? '#7aa2ff' : '#3557a8',
      red: dark ? '#ff7b7b' : '#b91c1c',
      bg: dark ? '#070c17' : '#fffdf7'
    };
  }
  function axes(ctx, box, xr, yr, opt = {}) {
    const c = colors();
    const { x, y, w, h } = box;
    ctx.save();
    ctx.strokeStyle = c.grid; ctx.lineWidth = 1; ctx.fillStyle = c.text;
    ctx.font = '10px ui-monospace,Consolas,monospace';
    const ny = opt.ny || 4, nx = opt.nx || 5;
    for (let i = 0; i <= ny; i++) {
      const yy = y + h - h * i / ny;
      ctx.beginPath(); ctx.moveTo(x, yy); ctx.lineTo(x + w, yy); ctx.stroke();
      const val = yr[0] + (yr[1] - yr[0]) * i / ny;
      ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
      ctx.fillText(opt.fmtY ? opt.fmtY(val) : val.toFixed(2), x - 6, yy);
    }
    for (let i = 0; i <= nx; i++) {
      const xx = x + w * i / nx;
      ctx.beginPath(); ctx.moveTo(xx, y); ctx.lineTo(xx, y + h); ctx.stroke();
      const val = xr[0] + (xr[1] - xr[0]) * i / nx;
      ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      ctx.fillText(opt.fmtX ? opt.fmtX(val) : val.toFixed(0), xx, y + h + 5);
    }
    ctx.restore();
  }
  function line(ctx, pts, box, xr, yr, color, width = 2, dash) {
    if (!pts.length) return;
    ctx.save();
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    if (dash) ctx.setLineDash(dash);
    ctx.beginPath();
    pts.forEach((p, i) => {
      const X = box.x + box.w * (p[0] - xr[0]) / (xr[1] - xr[0]);
      const Y = box.y + box.h - box.h * (p[1] - yr[0]) / (yr[1] - yr[0]);
      i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y);
    });
    ctx.stroke(); ctx.restore();
  }
  function panel(html) {
    const d = document.createElement('div');
    d.className = 'lab-ui';
    d.innerHTML = html;
    return d;
  }

  /* ---------- 1. 复利与波动 ---------- */
  LABS.compound = function (root) {
    root.innerHTML = `
      <div class="lab-ui">
        <div class="lab-controls">
          <div class="ctrl"><label>初始资金（万元）<b id="cInitV">10</b></label><input type="range" id="cInit" min="1" max="200" step="1" value="10"></div>
          <div class="ctrl"><label>年化收益<b id="cRetV">8%</b></label><input type="range" id="cRet" min="-10" max="25" step="1" value="8"></div>
          <div class="ctrl"><label>年化波动<b id="cVolV">20%</b></label><input type="range" id="cVol" min="0" max="60" step="1" value="20"></div>
          <div class="ctrl"><label>投资年限<b id="cYrV">20 年</b></label><input type="range" id="cYr" min="1" max="40" step="1" value="20"></div>
          <div class="ctrl"><label>每月追加（元）<b id="cAddV">0</b></label><input type="range" id="cAdd" min="0" max="20000" step="500" value="0"></div>
          <div class="ctrl"><label>模拟路径数<b id="cPathV">200</b></label><input type="range" id="cPath" min="50" max="1000" step="50" value="200"></div>
          <div class="muted" style="font-size:12px;line-height:1.7">模型：几何布朗运动，年化收益按对数收益口径。每一次“重置随机种子”都会得到一批新的平行宇宙。</div>
          <button class="btn small ghost" id="cSeed">换一批平行宇宙</button>
        </div>
        <div>
          <div class="lab-canvas-wrap"><canvas id="cCv"></canvas></div>
          <div class="lab-stats" id="cStats"></div>
          <div class="lab-note">看两件事：<b>中位数路径</b>和<b>亏损概率</b>。收益从 8% 提到 15%，中位数翻很多倍；但波动从 20% 提到 50%，亏损概率也会明显上升。复利不是免费的。</div>
        </div>
      </div>`;
    let seed = 12345;
    const cv = $('#cCv', root);
    function draw() {
      const init = +$('#cInit', root).value * 10000;
      const ret = +$('#cRet', root).value / 100;
      const vol = +$('#cVol', root).value / 100;
      const years = +$('#cYr', root).value;
      const add = +$('#cAdd', root).value;
      const paths = +$('#cPath', root).value;
      $('#cInitV', root).textContent = (+$('#cInit', root).value);
      $('#cRetV', root).textContent = (ret * 100).toFixed(0) + '%';
      $('#cVolV', root).textContent = (vol * 100).toFixed(0) + '%';
      $('#cYrV', root).textContent = years + ' 年';
      $('#cAddV', root).textContent = add.toLocaleString();

      const { ctx, w, h } = setup(cv, 320);
      const c = colors();
      ctx.clearRect(0, 0, w, h);
      const box = { x: 52, y: 14, w: w - 70, h: h - 46 };
      const months = years * 12;
      const r = rng(seed);
      const mu = Math.log(1 + ret);
      const dt = 1 / 12;
      const all = [];
      let medFinal = 0, loss = 0, mddArr = [];
      for (let p = 0; p < paths; p++) {
        let v = init, peak = init, mdd = 0;
        const pts = [[0, v]];
        for (let m = 1; m <= months; m++) {
          const shock = Math.exp((mu - vol * vol / 2) * dt + vol * Math.sqrt(dt) * gauss(r));
          v = v * shock + add;
          peak = Math.max(peak, v);
          mdd = Math.max(mdd, 1 - v / peak);
          pts.push([m, v]);
        }
        all.push(pts);
        mddArr.push(mdd);
        if (v < init + add * months) loss++;
        medFinal += v;
      }
      medFinal /= paths;
      const maxY = Math.max(...all.map(p => Math.max(...p.map(x => x[1]))));
      const minY = 0;
      // 画所有路径
      all.forEach(pts => line(ctx, pts, box, [0, months], [minY, maxY], c.blue + '22', 1));
      // 中位数路径
      const med = [];
      for (let m = 0; m <= months; m++) {
        const vals = all.map(p => p[m][1]).sort((a, b) => a - b);
        med.push([m, vals[Math.floor(vals.length / 2)]]);
      }
      line(ctx, med, box, [0, months], [minY, maxY], c.accent, 2.6);
      axes(ctx, box, [0, years], [minY, maxY], {
        fmtX: v => v.toFixed(0) + '年',
        fmtY: v => (v / 10000).toFixed(0) + '万',
        nx: Math.min(10, years), ny: 4
      });
      // 图例
      ctx.fillStyle = c.accent; ctx.font = '11px sans-serif'; ctx.textAlign = 'left';
      ctx.fillText('■ 中位数路径', box.x + 8, box.y + 14);
      ctx.fillStyle = c.blue + '99'; ctx.fillText('■ 单条模拟路径', box.x + 100, box.y + 14);

      const avgMdd = mddArr.reduce((a, b) => a + b, 0) / mddArr.length;
      const sorted = all.map(p => p[months][1]).sort((a, b) => a - b);
      $('#cStats', root).innerHTML = `
        <div class="lab-stat"><span>中位数终值</span><b>${(sorted[Math.floor(paths / 2)] / 10000).toFixed(1)} 万</b></div>
        <div class="lab-stat"><span>亏损概率</span><b style="color:${loss / paths > .35 ? c.red : c.mint}">${pct(loss / paths, 0)}</b></div>
        <div class="lab-stat"><span>平均最大回撤</span><b>${pct(avgMdd, 0)}</b></div>
        <div class="lab-stat"><span>5% 分位终值</span><b>${(sorted[Math.floor(paths * .05)] / 10000).toFixed(1)} 万</b></div>`;
    }
    root.querySelectorAll('input').forEach(i => i.addEventListener('input', draw));
    $('#cSeed', root).onclick = () => { seed = Math.floor(Math.random() * 1e9); draw(); };
    draw();
    window.addEventListener('resize', () => draw(), { once: true });
  };

  /* ---------- 2. 双均线 ---------- */
  function priceSeries(seed, n, drift = 0.00035, vol = 0.014) {
    const r = rng(seed);
    const out = [100];
    for (let i = 1; i < n; i++) {
      // 让趋势阶段性切换，制造震荡与单边
      const regime = Math.floor(i / 90) % 3;
      const d = regime === 0 ? drift : regime === 1 ? -drift * .7 : drift * .2;
      out.push(out[i - 1] * Math.exp(d + vol * gauss(r)));
    }
    return out;
  }
  function sma(arr, n, i) {
    if (i < n - 1) return null;
    let s = 0; for (let k = i - n + 1; k <= i; k++) s += arr[k];
    return s / n;
  }
  LABS.ma = function (root) {
    root.innerHTML = `
      <div class="lab-ui">
        <div class="lab-controls">
          <div class="ctrl"><label>快线周期<b id="mFastV">5</b></label><input type="range" id="mFast" min="2" max="40" step="1" value="5"></div>
          <div class="ctrl"><label>慢线周期<b id="mSlowV">20</b></label><input type="range" id="mSlow" min="5" max="120" step="1" value="20"></div>
          <div class="ctrl"><label>单边交易成本<b id="mCostV">0.1%</b></label><input type="range" id="mCost" min="0" max="1" step="0.05" value="0.1"></div>
          <div class="ctrl"><label>行情随机种子<b id="mSeedV">7</b></label><input type="range" id="mSeed" min="1" max="60" step="1" value="7"></div>
          <div class="muted" style="font-size:12px;line-height:1.7">信号在<b>收盘后</b>产生，第二天开盘成交——这是回测里最容易被忽略的一行代码。</div>
          <button class="btn small ghost" id="mNew">换一段行情</button>
        </div>
        <div>
          <div class="lab-canvas-wrap"><canvas id="mCv"></canvas></div>
          <div class="lab-stats" id="mStats"></div>
          <div class="lab-note" id="mNote"></div>
        </div>
      </div>`;
    let seed = 7;
    const cv = $('#mCv', root);
    function draw() {
      const fast = +$('#mFast', root).value, slow = +$('#mSlow', root).value;
      const cost = +$('#mCost', root).value / 100;
      $('#mFastV', root).textContent = fast;
      $('#mSlowV', root).textContent = slow;
      $('#mCostV', root).textContent = (cost * 100).toFixed(2) + '%';
      $('#mSeedV', root).textContent = seed;
      const n = 420;
      const px = priceSeries(seed, n);
      const { ctx, w, h } = setup(cv, 360);
      const c = colors();
      ctx.clearRect(0, 0, w, h);
      const priceBox = { x: 48, y: 12, w: w - 64, h: 190 };
      const eqBox = { x: 48, y: 240, w: w - 64, h: 100 };
      const lo = Math.min(...px) * .97, hi = Math.max(...px) * 1.03;

      // 均线
      const f = [], s = [];
      for (let i = 0; i < n; i++) {
        const a = sma(px, fast, i), b = sma(px, slow, i);
        if (a != null) f.push([i, a]);
        if (b != null) s.push([i, b]);
      }
      line(ctx, px.map((v, i) => [i, v]), priceBox, [0, n], [lo, hi], c.text + '88', 1.4);
      line(ctx, f, priceBox, [0, n], [lo, hi], c.accent, 1.6);
      line(ctx, s, priceBox, [0, n], [lo, hi], c.blue, 1.6);
      axes(ctx, priceBox, [0, n], [lo, hi], { fmtX: v => '第' + v.toFixed(0) + '天', ny: 3, nx: 6 });

      // 交易
      let pos = 0, equity = 1, peak = 1, mdd = 0, trades = 0, wins = 0, entry = 0;
      const eq = [[0, 1]];
      const marks = [];
      for (let i = slow + 1; i < n; i++) {
        const a1 = sma(px, fast, i - 1), b1 = sma(px, slow, i - 1);
        const a0 = sma(px, fast, i - 2), b0 = sma(px, slow, i - 2);
        if (a1 == null || b1 == null || a0 == null || b0 == null) { eq.push([i, equity]); continue; }
        const crossUp = a0 <= b0 && a1 > b1;
        const crossDn = a0 >= b0 && a1 < b1;
        const ret = px[i] / px[i - 1] - 1;
        if (crossUp && !pos) { pos = 1; equity *= (1 - cost); entry = px[i]; trades++; marks.push([i, px[i], 1]); }
        else if (crossDn && pos) { pos = 0; equity *= (1 - cost); if (px[i] > entry) wins++; marks.push([i, px[i], -1]); }
        if (pos) equity *= (1 + ret);
        peak = Math.max(peak, equity);
        mdd = Math.max(mdd, 1 - equity / peak);
        eq.push([i, equity]);
      }
      const bh = px[n - 1] / px[0];
      const maxEq = Math.max(...eq.map(p => p[1]), 1.02), minEq = Math.min(...eq.map(p => p[1]), .98);
      line(ctx, eq, eqBox, [0, n], [minEq, maxEq], c.mint, 2);
      // 基准
      const bhPts = px.map((v, i) => [i, v / px[0]]);
      line(ctx, bhPts, eqBox, [0, n], [minEq, maxEq], c.text + '66', 1, [4, 4]);
      axes(ctx, eqBox, [0, n], [minEq, maxEq], { fmtX: () => '', ny: 2, nx: 6, fmtY: v => v.toFixed(1) + 'x' });

      // 标记
      marks.forEach(([i, p, dir]) => {
        const X = priceBox.x + priceBox.w * i / n;
        const Y = priceBox.y + priceBox.h - priceBox.h * (p - lo) / (hi - lo);
        ctx.fillStyle = dir > 0 ? c.mint : c.red;
        ctx.beginPath(); ctx.arc(X, Y, 3.4, 0, 7); ctx.fill();
      });

      const totalRet = equity - 1;
      const years = n / 252;
      const ann = Math.pow(equity, 1 / years) - 1;
      const rets = [];
      for (let i = 1; i < eq.length; i++) rets.push(eq[i][1] / eq[i - 1][1] - 1);
      const mean = rets.reduce((a, b) => a + b, 0) / rets.length;
      const sd = Math.sqrt(rets.reduce((a, b) => a + (b - mean) ** 2, 0) / rets.length);
      const sharpe = sd ? (mean / sd) * Math.sqrt(252) : 0;
      const winRate = trades ? wins / trades : 0;
      $('#mStats', root).innerHTML = `
        <div class="lab-stat"><span>策略累计</span><b style="color:${totalRet >= 0 ? c.mint : c.red}">${pct(totalRet, 1)}</b></div>
        <div class="lab-stat"><span>买入持有</span><b>${pct(bh - 1, 1)}</b></div>
        <div class="lab-stat"><span>最大回撤</span><b style="color:${c.red}">${pct(mdd, 1)}</b></div>
        <div class="lab-stat"><span>夏普 / 交易</span><b>${sharpe > 0 ? '+' : ''}${fmt(Math.max(-9.9, Math.min(9.9, sharpe)), 2)} / ${trades}</b></div>`;
      $('#mNote', root).innerHTML = `胜率 ${pct(winRate, 0)}。把慢线从 20 拖到 60，你会发现交易次数骤降、回撤通常也下降——但收益未必更高。参数没有“最优”，只有“在某段行情里最优”。`;
    }
    root.querySelectorAll('input').forEach(i => i.addEventListener('input', draw));
    $('#mNew', root).onclick = () => { seed = 1 + Math.floor(Math.random() * 60); $('#mSeed', root).value = seed; draw(); };
    draw();
    window.addEventListener('resize', () => draw(), { once: true });
  };

  /* ---------- 3. 布林带 ---------- */
  LABS.boll = function (root) {
    root.innerHTML = `
      <div class="lab-ui">
        <div class="lab-controls">
          <div class="ctrl"><label>均线窗口<b id="bWinV">20</b></label><input type="range" id="bWin" min="5" max="60" step="1" value="20"></div>
          <div class="ctrl"><label>标准差倍数 k<b id="bKV">2.0</b></label><input type="range" id="bK" min="0.5" max="3" step="0.1" value="2"></div>
          <div class="ctrl"><label>行情波动<b id="bVolV">1.4%</b></label><input type="range" id="bVol" min="0.3" max="3" step="0.1" value="1.4"></div>
          <div class="muted" style="font-size:12px;line-height:1.7">布林带不预测方向，它只回答：<b>当前价格相对近期均值，偏离了几个标准差？</b></div>
        </div>
        <div>
          <div class="lab-canvas-wrap"><canvas id="bCv"></canvas></div>
          <div class="lab-stats" id="bStats"></div>
          <div class="lab-note">带宽收窄（挤压）说明波动率处于低位，往往预示后续波动放大，但<b>方向未知</b>。很多人把“突破”当成方向，其实只是波动率的均值回归。</div>
        </div>
      </div>`;
    const cv = $('#bCv', root);
    function draw() {
      const win = +$('#bWin', root).value, k = +$('#bK', root).value, vol = +$('#bVol', root).value / 100;
      $('#bWinV', root).textContent = win;
      $('#bKV', root).textContent = k.toFixed(1);
      $('#bVolV', root).textContent = (vol * 100).toFixed(1) + '%';
      const n = 260;
      const px = priceSeries(99, n, 0.0002, vol);
      const { ctx, w, h } = setup(cv, 320);
      const c = colors();
      ctx.clearRect(0, 0, w, h);
      const box = { x: 48, y: 14, w: w - 64, h: 250 };
      const mid = [], up = [], dn = [];
      for (let i = win - 1; i < n; i++) {
        const arr = px.slice(i - win + 1, i + 1);
        const m = arr.reduce((a, b) => a + b, 0) / win;
        const sd = Math.sqrt(arr.reduce((a, b) => a + (b - m) ** 2, 0) / win);
        mid.push([i, m]); up.push([i, m + k * sd]); dn.push([i, m - k * sd]);
      }
      const all = [...up.map(p => p[1]), ...dn.map(p => p[1]), ...px];
      const lo = Math.min(...all) * .99, hi = Math.max(...all) * 1.01;
      // 通道填充
      ctx.save();
      ctx.beginPath();
      up.forEach((p, i) => { const X = box.x + box.w * p[0] / n, Y = box.y + box.h - box.h * (p[1] - lo) / (hi - lo); i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y); });
      for (let i = dn.length - 1; i >= 0; i--) { const p = dn[i]; const X = box.x + box.w * p[0] / n, Y = box.y + box.h - box.h * (p[1] - lo) / (hi - lo); ctx.lineTo(X, Y); }
      ctx.closePath(); ctx.fillStyle = c.blue + '14'; ctx.fill(); ctx.restore();
      line(ctx, px.map((v, i) => [i, v]), box, [0, n], [lo, hi], c.ink, 1.6);
      line(ctx, up, box, [0, n], [lo, hi], c.accent + 'cc', 1.2);
      line(ctx, dn, box, [0, n], [lo, hi], c.accent + 'cc', 1.2);
      line(ctx, mid, box, [0, n], [lo, hi], c.blue, 1.4, [5, 4]);
      axes(ctx, box, [0, n], [lo, hi], { fmtX: v => v.toFixed(0), ny: 3, nx: 6 });
      let hitsUp = 0, hitsDn = 0;
      for (let i = 0; i < up.length; i++) {
        if (px[i + win - 1] > up[i][1]) hitsUp++;
        if (px[i + win - 1] < dn[i][1]) hitsDn++;
      }
      const last = up.length - 1;
      const pb = last >= 0 ? (px[n - 1] - dn[last][1]) / Math.max(1e-9, up[last][1] - dn[last][1]) : .5;
      const bandW = last >= 0 ? (up[last][1] - dn[last][1]) / mid[last][1] : 0;
      $('#bStats', root).innerHTML = `
        <div class="lab-stat"><span>当前 %B</span><b>${fmt(pb, 2)}</b></div>
        <div class="lab-stat"><span>带宽</span><b>${pct(bandW, 2)}</b></div>
        <div class="lab-stat"><span>触及上轨</span><b>${hitsUp} 次</b></div>
        <div class="lab-stat"><span>触及下轨</span><b>${hitsDn} 次</b></div>`;
    }
    root.querySelectorAll('input').forEach(i => i.addEventListener('input', draw));
    draw();
  };

  /* ---------- 4. 凯利与仓位 ---------- */
  LABS.kelly = function (root) {
    root.innerHTML = `
      <div class="lab-ui">
        <div class="lab-controls">
          <div class="ctrl"><label>胜率 p<b id="kPV">55%</b></label><input type="range" id="kP" min="30" max="75" step="1" value="55"></div>
          <div class="ctrl"><label>赔率 b（赢赚/输亏）<b id="kBV">1.5</b></label><input type="range" id="kB" min="0.5" max="3" step="0.1" value="1.5"></div>
          <div class="ctrl"><label>实际下注比例<b id="kFV">10%</b></label><input type="range" id="kF" min="1" max="100" step="1" value="10"></div>
          <div class="ctrl"><label>下注次数<b id="kNV">100</b></label><input type="range" id="kN" min="50" max="500" step="10" value="100"></div>
          <div class="muted" style="font-size:12px;line-height:1.7">凯利公式给出“长期增长最快”的比例，但它假设胜率与赔率已知且不变——现实里你两者都不知道。</div>
        </div>
        <div>
          <div class="lab-canvas-wrap"><canvas id="kCv"></canvas></div>
          <div class="lab-stats" id="kStats"></div>
          <div class="lab-note" id="kNote"></div>
        </div>
      </div>`;
    const cv = $('#kCv', root);
    function draw() {
      const p = +$('#kP', root).value / 100, b = +$('#kB', root).value, f = +$('#kF', root).value / 100, N = +$('#kN', root).value;
      $('#kPV', root).textContent = (p * 100).toFixed(0) + '%';
      $('#kBV', root).textContent = b.toFixed(1);
      $('#kFV', root).textContent = (f * 100).toFixed(0) + '%';
      $('#kNV', root).textContent = N;
      const kelly = p - (1 - p) / b;
      const { ctx, w, h } = setup(cv, 300);
      const c = colors();
      ctx.clearRect(0, 0, w, h);
      const box = { x: 52, y: 14, w: w - 68, h: h - 44 };
      const r = rng(2024);
      const paths = [];
      let ruin = 0, finals = [];
      for (let k = 0; k < 200; k++) {
        let v = 1; const pts = [[0, 0]];   // 用 log10 净值作图
        for (let i = 1; i <= N; i++) {
          if (v <= 0.01) { ruin++; v = 0; pts.push([i, -2]); continue; }
          v *= r() < p ? (1 + f * b) : (1 - f);
          pts.push([i, Math.log10(Math.max(v, 1e-6))]);
        }
        finals.push(v);
        if (v > 0.02) paths.push(pts);
      }
      const maxLog = Math.max(1, Math.min(7, ...paths.map(p2 => Math.max(...p2.map(x => x[1])))));
      const minLog = -1;
      paths.slice(0, 80).forEach(pts => line(ctx, pts, box, [0, N], [minLog, maxLog], c.blue + '22', 1));
      const med = [];
      for (let i = 0; i <= N; i++) {
        const vals = paths.map(p2 => p2[i] ? p2[i][1] : minLog).sort((a, b2) => a - b2);
        med.push([i, vals[Math.floor(vals.length / 2)] || minLog]);
      }
      line(ctx, med, box, [0, N], [minLog, maxLog], c.accent, 2.6);
      axes(ctx, box, [0, N], [minLog, maxLog], {
        fmtX: v => v.toFixed(0) + '次',
        fmtY: v => (v <= -1 ? '≤0.1' : Math.pow(10, v).toFixed(v >= 2 ? 0 : 1) + 'x'),
        nx: 5, ny: 4
      });
      const zeros = finals.filter(v => v <= 0.02).length;
      const medFinal = finals.slice().sort((a, b2) => a - b2)[Math.floor(finals.length / 2)];
      const g = p * Math.log(1 + f * b) + (1 - p) * Math.log(Math.max(1e-9, 1 - f));
      $('#kStats', root).innerHTML = `
        <div class="lab-stat"><span>凯利比例 f*</span><b style="color:${kelly > 0 ? c.mint : c.red}">${pct(kelly, 1)}</b></div>
        <div class="lab-stat"><span>实际下注</span><b>${pct(f, 0)}</b></div>
        <div class="lab-stat"><span>中位数终值</span><b>${fmt(medFinal, 2)}x</b></div>
        <div class="lab-stat"><span>破产概率</span><b style="color:${zeros / 200 > .2 ? c.red : c.mint}">${pct(zeros / 200, 0)}</b></div>`;
      $('#kNote', root).innerHTML = kelly <= 0
        ? '当前胜率与赔率组合下，凯利比例为负——<b>这笔赌局根本不值得下注</b>。仓位管理的第一个动作，是学会不下注。'
        : `几何增长率 ${pct(g, 2)}/次。下注超过 ${pct(kelly * 2, 0)}（两倍凯利）时，长期增长率会掉头向下：<b>下注越重，死得越快</b>，哪怕期望收益为正。`;
    }
    root.querySelectorAll('input').forEach(i => i.addEventListener('input', draw));
    draw();
  };

  /* ---------- 5. 多因子打分 ---------- */
  const STOCKS = [
    { n: '长江电力', v: 82, q: 88, m: 35, size: 78 },
    { n: '贵州茅台', v: 55, q: 95, m: 62, size: 92 },
    { n: '宁德时代', v: 38, q: 72, m: 88, size: 86 },
    { n: '某小盘股', v: 70, q: 30, m: 91, size: 18 },
    { n: '银行 A', v: 90, q: 60, m: 28, size: 95 },
    { n: '医药 B', v: 64, q: 80, m: 55, size: 60 },
    { n: '周期 C', v: 76, q: 45, m: 70, size: 48 },
    { n: '科技 D', v: 25, q: 55, m: 95, size: 70 },
    { n: '消费 E', v: 60, q: 85, m: 48, size: 65 },
    { n: '公用 F', v: 85, q: 70, m: 22, size: 55 }
  ];
  LABS.factor = function (root) {
    root.innerHTML = `
      <div class="lab-ui">
        <div class="lab-controls">
          <div class="ctrl"><label>价值权重<b id="fVv">40%</b></label><input type="range" id="fV" min="0" max="100" step="5" value="40"></div>
          <div class="ctrl"><label>质量权重<b id="fQv">35%</b></label><input type="range" id="fQ" min="0" max="100" step="5" value="35"></div>
          <div class="ctrl"><label>动量权重<b id="fMv">15%</b></label><input type="range" id="fM" min="0" max="100" step="5" value="15"></div>
          <div class="ctrl"><label>小市值权重<b id="fSv">10%</b></label><input type="range" id="fS" min="0" max="100" step="5" value="10"></div>
          <div class="muted" style="font-size:12px;line-height:1.7">权重总和不需要等于 100%——分数会归一化。真正的问题是：<b>你凭什么给这些因子定权重？</b></div>
        </div>
        <div>
          <div class="lab-canvas-wrap" style="padding:14px"><div id="fTable"></div></div>
          <div class="lab-stats" id="fStats"></div>
          <div class="lab-note">试着把动量权重拉到 100%，再拉回 0：组合从“追涨”切换到“抄底”。同一个市场，两套完全相反的逻辑都能找到理由——这就是因子投资里最危险的地方。</div>
        </div>
      </div>`;
    function draw() {
      const wv = +$('#fV', root).value, wq = +$('#fQ', root).value, wm = +$('#fM', root).value, ws = +$('#fS', root).value;
      $('#fVv', root).textContent = wv + '%'; $('#fQv', root).textContent = wq + '%';
      $('#fMv', root).textContent = wm + '%'; $('#fSv', root).textContent = ws + '%';
      const tot = Math.max(1, wv + wq + wm + ws);
      const scored = STOCKS.map(s => ({ ...s, score: (s.v * wv + s.q * wq + s.m * wm + s.size * ws) / tot }))
        .sort((a, b) => b.score - a.score);
      const max = scored[0].score;
      $('#fTable', root).innerHTML = `<div style="font-size:12px;color:var(--muted);margin-bottom:8px">综合因子得分（满分 100）</div>` +
        scored.map((s, i) => `<div style="display:flex;align-items:center;gap:10px;margin:5px 0;font-size:13px">
          <span style="width:18px;color:var(--faint);font-family:var(--font-mono)">${i + 1}</span>
          <span style="width:74px;white-space:nowrap">${s.n}</span>
          <span style="flex:1;height:9px;background:rgba(150,175,220,.12);border-radius:9px;overflow:hidden">
            <i style="display:block;height:100%;width:${s.score}%;background:linear-gradient(90deg,var(--accent),var(--accent-2));border-radius:9px"></i></span>
          <b style="width:42px;text-align:right;font-family:var(--font-mono);font-size:12px">${s.score.toFixed(1)}</b>
        </div>`).join('');
      $('#fStats', root).innerHTML = `
        <div class="lab-stat"><span>Top 1</span><b style="font-size:13px">${scored[0].n}</b></div>
        <div class="lab-stat"><span>Top 3 平均分</span><b>${((scored[0].score + scored[1].score + scored[2].score) / 3).toFixed(1)}</b></div>
        <div class="lab-stat"><span>末位</span><b style="font-size:13px">${scored[9].n}</b></div>
        <div class="lab-stat"><span>分差</span><b>${(max - scored[9].score).toFixed(1)}</b></div>`;
    }
    root.querySelectorAll('input').forEach(i => i.addEventListener('input', draw));
    draw();
  };

  /* ---------- 6. 期权 Greeks ---------- */
  function ncdf(x) {
    // Abramowitz-Stegun
    const a1 = .254829592, a2 = -.284496736, a3 = 1.421413741, a4 = -1.453152027, a5 = 1.061405429, p = .3275911;
    const sign = x < 0 ? -1 : 1;
    x = Math.abs(x) / Math.SQRT2;
    const t = 1 / (1 + p * x);
    const y = 1 - (((((a5 * t + a4) * t) + a3) * t + a2) * t + a1) * t * Math.exp(-x * x);
    return .5 * (1 + sign * y);
  }
  function npdf(x) { return Math.exp(-x * x / 2) / Math.sqrt(2 * Math.PI); }
  function bsCall(S, K, T, r, sig) {
    if (T <= 0) return { price: Math.max(0, S - K), delta: S > K ? 1 : 0, gamma: 0, theta: 0, vega: 0 };
    const d1 = (Math.log(S / K) + (r + sig * sig / 2) * T) / (sig * Math.sqrt(T));
    const d2 = d1 - sig * Math.sqrt(T);
    const price = S * ncdf(d1) - K * Math.exp(-r * T) * ncdf(d2);
    return {
      price, delta: ncdf(d1), gamma: npdf(d1) / (S * sig * Math.sqrt(T)),
      theta: -(S * npdf(d1) * sig) / (2 * Math.sqrt(T)) - r * K * Math.exp(-r * T) * ncdf(d2),
      vega: S * npdf(d1) * Math.sqrt(T)
    };
  }
  LABS.greeks = function (root) {
    root.innerHTML = `
      <div class="lab-ui">
        <div class="lab-controls">
          <div class="ctrl"><label>标的现价 S<b id="gSV">3.00</b></label><input type="range" id="gS" min="2" max="4.5" step="0.05" value="3"></div>
          <div class="ctrl"><label>行权价 K<b id="gKV">3.00</b></label><input type="range" id="gK" min="2" max="4.5" step="0.05" value="3"></div>
          <div class="ctrl"><label>剩余期限（年）<b id="gTV">0.25</b></label><input type="range" id="gT" min="0.02" max="2" step="0.01" value="0.25"></div>
          <div class="ctrl"><label>隐含波动率<b id="gVv">22%</b></label><input type="range" id="gV" min="5" max="80" step="1" value="22"></div>
          <div class="ctrl"><label>无风险利率<b id="gRv">2%</b></label><input type="range" id="gR" min="0" max="8" step="0.5" value="2"></div>
          <div class="muted" style="font-size:12px;line-height:1.7">看涨期权（Call）。Greeks 是价格对各变量的<b>局部斜率</b>，不是承诺。</div>
        </div>
        <div>
          <div class="lab-canvas-wrap"><canvas id="gCv"></canvas></div>
          <div class="lab-stats" id="gStats"></div>
          <div class="lab-note" id="gNote"></div>
        </div>
      </div>`;
    const cv = $('#gCv', root);
    function draw() {
      const S = +$('#gS', root).value, K = +$('#gK', root).value, T = +$('#gT', root).value,
        sig = +$('#gV', root).value / 100, r = +$('#gR', root).value / 100;
      $('#gSV', root).textContent = S.toFixed(2); $('#gKV', root).textContent = K.toFixed(2);
      $('#gTV', root).textContent = T.toFixed(2); $('#gVv', root).textContent = (sig * 100).toFixed(0) + '%';
      $('#gRv', root).textContent = (r * 100).toFixed(1) + '%';
      const { ctx, w, h } = setup(cv, 320);
      const c = colors();
      ctx.clearRect(0, 0, w, h);
      const box = { x: 52, y: 14, w: w - 68, h: 246 };
      const xs = [], price = [], delta = [], gamma = [], theta = [], vega = [];
      for (let s = 2; s <= 4.5; s += .02) {
        const g = bsCall(s, K, T, r, sig);
        xs.push(s); price.push(g.price); delta.push(g.delta); gamma.push(g.gamma);
        theta.push(g.theta); vega.push(g.vega);
      }
      const maxPrice = Math.max(...price, .1);
      line(ctx, xs.map((x, i) => [x, price[i]]), box, [2, 4.5], [0, maxPrice * 1.1], c.accent, 2.6);
      // 内在价值
      line(ctx, xs.map(x => [x, Math.max(0, x - K)]), box, [2, 4.5], [0, maxPrice * 1.1], c.text + '55', 1.2, [5, 4]);
      // 当前点
      const cur = bsCall(S, K, T, r, sig);
      const X = box.x + box.w * (S - 2) / 2.5, Y = box.y + box.h - box.h * cur.price / (maxPrice * 1.1);
      ctx.fillStyle = c.mint; ctx.beginPath(); ctx.arc(X, Y, 5, 0, 7); ctx.fill();
      axes(ctx, box, [2, 4.5], [0, maxPrice * 1.1], { fmtX: v => v.toFixed(1), fmtY: v => v.toFixed(2), ny: 3, nx: 5 });
      $('#gStats', root).innerHTML = `
        <div class="lab-stat"><span>权利金</span><b>${cur.price.toFixed(3)}</b></div>
        <div class="lab-stat"><span>Delta</span><b>${cur.delta.toFixed(3)}</b></div>
        <div class="lab-stat"><span>Theta/日</span><b style="color:${c.red}">${(cur.theta / 365).toFixed(4)}</b></div>
        <div class="lab-stat"><span>Vega</span><b>${cur.vega.toFixed(3)}</b></div>`;
      $('#gNote', root).innerHTML = `Gamma ${cur.gamma.toFixed(3)}。把期限拉到 0.05 年：Theta 的绝对值会急剧放大——<b>时间是期权买方的敌人</b>；而卖方收权利金，赚的正是这段衰减，代价是尾部风险。`;
    }
    root.querySelectorAll('input').forEach(i => i.addEventListener('input', draw));
    draw();
  };

  /* ---------- 7. 未来函数找茬 ---------- */
  const BIAS_ROUNDS = [
    {
      title: '回测里的“当日信号当日成交”',
      code: [
        'for i in range(1, len(df)):',
        '    ma5 = df.close[i-4:i+1].mean()',
        '    ma20 = df.close[i-19:i+1].mean()',
        '    if ma5 > ma20:',
        '        buy(df.close[i], df.close[i])   # 用当日收盘价成交',
        '    ret[i] = df.close[i] / df.close[i-1] - 1',
        '    equity[i] = equity[i-1] * (1 + ret[i])'
      ],
      bad: 4,
      why: '第 5 行用当日收盘价成交，但信号是由“当日收盘价”算出来的——收盘那一刻你才知道信号，不可能再用收盘价买入。信号必须 shift(1)，次日开盘或收盘成交。'
    },
    {
      title: '用未来数据做因子中性化',
      code: [
        'factors = get_factors(date)',
        'industry = get_industry(date)',
        'z = (factors - factors.mean()) / factors.std()',
        'z = z.groupby(industry).transform(lambda x: (x - x.mean()))',
        '# 用全样本的行业均值做中性化',
        'z = z - z.mean()',
        'rank = z.rank(ascending=False)'
      ],
      bad: 5,
      why: '第 6 行用了“全样本均值”。在 t 日做决策时，你不可能知道未来的因子分布。中性化必须只用截至 t 日的信息（滚动窗口或当期横截面），否则就是未来函数。'
    },
    {
      title: '幸存者偏差：用今天的成分股回测过去',
      code: [
        'universe = get_index_members("000300", today)',
        'for date in history_dates:',
        '    px = get_price(universe, date)',
        '    sig = momentum(px, 20)',
        '    port = top_n(sig, 20)',
        '    ret = forward_return(port, date, 5)',
        '    record(ret)'
      ],
      bad: 0,
      why: '第 1 行用了“今天”的沪深300成分股去回测历史。十年前被剔除、退市的股票不在名单里，你会系统性地高估收益。正确做法是每个历史时点使用当时的成分股（point-in-time）。'
    }
  ];
  LABS.bias = function (root) {
    let round = 0, score = 0, picked = false;
    function paint() {
      const r = BIAS_ROUNDS[round];
      root.innerHTML = `
        <div class="lab-ui">
          <div class="lab-controls">
            <div style="font-family:var(--font-mono);font-size:12px;color:var(--faint)">第 ${round + 1} / ${BIAS_ROUNDS.length} 题</div>
            <h3 style="margin:.2em 0 .4em;font-size:17px">${r.title}</h3>
            <p class="muted" style="font-size:13px">下面这段回测代码里，有一行会引入<b>未来信息</b>或<b>不可成交的假设</b>。点击你认为有问题的那一行。</p>
            <div class="lab-stat" style="margin-top:10px"><span>当前得分</span><b>${score} / ${round + (picked ? 1 : 0)}</b></div>
            <button class="btn small ghost" id="bNext" ${picked ? '' : 'disabled'}>${round === BIAS_ROUNDS.length - 1 ? '看结果' : '下一题'}</button>
          </div>
          <div>
            <div class="lab-canvas-wrap" style="background:#0a1120;padding:8px">
              ${r.code.map((l, i) => `<button class="bias-line" data-i="${i}" style="display:block;width:100%;text-align:left;background:transparent;border:none;color:#cfd9ee;font-family:var(--font-mono);font-size:12.5px;line-height:1.9;padding:2px 8px;border-radius:5px;cursor:pointer">
                <span style="color:#4c5f80;display:inline-block;width:22px">${i + 1}</span>${escapeHtml(l)}
              </button>`).join('')}
            </div>
            <div class="lab-note" id="bFeed" style="min-height:52px"></div>
          </div>
        </div>`;
      root.querySelectorAll('.bias-line').forEach(b => b.onclick = () => {
        if (picked) return;
        picked = true;
        const i = +b.dataset.i;
        const ok = i === r.bad;
        if (ok) score++;
        root.querySelectorAll('.bias-line').forEach((x, j) => {
          x.style.background = j === r.bad ? 'rgba(88,211,176,.18)' : (j === i && !ok ? 'rgba(255,107,107,.18)' : 'transparent');
        });
        const f = $('#bFeed', root);
        f.innerHTML = `${ok ? '✅ <b>找到了。</b>' : '❌ <b>不是这一行。</b>正确位置已标绿。'}<br>${r.why}`;
        $('#bNext', root).disabled = false;
      });
      $('#bNext', root).onclick = () => {
        if (round === BIAS_ROUNDS.length - 1) {
          root.innerHTML = `<div style="text-align:center;padding:34px 20px">
            <div style="font-size:40px">${score === 3 ? '🏆' : '🔍'}</div>
            <h3 style="margin:.4em 0">本局得分 ${score} / 3</h3>
            <p class="muted">${score === 3 ? '你已经具备回测审稿人的眼睛。' : '别灰心——这三个坑，90% 的初学者都踩过。'}</p>
            <button class="btn" id="bAgain">再来一局</button></div>`;
          $('#bAgain', root).onclick = () => { round = 0; score = 0; picked = false; paint(); };
          return;
        }
        round++; picked = false; paint();
      };
    }
    function escapeHtml(s) { return s.replace(/[&<>]/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[m])); }
    paint();
  };

  /* ---------- 8. 分散化 ---------- */
  LABS.diversify = function (root) {
    root.innerHTML = `
      <div class="lab-ui">
        <div class="lab-controls">
          <div class="ctrl"><label>A 波动率<b id="dAv">20%</b></label><input type="range" id="dA" min="5" max="60" step="1" value="20"></div>
          <div class="ctrl"><label>B 波动率<b id="dBv">30%</b></label><input type="range" id="dB" min="5" max="60" step="1" value="30"></div>
          <div class="ctrl"><label>相关系数 ρ<b id="dRv">0.60</b></label><input type="range" id="dR" min="-1" max="1" step="0.05" value="0.6"></div>
          <div class="ctrl"><label>A 的权重<b id="dWv">50%</b></label><input type="range" id="dW" min="0" max="100" step="1" value="50"></div>
          <div class="muted" style="font-size:12px;line-height:1.7">组合波动率不是两个波动率的平均。相关性越低、分散化收益越大——这是量化里少数“免费”的东西。</div>
        </div>
        <div>
          <div class="lab-canvas-wrap"><canvas id="dCv"></canvas></div>
          <div class="lab-stats" id="dStats"></div>
          <div class="lab-note" id="dNote"></div>
        </div>
      </div>`;
    const cv = $('#dCv', root);
    function draw() {
      const sa = +$('#dA', root).value / 100, sb = +$('#dB', root).value / 100,
        rho = +$('#dR', root).value, wa = +$('#dW', root).value / 100;
      $('#dAv', root).textContent = (sa * 100).toFixed(0) + '%';
      $('#dBv', root).textContent = (sb * 100).toFixed(0) + '%';
      $('#dRv', root).textContent = rho.toFixed(2);
      $('#dWv', root).textContent = (wa * 100).toFixed(0) + '%';
      const volAt = w => Math.sqrt(w * w * sa * sa + (1 - w) ** 2 * sb * sb + 2 * w * (1 - w) * rho * sa * sb);
      const { ctx, w, h } = setup(cv, 300);
      const c = colors();
      ctx.clearRect(0, 0, w, h);
      const box = { x: 56, y: 16, w: w - 72, h: h - 46 };
      const pts = [];
      let best = { w: 0, v: 1e9 };
      for (let i = 0; i <= 100; i++) {
        const ww = i / 100, v = volAt(ww);
        pts.push([ww, v]);
        if (v < best.v) best = { w: ww, v };
      }
      const hi = Math.max(sa, sb) * 1.15;
      line(ctx, pts, box, [0, 1], [0, hi], c.accent, 2.6);
      // 当前点
      const cvv = volAt(wa);
      const X = box.x + box.w * wa, Y = box.y + box.h - box.h * cvv / hi;
      ctx.fillStyle = c.mint; ctx.beginPath(); ctx.arc(X, Y, 5.5, 0, 7); ctx.fill();
      ctx.strokeStyle = c.mint + '66'; ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(X, Y); ctx.lineTo(X, box.y + box.h); ctx.stroke(); ctx.setLineDash([]);
      axes(ctx, box, [0, 1], [0, hi], { fmtX: v => (v * 100).toFixed(0) + '% A', fmtY: v => (v * 100).toFixed(0) + '%', ny: 3, nx: 5 });
      const div = (sa + sb) / 2 - best.v;
      $('#dStats', root).innerHTML = `
        <div class="lab-stat"><span>当前组合波动</span><b>${pct(cvv, 1)}</b></div>
        <div class="lab-stat"><span>最小波动</span><b>${pct(best.v, 1)}</b></div>
        <div class="lab-stat"><span>最优 A 权重</span><b>${pct(best.w, 0)}</b></div>
        <div class="lab-stat"><span>分散化收益</span><b style="color:${c.mint}">${pct(div, 1)}</b></div>`;
      $('#dNote', root).innerHTML = rho >= .95
        ? '相关系数接近 1：两个资产几乎同涨同跌，<b>分散化几乎失效</b>。2008 与 2015 年的暴跌里，很多“分散”的组合就是这样一起躺下的。'
        : `相关系数 ${rho.toFixed(2)}。注意最小波动点并不在 50/50——低波动资产应该获得更高权重，这就是风险平价思想的起点。`;
    }
    root.querySelectorAll('input').forEach(i => i.addEventListener('input', draw));
    draw();
  };

  window.LABS = window.LABS || {};
  Object.assign(window.LABS, LABS);
})();
