/* 战争索赔依据模块：以付款台账为底账，按“收到发票日”归入索赔月，按材料分项对比基准期（2026-01-01 至 2026-03-31）市场价，导出公司格式明细表。 */
{
const P = window.PAYDASH, $ = id => document.getElementById(id);
const esc = P.esc, fmt = P.fmt, dstr = P.dstr, toDate = P.toDate;
const f2 = n => n == null || isNaN(n) ? '' : (Math.round(n * 100) / 100).toLocaleString('en-US', {maximumFractionDigits: 2});
const pct = x => x == null || !isFinite(x) ? '–' : (x * 100).toFixed(1) + '%';
const now = new Date(), today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
const BASE_FROM = new Date(2026, 0, 1), BASE_TO = new Date(2026, 2, 31);
const LS = {lib: 'warClaims.lib.v1', proj: 'warClaims.proj.v1', nmap: 'warClaims.nmap.v1', brk: 'warClaims.brk.v1', ovr: 'warClaims.ovr.v1'};
const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v ?? d; } catch (e) { return d; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };

const TYPES = ['Material Price Increase', 'Energy Price Increase', 'Equipment Price Increase', 'Freight Cost Increase', 'Labor Shortage / Wage Increase', 'Supply Chain Disruption', 'Resource Substitution (Supply Side)', 'Other'];
const S_KH0425 = 'https://www.alkhaleej.ae/2026-04-24/%D8%A7%D9%82%D8%AA%D8%B5%D8%A7%D8%AF/%D8%A3%D8%B3%D9%88%D8%A7%D9%82-%D8%A7%D9%84%D8%A5%D9%85%D8%A7%D8%B1%D8%A7%D8%AA/%D8%A3%D8%B3%D8%B9%D8%A7%D8%B1-%D8%A7%D9%84%D8%B4%D8%AD%D9%86-%D9%88%D8%A7%D9%84%D9%88%D9%82%D9%88%D8%AF-%D8%AA%D8%B9%D9%8A%D8%AF%D8%A7%D9%86-%D8%B1%D8%B3%D9%85-%D8%AA%D9%83%D8%A7%D9%84%D9%8A%D9%81-%D8%A7%D9%84%D8%A8%D9%86%D8%A7%D8%A1-%D9%81%D9%8A-%D8%AF%D8%A8%D9%8A';
const S_KH0517 = 'https://www.alkhaleej.ae/2026-05-17/%D8%A7%D9%82%D8%AA%D8%B5%D8%A7%D8%AF/%D8%A3%D8%B3%D9%88%D8%A7%D9%82-%D8%A7%D9%84%D8%A5%D9%85%D8%A7%D8%B1%D8%A7%D8%AA/%D8%A3%D8%B3%D8%B9%D8%A7%D8%B1-%D9%85%D9%88%D8%A7%D8%AF-%D8%A7%D9%84%D8%A8%D9%86%D8%A7%D8%A1-%D9%81%D9%8A-%D8%A7%D9%84%D8%A5%D9%85%D8%A7%D8%B1%D8%A7%D8%AA-%D8%AA%D8%B1%D8%AA%D9%81%D8%B9-%D8%A8%D9%8A%D9%86-15-%D9%8814-%D8%AE%D9%84%D8%A7%D9%84-%D8%A3%D8%B3%D8%A8%D9%88%D8%B9%D9%8A%D9%86';
const S_EAY0511 = 'https://www.emaratalyoum.com/business/local/2026-05-11-1.2044522';
const S_STEEL = 'https://www.steelorbis.com/steel-prices/steel-prices-market-analyses/longs-and-billet/emsteel-rolls-over-february-rebar-prices-amid-balanced-demand-in-uae-1431399.htm';
const S_FUEL = 'https://gulfbusiness.com/en/2026/energy/uae-fuel-prices-are-april-hikes-inevitable-after-oil-surge/';
// 基准价格库（内置）：rate 为空表示公开渠道查不到，需补基准期报价
const LIB0 = [
  {id: 'B01', cls: '柴油Diesel', name: '柴油（项目合同价）', unit: 'IG', rate: 9.35, date: '2026-01-15', type: 'Energy Price Increase', kw: 'DIESEL|FUEL', src: '项目合同 SHIP FUELS AND TRADE DMCC，签订日在基准期内', url: ''},
  {id: 'B02', cls: '柴油Diesel', name: '柴油零售价（市场参考）', unit: 'L', rate: 2.60, date: '2026-01~03', type: 'Energy Price Increase', kw: '', src: '阿联酋燃油价格委员会：1 月 2.55、2 月 2.52、3 月 2.72 AED/L，取平均', url: S_FUEL},
  {id: 'B03', cls: '钢筋Rebars', name: '钢筋 12–32mm（Emsteel 出厂价，CPT 迪拜）', unit: 'TON', rate: 2658, date: '2026-02', type: 'Material Price Increase', kw: 'REBAR|STEEL|STRAIGHT BAR', src: 'SteelOrbis 2026-01-23：Emsteel 2 月价 CPT 迪拜 AED 2,658/t（1 月同价，3 月 2,736）；不含环氧涂层', url: S_STEEL},
  {id: 'B04', cls: '水泥Cement', name: '水泥 OPC 50kg 袋装', unit: 'BAG', rate: 11, date: '2026 年初', type: 'Material Price Increase', kw: 'CEMENT', src: 'Al Khaleej 2026-04-25 报道：年初每袋 11 AED', url: S_KH0425},
  {id: 'B05', cls: '水泥Cement', name: '水泥 散装', unit: 'TON', rate: 220, date: '2026-02', type: 'Material Price Increase', kw: 'BULK CEMENT', src: 'Emarat Al Youm 2026-05-11 报道：2 月每吨 220 AED', url: S_EAY0511},
  {id: 'B06', cls: '混凝土Concrete', name: '普通混凝土（标号未注明）', unit: 'M3', rate: 220, date: '2026 年初', type: 'Material Price Increase', kw: 'CONCRETE|READYMIX|READY MIX', src: 'Al Khaleej 2026-04-25 报道：年初每立方 220 AED；标号未注明，需补对应标号报价', url: S_KH0425},
  {id: 'B07', cls: '其它Others', name: '空心砌块 Hollow block', unit: 'NOS', rate: 2.8, date: '2025 年末', type: 'Material Price Increase', kw: 'HOLLOW|HALLOW', src: 'Al Khaleej 2026-05-17 报道：2025 年末每块 2.8 AED', url: S_KH0517},
  {id: 'B08', cls: '其它Others', name: '实心砌块 Solid block', unit: 'NOS', rate: 4.3, date: '2026 年初', type: 'Material Price Increase', kw: 'SOLID BLOCK', src: 'Al Khaleej 2026-05-17 报道：年初每块 4.3 AED', url: S_KH0517},
  {id: 'B09', cls: '其它Others', name: '保温砌块 Thermal block', unit: 'NOS', rate: 5.2, date: '2025 年末', type: 'Material Price Increase', kw: 'THERMAL BLOCK', src: 'Al Khaleej 2026-04-25 报道：2025 年末每块 5.2 AED', url: S_KH0425},
  {id: 'B10', cls: '混凝土Concrete', name: '混凝土泵送', unit: 'JOB', rate: 700, date: '2026 年初', type: 'Equipment Price Increase', kw: 'PUMP', src: 'Al Khaleej 2026-05-17 报道：年初泵送 700 AED', url: S_KH0517},
  {id: 'B11', cls: '其它Others', name: '白沙', unit: 'TRIP', rate: 950, date: '2026 年初', type: 'Material Price Increase', kw: 'WHITE SAND|SAND', src: 'Al Khaleej 2026-05-17 报道：年初每车 950 AED', url: S_KH0517},
  {id: 'B12', cls: '其它Others', name: '胶合板 Plywood', unit: 'NOS', rate: null, date: '', type: 'Material Price Increase', kw: 'PLYWOOD', src: '公开渠道无基准期价格，需补 2026 年 1–3 月报价', url: ''},
  {id: 'B13', cls: '其它Others', name: '白松木 White wood', unit: 'NOS', rate: null, date: '', type: 'Material Price Increase', kw: 'WHITE WOOD|TIMBER', src: '需补报价', url: ''},
  {id: 'B14', cls: '管材UPVC PIPE', name: 'UPVC 管', unit: 'MTR', rate: null, date: '', type: 'Material Price Increase', kw: 'UPVC|PVC PIPE', src: '需补报价', url: ''},
  {id: 'B15', cls: '其它Others', name: 'UPVC 管件', unit: 'NOS', rate: null, date: '', type: 'Material Price Increase', kw: 'COUPLER|FITTING', src: '需补报价', url: ''},
  {id: 'B16', cls: '管材GRP PIPE', name: 'GRP 管', unit: 'MTR', rate: null, date: '', type: 'Material Price Increase', kw: 'GRP', src: '需补报价', url: ''},
  {id: 'B17', cls: '其它Others', name: '联锁砖 / 路面砖', unit: 'M2', rate: null, date: '', type: 'Material Price Increase', kw: 'INTERLOCK|PAVER', src: '需补报价', url: ''},
  {id: 'B18', cls: '其它Others', name: '路基料 Road base', unit: 'TON', rate: null, date: '', type: 'Material Price Increase', kw: 'ROAD BASE', src: '需补报价', url: ''},
  {id: 'B19', cls: '其它Others', name: '钢筋网 Wire mesh', unit: 'TON', rate: null, date: '', type: 'Material Price Increase', kw: 'WIRE MESH|MESH', src: '需补报价', url: ''},
  {id: 'B20', cls: '设备Equipment', name: '水车租赁 Water tanker', unit: 'MONTH', rate: null, date: '', type: 'Equipment Price Increase', kw: 'WATER TANKER', src: '需补报价', url: ''},
  {id: 'B21', cls: '设备Equipment', name: '发电机租赁 Generator', unit: 'MONTH', rate: null, date: '', type: 'Equipment Price Increase', kw: 'GENERATOR|GEENERATOR', src: '需补报价', url: ''},
  {id: 'B22', cls: '设备Equipment', name: '柴油罐车 Diesel tanker', unit: 'MONTH', rate: null, date: '', type: 'Equipment Price Increase', kw: 'DIESEL TANKER', src: '需补报价', url: ''},
  {id: 'B23', cls: '其它Others', name: '平地机（带司机）Grader', unit: 'WEEK', rate: null, date: '', type: 'Equipment Price Increase', kw: 'GRADER', src: '需补报价', url: ''},
];
let MKT = load(LS.lib, null) || LIB0.map(x => ({...x}));
// 项目合同价：只从本机上传的「基准价格库」Excel 导入，存在本浏览器，不进线上代码
let PROJ = load(LS.proj, {file: '', rows: []});
let LIB = [...PROJ.rows, ...MKT];
const relib = () => { LIB = [...PROJ.rows, ...MKT]; };
let BRK = load(LS.brk, {file: '', rows: []});      // 材料分项表：[{inv,lpo,sup,desc,unit,qty,rate,amt,bid,type,remark}]
let OVR = load(LS.ovr, {});                         // 每行人工调整：{key:{inc,bid,qty,type}}
let month = '', view = 'lines', filt = 'all';

const norm = s => String(s ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const ym = d => d ? dstr(d).slice(0, 7) : '';
const eom = m => { const [y, mo] = m.split('-').map(Number); return new Date(y, mo, 0); };
const htdDate = s => { const m = String(s).match(/HTD\d{4}(\d{4})(\d{2})(\d{2})/); return m ? `${m[1]}-${m[2]}-${m[3]}` : ''; };
const flowMonth = s => { const m = String(s).match(/[A-Z]{3}\d{4}(\d{4})(\d{2})/); return m ? `${m[1]}-${m[2]}` : ''; };
function matchLib(text) {
  // 先在项目合同价里找（基准期内的才有关键词），找不到再用公开市场价；各自取最长关键词
  const t = String(text || '').toUpperCase();
  const pick = arr => { let best = null, len = 0; for (const b of arr) for (const k of String(b.kw || '').split('|').filter(Boolean)) if (t.includes(k.toUpperCase()) && k.length > len) { best = b; len = k.length; } return best; };
  return pick(PROJ.rows) || pick(MKT);
}
const libById = id => LIB.find(b => b.id === id);
const pcNo = v => { const m = String(v ?? '').match(/\d+/); return m ? String(+m[0]) : ''; };
// 供应商名对照（台账写法 → 结算文件夹写法），只存在本浏览器
let NMAP = load(LS.nmap, {file: '', rows: []});
const dirName = n => { const k = norm(n); const m = NMAP.rows.find(x => norm(x.led) === k); return m && m.dir ? m.dir : String(n || '').trim(); };
const pcDir = r => `${dirName(r.name)}/${String(r.lpo).replace(/\//g, '-')}/PC${pcNo(r.ipc).padStart(2, '0')}/`;

/* 生成当月明细行：台账发票 × 材料分项 */
function buildLines() {
  const R = P.R.filter(r => r.invd && ym(r.invd) === month && (r.jsd || r.jfk));
  const byInv = {}, byPC = {};
  for (const b of BRK.rows) { if (b.lpo && b.pc !== '' && b.pc != null) (byPC[norm(b.lpo) + '#' + pcNo(b.pc)] ??= []).push(b); else (byInv[norm(b.inv)] ??= []).push(b); }
  const out = [], seen = {};
  R.forEach((r, ri) => {
    let parts = byPC[norm(r.lpo) + '#' + pcNo(r.ipc)] || (r.inv && byInv[norm(r.inv)]) || null;
    if (parts && parts.some(b => b.cost)) { parts = parts.filter(b => !b.cost || norm(b.cost) === norm(r.cost)); if (!parts.length) parts = null; }
    const items = parts ? parts.map((b, j) => ({src: 'brk', j, desc: b.desc || r.scope, unit: b.unit || '', qty: +b.qty || null, rate: +b.rate || null, amt: +b.amt || ((+b.qty || 0) * (+b.rate || 0)) || null, bid: b.bid || '', type: b.type || '', bremark: b.remark || ''}))
      : [{src: 'ledger', j: 0, desc: r.scope, unit: '', qty: null, rate: null, amt: r.jsd || null, bid: '', type: '', bremark: ''}];
    items.forEach(it => {
      const key = [norm(r.inv) || 'R' + ri, norm(r.lpo), norm(it.desc), it.j].join('~');
      const o = OVR[key] || {};
      const qty = o.qty != null && o.qty !== '' ? +o.qty : it.qty;
      const amt = it.amt;
      const rate = it.rate || (qty && amt ? amt / qty : null);
      const lib = libById(o.bid || it.bid) || (matchLib(it.desc) || matchLib(r.scope));
      const brate = lib && lib.rate != null ? +lib.rate : null;
      const unitOk = !lib || !it.unit || norm(it.unit) === norm(lib.unit);
      const O = qty != null && brate != null ? qty * brate : null;
      const T = qty != null && rate != null ? qty * rate : amt;
      const U = O != null && T != null ? T - O : null;
      const dup = seen[norm(r.inv) + '|' + norm(it.desc)]; seen[norm(r.inv) + '|' + norm(it.desc)] = 1;
      const deadline = new Date(r.invd.getTime() + 28 * 864e5);
      const issues = [];
      if (!lib) issues.push('未匹配基准项');
      else if (brate == null) issues.push('基准价待补报价');
      if (qty == null) issues.push('缺数量（需材料分项）');
      if (!unitOk) issues.push(`单位不一致（${it.unit}≠${lib.unit}）`);
      if (lib && brate != null && rate != null && rate <= brate) issues.push('现单价不高于基准价');
      if (U != null && O && U / O > 1) issues.push('涨幅超过 100%，需补充证据');
      if (dup) issues.push('发票+品名重复');
      if (it.src === 'brk' && amt && r.jsd && parts) { /* 金额核对在发票层做 */ }
      const autoInc = !!lib && brate != null && qty != null && U != null && U > 0 && unitOk;
      out.push({key, r, it, lib, qty, rate, amt: T, O, U, brate, unitOk, issues, deadline, late: today > deadline,
        inc: o.inc != null ? o.inc : autoInc, type: o.type || it.type || (lib && lib.type) || 'Material Price Increase', parts: !!parts});
    });
  });
  // 发票层金额核对：分项合计 vs JSD 当期结算不含税金额
  const invSum = {};
  const pk = l => l.r.lpo + '#' + l.r.ipc + '#' + l.r.inv;
  for (const l of out) if (l.parts) (invSum[pk(l)] ??= {s: 0, jsd: l.r.jsd}).s += l.amt || 0;
  for (const l of out) if (l.parts) { const v = invSum[pk(l)]; l.chk = (v.s || 0) - (v.jsd || 0); if (Math.abs(l.chk) > 1) l.issues.push(`分项合计与 JSD 差 ${f2(l.chk)}`); } else l.chk = 0;
  return out;
}

/* ---------- UI ---------- */
const root = $('claims-root');
function shell() {
  root.innerHTML = `
  <h2>战争索赔依据</h2>
  <p class="sub">以付款台账为底账：收到发票日所在月份 = 索赔月；原采购价取基准期 2026-01-01 至 2026-03-31 的市场价（见基准价格库）；金额一律不含税（AED）。</p>
  <div class="filters" style="grid-template-columns:repeat(auto-fill,minmax(min(100%,200px),1fr))">
    <label>索赔月份（按收到发票日）<select id="c-month"></select></label>
    <label>显示<select id="c-filt"><option value="all">全部明细</option><option value="inc">只看纳入索赔</option><option value="todo">只看待处理</option></select></label>
    <div class="acts"><button class="btn ghost" type="button" id="c-tpl">下载材料分项模板</button></div>
    <div class="acts"><label class="btn ghost" for="c-lib" tabindex="0" id="c-libbtn">导入基准价格库</label><input type="file" id="c-lib" accept=".xlsx,.xls" hidden><label class="btn ghost" for="c-brk" tabindex="0" id="c-brkbtn">上传材料分项表</label><input type="file" id="c-brk" accept=".xlsx,.xls,.csv" hidden></div>
    <div class="acts"><button class="btn" type="button" id="c-exp">导出当月索赔依据 (.xlsx)</button></div>
  </div>
  <p class="small" id="c-msg"></p>
  <div class="kpis" id="c-kpis"></div>
  <div class="chips" style="margin-top:18px"><button class="chip" type="button" data-cv="lines">当月明细表</button><button class="chip" type="button" data-cv="lib">基准价格库</button><button class="chip" type="button" data-cv="brk">材料分项表</button><button class="chip" type="button" data-cv="nmap">供应商名对照</button></div>
  <div id="c-body"></div>`;
  $('c-month').addEventListener('input', e => { month = e.target.value; draw(); });
  $('c-filt').addEventListener('input', e => { filt = e.target.value; draw(); });
  $('c-tpl').addEventListener('click', template);
  $('c-exp').addEventListener('click', exportX);
  $('c-brk').addEventListener('change', e => { upload(e.target.files[0]); e.target.value = ''; });
  $('c-lib').addEventListener('change', e => { importLib(e.target.files[0]); e.target.value = ''; });
  $('c-libbtn').addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('c-lib').click(); } });
  $('c-brkbtn').addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('c-brk').click(); } });
}
function months() {
  const s = new Set(P.R.filter(r => r.invd).map(r => ym(r.invd)));
  return [...s].sort().reverse();
}
let LINES = [];
function draw() {
  if (!P.R.length) { root.innerHTML = '<p class="empty">请先上传付款台账。</p>'; return; }
  if (!$('c-month')) shell();
  const ms = months(); if (!ms.includes(month)) month = ms[0] || '';
  $('c-month').innerHTML = ms.map(m => `<option value="${m}">${m.replace('-', ' 年 ')} 月</option>`).join('');
  $('c-month').value = month; $('c-filt').value = filt;
  root.querySelectorAll('[data-cv]').forEach(b => b.style.borderColor = b.dataset.cv === view ? 'var(--red)' : '');
  LINES = buildLines();
  const inc = LINES.filter(l => l.inc), todo = LINES.filter(l => l.issues.length);
  const K = [['当月收到发票', new Set(LINES.map(l => l.r.inv || l.key)).size + ' 张', `${LINES.length} 行明细`], ['纳入索赔', inc.length + ' 行', '可在表中勾选调整'], ['索赔差额合计', fmt(P.R.length ? inc.reduce((s, l) => s + (l.U || 0), 0) : 0), 'AED，不含税', 1], ['待处理', todo.length + ' 行', '缺数量、缺基准价等'], ['资料提交截止', month ? dstr(new Date(eom(month).getTime() + 28 * 864e5)) : '–', '最晚一张发票 +28 天']];
  $('c-kpis').innerHTML = K.map(k => `<div class="kpi${k[3] ? ' hot' : ''}"><div class="l">${k[0]}</div><div class="num">${esc(k[1])}</div><div class="small">${k[2]}</div></div>`).join('');
  $('c-msg').textContent = BRK.rows.length ? `已载入材料分项表：${BRK.file}（${BRK.rows.length} 行）。没有分项的发票按整张发票一行列出，需补数量。` : '尚未上传材料分项表：每期付款先按一行列出。下载模板后，按付款包里的 Att.2 结算清单填每种材料的本期数量和单价（合计应等于 JSD 金额）。';
  $('c-body').innerHTML = view === 'lib' ? libHTML() : view === 'brk' ? brkHTML() : view === 'nmap' ? nmapHTML() : linesHTML();
}
function linesHTML() {
  let A = LINES; if (filt === 'inc') A = A.filter(l => l.inc); if (filt === 'todo') A = A.filter(l => l.issues.length);
  const opts = (sel) => `<option value="">（自动）</option>` + LIB.map(b => `<option value="${b.id}"${sel === b.id ? ' selected' : ''}>${b.id} ${esc(b.name)}${b.rate == null ? '（待补价）' : ''}</option>`).join('');
  return `<div class="scroll" style="margin-top:12px"><table class="stack"><thead><tr><th>纳入</th><th>收到发票日</th><th>供应商</th><th>发票号 / 合同号</th><th>材料分项</th><th>基准项</th><th class="n">数量</th><th class="n">现单价</th><th class="n">基准单价</th><th class="n">现总额</th><th class="n">差额</th><th class="n">涨幅</th><th>影响类型</th><th>提示</th></tr></thead><tbody>` +
    (A.map(l => `<tr><td><input type="checkbox" data-k="${esc(l.key)}" data-f="inc"${l.inc ? ' checked' : ''} aria-label="纳入索赔"></td><td style="white-space:nowrap">${dstr(l.r.invd)}${l.late ? '<br><span class="tag red">超 28 天</span>' : ''}</td><td>${esc(l.r.name)}</td><td>${esc(l.r.inv)}<br><span class="small">${esc(l.r.lpo)}</span></td><td>${esc(l.it.desc)}${l.it.unit ? ' <span class="small">(' + esc(l.it.unit) + ')</span>' : ''}</td><td><select data-k="${esc(l.key)}" data-f="bid" aria-label="基准项" style="min-width:150px">${opts(OVR[l.key]?.bid || l.it.bid || '')}</select>${l.lib ? `<br><span class="small">${esc(l.lib.id)} ${esc(l.lib.unit)}</span>` : ''}</td><td class="n">${l.it.src === 'brk' && l.it.qty != null ? f2(l.qty) : `<input type="number" step="any" data-k="${esc(l.key)}" data-f="qty" value="${l.qty ?? ''}" style="width:90px;min-height:36px" aria-label="数量">`}</td><td class="n">${f2(l.rate)}</td><td class="n">${f2(l.brate)}</td><td class="n">${f2(l.amt)}</td><td class="n ${l.U > 0 ? 'red' : ''}">${f2(l.U)}</td><td class="n">${l.O ? pct(l.U / l.O) : '–'}</td><td><select data-k="${esc(l.key)}" data-f="type" aria-label="影响类型">${TYPES.map(t => `<option${t === l.type ? ' selected' : ''}>${t}</option>`).join('')}</select></td><td class="small">${l.issues.map(esc).join('；')}</td></tr>`).join('') || '<tr><td colspan="14" class="empty">这个月没有收到的发票</td></tr>') + '</tbody></table></div>';
}
function libHTML() {
  return `<p class="sub" style="margin-top:12px">基准期 2026-01-01 至 2026-03-31。单价可直接修改；空白表示公开渠道查不到，需补该期间的供应商报价（填入后自动用于计算）。修改只保存在本浏览器，导出文件里会带上这张表。</p>
  <p class="sub" style="margin-top:6px">${PROJ.rows.length ? `已导入项目合同价：${esc(PROJ.file)}，${PROJ.rows.length} 项（其中 ${PROJ.rows.filter(b => b.ok).length} 项在基准期内，参与自动匹配并优先于市场价；期外价格只作参考，需补基准期报价）。` : '项目合同价未导入：点上方“导入基准价格库”，选《输出》里的「基准价格库」Excel。线上版本只内置公开市场价。'}</p>
  <div class="scroll"><table class="stack"><thead><tr><th>编号</th><th>影响分类</th><th>品名</th><th>单位</th><th class="n">基准单价 (AED)</th><th>价格日期</th><th>匹配关键词</th><th>来源</th></tr></thead><tbody>` +
  LIB.map((b, i) => `<tr><td>${esc(b.id)}</td><td>${esc(b.cls)}</td><td>${esc(b.name)}</td><td><input data-li="${i}" data-f="unit" value="${esc(b.unit)}" style="width:70px;min-height:36px" aria-label="单位"></td><td class="n"><input type="number" step="any" data-li="${i}" data-f="rate" value="${b.rate ?? ''}" placeholder="待补" style="width:100px;min-height:36px" aria-label="基准单价"></td><td><input data-li="${i}" data-f="date" value="${esc(b.date)}" style="width:110px;min-height:36px" aria-label="价格日期"></td><td><input data-li="${i}" data-f="kw" value="${esc(b.kw)}" style="width:150px;min-height:36px" aria-label="匹配关键词"></td><td class="small"><input data-li="${i}" data-f="src" value="${esc(b.src)}" style="width:260px;min-height:36px" aria-label="来源">${b.url ? `<br><a href="${esc(b.url)}" target="_blank" rel="noopener">查看来源</a>` : ''}</td></tr>`).join('') +
  `</tbody></table></div><p style="margin-top:12px;display:flex;gap:8px;flex-wrap:wrap"><button class="btn ghost" type="button" id="c-addlib">新增基准项</button><button class="btn ghost" type="button" id="c-resetlib">恢复内置市场价</button>${PROJ.rows.length ? '<button class="btn ghost" type="button" id="c-clrproj">清除项目合同价</button>' : ''}</p>`;
}
function nmapHTML() {
  const sups = [...new Set(P.R.map(r => String(r.name || '').trim()).filter(Boolean))].sort();
  return `<p class="sub" style="margin-top:12px">台账里的供应商名和结算文件夹名写法不同时，在这里对应，导出“附件索引”和付款包路径时会换成文件夹的写法。${NMAP.file ? '已导入：' + esc(NMAP.file) + '。' : ''}只保存在本浏览器。</p>
  <div class="scroll"><table class="stack"><thead><tr><th>台账供应商名</th><th>结算文件夹名</th><th></th></tr></thead><tbody>` +
  (NMAP.rows.map((x, i) => `<tr><td><input list="c-sups" data-ni="${i}" data-f="led" value="${esc(x.led)}" style="width:100%;min-width:260px;min-height:36px" aria-label="台账供应商名"></td><td><input data-ni="${i}" data-f="dir" value="${esc(x.dir)}" style="width:100%;min-width:260px;min-height:36px" aria-label="结算文件夹名"></td><td><button class="btn ghost" type="button" data-ndel="${i}">删除</button></td></tr>`).join('') || '<tr><td colspan="3" class="empty">还没有对照。可以逐行新增，或导入对照表（两列：台账供应商名、结算文件夹名）。</td></tr>') +
  `</tbody></table></div><datalist id="c-sups">${sups.map(n => `<option value="${esc(n)}">`).join('')}</datalist>
  <p style="margin-top:12px;display:flex;gap:8px;flex-wrap:wrap"><button class="btn ghost" type="button" id="c-addn">新增一行</button><label class="btn ghost" for="c-nfile" tabindex="0" id="c-nbtn">导入对照表</label><input type="file" id="c-nfile" accept=".xlsx,.xls,.csv" hidden>${NMAP.rows.length ? '<button class="btn ghost" type="button" id="c-clrn">清空对照</button>' : ''}</p>`;
}
function importNmap(f) {
  if (!f || !need()) return;
  f.arrayBuffer().then(buf => {
    const wb = XLSX.read(buf, {type: 'array'}); const ws = wb.Sheets['供应商名对照'] || wb.Sheets[wb.SheetNames[0]];
    const a = XLSX.utils.sheet_to_json(ws, {header: 1, defval: '', raw: false});
    const hi = a.findIndex(r => r.some(c => /台账/.test(c)) && r.some(c => /文件夹/.test(c)));
    const H = hi >= 0 ? a[hi].map(String) : [], li = hi >= 0 ? H.findIndex(h => /台账/.test(h)) : 0, di = hi >= 0 ? H.findIndex(h => /文件夹/.test(h)) : 1;
    const rows = a.slice(hi + 1).map(r => ({led: String(r[li] || '').trim(), dir: String(r[di] || '').trim()})).filter(x => x.led && x.dir);
    if (!rows.length) throw new Error('没有找到“台账供应商名 / 结算文件夹名”两列');
    NMAP = {file: f.name, rows}; save(LS.nmap, NMAP); view = 'nmap'; draw();
  }).catch(err => { $('c-msg').textContent = '对照表读取失败：' + err.message; });
}
function brkHTML() {
  if (!BRK.rows.length) return '<p class="empty">还没有上传材料分项表。点“下载材料分项模板”，按发票逐行填写每种材料的数量和单价后上传。</p>';
  return `<p class="sub" style="margin-top:12px">${esc(BRK.file)} · ${BRK.rows.length} 行。按“发票号”与付款台账对应。</p><div class="scroll"><table class="stack"><thead><tr><th>发票号</th><th>合同/订单号</th><th>期数</th><th>供应商</th><th>物料描述</th><th>单位</th><th class="n">数量</th><th class="n">单价</th><th class="n">金额</th><th>基准库编号</th><th>台账中找到</th></tr></thead><tbody>` +
    BRK.rows.map(b => { const hit = P.R.some(r => (norm(r.lpo) === norm(b.lpo) && pcNo(r.ipc) === pcNo(b.pc)) || (norm(r.inv) && norm(r.inv) === norm(b.inv))); return `<tr><td>${esc(b.inv)}</td><td>${esc(b.lpo)}</td><td>${esc(b.pc)}</td><td>${esc(b.sup)}</td><td>${esc(b.desc)}</td><td>${esc(b.unit)}</td><td class="n">${f2(+b.qty)}</td><td class="n">${f2(+b.rate)}</td><td class="n">${f2(+b.amt)}</td><td>${esc(b.bid)}</td><td>${hit ? '是' : '<span class="red">否</span>'}</td></tr>`; }).join('') +
    `</tbody></table></div><p style="margin-top:12px"><button class="btn ghost" type="button" id="c-clrbrk">清除材料分项表</button></p>`;
}
function onEdit(e) {
  const t = e.target;
  if (t.dataset.k) { const o = OVR[t.dataset.k] ??= {}; o[t.dataset.f] = t.type === 'checkbox' ? t.checked : t.value; save(LS.ovr, OVR); draw(); return; }
  if (t.dataset.ni != null) { NMAP.rows[+t.dataset.ni][t.dataset.f] = t.value.trim(); save(LS.nmap, NMAP); return; }
  if (t.id === 'c-nfile') { importNmap(t.files[0]); t.value = ''; return; }
  if (t.dataset.li != null) { const b = LIB[+t.dataset.li]; b[t.dataset.f] = t.dataset.f === 'rate' ? (t.value === '' ? null : +t.value) : t.value; if (b.proj) save(LS.proj, PROJ); else save(LS.lib, MKT); }
}
root.addEventListener('change', e => onEdit(e));
root.addEventListener('keydown', e => { if (e.target.id === 'c-nbtn' && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); $('c-nfile').click(); } });
root.addEventListener('click', e => {
  const cv = e.target.closest('[data-cv]'); if (cv) { view = cv.dataset.cv; draw(); return; }
  if (e.target.id === 'c-addlib') { const n = 'B' + String(MKT.length + 1).padStart(2, '0'); MKT.push({id: n, cls: '其它Others', name: '新基准项（请修改品名）', unit: '', rate: null, date: '', type: 'Material Price Increase', kw: '', src: '', url: ''}); save(LS.lib, MKT); relib(); draw(); }
  if (e.target.id === 'c-resetlib') { MKT = LIB0.map(x => ({...x})); save(LS.lib, MKT); relib(); draw(); }
  if (e.target.id === 'c-clrproj') { PROJ = {file: '', rows: []}; save(LS.proj, PROJ); relib(); draw(); }
  if (e.target.id === 'c-addn') { NMAP.rows.push({led: '', dir: ''}); save(LS.nmap, NMAP); draw(); }
  if (e.target.dataset.ndel != null) { NMAP.rows.splice(+e.target.dataset.ndel, 1); save(LS.nmap, NMAP); draw(); }
  if (e.target.id === 'c-clrn') { NMAP = {file: '', rows: []}; save(LS.nmap, NMAP); draw(); }
  if (e.target.id === 'c-clrbrk') { BRK = {file: '', rows: []}; save(LS.brk, BRK); draw(); }
});

/* ---------- 基准价格库导入（项目合同价） ---------- */
function importLib(f) {
  if (!f || !need()) return;
  f.arrayBuffer().then(buf => {
    const wb = XLSX.read(buf, {type: 'array', cellFormula: true});
    const ws = wb.Sheets['基准价格库'] || wb.Sheets[wb.SheetNames[0]];
    const a = XLSX.utils.sheet_to_json(ws, {header: 1, defval: '', raw: true});
    const hi = a.findIndex(r => r.some(c => /编号/.test(c)) && r.some(c => /单价/.test(c)));
    if (hi < 0) throw new Error('没有找到“编号 / 单价”表头');
    const H = a[hi].map(String), col = re => H.findIndex(h => re.test(h));
    const c = {id: col(/编号/), cls: col(/分类/), name: col(/品名|规格/), unit: col(/单位/), rate: col(/单价/), date: col(/日期/), ok: col(/基准期/), sup: col(/供应商/), ref: col(/合同|报价编号/), file: col(/依据文件|文件/), kw: col(/关键词/), type: col(/影响类型/)};
    const rows = [];
    for (let i = hi + 1; i < a.length; i++) {
      const r = a[i], g = k => c[k] >= 0 ? r[c[k]] : '';
      if (!g('id') && !g('name')) continue;
      let date = g('date'); if (typeof date === 'number') date = dstr(new Date(Math.round((date - 25569) * 864e5)));
      date = String(date).slice(0, 10);
      const d = toDate(date), inWin = d ? d >= BASE_FROM && d <= BASE_TO : /^是/.test(String(g('ok')));
      // 依据文件列可能是 HYPERLINK 公式：取路径
      let file = ''; if (c.file >= 0) { const cell = ws[XLSX.utils.encode_cell({r: i, c: c.file})]; const m = cell && cell.f && cell.f.match(/HYPERLINK\(\s*"([^"]+)"/i); file = m ? m[1] : String(g('file')); }
      const rate = g('rate') === '' ? null : +g('rate');
      rows.push({id: String(g('id') || 'P' + rows.length), cls: String(g('cls')), name: String(g('name')), unit: String(g('unit')), rate: isNaN(rate) ? null : rate, date, type: String(g('type') || 'Material Price Increase'),
        kw: inWin ? String(g('kw')) : '', ok: inWin, proj: true, url: '',
        src: [g('sup'), g('ref')].filter(Boolean).join('；') + (inWin ? '' : '；价格日期不在基准期内，仅作参考，需补基准期报价') + (file ? '；依据：' + file : '')});
    }
    if (!rows.length) throw new Error('表里没有价格行');
    PROJ = {file: f.name, rows}; save(LS.proj, PROJ); relib(); view = 'lib'; draw();
  }).catch(err => { $('c-msg').textContent = '基准价格库读取失败：' + err.message; });
}

/* ---------- 材料分项表：模板与上传 ---------- */
const BH = ['发票号 Invoice No', '合同/订单号 LPO Ref', '期数 PC No', '供应商 Supplier', '物料描述 Description', '单位 Unit', '数量 Qty', '单价(不含税) Rate', '金额(不含税) Amount', '基准库编号 Baseline ID(可选)', '影响类型 Impact Type(可选)', '备注 Remark'];
function need() { if (!window.XLSX) { $('c-msg').textContent = '表格库没有加载成功，请检查网络后刷新。'; return false; } return true; }
function template() {
  if (!need()) return;
  const rows = P.R.filter(r => r.invd && ym(r.invd) === month).map(r => [r.inv, r.lpo, pcNo(r.ipc), r.name, r.scope, '', '', '', r.jsd || '', '', '', '付款包 Att.2：' + pcDir(r)]);
  const ws = XLSX.utils.aoa_to_sheet([BH, ...rows]); ws['!cols'] = BH.map((h, i) => ({wch: [18, 26, 8, 34, 36, 8, 10, 14, 14, 14, 26, 50][i]}));
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, '材料分项');
  const lib = XLSX.utils.aoa_to_sheet([['编号', '品名', '单位'], ...LIB.map(b => [b.id, b.name, b.unit])]); XLSX.utils.book_append_sheet(wb, lib, '基准库编号');
  XLSX.writeFile(wb, `材料分项模板-${month}.xlsx`);
}
function upload(f) {
  if (!f || !need()) return;
  f.arrayBuffer().then(buf => {
    const wb = XLSX.read(buf, {type: 'array'}); const ws = wb.Sheets[wb.SheetNames[0]];
    const a = XLSX.utils.sheet_to_json(ws, {header: 1, defval: '', raw: true});
    const h = a.findIndex(r => r.some(c => /发票号|Invoice/i.test(String(c))));
    if (h < 0) throw new Error('没有找到“发票号”表头，请使用模板');
    const hd = a[h].map(String), col = re => hd.findIndex(x => re.test(x));
    const c = {inv: col(/发票号|Invoice/i), lpo: col(/合同|LPO/i), pc: col(/期数|PC No/i), cost: col(/成本代码|Cost Code/i), sup: col(/供应商|Supplier/i), desc: col(/描述|Description/i), unit: col(/单位|Unit/i), qty: col(/数量|Qty/i), rate: col(/单价|Rate/i), amt: col(/金额|Amount/i), bid: col(/基准|Baseline/i), type: col(/影响类型|Impact/i), remark: col(/备注|Remark/i)};
    const rows = a.slice(h + 1).map(r => Object.fromEntries(Object.entries(c).map(([k, i]) => [k, i < 0 ? '' : r[i]]))).filter(r => String(r.inv).trim() && (r.desc || r.qty || r.amt));
    BRK = {file: f.name, rows}; save(LS.brk, BRK); view = 'lines'; draw();
  }).catch(err => { $('c-msg').textContent = '材料分项表读取失败：' + err.message; });
}

/* ---------- 导出：公司格式明细表 + 追溯列 + 发票清单 + 基准库 + 附件索引 + 汇总 ---------- */
function exportX() {
  if (!need() || !month) return;
  const L = LINES.filter(l => l.inc), period = dstr(eom(month)), wb = XLSX.utils.book_new();
  const H1 = ['No\n序号', 'Impact Category影响类别\n(直接/间接)', 'Impact Type\n影响类型', 'Impact Classification\n影响分类', 'Impact Period\n影响周期', 'Description\n描述', 'Unit\n单位', 'Standard Cost\n标准成本', '', '', 'Original Procurement Price\n原采购价（基准期市场价）', '', '', '', '', 'Actual Procurement Price\n现采购价', '', '', '', '', '', '', 'Supporting Documents\n支撑文件/附件', 'Remark\n备注（涨幅）', '收到发票日\nReceived Invoice Date', '索赔月份\nClaim Month', '合同/订单号\nContract/LPO Ref', '发票号\nInvoice No.', 'HWSP 收票登记号', 'JSD 结算流程号', 'JSD 当期结算不含税金额', '核对差异\nT − JSD', '付款状态 / 支票号', '资料提交截止\n收票日+28天', '基准价来源', '提示'];
  const H2 = ['', '', '', '', '', '', '', 'Qty\n量', 'Rate\n单价', 'Amount\n总额', 'Supplier / Source\n供应商/来源', 'Price Date\n价格日期', 'Qty\n量', 'Rate\n单价', 'Amount\n总额', 'Supplier\n供应商', 'Contract Date\n合同录入日期', 'Qty\n量', 'Rate\n单价', 'Amount\n总额', 'Difference\n差额', 'Settlement Date\n结算月份'];
  const aoa = [['战争索赔成本明细表 Detailed Cost Statements for War Reparations Claims'], ['日期 Date', dstr(today)], ['项目名称 Project Name：J2002', '', '', '', '', `索赔月份：${month}（按收到发票日）`], H1, H2, []];
  L.forEach((l, i) => {
    const r = l.r, b = l.lib || {};
    aoa.push([i + 1, 'Direct', l.type, b.cls || '', period, l.it.desc, b.unit || l.it.unit, l.qty, l.brate, null, b.src ? (b.src.split('：')[0]) : '', b.date || '', l.qty, l.brate, null, r.name, htdDate(r.htd), l.qty, l.rate, null, null, flowMonth(r.jsdno), `付款包 ${pcDir(r)}（发票、送货单、Att.2）; LPO ${r.lpo}; HWSP ${r.hwsp}`, null, dstr(r.invd), month, r.lpo, r.inv, r.hwsp, r.jsdno, r.jsd, null, r.chno ? `${r.tt ? 'TT' : '支票 ' + r.chno}` : (r.jfkst ? 'JFK ' + r.jfkst : '未支付'), dstr(l.deadline), b.src || '', l.issues.join('；')]);
  });
  const first = 7, last = first + L.length - 1;
  aoa.push(['Total 总和', '', '', '', '', '', '', '', '', null, '', '', '', '', null, '', '', '', '', null, null, '', '', null]);
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  const F = (c, r, f, v) => { ws[c + r] = {t: 'n', f, v: v ?? 0}; };
  for (let r = first; r <= last; r++) {
    const l = L[r - first];
    F('J', r, `H${r}*I${r}`, l.O); F('O', r, `M${r}*N${r}`, l.O); F('T', r, `R${r}*S${r}`, l.amt); F('U', r, `T${r}-O${r}`, l.U); F('X', r, `IF(O${r}=0,"",T${r}/O${r}-1)`, l.O ? l.U / l.O : 0); F('AF', r, `T${r}-AE${r}`, (l.amt || 0) - (l.r.jsd || 0));
  }
  const tr = last + 1; if (L.length) { for (const c of ['J', 'O', 'T', 'U']) F(c, tr, `SUM(${c}${first}:${c}${last})`); F('X', tr, `IF(O${tr}=0,"",T${tr}/O${tr}-1)`); }
  ws['!merges'] = [{s: {r: 3, c: 7}, e: {r: 3, c: 9}}, {s: {r: 3, c: 10}, e: {r: 3, c: 14}}, {s: {r: 3, c: 15}, e: {r: 3, c: 21}}, ...[0, 1, 2, 3, 4, 5, 6, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35].map(c => ({s: {r: 3, c}, e: {r: 4, c}})), {s: {r: tr - 1, c: 0}, e: {r: tr - 1, c: 5}}];
  ws['!cols'] = [6, 10, 22, 14, 12, 34, 8, 9, 9, 12, 30, 12, 9, 9, 12, 34, 13, 9, 9, 12, 12, 11, 40, 10, 12, 10, 26, 18, 22, 22, 14, 12, 16, 13, 40, 30].map(w => ({wch: w}));
  XLSX.utils.book_append_sheet(wb, ws, '明细表|Details');
  // 汇总
  const S = {}; for (const l of L) { const k = l.type; (S[k] ??= {n: 0, O: 0, T: 0, U: 0}); S[k].n++; S[k].O += l.O || 0; S[k].T += l.amt || 0; S[k].U += l.U || 0; }
  const sum = [['汇总 Summary', `索赔月份 ${month}`], [], ['影响类型 Impact Type', '行数', '原采购总额 (AED)', '现采购总额 (AED)', '差额 (AED)', '涨幅'], ...Object.entries(S).map(([k, v]) => [k, v.n, v.O, v.T, v.U, v.O ? v.U / v.O : '']), ['合计', L.length, L.reduce((s, l) => s + (l.O || 0), 0), L.reduce((s, l) => s + (l.amt || 0), 0), L.reduce((s, l) => s + (l.U || 0), 0)], [], ['待补项（未纳入或有提示的行）'], ['发票号', '供应商', '材料', '提示'], ...LINES.filter(l => l.issues.length).map(l => [l.r.inv, l.r.name, l.it.desc, l.issues.join('；')])];
  const ss = XLSX.utils.aoa_to_sheet(sum); ss['!cols'] = [{wch: 34}, {wch: 34}, {wch: 34}, {wch: 50}, {wch: 14}, {wch: 10}];
  XLSX.utils.book_append_sheet(wb, ss, '汇总 Summary');
  // 发票追溯清单
  const inv = [['收到发票日', '索赔月份', '供应商', '工作范围', 'SAP 合同类型', '合同/订单号', 'HTD 合同录入流程号', '成本代码', '期数', '计量周期', '发票号', 'HWSP 收票登记号', 'JSD 当期结算不含税', 'JSD 流程号', 'JSD 状态', 'JFK 当期支付含税', 'JFK 流程号', 'JFK 状态', '支票号', '支票日期', '是否纳入索赔']];
  const seenInv = new Set();
  for (const l of LINES) { const r = l.r, k = r.inv + '|' + r.lpo + '|' + r.jsdno + '|' + r.jsd; if (seenInv.has(k)) continue; seenInv.add(k); inv.push([dstr(r.invd), month, r.name, r.scope, r.type, r.lpo, r.htd, r.cost, r.ipc, dstr(r.period), r.inv, r.hwsp, r.jsd, r.jsdno, r.jsdst, r.jfk, r.jfkno, r.jfkst, r.chno, r.tt ? 'TT' : dstr(r.chd), LINES.some(x => x.r === r && x.inc) ? '是' : '否']); }
  const wi = XLSX.utils.aoa_to_sheet(inv); wi['!cols'] = inv[0].map(() => ({wch: 18})); XLSX.utils.book_append_sheet(wb, wi, '发票追溯清单');
  // 基准价格库
  const lb = [['编号', '影响分类', '品名', '单位', '基准单价 (AED)', '价格日期', '影响类型', '来源', '来源链接'], ...LIB.map(b => [b.id, b.cls, b.name, b.unit, b.rate ?? '待补报价', b.date, b.type, b.src, b.url])];
  const wl = XLSX.utils.aoa_to_sheet(lb); wl['!cols'] = [8, 14, 34, 8, 14, 12, 24, 60, 50].map(w => ({wch: w})); XLSX.utils.book_append_sheet(wb, wl, '基准价格库');
  // 附件索引
  const ax = [['明细序号', '发票号', '文件类型', '结算文件夹路径（类别目录下）', '页码 / 说明（请填写）'], ...L.flatMap((l, i) => [['付款包：发票（RECEIVED 收票章）', pcDir(l.r)], ['付款包：送货单（QC CHECKED）', pcDir(l.r)], ['付款包：Att.2 结算清单', pcDir(l.r)], ['现合同 LPO', pcDir(l.r).replace(/PC\d+\/$/, '') + 'LPO.pdf'], ['基准期报价 / 市场价依据', (l.lib && l.lib.url) || '']].map(([n, p]) => [i + 1, l.r.inv, n, p, '']))];
  const wa = XLSX.utils.aoa_to_sheet(ax); wa['!cols'] = [10, 18, 30, 70, 30].map(w => ({wch: w})); XLSX.utils.book_append_sheet(wb, wa, '附件索引');
  XLSX.writeFile(wb, `战争索赔依据-J2002-${month}.xlsx`);
}

window.addEventListener('ledger', () => draw());
if (P.R.length) draw(); else root.innerHTML = '<p class="empty">请先上传付款台账。</p>';
}
