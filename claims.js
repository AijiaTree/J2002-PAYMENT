/* 战争索赔依据模块：以付款台账为底账，按“收到发票日”归入索赔月，按材料分项对比基准期（2026-01-01 至 2026-03-31）市场价，导出公司格式明细表。 */
{
const P = window.PAYDASH, $ = id => document.getElementById(id);
const esc = P.esc, fmt = P.fmt, dstr = P.dstr, toDate = P.toDate;
const f2 = n => n == null || isNaN(n) ? '' : (Math.round(n * 100) / 100).toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2});
const pct = x => x == null || !isFinite(x) ? '–' : (x * 100).toFixed(1) + '%';
const now = new Date(), today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
const BASE_FROM = new Date(2026, 0, 1), BASE_TO = new Date(2026, 2, 31);
const LS = {lib: 'warClaims.lib.v1', proj: 'warClaims.proj.v1', nmap: 'warClaims.nmap.v1', brk: 'warClaims.brk.v1', ovr: 'warClaims.ovr.v1', cdate: 'warClaims.cdate.v1'};
const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v ?? d; } catch (e) { return d; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
// 合同日期（LPO 签订日期）：从本机「合同日期对照」Excel 导入，只存在本浏览器
let CDATE = load(LS.cdate, {file: '', map: {}});
const cdOf = lpo => CDATE.map[String(lpo || '').toUpperCase().replace(/[^A-Z0-9]/g, '')] || null;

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
const dirName = P.dirName;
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
      if (r.st === 's-') issues.push('结算准备中：线下审批未完成，JSD 未上传，暂无结算文件夹');
      if (!cdOf(r.lpo)) issues.push('缺合同日期（LPO 签订日期）');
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
    <div class="acts"><button class="btn ghost" type="button" id="c-tpl">下载材料分项模板</button><label class="btn ghost" for="c-cd" tabindex="0" id="c-cdbtn">导入合同日期</label><input type="file" id="c-cd" accept=".xlsx,.xls" hidden><label class="btn ghost" for="c-lib" tabindex="0" id="c-libbtn">导入基准价格库</label><input type="file" id="c-lib" accept=".xlsx,.xls" hidden><label class="btn ghost" for="c-brk" tabindex="0" id="c-brkbtn">上传材料分项表</label><input type="file" id="c-brk" accept=".xlsx,.xls,.csv" hidden><button class="btn" type="button" id="c-exp">导出当月索赔依据 (.xlsx)</button></div>
  </div>
  <p class="small" id="c-msg"></p>
  <div class="kpis" id="c-kpis"></div>
  <div class="chips" style="margin-top:18px"><button class="chip" type="button" data-cv="lines">当月明细表</button><button class="chip" type="button" data-cv="lib">基准价格库</button><button class="chip" type="button" data-cv="brk">材料分项表</button></div>
  <div id="c-body"></div>`;
  $('c-month').addEventListener('input', e => { month = e.target.value; draw(); });
  $('c-filt').addEventListener('input', e => { filt = e.target.value; draw(); });
  $('c-tpl').addEventListener('click', template);
  $('c-exp').addEventListener('click', () => exportX().catch(e => { $('c-msg').textContent = '导出失败：' + e.message; }));
  $('c-brk').addEventListener('change', e => { upload(e.target.files[0]); e.target.value = ''; });
  $('c-lib').addEventListener('change', e => { importLib(e.target.files[0]); e.target.value = ''; });
  $('c-cd').addEventListener('change', e => { importCd(e.target.files[0]); e.target.value = ''; });
  $('c-cdbtn').addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('c-cd').click(); } });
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
  $('c-body').innerHTML = view === 'lib' ? libHTML() : view === 'brk' ? brkHTML() : linesHTML();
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
function brkHTML() {
  if (!BRK.rows.length) return '<p class="empty">还没有上传材料分项表。点“下载材料分项模板”，按发票逐行填写每种材料的数量和单价后上传。</p>';
  return `<p class="sub" style="margin-top:12px">${esc(BRK.file)} · ${BRK.rows.length} 行。按“发票号”与付款台账对应。</p><div class="scroll"><table class="stack"><thead><tr><th>发票号</th><th>合同/订单号</th><th>期数</th><th>供应商</th><th>物料描述</th><th>单位</th><th class="n">数量</th><th class="n">单价</th><th class="n">金额</th><th>基准库编号</th><th>台账中找到</th></tr></thead><tbody>` +
    BRK.rows.map(b => { const hit = P.R.some(r => (norm(r.lpo) === norm(b.lpo) && pcNo(r.ipc) === pcNo(b.pc)) || (norm(r.inv) && norm(r.inv) === norm(b.inv))); return `<tr><td>${esc(b.inv)}</td><td>${esc(b.lpo)}</td><td>${esc(b.pc)}</td><td>${esc(b.sup)}</td><td>${esc(b.desc)}</td><td>${esc(b.unit)}</td><td class="n">${f2(+b.qty)}</td><td class="n">${f2(+b.rate)}</td><td class="n">${f2(+b.amt)}</td><td>${esc(b.bid)}</td><td>${hit ? '是' : '<span class="red">否</span>'}</td></tr>`; }).join('') +
    `</tbody></table></div><p style="margin-top:12px"><button class="btn ghost" type="button" id="c-clrbrk">清除材料分项表</button></p>`;
}
function onEdit(e) {
  const t = e.target;
  if (t.dataset.k) { const o = OVR[t.dataset.k] ??= {}; o[t.dataset.f] = t.type === 'checkbox' ? t.checked : t.value; save(LS.ovr, OVR); draw(); return; }
  if (t.dataset.li != null) { const b = LIB[+t.dataset.li]; b[t.dataset.f] = t.dataset.f === 'rate' ? (t.value === '' ? null : +t.value) : t.value; if (b.proj) save(LS.proj, PROJ); else save(LS.lib, MKT); }
}
root.addEventListener('change', e => onEdit(e));
root.addEventListener('click', e => {
  const cv = e.target.closest('[data-cv]'); if (cv) { view = cv.dataset.cv; draw(); return; }
  if (e.target.id === 'c-addlib') { const n = 'B' + String(MKT.length + 1).padStart(2, '0'); MKT.push({id: n, cls: '其它Others', name: '新基准项（请修改品名）', unit: '', rate: null, date: '', type: 'Material Price Increase', kw: '', src: '', url: ''}); save(LS.lib, MKT); relib(); draw(); }
  if (e.target.id === 'c-resetlib') { MKT = LIB0.map(x => ({...x})); save(LS.lib, MKT); relib(); draw(); }
  if (e.target.id === 'c-clrproj') { PROJ = {file: '', rows: []}; save(LS.proj, PROJ); relib(); draw(); }
  if (e.target.id === 'c-clrbrk') { BRK = {file: '', rows: []}; save(LS.brk, BRK); draw(); }
});

/* ---------- 基准价格库导入（项目合同价） ---------- */
function importCd(f) {
  if (!f || !need()) return;
  f.arrayBuffer().then(buf => {
    const wb = XLSX.read(buf, {type: 'array', cellDates: true}); const ws = wb.Sheets['合同日期对照'] || wb.Sheets[wb.SheetNames[0]];
    const a = XLSX.utils.sheet_to_json(ws, {header: 1, defval: '', raw: true});
    const hi = a.findIndex(r => r.some(c => /合同|订单/.test(c)) && r.some(c => /LPO.*日期|签订日期/.test(c)));
    if (hi < 0) throw new Error('没有找到“合同 / 订单号、LPO 签订日期”表头');
    const H = a[hi].map(String), li = H.findIndex(h => /合同|订单/.test(h)), di = H.findIndex(h => /LPO.*日期|签订日期/.test(h)), bi = H.findIndex(h => /依据/.test(h) && !/文件/.test(h));
    const map = {};
    for (const r of a.slice(hi + 1)) { const d = toDate(r[di]); if (r[li] && d) map[String(r[li]).toUpperCase().replace(/[^A-Z0-9]/g, '')] = {date: dstr(d), basis: bi >= 0 ? String(r[bi]) : 'LPO'}; }
    if (!Object.keys(map).length) throw new Error('表里没有日期');
    CDATE = {file: f.name, map}; save(LS.cdate, CDATE); draw();
    $('c-msg').textContent = `已导入合同日期：${f.name}（${Object.keys(map).length} 份合同）。`;
  }).catch(err => { $('c-msg').textContent = '合同日期读取失败：' + err.message; });
}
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
async function exportX() {
  if (!month) return;
  if (!window.ExcelJS) { $('c-msg').textContent = '表格样式库没有加载成功，请检查网络后刷新。'; return; }
  const L = LINES.filter(l => l.inc), period = eom(month);
  const U = d => d ? new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())) : null;
  const wb = new ExcelJS.Workbook(); wb.creator = 'J2002 付款看板';
  // 样式：Calibri；深蓝表头，浅蓝分组，斑马纹，合计浅橙
  const NAVY = 'FF1F3864', BLUE = 'FFDDEBF7', GREY = 'FFEDEDED', ZEB = 'FFF7F9FC', TOT = 'FFFCE4D6', INK = 'FF262626', MUTE = 'FF7F7F7F';
  const F = (o = {}) => ({name: 'Calibri', size: 10, color: {argb: INK}, ...o});
  const fill = c => ({type: 'pattern', pattern: 'solid', fgColor: {argb: c}});
  const hair = {style: 'thin', color: {argb: 'FFD9D9D9'}}, BOX = {top: hair, left: hair, bottom: hair, right: hair};
  const NUM = '#,##0.00;-#,##0.00;"-"', PCT = '0.0%;-0.0%;"-"', DATE = 'yyyy-mm-dd';
  const title = (ws, text, sub, span) => {
    ws.mergeCells(1, 1, 1, span); const t = ws.getCell(1, 1); t.value = text; t.font = F({size: 16, bold: true, color: {argb: NAVY}}); t.alignment = {vertical: 'middle'}; ws.getRow(1).height = 28;
    ws.mergeCells(2, 1, 2, span); const s = ws.getCell(2, 1); s.value = sub; s.font = F({size: 10, color: {argb: MUTE}}); ws.getRow(2).height = 18;
  };
  const head = (cell, bg = NAVY) => { cell.font = F({bold: true, color: {argb: bg === NAVY ? 'FFFFFFFF' : INK}}); cell.fill = fill(bg); cell.alignment = {horizontal: 'center', vertical: 'middle', wrapText: true}; cell.border = BOX; };
  const body = (cell, i, fmt) => { cell.font = F(); cell.border = BOX; if (i % 2) cell.fill = fill(ZEB); if (fmt) { cell.numFmt = fmt; cell.alignment = {horizontal: 'right', vertical: 'top'}; } else cell.alignment = {vertical: 'top', wrapText: true}; };
  // 普通表：headers [[标题, 宽, 格式]]，rows 二维数组
  const table = (ws, r0, cols, rows, opt = {}) => {
    cols.forEach(([h, w], c) => { ws.getColumn(c + 1).width = Math.max(ws.getColumn(c + 1).width || 0, w); head(ws.getCell(r0, c + 1)); ws.getCell(r0, c + 1).value = h; });
    ws.getRow(r0).height = opt.hh || 30;
    rows.forEach((row, i) => { row.forEach((v, c) => { const cell = ws.getCell(r0 + 1 + i, c + 1); cell.value = v instanceof Date ? U(v) : v; body(cell, i, cols[c][2]); }); });
    return r0 + rows.length;
  };
  const SUB = `项目 J2002 · 索赔月份 ${month}（按收到发票日归月） · 基准期 2026-01-01 至 2026-03-31 · 金额单位 AED（不含税） · 生成日期 ${dstr(today)}`;

  /* 1. 明细表 Details：公司 A–X 列 + 追溯列 Y–AJ */
  const ws = wb.addWorksheet('明细表|Details', {views: [{state: 'frozen', xSplit: 6, ySplit: 5, zoomScale: 90}], pageSetup: {orientation: 'landscape', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0}});
  title(ws, '战争索赔成本明细表  Detailed Cost Statements for War Reparations Claims', SUB, 24);
  const W = [6, 11, 22, 14, 11, 36, 7, 10, 11, 13, 30, 11, 10, 11, 13, 32, 12, 10, 11, 13, 13, 11, 44, 10, 12, 10, 26, 16, 18, 22, 14, 12, 18, 13, 40, 34];
  W.forEach((w, i) => { ws.getColumn(i + 1).width = w; });
  const G = [[1, 1, 'No\n序号'], [2, 2, 'Impact Category\n影响类别'], [3, 3, 'Impact Type\n影响类型'], [4, 4, 'Impact Classification\n影响分类'], [5, 5, 'Impact Period\n影响周期'], [6, 6, 'Description\n描述'], [7, 7, 'Unit\n单位'], [8, 10, 'Standard Cost 标准成本'], [11, 15, 'Original Procurement Price 原采购价（基准期市场价）'], [16, 22, 'Actual Procurement Price 现采购价'], [23, 23, 'Supporting Documents\n支撑文件 / 附件'], [24, 24, 'Remark\n涨幅'], [25, 36, '追溯信息 Traceability（公司格式之外，供核对）']];
  const S2 = {8: 'Qty 量', 9: 'Rate 单价', 10: 'Amount 总额', 11: 'Supplier / Source\n供应商 / 来源', 12: 'Price Date\n价格日期', 13: 'Qty 量', 14: 'Rate 单价', 15: 'Amount 总额', 16: 'Supplier\n供应商', 17: 'Contract Date\n合同日期（LPO 签订）', 18: 'Qty 量', 19: 'Rate 单价', 20: 'Amount 总额', 21: 'Difference\n差额', 22: 'Settlement\n结算月份', 25: '收到发票日', 26: '索赔月份', 27: '合同 / 订单号 LPO', 28: '发票号', 29: 'HWSP 收票登记号', 30: 'JSD 结算流程号', 31: 'JSD 当期结算\n（不含税）', 32: '核对差异\nT − JSD', 33: '付款状态 / 支票号', 34: '资料提交截止\n收票日 + 28 天', 35: '基准价来源', 36: '提示'};
  for (const [a, b, t] of G) { if (b > a || a >= 25) { ws.mergeCells(4, a, 4, b); } else ws.mergeCells(4, a, 5, a); ws.getCell(4, a).value = t; }
  for (let c = 1; c <= 36; c++) { if (S2[c]) ws.getCell(5, c).value = S2[c]; head(ws.getCell(4, c), c >= 25 ? GREY : NAVY); head(ws.getCell(5, c), c >= 25 ? GREY : BLUE); }
  ws.getRow(4).height = 32; ws.getRow(5).height = 32;
  const first = 6;
  L.forEach((l, i) => {
    const r = l.r, b = l.lib || {}, n = first + i, row = ws.getRow(n);
    const v = [i + 1, 'Direct', l.type, b.cls || '', U(period), l.it.desc, b.unit || l.it.unit, l.qty, l.brate, null, b.src ? b.src.split(/[；：]/)[0] : '', b.date || '', l.qty, l.brate, null, r.name, cdOf(r.lpo) ? U(toDate(cdOf(r.lpo).date)) : null, l.qty, l.rate, null, null, flowMonth(r.jsdno),
      `付款包 ${pcDir(r)}（发票、送货单、Att.2）；LPO ${r.lpo}；HWSP ${r.hwsp}`, null, U(r.invd), month, r.lpo, r.inv, r.hwsp, r.jsdno, r.jsd, null, r.chno ? (r.tt ? 'TT' : '支票 ' + r.chno) : (r.jfkst ? 'JFK ' + r.jfkst : '未支付'), U(l.deadline), b.src || '', l.issues.join('；')];
    v.forEach((x, c) => { row.getCell(c + 1).value = x; });
    row.getCell(10).value = {formula: `H${n}*I${n}`, result: l.O}; row.getCell(15).value = {formula: `M${n}*N${n}`, result: l.O};
    row.getCell(20).value = {formula: `R${n}*S${n}`, result: l.amt}; row.getCell(21).value = {formula: `T${n}-O${n}`, result: l.U};
    row.getCell(24).value = {formula: `IF(O${n}=0,"",T${n}/O${n}-1)`}; row.getCell(32).value = {formula: `T${n}-AE${n}`};
    for (let c = 1; c <= 36; c++) {
      const cell = row.getCell(c);
      body(cell, i, [8, 9, 10, 13, 14, 15, 18, 19, 20, 21, 31, 32].includes(c) ? NUM : c === 24 ? PCT : [5, 17, 25, 34].includes(c) ? DATE : null);
      if (c === 1) cell.alignment = {horizontal: 'center', vertical: 'top'};
      if (c === 21 && (l.U || 0) > 0) cell.font = F({bold: true, color: {argb: 'FFC00000'}});
      if (c === 36 && l.issues.length) cell.font = F({color: {argb: 'FFC00000'}});
    }
  });
  const tr = first + L.length;
  ws.mergeCells(tr, 1, tr, 6); ws.getCell(tr, 1).value = 'Total 总和';
  for (const c of ['J', 'O', 'T', 'U']) ws.getCell(c + tr).value = L.length ? {formula: `SUM(${c}${first}:${c}${tr - 1})`} : 0;
  ws.getCell('X' + tr).value = {formula: `IF(O${tr}=0,"",T${tr}/O${tr}-1)`};
  for (let c = 1; c <= 36; c++) { const cell = ws.getCell(tr, c); cell.font = F({bold: true}); cell.fill = fill(TOT); cell.border = BOX; if ([10, 15, 20, 21].includes(c)) cell.numFmt = NUM; if (c === 24) cell.numFmt = PCT; }
  ws.getRow(tr).height = 22;
  ws.autoFilter = {from: {row: 5, column: 1}, to: {row: Math.max(tr - 1, 5), column: 36}};
  const note = tr + 2;
  ['说明：', '1. 原采购价取基准期（2026-01-01 至 2026-03-31）市场价或项目合同价，来源见“基准价格库”；现采购价取付款包 Att.2 / 发票的分项单价。', '2. 差额 U = T − O；涨幅 X = T / O − 1。追溯列 Y–AJ 为核对用，提交公司时可隐藏。'].forEach((t, k) => { ws.mergeCells(note + k, 1, note + k, 24); const c = ws.getCell(note + k, 1); c.value = t; c.font = F({size: 9, color: {argb: MUTE}, bold: k === 0}); });

  /* 2. 汇总 Summary */
  const ss = wb.addWorksheet('汇总 Summary', {views: [{showGridLines: false}]});
  title(ss, '汇总 Summary', SUB, 6);
  const tot = {O: L.reduce((s, l) => s + (l.O || 0), 0), T: L.reduce((s, l) => s + (l.amt || 0), 0), U: L.reduce((s, l) => s + (l.U || 0), 0)};
  const kp = [['纳入索赔行数', L.length, '0'], ['原采购总额', tot.O, NUM], ['现采购总额', tot.T, NUM], ['索赔差额', tot.U, NUM], ['平均涨幅', tot.O ? tot.U / tot.O : 0, PCT]];
  kp.forEach(([k, v, f], c) => { const a = ss.getCell(4, c + 1), b = ss.getCell(5, c + 1); a.value = k; a.font = F({color: {argb: MUTE}}); b.value = v; b.numFmt = f; b.font = F({size: 16, bold: true, color: {argb: c === 3 ? 'FFC00000' : NAVY}}); b.border = {bottom: {style: 'medium', color: {argb: NAVY}}}; });
  ss.getRow(5).height = 26;
  const grp = f => { const o = {}; for (const l of L) { const k = f(l); (o[k] ??= {n: 0, O: 0, T: 0, U: 0}); o[k].n++; o[k].O += l.O || 0; o[k].T += l.amt || 0; o[k].U += l.U || 0; } return Object.entries(o).sort((a, b) => b[1].U - a[1].U).map(([k, v]) => [k, v.n, v.O, v.T, v.U, v.O ? v.U / v.O : 0]); };
  const cols = n => [[n, 40], ['行数', 8, '0'], ['原采购总额', 18, NUM], ['现采购总额', 18, NUM], ['差额', 18, NUM], ['涨幅', 10, PCT]];
  let r = 7; ss.getCell(r, 1).value = '按影响类型'; ss.getCell(r, 1).font = F({size: 12, bold: true, color: {argb: NAVY}});
  r = table(ss, r + 1, cols('影响类型 Impact Type'), grp(l => l.type)) + 2;
  ss.getCell(r, 1).value = '按类别（材料 / 机械 / 行政）'; ss.getCell(r, 1).font = F({size: 12, bold: true, color: {argb: NAVY}});
  r = table(ss, r + 1, cols('类别'), grp(l => l.r.cat || '')) + 2;
  ss.getCell(r, 1).value = '按供应商'; ss.getCell(r, 1).font = F({size: 12, bold: true, color: {argb: NAVY}});
  r = table(ss, r + 1, cols('供应商'), grp(l => l.r.name)) + 2;
  const todo = LINES.filter(l => l.issues.length);
  ss.getCell(r, 1).value = `待处理（${todo.length} 行：未纳入或有提示）`; ss.getCell(r, 1).font = F({size: 12, bold: true, color: {argb: 'FFC00000'}});
  table(ss, r + 1, [['发票号', 40], ['供应商', 8], ['合同 / 订单号', 18], ['材料', 18], ['提示', 18], ['是否纳入', 10]], todo.map(l => [l.r.inv, l.r.name, l.r.lpo, l.it.desc, l.issues.join('；'), l.inc ? '是' : '否']));
  ss.getColumn(2).width = 34; ss.getColumn(3).width = 26; ss.getColumn(4).width = 36; ss.getColumn(5).width = 40;

  /* 3. 发票追溯清单 */
  const wi = wb.addWorksheet('发票追溯清单', {views: [{state: 'frozen', xSplit: 3, ySplit: 4}]});
  title(wi, '发票追溯清单', SUB, 10);
  const seen = new Set(), IR = [];
  for (const l of LINES) { const x = l.r, k = x.inv + '|' + x.lpo + '|' + x.jsdno + '|' + x.jsd; if (seen.has(k)) continue; seen.add(k); IR.push([x.invd, x.name, x.lpo, x.cat || '', x.scope, x.type, x.htd, x.cost, x.ipc, x.period, x.inv, x.hwsp, x.jsd, x.jsdno, x.jsdst, x.jfk, x.jfkno, x.jfkst, x.chno, x.tt ? 'TT' : x.chd, LINES.some(y => y.r === x && y.inc) ? '是' : '否']); }
  table(wi, 4, [['收到发票日', 12, DATE], ['供应商', 34], ['合同 / 订单号', 26], ['类别', 8], ['工作范围', 24], ['合同类型', 12], ['HTD 合同录入流程号', 24], ['成本代码', 14], ['期数', 6], ['计量周期', 12, DATE], ['发票号', 18], ['HWSP 收票登记号', 20], ['JSD 当期结算（不含税）', 16, NUM], ['JSD 流程号', 22], ['JSD 状态', 11], ['JFK 当期支付（含税）', 16, NUM], ['JFK 流程号', 22], ['JFK 状态', 11], ['支票号', 12], ['支票日期', 12, DATE], ['纳入索赔', 9]], IR);
  wi.autoFilter = {from: {row: 4, column: 1}, to: {row: 4 + IR.length, column: 21}};

  /* 4. 基准价格库 */
  const wl = wb.addWorksheet('基准价格库', {views: [{state: 'frozen', ySplit: 4}]});
  title(wl, '基准价格库（基准期 2026-01-01 至 2026-03-31）', '项目合同价来自本机导入的「基准价格库」；公开市场价为内置；期外价格仅作参考', 9);
  const used = new Set(L.map(l => l.lib && l.lib.id).filter(Boolean));
  table(wl, 4, [['编号', 8], ['影响分类', 14], ['品名', 36], ['单位', 8], ['基准单价 (AED)', 14, NUM], ['价格日期', 12], ['本月是否引用', 10], ['影响类型', 24], ['来源 / 依据文件', 90]], LIB.map(b => [b.id, b.cls, b.name, b.unit, b.rate ?? '待补报价', b.date, used.has(b.id) ? '是' : '', b.type, [b.src, b.url].filter(Boolean).join('；')]));
  wl.autoFilter = {from: {row: 4, column: 1}, to: {row: 4 + LIB.length, column: 9}};

  /* 5. 附件索引 */
  const wa = wb.addWorksheet('附件索引', {views: [{state: 'frozen', ySplit: 4}]});
  title(wa, '附件索引', '结算文件夹路径为《输入》下的类别目录（01-材料 / 02-机械 / 03-行政）之后的部分', 5);
  const CD = {'材料': '01-材料采购-付款凭证', '机械': '02-机械采购-付款凭证', '行政': '03-行政采购-付款凭证'};
  const AX = L.flatMap((l, i) => { const d = (CD[l.r.cat] ? CD[l.r.cat] + '/' : '') + pcDir(l.r); return [['付款包：发票（RECEIVED 收票章）', d], ['付款包：送货单（QC CHECKED）', d], ['付款包：Att.2 结算清单', d], ['现合同 LPO', d.replace(/PC\d+\/$/, '')], ['基准期报价 / 市场价依据', (l.lib && (l.lib.url || (l.lib.src || '').split('依据：')[1])) || '']].map(([n, p]) => [i + 1, l.r.inv, n, p, '']); });
  table(wa, 4, [['明细序号', 9, '0'], ['发票号', 18], ['文件类型', 30], ['结算文件夹路径', 90], ['页码 / 说明（请填写）', 26]], AX);

  for (const sh of wb.worksheets) sh.properties.defaultRowHeight = 18;
  const buf = await wb.xlsx.writeBuffer();
  const url = URL.createObjectURL(new Blob([buf], {type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
  const a = document.createElement('a'); a.href = url; a.download = `战争索赔依据-J2002-${month}.xlsx`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
  return wb;
}

window.CLAIMS = {exportX, get LINES() { return LINES; }, setMonth: m => { month = m; draw(); }};
window.addEventListener('ledger', () => draw());
if (P.R.length) draw(); else root.innerHTML = '<p class="empty">请先上传付款台账。</p>';
}
