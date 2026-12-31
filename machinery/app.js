/* 主程序：登录、各角色页面（A 调度中心界面，支持深色 / 浅色）
   流程：操作手按“换地方”记录一天的轨迹（Zone + 哪位工长叫的）→ 提交
        → 每位工长核对自己叫过的那几段（补工作类别、道路）→ 全部确认后 SE 审核
        → 没填的由机械调度员在“缺报”里补录；故障由机械调度员确认扣除；月底导出 CID-EP-F-03 */
{
const { T, t, L2, $, esc, today, shift, fmtDate, nowHM, r2, fh, uid, gross, bdOverlap, bdHours, bdPending, zoneName, roadsOf, segLabel, segCalc, sheet, toast, pickTime, pickNum, pickOne, pickText, mins, isRest, mgroup } = U;
const L = LISTS;
const TABS = {
  foreman: ['fm', 'book'],
  mechanic: ['board', 'missing', 'bd', 'bookd', 'export', 'machines'],
  se: ['board', 'approve', 'missing', 'bd', 'book'],
  admin: ['board', 'approve', 'missing', 'bd', 'bookd', 'export', 'cost', 'machines', 'people', 'settings']
};
const TABN = { board: ['现场看板', 'Site board'], approve: ['审核', 'Approve'], missing: ['缺报', 'Missing'], bd: ['故障', 'Breakdowns'], export: ['月度导出', 'Monthly'], cost: ['成本分析', 'Cost analysis'],
  machines: ['LPO', 'LPOs'], people: ['人员', 'People'], settings: ['设置', 'Settings'], fm: ['我的机械', 'My machines'], op: ['操作手页', 'Operator'], book: ['预约', 'Book'], bookd: ['预约协调', 'Bookings'] };
const S = { me: null, tab: '', date: today(), machines: [], people: [], ts: [], recent: [], bds: [], mts: [], drafts: {}, books: [], bkDraft: {}, bkQ: '', scanReg: new URLSearchParams(location.search).get('m') || '', scanMid: '', scStep: '', bkNew: null, bkTab: 'todo', bkSel: '', bkVd: '', loading: false, showNt: false, paneOpen: false, loadedAt: '',
  opM: '', fmOpen: '', fmAll: false,
  bsel: '', bf: { s: '', z: '', c: '', f: '', q: '' },
  apFilter: 'todo', apSel: new Set(), apOpen: '', apEdit: false,
  missSel: '', bfd: null,
  bdFilter: 'todo', bdSel: '', bdTs: {}, bdH: {}, bdQ: '', bdMid: '', bdHist: {},
  mFilter: 'on', mQ: '', mSel: '', mDraft: null,
  pins: {}, pFilter: 'foreman', pQ: '', pSel: '', pDraft: null, pPin: '' };
window.APP = S;
window.RENDER = () => render();
const qm = new URLSearchParams(location.search).get('m') || '';
const qu = new URLSearchParams(location.search).get('u') || '';
const wide = () => window.matchMedia('(min-width:1024px)').matches;

const byId = (arr, id) => arr.find(x => x.id === id);
const person = id => byId(S.people, id);
const pname = id => { if (String(id || '').startsWith('op:')) { const m = byId(S.machines, id.slice(3)); return (m && m.operator_name) || `${T('操作手', 'Operator')} ${id.slice(3)}`; } return (person(id) || {}).name || '—'; };
const mach = id => byId(S.machines, id);
const bdPartName = b => L2(L.bdParts.find(p => p.id === (b && b.part))) || T('原因未填', 'No reason given');
/* 操作手不需要账号：姓名记在机械上（旧数据里 operator 是人员 id 的也兼容） */
const opName = m => (m && (m.operator_name || (m.operator && person(m.operator) ? person(m.operator).name : ''))) || '—';
const tsOp = (ts, m) => (ts && ts.operator_name) || opName(m);
const tsOf = (mid, date = S.date) => S.ts.find(x => x.machine_id === mid && x.date === date);
const isAdmin = () => S.me && S.me.role === 'admin';
const isBoss = () => S.me && ['se', 'admin'].includes(S.me.role);
const canFill = () => S.me && ['mechanic', 'admin'].includes(S.me.role);
const stChip = st => `<span class="chip st-${st || 'none'}">${t('st_' + (st || 'none'))}</span>`;
const owner = (sg, m) => sg.foreman || m.foreman || '';
const bdsOk = (mid, date) => S.bds.filter(b => b.machine_id === mid && b.date === date && b.status === 'confirmed');
const calc = (ts, m) => segCalc(ts, m.by_trip, bdsOk(m.id, ts.date));
const foremen = () => S.people.filter(p => ['foreman', 'se'].includes(p.role) && p.active !== false);
const sortedIdx = ts => (ts.segs || []).map((sg, i) => ({ sg, i })).sort((a, b) => mins(a.sg.from || '00:00') - mins(b.sg.from || '00:00'));
const liveSegs = (ts, m) => m.by_trip ? (ts.segs || []).map((sg, i) => ({ sg, i })).filter(x => x.sg.n > 0) : sortedIdx(ts);
/* 每段的起止时间：下一段开始就是这一段结束；最后一段到下班 */
function segSpans(ts) {
  const o = {}, list = sortedIdx(ts), dayEnd = (ts.nt && ts.nt[1]) || (ts.pm && ts.pm[1]) || (ts.am && ts.am[1]) || '';
  list.forEach(({ sg, i }, k) => { o[i] = { from: k === 0 ? (sg.from || (ts.am && ts.am[0]) || (ts.pm && ts.pm[0]) || '') : sg.from || '', to: k + 1 < list.length ? list[k + 1].sg.from || '' : dayEnd }; });
  return o;
}
/* 故障小时格子：有没确认的故障就写"待确认"，不显示 0 */
function bdCell(m, date, bd) {
  const pend = bdPending(S.bds, m.id, date);
  return pend ? `<b class="ambc" style="font-size:16px">${bd ? fh(bd) + ' + ' : ''}${T('待确认', 'Pending')}</b>` : `<b class="${bd ? 'red' : ''}">${fh(bd)}</b>`;
}
const isLocked = d => (L.locked || []).includes(String(d).slice(0, 7));
const rateH = m => (+m.rate || 0) / (L.hoursPer[m.hire] || 260);
const money = n => Math.round(n).toLocaleString('en');
const onSite = (m, d = S.date) => m.active !== false && !(m.on_date && m.on_date > d) && !(m.off_date && m.off_date < d);
const hasRecord = ts => ts && !['none', 'idle'].includes(ts.status || 'none');
const addLog = (o, x) => { o.log = [...(o.log || []), { at: new Date().toISOString(), by: S.me ? S.me.id : '', x }].slice(-60); };
const fmtAt = s => { if (!s) return ''; const d = new Date(s); return `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
const grpName = id => L2(L.mgroups.find(g => g.id === id));
const hireName = h => ({ Monthly: T('月租', 'Monthly'), Weekly: T('周租', 'Weekly'), Daily: T('日租', 'Daily') }[h] || h || '');
const ICON = { sun: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
  moon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>',
  search: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>' };

async function save(tbl, o, msg) {
  try { await DB.put(tbl, o); if (msg) toast(msg); return true; }
  catch (e) { console.error(e); toast(t('failed'), true); return false; }
}
function upsertLocal(arr, o) { const i = arr.findIndex(x => x.id === o.id); if (i >= 0) arr[i] = o; else arr.push(o); }
async function saveTs(ts, msg) {
  if (ts.status === 'none' || !ts.status) ts.status = 'open';
  ts.updated = new Date().toISOString();
  upsertLocal(S.ts, ts); upsertLocal(S.mts, ts); if (S.mx) upsertLocal(S.mx.ts, ts); delete S.drafts[ts.id];
  render();
  return save('timesheets', ts, msg);
}

/* ---------- 读取数据 ---------- */
async function loadBase() {
  const [ms, ps, st] = await Promise.all([DB.list('machines'), DB.list('profiles'), DB.list('settings').catch(() => [])]);
  S.machines = ms; S.people = ps;
  S.machines.sort((a, b) => String(a.reg).localeCompare(String(b.reg), 'en', { numeric: true }));
  applySettings((st || []).find(x => x.id === 'main'));
  if (S.me && ['admin', 'se', 'mechanic'].includes(S.me.role)) { try { S.pins = await DB.pins(); } catch (e) { console.error(e); S.pins = {}; } }
}
function applySettings(s) { if (!s) return; for (const k of window.SETTING_KEYS) if (s[k] !== undefined) L[k] = s[k]; }
async function loadDay(quiet) {
  if (!quiet) { S.loading = true; render(); }
  try {
    const m0 = S.date.slice(0, 8) + '01';
    const [ts, recent, bds, mts, books] = await Promise.all([DB.list('timesheets', { date: S.date }), DB.list('timesheets', { from: shift(S.date, -10), to: shift(S.date, -1) }),
      DB.list('breakdowns', { from: shift(S.date, -60), to: shift(S.date, 1) }), DB.list('timesheets', { from: m0, to: S.date }), DB.list('bookings', { from: shift(today(), -1), to: shift(today(), 3) }).catch(() => [])]);
    S.ts = ts; S.recent = recent; S.bds = bds; S.mts = mts; S.books = books;
    if (S.scanReg && S.date !== today()) { const tt = await DB.list('timesheets', { date: today() }); S.ts = [...S.ts, ...tt.filter(x => !S.ts.some(y => y.id === x.id))]; }
    SCAN.autoClose(S.ts); SCAN.autoClose(S.recent); SCAN.autoClose(S.mts);
    S.loadedAt = nowHM(true);
  } catch (e) { console.error(e); toast(t('failed'), true); }
  S.loading = false; render();
}
function lastPlace(m) {
  const prev = S.recent.filter(x => x.machine_id === m.id && x.date < S.date && x.segs && x.segs.length).sort((a, b) => a.date.localeCompare(b.date)).pop();
  if (!prev) return null;
  const sg = m.by_trip ? prev.segs[prev.segs.length - 1] : sortedIdx(prev).pop().sg;
  return { zone: sg.zone, foreman: sg.foreman || '' };
}
function newTs(m, by) {
  const d = L.defaultBlocks, key = S.date + '_' + m.id;
  const ts = { id: key, date: S.date, machine_id: m.id, operator_name: m.operator_name || '', am: [...d.am], pm: [...d.pm], nt: [...(d.nt || ['', ''])], meter: ['', ''], status: 'none', segs: [] };
  if (by) ts.filled_by = by;
  const lp = S.opMode ? null : lastPlace(m);
  if (lp && lp.zone && !m.by_trip) ts.segs.push({ id: uid('sg'), from: d.am[0], zone: lp.zone, foreman: lp.foreman });
  if (m.by_trip) ts.tripFm = (lp && lp.foreman) || m.foreman || '';
  return ts;
}
async function findTs(date, mid) {
  const loc = [...S.ts, ...S.recent, ...S.mts].find(x => x.date === date && x.machine_id === mid);
  if (loc || S.opMode) return loc;
  return (await DB.list('timesheets', { date, machine_id: mid }))[0];
}
function getTs(mid) { const have = tsOf(mid); if (have) return have; const key = S.date + '_' + mid; return S.drafts[key] || (S.drafts[key] = newTs(mach(mid))); }

/* ---------- 外框 ---------- */
function render() {
  const app = $('#app');
  drawTheme();
  const dm = $('#demo'); if (dm && !dm.hidden) dm.textContent = t('demo');
  if (!S.me) return;
  const tabs = TABS[S.me.role] || [];
  if (S.scanReg && S.tab !== 'scan') { const m = S.machines.find(x => x.reg === S.scanReg || x.id === S.scanReg); S.scanMid = m ? m.id : ''; S.tab = 'scan'; }
  if (!tabs.includes(S.tab) && S.tab !== 'scan') S.tab = tabs[0];
  $('#who').textContent = S.me.name;
  $('#lang').textContent = U.lang() === 'zh' ? 'EN' : '中文';
  $('#today').textContent = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).toUpperCase();
  $('#tabs').innerHTML = tabs.length > 1 ? tabs.map(k => `<button data-a="tab" data-v="${k}" class="${k === S.tab ? 'on' : ''}">${T(...TABN[k])}${tabBadge(k)}</button>`).join('') : '';
  $('#tabs').style.display = tabs.length > 1 ? '' : 'none';
  document.body.classList.toggle('office', wide() && tabs.length > 1 && !['scan', 'book', 'fm'].includes(S.tab));
  const v = { scan: SCAN.view, book: SCAN.vBook, bookd: () => `<div class="page solo bkpage"><div class="pm">${SCAN.vBookDisp()}</div></div>`, board: vBoard, op: vOpPage, fm: SCAN.vMine, approve: vApprove, missing: vMissing, bd: vBd, export: vExport, cost: () => COST.view(S, page), machines: vMachines, people: vPeople, settings: vSettings }[S.tab];
  const keep = document.activeElement && document.activeElement.id;
  app.innerHTML = (S.loading ? `<p class="hint" style="padding:0 24px">${t('loading')}</p>` : '') + v();
  afterRender();
  if (keep && $('#' + keep)) { const el = $('#' + keep); el.focus(); if (el.setSelectionRange && el.value) try { el.setSelectionRange(el.value.length, el.value.length); } catch (e) {} }
}
function afterRender() {
  document.querySelectorAll('[data-qr]').forEach(el => { if (el.dataset.done) return; el.dataset.done = 1; if (window.QRCode) new QRCode(el, { text: el.dataset.qr, width: 72, height: 72, correctLevel: QRCode.CorrectLevel.M }); });
}
function drawTheme() {
  const th = U.theme();
  const lg = $('.brand h1'); if (lg) lg.innerHTML = `J2002<span class="long"> ${T('机械调度中心', 'Machinery Control')}</span><small>${T('Jumeirah Golf Estates 二期', 'Jumeirah Golf Estates Ph.2')}</small>`;
  document.title = T('J2002 机械调度中心', 'J2002 Machinery Control');
  $('#thL').setAttribute('aria-label', T('浅色', 'Light')); $('#thD').setAttribute('aria-label', T('深色', 'Dark'));
  $('#thL').classList.toggle('on', th === 'light'); $('#thD').classList.toggle('on', th === 'dark');
  $('#thL').setAttribute('aria-pressed', th === 'light'); $('#thD').setAttribute('aria-pressed', th === 'dark');
}
/* 内容 + 右侧详情栏（手机上详情栏全屏打开） */
function page(main, pane, solo) {
  return `<div class="page ${solo ? (typeof solo === 'string' ? solo : 'solo') : ''}"><div class="pm">${main}</div>${pane ? `<aside class="pane ${S.paneOpen ? 'open' : ''}"><button class="close" data-a="paneClose">‹ ${T('返回', 'Back')}</button>${pane}</aside>` : ''}</div>`;
}
const narrow = html => `<div class="page solo"><div class="pm" style="max-width:760px;margin:0 auto;width:100%">${html}</div></div>`;
function dateNav() {
  return `<div class="dnav"><button data-a="day" data-v="-1" aria-label="${T('前一天', 'Previous day')}">‹</button>
    <button class="d" data-a="dayPick">${esc(fmtDate(S.date))}${S.date === today() ? ` · ${t('today')}` : ''}</button>
    <button data-a="day" data-v="1" aria-label="${T('后一天', 'Next day')}" ${S.date >= today() ? 'disabled' : ''}>›</button></div>`;
}
const seg = (key, cur, opts) => `<div class="seg">${opts.map(([v, l]) => `<button data-a="set" data-k="${key}" data-v="${esc(v)}" class="${cur === v ? 'on' : ''}">${l}</button>`).join('')}</div>`;
const kpi = (n, l, cls, a, v, on) => a ? `<button class="kc-${cls} ${on ? 'on' : ''}" data-a="${a}" data-v="${esc(v)}"><b>${n}</b>${l}</button>` : `<div class="kc-${cls}"><b>${n}</b>${l}</div>`;
const searchBox = (id, val, ph) => `<label class="search">${ICON.search}<input id="${id}" value="${esc(val)}" placeholder="${esc(ph)}" autocomplete="off"></label>`;
function pickZone(cur, cb) { pickOne(t('pickZone'), L.zones.map(z => ({ v: z.id, l: z.name, s: z.sub })), cur, cb); }
function pickFm(cur, cb) { pickOne(t('pickFm'), [...foremen().map(p => ({ v: p.id, l: p.name })), { v: '', l: t('notSet') }], cur, cb); }
function pickRoad(sg, cb) {
  let all = false;
  const draw = () => {
    const list = all ? L.allRoads : roadsOf(sg.zone);
    sheet(`<h3>${t('road')}</h3><div class="grid sm">${list.map(r => `<button class="tile ${r === sg.road ? 'on' : ''}" data-k="r:${esc(r)}">${esc(r)}</button>`).join('')}</div>
      ${all ? '' : `<button class="add" data-k="all">${t('otherRoads')}</button>`}
      <div class="brow"><button class="btn" data-k="clear">${t('clear')}</button><button class="btn" data-k="x">${t('cancel')}</button></div>`,
      (k, b, close) => {
        if (k === 'x') return close();
        if (k === 'all') { all = true; return draw(); }
        if (k === 'clear') { close(); return cb('', ''); }
        const r = k.slice(2), parts = L.parts[r];
        close();
        if (parts) pickOne(r, [{ v: '', l: t('none') }, ...parts.map(p => ({ v: p, l: p }))], sg.part, p => cb(r, p)); else cb(r, '');
      });
  };
  if (!roadsOf(sg.zone).length) all = true;
  draw();
}
/* 工作类别两步点选：第一步给什么干的（雨水管、永久道路…），第二步干的什么活（埋管子、做人孔…） */
function pickWork(sg, cb) {
  const key = 'mts_recent_work_' + (S.me ? S.me.id : '');
  let recent = []; try { recent = JSON.parse(localStorage.getItem(key)) || []; } catch (e) {}
  recent = recent.filter(id => id !== 'OTHER' && U.catOf(id)).slice(0, 4);
  const done = (id, note) => { try { localStorage.setItem(key, JSON.stringify([id, ...recent.filter(x => x !== id)].slice(0, 6))); } catch (e) {} cb(id, note); };
  const cur = U.catOf(sg.cat);
  const other = () => pickText(T('干的什么活？写一句', 'What work? Write a short note'), sg.catNote || '', v => v && done('OTHER', v));
  const step2 = g => {
    if (g.id === 'OTHER') return other();
    if (g.items.length === 1) return done(g.items[0].id);
    sheet(`<h3>${esc(L2(g))} · ${T('干的什么活？', 'what work?')}</h3><div class="grid">${g.items.map(it => `<button class="tile ${sg.cat === it.id ? 'on' : ''}" data-k="${esc(it.id)}">${esc(L2(it))}</button>`).join('')}</div>
      <div class="brow"><button class="btn" data-k="__back">‹ ${T('上一步', 'Back')}</button></div>`, (k, b, close) => { close(); if (k === '__back') return step1(); done(k); });
  };
  const step1 = () => sheet(`<h3>${T('给什么干的？', 'What is it for?')}</h3>
    <p class="hint" style="margin-top:0">${T('挖管沟：先选哪种管，再选“埋管子”。挖路基、场地：选“大面积土方”。', 'Pipe trench: pick the pipe, then “Lay pipe”. Road bed or site: pick “Earthworks”.')}</p>
    ${recent.length ? `<div class="lbl">${T('最近用过', 'Recent')}</div><div class="grid" style="margin-bottom:12px">${recent.map(id => `<button class="tile" data-k="r:${esc(id)}">${esc(U.catLabel({ cat: id }))}</button>`).join('')}</div>` : ''}
    ${[['pipe', T('管线', 'Pipes & cables')], ['road', T('道路', 'Roads')], ['other', T('土方 / 临时 / 其他', 'Earthworks / temporary / other')]].map(([gk, gl]) => `<div class="lbl">${gl}</div><div class="grid" style="margin-bottom:12px">${L.work.filter(g => g.group === gk).map(g => `<button class="tile ${cur && cur.g.id === g.id ? 'on' : ''}" data-k="g:${g.id}">${esc(L2(g))}</button>`).join('')}</div>`).join('')}
    <div class="brow"><button class="btn" data-k="x">${t('cancel')}</button></div>`, (k, b, close) => {
    close(); if (k === 'x') return;
    if (k.startsWith('r:')) return done(k.slice(2));
    step2(L.work.find(g => g.id === k.slice(2)));
  });
  step1();
}
function pickDate(title, val, cb) {
  sheet(`<h3>${esc(title)}</h3><input class="inp" type="date" id="pdate" value="${esc(val || today())}"><div class="brow"><button class="btn" data-k="x">${t('cancel')}</button><button class="btn go" data-k="ok">${t('ok')}</button></div>`,
    (k, b, close) => { const v = $('#pdate').value; close(); if (k === 'ok' && v) cb(v); });
}
function confirmBox(msg, cb) {
  sheet(`<h3>${esc(msg)}</h3><div class="brow"><button class="btn" data-k="x">${t('cancel')}</button><button class="btn go" data-k="ok">${T('确定', 'OK')}</button></div>`, (k, b, close) => { close(); if (k === 'ok') cb(); });
}
function askText(title, cb, ph, val) {
  sheet(`<h3>${esc(title)}</h3><textarea class="inp" id="atx" maxlength="200" placeholder="${esc(ph || '')}">${esc(val || '')}</textarea><div class="brow"><button class="btn" data-k="x">${t('cancel')}</button><button class="btn go" data-k="ok">${t('ok')}</button></div>`,
    (k, b, close) => { const v = $('#atx').value.trim(); close(); if (k === 'ok' && v) cb(v); });
  setTimeout(() => $('#atx') && $('#atx').focus(), 60);
}

/* ---------- 今天截至现在的计费小时（只算已经过去的上班时间） ---------- */
const nowMin = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
const hm2 = m => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
function blocksNow(ts) { const live = ts.date === today(), n = nowMin();
  return ['am', 'pm', 'nt'].map(k => ts[k]).filter(x => x && x[0] && x[1]).map(([a, b]) => { let x = mins(a), y = mins(b); if (y < x) y += 1440; if (live) y = Math.min(y, n); return [x, y]; }).filter(([x, y]) => y > x); }
const half = h => Math.floor(h * 2 + 1e-9) / 2;   /* 今天还在走的小时，按半小时往下取，和计费单位一致 */
const grossNow = ts => !ts ? 0 : ts.date !== today() ? gross(ts) : half(blocksNow(ts).reduce((s, [x, y]) => s + (y - x) / 60, 0));
/* 一段工作实际占了多少上班时间（扣午饭；今天还没结束的算到现在） */
function segSoFar(ts, sg) { const a = mins(sg.from || '06:30'); let b = sg.to ? mins(sg.to) : (ts.date === today() ? nowMin() : 1440); if (b < a) b += 1440;
  const h = blocksNow(ts).reduce((s, [x, y]) => s + Math.max(0, Math.min(b, y) - Math.max(a, x)) / 60, 0); return sg.to ? h : half(h); }

/* ---------- 机械当前状态（看板用） ---------- */
function mstate(m) {
  const ts = tsOf(m.id);
  const bd = S.bds.find(b => b.machine_id === m.id && b.status === 'open' && b.date <= S.date);
  const has = hasRecord(ts) && (ts.segs || []).length;
  const sg = has ? (SCAN.curSeg(ts) || (m.by_trip ? ts.segs[ts.segs.length - 1] : sortedIdx(ts).pop().sg)) : null;
  let st = 'idle';
  const run = has && SCAN.running(ts).length;
  if (bd) st = 'bd'; else if (run) st = 'work'; else if (has) st = 'done';
  const g = hasRecord(ts) ? gross(ts) : 0, gn = hasRecord(ts) ? grossNow(ts) : 0, b = bdHours(S.bds, m.id, S.date);
  return { st, ts, bd, sg, fm: sg ? owner(sg, m) : m.foreman, hours: hasRecord(ts) ? Math.max(0, r2(gn - b)) : null, full: hasRecord(ts) ? Math.max(0, r2(g - b)) : null };
}
const SD = () => ({ work: ['s-work', T('工作中', 'Working')], bd: ['s-bd', T('故障', 'Breakdown')], done: ['s-done', T('待命', 'Standby')], idle: ['s-idle', T('未开工', 'Not started')] });
/* 卡片小标记：⇄ 今天有人占用了别人的预约，⏱ 预约人还没来，LPO 超期 / 快到期 */
function cardMarks(m) {
  if (!S.me || !['mechanic', 'admin'].includes(S.me.role)) return '';
  const out = [];
  if (S.date === today()) {
    const ov = SCAN.overUses(S.date).filter(x => x.ts.machine_id === m.id);
    if (ov.length) out.push(`<i class="cm vio" title="${esc(ov.map(x => T(`${pname(x.sg.foreman)} 占用了 ${pname(x.sg.over.by)} ${x.sg.over.from}–${x.sg.over.to} 的预约`, `${pname(x.sg.foreman)} used ${pname(x.sg.over.by)}'s booking`)).join('；'))}">⇄</i>`);
    const ns = SCAN.noShows().filter(b => b.machine_id === m.id);
    if (ns.length) out.push(`<i class="cm amb" title="${esc(ns.map(b => T(`${pname(b.by)} 约了 ${b.from}–${b.to}，还没扫码`, `${pname(b.by)} booked ${b.from}–${b.to}, not scanned`)).join('；'))}">⏱</i>`);
  }
  const ls = U.lpoState(m); if (ls.k === 'over' || ls.k === 'soon') out.push(`<i class="cm ${ls.k === 'over' ? 'red' : 'amb'}" title="${esc(ls.k === 'over' ? T('LPO 已超期', 'LPO expired') : T('LPO 快到期', 'LPO ending soon'))}">LPO</i>`);
  return out.length ? `<span class="cms">${out.join('')}</span>` : '';
}
const sdot = st => `<span class="sdot ${SD()[st][0]}">${SD()[st][1]}</span>`;
function monthStats(m) {
  const ym = S.date.slice(0, 7);
  const list = S.mts.filter(x => x.machine_id === m.id && hasRecord(x));
  let h = 0; for (const x of list) h += Math.max(0, grossNow(x) - bdHours(S.bds, m.id, x.date));
  const bd = S.bds.filter(b => b.machine_id === m.id && b.status === 'confirmed' && b.date.startsWith(ym)).reduce((s, b) => s + (+b.hours || 0), 0);
  return { h: r2(h), bd: r2(bd), amt: h * rateH(m) };
}
/* 当天轨迹条：上班时间段内，各段位置交替着色，故障标红，今天未到的时间留空 */
function trackBar(ts, m, extraBd) {
  const blocks = ['am', 'pm', 'nt'].map(k => ts && ts[k]).filter(x => x && x[0] && x[1]).map(([s, e]) => { const a = mins(s); let b = mins(e); if (b < a) b += 1440; return [a, b]; });
  if (!blocks.length) return '';
  const isToday = ts.date === today(), now = isToday ? mins(nowHM(true)) : 99999;
  const bds = (extraBd || S.bds.filter(b => b.machine_id === m.id && b.date === ts.date && b.status !== 'rejected')).map(b => ({ a: mins(b.start), b: b.end ? mins(b.end) : Math.min(now, blocks[blocks.length - 1][1]), id: b.id })).filter(x => x.a != null);
  const segs = m.by_trip ? [] : sortedIdx(ts);
  const cuts = [...segs.flatMap(x => [mins(x.sg.from), x.sg.to ? mins(x.sg.to) : null]), ...bds.flatMap(x => [x.a, x.b]), now].filter(x => x != null);
  const live = !m.by_trip && isToday && ['open', 'returned'].includes(ts.status);
  const cls = x => {
    if (x > now) return { c: 'gp', k: 'fut', l: '' };
    const d = bds.find(q => x >= q.a && x < q.b); if (d) return { c: 'bd', k: 'bd' + d.id, l: 'B/D' };
    if (m.by_trip) { const n = (ts.segs || []).reduce((s, q) => s + (+q.n || 0), 0); return { c: 's1', k: 'trip', l: `${n} ${t('trips')}` }; }
    if (segs.length && x < mins(segs[0].sg.from)) return { c: 'sb', k: 'sb0', l: T('待命', 'Standby') };
    let k = 0; segs.forEach((q, j) => { if (mins(q.sg.from) <= x) k = j; });
    const sg = segs[k] && segs[k].sg, last = k === segs.length - 1;
    if (sg && sg.to && x >= mins(sg.to)) return { c: 'sb', k: 'sb' + k, l: T('待命', 'Standby') };
    return { c: live && last ? 'live' : (k % 2 ? 's2' : 's1'), k: 'sg' + k, l: sg ? zoneName(sg.zone).replace('Zone ', 'Z') + (live && last ? ' · ' + T('进行中', 'now') : '') : '' };
  };
  const out = []; let prev = null;
  /* 迟到：上班时间到到场时间之间画成「未到场」，不计费 */
  const d0 = mins(L.defaultBlocks.am[0]), arr = ts.arrive ? mins(ts.arrive) : null;
  if (arr != null && arr > d0) { out.push({ c: 'na', k: 'na', l: T('未到场', 'Not on site'), w: Math.min(arr, blocks[0][0]) - d0 }); prev = Math.min(arr, blocks[0][0]); }
  for (const [a, b] of blocks) {
    if (prev != null && a > prev) out.push({ c: 'gp', k: 'gap' + a, l: '', w: a - prev });
    const pts = [...new Set([a, b, ...cuts.filter(x => x > a && x < b)])].sort((p, q) => p - q);
    for (let i = 0; i < pts.length - 1; i++) { const r = cls((pts[i] + pts[i + 1]) / 2), l = out[out.length - 1]; if (l && l.k === r.k) l.w += pts[i + 1] - pts[i]; else out.push({ ...r, w: pts[i + 1] - pts[i] }); }
    prev = b;
  }
  const hm = x => `${String(Math.floor(x / 60) % 24).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`;
  return `<div class="track" role="img" aria-label="${T('当天轨迹', 'Day track')}">${out.map(p => `<div class="${p.c}" style="flex:${p.w}" title="${esc(p.l)}">${p.w >= 50 ? esc(p.l) : ''}</div>`).join('')}</div>
    <div class="trackx">${[...(arr != null && arr > d0 ? [d0] : []), ...blocks.flatMap(x => x)].map(hm).map(x => `<span>${x}</span>`).join('')}</div>`;
}

/* ================= 现场看板 ================= */
function vBoard() {
  const info = S.machines.filter(m => onSite(m)).map(m => ({ m, ...mstate(m) }));
  const f = S.bf, q = f.q.toLowerCase();
  const zoneI = i => i.sg ? i.sg.zone : '';
  const ok = (i, skip) => (skip === 's' || !f.s || i.st === f.s) && (skip === 'z' || !f.z || zoneI(i) === f.z) && (skip === 'c' || !f.c || mgroup(i.m) === f.c) && (skip === 'f' || !f.f || i.fm === f.f)
    && (!q || `${mText(i.m)} ${opName(i.m)}`.toLowerCase().includes(q));
  const list = info.filter(i => ok(i));
  if (!list.find(i => i.m.id === S.bsel)) S.bsel = list[0] ? list[0].m.id : '';
  const cnt = (k, v) => info.filter(i => ok(i, k) && (k === 's' ? i.st === v : k === 'z' ? zoneI(i) === v : k === 'c' ? mgroup(i.m) === v : i.fm === v)).length;
  const row = (k, label, opts) => `<div class="frow"><span>${label}</span><button class="fchip ${!f[k] ? 'on' : ''}" data-a="bf" data-k="${k}" data-v="">${T('全部', 'All')} <i>${info.filter(i => ok(i, k)).length}</i></button>${opts.map(([v, l]) => { const n = cnt(k, v); return `<button class="fchip ${f[k] === v ? 'on' : ''}" data-a="bf" data-k="${k}" data-v="${esc(v)}" ${n || f[k] === v ? '' : 'disabled'}>${l} <i>${n}</i></button>`; }).join('')}</div>`;
  const c = st => info.filter(i => i.st === st).length;
  let h = `<div class="toolbar">${dateNav()}<span class="sp"></span><span class="hint" style="margin:0"><span class="dot" style="background:var(--ok)"></span> ${T('实时', 'Live')} · ${esc(S.loadedAt)} ${T('更新', 'updated')}</span><button class="btn" data-a="refresh">${t('refresh')}</button></div>`;
  h += `<div class="kpis">${kpi(c('work'), T('工作中', 'Working'), 'ok', 'bfs', 'work', f.s === 'work')}${kpi(c('bd'), T('故障', 'Breakdown'), 'red', 'bfs', 'bd', f.s === 'bd')}${kpi(c('done'), T('待命', 'Standby'), 'icon', 'bfs', 'done', f.s === 'done')}${kpi(c('idle'), T('未开工', 'Not started'), 'none', 'bfs', 'idle', f.s === 'idle')}</div>`;
  h += `<div class="filters"><div class="frow">${searchBox('bq', f.q, T('搜索车牌号或操作手', 'Search reg no. or operator'))}<span class="sp" style="flex:1"></span><span class="hint" style="margin:0" id="bcount">${T('显示', 'Showing')} ${list.length} / ${info.length}</span>${f.s || f.z || f.c || f.f || f.q ? `<button class="linkb" data-a="bfClear">${T('清除筛选', 'Clear filters')}</button>` : ''}</div>
    ${row('z', T('区域', 'Zone'), L.zones.map(z => [z.id, z.name]))}
    ${row('c', T('机型', 'Type'), L.mgroups.map(g => [g.id, L2(g)]))}
    ${row('f', T('工长', 'Foreman'), foremen().map(p => [p.id, p.name]))}</div>`;
  h += `<div class="legend" style="margin:-4px 0 10px"><span><i class="l-work"></i>${T('工作中', 'Working')}</span><span><i class="l-bd"></i>${T('故障', 'Breakdown')}</span><span><i class="l-done"></i>${T('待命', 'Standby')}</span><span><i class="l-idle"></i>${T('未开工', 'Not started')}</span></div>`;
  h += `<div class="mgrid" id="mgrid">${boardCards(list)}</div><p class="hint">${T('点卡片在右侧查看资料 · 每分钟自动刷新', 'Tap a card to see details · refreshes every minute')}</p>`;
  return page(h, boardPane(info.find(i => i.m.id === S.bsel)));
}
function boardCards(list) {
  return list.map(({ m, st, sg, bd, fm, hours, full, ts }) => `<button class="mcard k-${st} ${m.id === S.bsel ? 'sel' : ''}" data-a="bsel" data-v="${esc(m.id)}">
    <span class="t"><b>${esc(m.reg)}</b>${cardMarks(m)}${sdot(st)}</span><span class="n">${esc(m.type)}${m.capacity ? ' · ' + esc(m.capacity) : ''}</span>
    <span class="l">${bd ? `${T('故障', 'B/D')} ${T('自', 'since')} ${esc(bd.start)}${sg ? ' · ' + esc(zoneName(sg.zone)) : ''}` : sg ? `${esc(zoneName(sg.zone))} · ${m.by_trip ? `${(ts.segs || []).reduce((s, x) => s + (+x.n || 0), 0)} ${t('trips')}` : st === 'done' && sg.to ? `${esc(sg.from || '')}–${esc(sg.to)} ${T('干完', 'done')}` : `${T('自', 'since')} ${esc(sg.from || '')}`} · ${esc(pname(fm))}` : ts && ts.status === 'idle' ? t('st_idle') : t('noRecord')}</span>
    <span class="f"><span>${esc(opName(m))}</span><b title="${esc(full != null && ts && ts.date === today() ? T(`今天已计 ${fh(hours)}h，按全天预计 ${fh(full)}h`, `${fh(hours)}h so far, ${fh(full)}h for the full day`) : '')}">${hours != null ? fh(hours) + 'h' : '–'}</b></span></button>`).join('') || `<p class="empty" style="grid-column:1/-1">${t('empty')}</p>`;
}
function boardPane(i) {
  if (!i) return `<p class="hint">${t('empty')}</p>`;
  const { m, st, ts, sg, bd, fm, hours, full } = i, ms = monthStats(m), hrs = hasRecord(ts) ? calc(ts, m) : [], live = ts && ts.date === today();
  const recent = S.bds.filter(b => b.machine_id === m.id && b.status !== 'rejected').sort((a, b) => (b.date + b.start).localeCompare(a.date + a.start)).slice(0, 4);
  return `<div class="pane-h"><span>${T(T('机械资料', 'Machine details'), 'Machine details')}</span><span>${esc(grpName(mgroup(m)))}</span></div>
    <div class="dtop"><div><div class="big">${esc(m.reg)}</div><div class="sub">${esc(m.type)} ${esc(m.capacity || '')}</div></div>${sdot(st)}</div>
    ${sg && st === 'done' && !m.by_trip ? `<div class="pcard"><div class="lbl" style="margin:0">${live ? T('现在待命，上一段在', 'Standby now · last job at') : T('最后一段在', 'Last job at')}</div><div style="font-size:20px;font-weight:600">${esc(zoneName(sg.zone))}</div><div class="hint" style="margin:0">${esc(sg.from || '')}–${esc(sg.to || '')} ${T('干完', 'done')} · ${esc(pname(fm))} ${T('叫的', 'called')}</div></div>`
    : sg ? `<div class="pcard"><div class="lbl" style="margin:0">${T('现在在', 'Now at')}</div><div style="font-size:20px;font-weight:600">${esc(zoneName(sg.zone))}</div><div class="hint" style="margin:0">${m.by_trip ? '' : `${T('自', 'since')} ${esc(sg.from || '')} · `}${esc(pname(fm))} ${T('叫的', 'called')}</div></div>` : `<div class="pcard hint" style="margin:0">${ts && ts.status === 'idle' ? t('st_idle') : t('noRecord')}</div>`}
    ${hasRecord(ts) ? `<div><div class="lbl">${T('今天的轨迹', "Today's track")}</div>${trackBar(ts, m)}</div>
      <div style="font-size:13px">${liveSegs(ts, m).map(({ sg: x, i: j }) => `<div style="display:grid;grid-template-columns:${live ? 96 : 52}px 1fr auto;gap:8px;padding:3px 0"><span class="mono mut">${m.by_trip ? x.n + t('trips') : esc(x.from || '') + (live ? '–' + esc(x.to || T('现在', 'now')) : '')}</span><span>${esc(zoneName(x.zone))} · ${esc(pname(owner(x, m)))}${x.cat ? ' · ' + esc(U.catLabel(x)) : ''}</span><b class="mono">${fh(live && !m.by_trip ? r2(segSoFar(ts, x)) : hrs[j] ? hrs[j].h : 0)}h</b></div>`).join('')}</div>
      ${live && full != null ? `<div class="pcard" style="display:flex;justify-content:space-between;align-items:baseline;gap:10px;padding:10px 12px"><span><b class="mono" style="font-size:20px">${fh(hours)}h</b> <span class="mut" style="font-size:12px">${T('今天截至现在已计', 'so far today')}</span></span><span class="mut" style="font-size:12px">${T('按全天预计', 'full day')} <b class="mono" style="color:var(--ink)">${fh(full)}h</b>${T('（空档也计费）', ' (gaps billable)')}</span></div>` : ''}` : ''}
    <div class="pgrid"><div class="pcard"><b>${fh(ms.h)}</b><span>${T('本月计费工时', 'Hours this month')}</span></div><div class="pcard"><b class="${ms.bd ? 'red' : ''}">${fh(ms.bd)}</b><span>${T('本月故障小时', 'B/D this month')}</span></div><div class="pcard"><b>${money(ms.amt)}</b><span>${T('本月金额 AED', 'Amount AED')}</span></div></div>
    <div class="kv"><span>${t('operator')}</span><span>${esc(opName(m))}</span><span>${T('默认工长', 'Default foreman')}</span><span>${esc(pname(m.foreman))}</span><span>${T('供应商', 'Supplier')}</span><span>${esc(m.supplier || '—')}</span>
      <span>LPO</span><span><span class="mono">${esc(m.lpo || '—')}</span>${m.lpo_to ? ` <small class="mut">→ ${esc(m.lpo_to)}</small>` : ''} ${lpoChip(m)}</span><span>${T('租赁', 'Hire')}</span><span>${hireName(m.hire)} ${money(+m.rate || 0)} AED · ${rateH(m).toFixed(2)} AED/h</span><span>${T('工时单', 'Timesheet')}</span><span>${t('st_' + ((ts && ts.status) || 'none'))}</span>${arriveRow(ts, m)}</div>
    ${recent.length ? `<div><div class="lbl">${T('近期故障', 'Recent breakdowns')}</div>${recent.map(b => `<div style="display:flex;justify-content:space-between;font-size:13px;padding:3px 0"><span>${esc(b.date.slice(5))} ${esc(bdPartName(b))} ${esc(b.start)}–${esc(b.end || '…')}</span><span class="${b.status === 'confirmed' ? 'okc' : b.status === 'open' ? 'red' : 'ambc'}">${b.status === 'confirmed' ? `${T('已确认', 'confirmed')} ${fh(b.hours)}h` : t('bd_' + b.status)}</span></div>`).join('')}</div>` : ''}
    <div class="acts">${isBoss() ? `<button class="btn go" data-a="toApprove" data-v="${esc(m.id)}">${T('打开工时单', 'Open timesheet')}</button>` : ''}${(TABS[S.me.role] || []).includes('export') ? `<button class="btn" data-a="toMonth" data-v="${esc(m.id)}">${T('本月记录', 'This month')}</button>` : ''}</div>`;
}

/* ================= 操作手（手机） ================= */
function myMachines() {
  if (S.opMode) return S.machines;
  return S.machines.filter(m => onSite(m));
}
const opEditable = ts => ['none', 'open', 'submitted', 'returned', 'idle'].includes(ts.status || 'none') && (!isLocked(ts.date) || isAdmin())
  && (!S.opMode || S.date === today() || ts.status === 'returned');
function vOpPage() { return narrow(vOp()); }
function vOp() {
  const ms = myMachines();
  if (!ms.length) return `<p class="empty">${t('noMachines')}</p>`;
  if (!ms.find(m => m.id === S.opM)) S.opM = (ms.find(m => m.reg === qm) || ms[0]).id;
  const m = mach(S.opM), ts = getTs(m.id), st = ts.status, edit = opEditable(ts);
  if (S.opMode) return vOpScan(m, ts);
  const open = S.bds.filter(b => b.machine_id === m.id && b.status === 'open');
  const old = open.find(b => b.date < S.date), cur = open.find(b => b.date === S.date);
  let h = '';
  if (S.opMode) {
    const ret = S.ts.filter(x => x.machine_id === m.id && x.status === 'returned' && x.date !== S.date).sort((p, q) => q.date.localeCompare(p.date));
    if (S.date !== today()) h += `<button class="backb" data-a="opDate" data-v="${today()}">‹ ${T('回到今天', 'Back to today')}</button>`;
    if (ret.length) h += `<div class="retbox"><div class="who2">${T('有被退回的记录，需要改好重新提交', 'Returned timesheets to fix')}</div><div class="chips">${ret.map(x => `<button data-a="opDate" data-v="${x.date}">${esc(fmtDate(x.date))} ›</button>`).join('')}</div></div>`;
  } else h += `<div class="seg full"><button data-a="opday" data-v="0" class="${S.date === today() ? 'on' : ''}">${t('today')}</button><button data-a="opday" data-v="-1" class="${S.date === shift(today(), -1) ? 'on' : ''}">${t('yesterday')}</button></div>`;
  if (ms.length > 1) h += `<div class="mchips">${ms.map(x => `<button data-a="opM" data-v="${esc(x.id)}" class="${x.id === m.id ? 'on' : ''}">${esc(x.reg)}<small>${esc(x.type)}</small></button>`).join('')}</div>`;
  h += `<div class="mhead"><div><b>${esc(m.reg)}</b><small>${esc(m.type)} ${esc(m.capacity || '')} · ${esc(fmtDate(S.date))}${S.opMode ? `<br>${t('operator')}: ${esc(opName(m))}` : ''}</small></div>${stChip(st === 'none' ? 'open' : st)}</div>`;
  if (st === 'returned') h += `<div class="retbox"><div class="who2">${esc(pname(ts.returned_by))}${ts.returned_at ? ' · ' + esc(fmtAt(ts.returned_at)) : ''}</div><div class="why">${esc(ts.return_reason || '')}</div><div class="hint" style="margin:4px 0 0">${T('改好后点下面的“重新提交”', 'Fix it, then tap Resubmit below')}</div></div>`;
  if (old) h += `<div class="card alarm"><b>${t('stillBroken')}</b><small>${esc(fmtDate(old.date))} ${esc(old.start)} · ${esc(bdPartName(old))}</small>
    <div class="brow"><button class="btn red" data-a="bdStill" data-v="${esc(old.id)}">${t('stillBrokenYes')}</button><button class="btn" data-a="bdFixedBefore" data-v="${esc(old.id)}">${t('fixedEarlier')}</button></div></div>`;
  if (cur) h += `<div class="card alarm"><b>${t('bdSince')} ${esc(cur.start)}</b><small>${esc(bdPartName(cur))}</small><button class="btn ok wide" data-a="bdFix" data-v="${esc(cur.id)}">${t('fixed')}</button></div>`;
  h += m.by_trip ? opTrips(m, ts, edit) : opMoves(m, ts, edit);
  h += timesBlock(ts, edit, 'op', st === 'returned');
  h += `<div class="card" style="padding:10px 12px"><span class="lbl">${t('meter')}</span><div class="mrow2"><button class="tm" data-a="opMeter" data-v="0" ${edit ? '' : 'disabled'}>${esc(ts.meter?.[0] || t('mStart'))}</button><span class="to">→</span><button class="tm" data-a="opMeter" data-v="1" ${edit ? '' : 'disabled'}>${esc(ts.meter?.[1] || t('mEnd'))}</button></div></div>`;
  const todays = S.bds.filter(b => b.machine_id === m.id && b.date === S.date && b.status !== 'open');
  if (todays.length) h += `<div class="card"><span class="lbl">${t('bdTime')}</span>${todays.map(b => `<div class="bdl">${esc(b.start)}–${esc(b.end)} · ${esc(bdPartName(b))} · ${t('bd_' + b.status)}${b.status === 'confirmed' ? ` ${fh(b.hours)}h` : ''}</div>`).join('')}</div>`;
  if (!cur && !old && S.date === today() && edit) h += `<button class="broke" data-a="bdNew">${t('broke')}</button>`;
  if (edit) h += `<button class="add" data-a="bdAdd">${t('addBd')}</button>`;
  const g = gross(ts), bd = bdHours(S.bds, m.id, S.date), pend = bdPending(S.bds, m.id, S.date);
  if (edit) h += `<div class="bar"><div class="bil"><span>${T('今天计费', 'Billable today')}${pend ? ` · <span class="red">${pend} ${t('pendingBd')}</span>` : ''}</span><b>${fh(Math.max(0, g - bd))} h</b></div><button class="btn sub" data-a="opSubmit" ${(ts.segs || []).length ? '' : 'disabled'}>${st === 'returned' ? T('重新提交', 'Resubmit') : ['none', 'open', 'idle'].includes(st) ? t('submit') : t('save')}</button></div>`;
  else h += `<div class="hbar"><div><b>${fh(g)}</b>${t('total')}</div><div class="${bd ? 'r' : ''}"><b>${fh(bd)}</b>${t('bdHours')}</div><div class="big"><b>${fh(Math.max(0, g - bd))}</b>${t('net')}</div></div>`;
  return h;
}
function timesBlock(ts, edit, pre, fix) {
  const card = (k, lb) => `<div class="tcard ${fix && edit ? 'fix' : ''}"><span class="lbl">${t(lb)}</span><div class="tt"><button data-a="${pre}time" data-f="${k}.0" ${edit ? '' : 'disabled'}>${esc(ts[k][0] || '--:--')}</button><span class="to">→</span><button data-a="${pre}time" data-f="${k}.1" ${edit ? '' : 'disabled'}>${esc(ts[k][1] || '--:--')}</button></div></div>`;
  const showNt = (ts.nt && (ts.nt[0] || ts.nt[1])) || S.showNt;
  return `<div class="times2">${card('am', 'morning')}${card('pm', 'afternoon')}${showNt ? card('nt', 'night') : (edit ? `<button class="add addnt" data-a="night" style="margin:0">${t('addNight')}</button>` : '')}</div>`;
}
function opMoves(m, ts, edit) {
  const idx = sortedIdx(ts);
  if (!idx.length) return `<div class="now"><b style="display:block;font-size:18px;margin-bottom:10px">${t('whereToday')}</b><div class="grid">${L.zones.map(z => `<button class="tile" data-a="opFirst" data-v="${z.id}" ${edit ? '' : 'disabled'}>${esc(z.name)}${z.sub ? `<small>${esc(z.sub)}</small>` : ''}</button>`).join('')}</div></div>`;
  const now = idx[idx.length - 1].sg, hrs = calc(ts, m);
  let h = `<div class="now"><span class="lbl">${t('nowAt')}</span><div class="nowz">${esc(zoneName(now.zone))}</div><div class="nowf">${t('calledBy')}: <b>${esc(pname(now.foreman))}</b> · ${T('自', 'since')} ${esc(idx.length === 1 ? (ts.am[0] || now.from) : now.from)}</div>
    ${edit ? `<button class="moved" data-a="opMove">${t('moved')}</button>` : ''}</div>`;
  h += `<div class="rec"><span class="lbl">${t('timeline')}</span>` + idx.map(({ sg, i }, k) => `<div class="sgr">
    <button class="tm" data-a="sgFrom" data-v="${i}" ${edit && k > 0 ? '' : 'disabled'}>${esc(k === 0 ? (ts.am[0] || sg.from) : sg.from)}</button>
    <button class="sgz" data-a="sgZone" data-v="${i}" ${edit ? '' : 'disabled'}><b>${esc(zoneName(sg.zone))}</b><small>${esc(pname(sg.foreman))}</small></button>
    <span class="th">${k === idx.length - 1 && S.date === today() && ['open', 'none'].includes(ts.status) ? `<span class="okc">${T('进行中', 'now')}</span>` : fh(hrs[i].h) + 'h'}</span>
    ${edit && idx.length > 1 ? `<button class="x" data-a="sgDel" data-v="${i}" aria-label="${t('del')}">×</button>` : '<span></span>'}</div>`).join('') + '</div>';
  return h;
}
function opTrips(m, ts, edit) {
  const fm = ts.tripFm ?? m.foreman ?? '';
  let h = `<div class="now"><span class="lbl">${t('forFm')}</span><button class="fld" data-a="tripFm" ${edit ? '' : 'disabled'}><b>${esc(pname(fm))}</b><span>${t('change')}</span></button>
    <p class="hint">${t('tripsTap')}</p>`;
  h += L.zones.map(z => { const sg = (ts.segs || []).find(x => x.zone === z.id && (x.foreman || '') === fm); const n = sg ? sg.n : 0;
    return `<div class="trip ${n ? 'on' : ''}"><span><b>${esc(z.name)}</b><small>${n} ${t('trips')}</small></span>
      <button class="st" data-a="trip" data-v="${z.id}" data-d="-1" aria-label="−1" ${edit && n ? '' : 'disabled'}>−</button><button class="st p" data-a="trip" data-v="${z.id}" data-d="1" ${edit ? '' : 'disabled'}>+1</button></div>`; }).join('');
  h += '</div>';
  const rows = (ts.segs || []).filter(x => x.n > 0);
  if (rows.length) { const hrs = calc(ts, m); h += `<div class="rec"><span class="lbl">${t('timeline')}</span>${ts.segs.map((x, i) => x.n > 0 ? `<div class="bdl" style="border-top:1px solid var(--line)">${esc(zoneName(x.zone))} · ${esc(pname(x.foreman))} · <b>${x.n} ${t('trips')}</b> · ${fh(hrs[i].h)}h</div>` : '').join('')}</div>`; }
  return h;
}

/* ================= 扫码填报（简化版）：开始工作 → 地点 → 工长；换地方 / 机器坏了 / 收工 ================= */
const bi = (title, sub = '', cls = '') => `<span class="bi ${cls}"><b>${title}</b>${sub ? `<small>${sub}</small>` : ''}</span>`;
function opBdsToday(m, ts) {
  return S.bds.filter(b => b.machine_id === m.id && b.date === S.date).map(b => {
    const e = b.end || (S.date === today() ? nowHM() : L.defaultBlocks.pm[1]);
    return { ...b, end: e, hours: bdOverlap({ ...b, end: e }, ts) };
  });
}
function opSums(m, ts) {
  const bds = opBdsToday(m, ts), g = gross(ts), bd = bds.reduce((s, b) => s + b.hours, 0);
  return { bds, g, bd, net: Math.max(0, g - bd), hrs: segCalc(ts, m.by_trip, bds) };
}
function opRows(m, ts, live) {
  const { hrs } = opSums(m, ts), list = liveSegs(ts, m), last = list.length - 1;
  return `<div class="oprows">${list.map(({ sg, i }, k) => `<div class="oprow"><span class="mono mut">${m.by_trip ? `${sg.n} ${T('趟', 'trips')}` : esc(k === 0 ? (ts.am[0] || ts.pm[0] || sg.from) : sg.from)}</span><span><b>${esc(zoneName(sg.zone))}</b> <small>· ${esc(pname(sg.foreman))}</small></span><span class="mono ${live && k === last ? 'okc' : ''}">${live && k === last ? T('进行中', 'now') : fh(hrs[i].h) + 'h'}</span></div>`).join('')}</div>`;
}
/* 开工：上午 / 下午哪段开始 */
function opSetStart(ts, hm) {
  const d = L.defaultBlocks; ts.start = hm;
  if (mins(hm) < mins(d.am[1])) { ts.am = [hm, d.am[1]]; ts.pm = [...d.pm]; }
  else { ts.am = ['', '']; ts.pm = [mins(hm) > mins(d.pm[0]) ? hm : d.pm[0], d.pm[1]]; }
}
/* 收工：按现在的时间结束；离正常下班 15 分钟内按正常下班算 */
function opSetEnd(ts, hm) {
  const d = L.defaultBlocks, x = mins(hm);
  if (ts.start) opSetStart(ts, ts.start);
  if (Math.abs(x - mins(d.pm[1])) <= 15) hm = d.pm[1];
  if (x <= mins(d.am[1])) { ts.am[1] = hm; ts.pm = ['', '']; }
  else if (x < mins(d.pm[0])) { ts.am[1] = ts.am[0] ? d.am[1] : ''; ts.pm = ['', '']; }
  else ts.pm[1] = hm;
}
function vOpScan(m, ts) {
  const st = ts.status || 'none', edit = opEditable(ts);
  const open = S.bds.filter(b => b.machine_id === m.id && b.status === 'open');
  const old = open.find(b => b.date < S.date), cur = open.find(b => b.date === S.date);
  const segs = liveSegs(ts, m), lastSg = m.by_trip ? (ts.segs || [])[ts.segs.length - 1] : (segs.length ? segs[segs.length - 1].sg : null);
  let step = S.opStep || '';
  if (!edit && step) step = S.opStep = '';
  if (!step) step = ['submitted', 'checked', 'approved'].includes(st) ? 'done' : st === 'returned' ? 'finish' : cur ? 'bd' : !lastSg ? 'idle' : 'working';
  let h = `<div class="opx">`;
  h += `<div class="ophd"><div><b class="mono">${esc(m.reg)}</b><small>${esc(m.type)} ${esc(m.capacity || '')} · ${esc(opName(m))}</small></div><span class="mut">${esc(fmtDate(S.date))}</span></div>`;
  if (S.date !== today()) h += `<button class="backb" data-a="opDate" data-v="${today()}">‹ ${T('回到今天', 'Back to today')}</button>`;
  const ret = S.ts.filter(x => x.machine_id === m.id && x.status === 'returned' && x.date !== S.date);
  if (ret.length && step !== 'place' && step !== 'fm') h += `<div class="retbox"><div class="who2">${T('有被退回的记录，需要改好重新提交', 'Returned timesheets to fix')}</div><div class="chips">${ret.map(x => `<button data-a="opDate" data-v="${x.date}">${esc(fmtDate(x.date))} ›</button>`).join('')}</div></div>`;
  if (old && step !== 'place' && step !== 'fm') h += `<div class="card alarm"><b>${t('stillBroken')}</b><small>${esc(fmtDate(old.date))} ${esc(old.start)} · ${esc(bdPartName(old))}</small>
    <div class="brow"><button class="btn red" data-a="bdStill" data-v="${esc(old.id)}">${t('stillBrokenYes')}</button><button class="btn" data-a="bdFixedBefore" data-v="${esc(old.id)}">${t('fixedEarlier')}</button></div></div>`;
  const back = `<button class="opback" data-a="opStep" data-v="">‹ ${T('返回', 'Back')}</button>`;

  if (step === 'idle') {
    h += `<div class="opmid">${bi(T('今天还没开工', 'Not started today'), '', 'c')}</div>
      <button class="ophero" data-a="opGo" data-v="start" ${edit ? '' : 'disabled'}><i>▶</i><b>${T('开始工作', 'Start work')}</b></button>
      <p class="hint c">${T('然后选：在哪干活 → 哪个工长叫的', 'Then choose: place → foreman')}</p>`;
  } else if (step === 'place') {
    h += `<div class="opsteps"><i class="on"></i><i></i></div>${bi(T('在哪干活？', 'Where are you working?'))}
      <div class="optiles">${L.zones.map(z => `<button data-a="opZone" data-v="${esc(z.id)}" class="${lastSg && S.opWhy === 'move' && z.id === lastSg.zone ? 'cur' : ''}"><b>${esc(z.name)}</b>${z.sub ? `<small>${esc(z.sub)}</small>` : ''}</button>`).join('')}</div>${back}`;
  } else if (step === 'fm') {
    const fms = foremen();
    h += `<div class="opsteps"><i class="on"></i><i class="on"></i></div>${bi(T('哪个工长叫你来的？', 'Who called you?'), esc(zoneName(S.opZone)))}
      <div class="opfms">${fms.map(p => `<button data-a="opFm" data-v="${esc(p.id)}"><i>${esc((p.name || '?').replace(/^Mr\.?\s*/i, '').slice(0, 1).toUpperCase())}</i><b>${esc(p.name)}</b></button>`).join('')}
      <button data-a="opFm" data-v="" class="dim"><i>?</i><b>${T('不知道 / 没人叫', 'Not sure')}</b></button></div>
      <button class="opback" data-a="opStep" data-v="place">‹ ${T('返回', 'Back')}</button>`;
  } else if (step === 'working') {
    const since = m.by_trip ? '' : `<span class="mono">${T('自', 'since')} ${esc(segs.length === 1 ? (ts.am[0] || ts.pm[0] || lastSg.from) : lastSg.from)}</span>`;
    h += `<div class="opnow"><div class="r"><span>● ${T('工作中', 'WORKING')}</span>${since}</div><div class="z">${esc(zoneName(lastSg.zone))}</div><div class="f">${T('给 ' + esc(pname(lastSg.foreman)) + ' 干活', 'for ' + esc(pname(lastSg.foreman)))}</div></div>`;
    if (m.by_trip) h += `<button class="optrip" data-a="opTrip" ${edit ? '' : 'disabled'}><b>+1 ${T('趟', 'trip')}</b><small>${T('这里已经', 'here so far')} ${+lastSg.n || 0} ${T('趟', 'trips')}</small></button>`;
    h += `<button class="opmove" data-a="opGo" data-v="move" ${edit ? '' : 'disabled'}>${bi('⇄ ' + T('换地方了', 'Moved to another place'), T('再选地点 → 工长', 'Pick place → foreman again'))}</button>
      <div class="op2"><button class="opbroke" data-a="opStep" data-v="part" ${edit ? '' : 'disabled'}>${bi('⚠ ' + T('机器坏了', 'Broke down'))}</button><button class="opfin" data-a="opFinish" ${edit ? '' : 'disabled'}>${bi('■ ' + T('收工', 'Finish work'))}</button></div>
      <div class="lbl">${T('今天的记录（自动记时间）', "Today's record (times are automatic)")}</div>${opRows(m, ts, true)}`;
  } else if (step === 'part') {
    h += `${bi(T('哪里坏了？', 'What broke?'), T('时间自动记', 'Time is recorded automatically'))}
      <div class="optiles">${L.bdParts.map(p => `<button data-a="opPart" data-v="${esc(p.id)}"><b>${esc(L2(p))}</b></button>`).join('')}</div>
      <label class="opphoto" for="opph">${S.opPhoto ? '✓ ' : '📷 '}${T('拍照（可选）', 'Photo (optional)')}</label><input id="opph" type="file" accept="image/*" capture="environment" hidden>${back}`;
  } else if (step === 'bd') {
    h += `<div class="opbd"><div class="r"><span>● ${T('故障中', 'BROKEN')}</span><span class="mono">${T('自', 'since')} ${esc(cur.start)}</span></div><div class="z">${esc(bdPartName(cur))}</div><div class="f">${lastSg ? `${T('在', 'at')} ${esc(zoneName(lastSg.zone))} · ` : ''}${T('机械调度员已收到', 'dispatcher notified')}</div></div>
      <button class="ophero fix" data-a="bdFix" data-v="${esc(cur.id)}"><i>✓</i><b>${T('修好了', 'Fixed')}</b><small>${T('继续干活', 'Back to work')}</small></button>
      <p class="hint c">${T('坏的时间不计工时（机械调度员确认后扣除）', 'Broken hours are not paid (deducted after the dispatcher confirms)')}</p>`;
  } else if (step === 'finish' || step === 'done') {
    const s = opSums(m, ts), done = step === 'done';
    if (st === 'returned') h += `<div class="retbox"><div class="who2">${esc(pname(ts.returned_by))}${ts.returned_at ? ' · ' + esc(fmtAt(ts.returned_at)) : ''}</div><div class="why">${esc(ts.return_reason || '')}</div><div class="hint" style="margin:4px 0 0">${T('改好后点“重新提交”', 'Fix it, then tap Resubmit')}</div></div>`;
    if (done) h += `<div class="opdone"><i>✓</i>${bi(T('已提交', 'Submitted'), st === 'submitted' ? T('等工长核对', 'Waiting for the foreman') : t('st_' + st), 'c')}<div class="n mono">${fh(s.net)} h</div><small>${T('今天计费工时', 'Paid hours today')}</small></div>`;
    else h += bi(T('收工了吗？', 'Finish work?'), T('看一眼，不对就点时间改', 'Check it, tap a time to fix it'));
    if (!done) h += timesBlock(ts, edit, 'op', st === 'returned');
    h += opRows(m, ts, false);
    if (!done) h += `<p class="hint">${T('午饭 11:30–13:00 不算', 'Lunch 11:30–13:00 not counted')}</p>
      <div class="opsum"><div><b class="mono">${fh(s.g)}</b><small>${T('合计', 'Total')}</small></div><div><b class="mono red">${fh(s.bd)}</b><small>${T('故障', 'Broken')}</small></div><div class="hi"><b class="mono">${fh(s.net)}</b><small>${T('计费', 'Paid hours')}</small></div></div>
      <button class="add" data-a="opMeter" data-v="1" ${edit ? '' : 'disabled'}>${T('表读数（可选）', 'Meter reading (optional)')}${ts.meter && ts.meter[1] ? ': ' + esc(ts.meter[1]) : ''}</button>
      <div class="op2">${st === 'returned' ? '' : `<button class="opback" data-a="opStep" data-v="">‹ ${T('还没收工', 'Not yet')}</button>`}<button class="opsub" data-a="opSubmit" ${edit && (ts.segs || []).length ? '' : 'disabled'}>${bi('✓ ' + (st === 'returned' ? T('重新提交', 'Resubmit') : st === 'submitted' ? T('保存', 'Save') : T('提交', 'Submit')))}</button></div>`;
    else if (edit) h += `<button class="opback" data-a="opStep" data-v="finish">✎ ${T('有错就改（工长核对前）', 'Something wrong? Fix it (before the foreman checks)')}</button>`;
    else h += `<p class="hint c">${T('工长已核对，不能再改。有问题找机械调度员。', 'Checked by the foreman. Ask the dispatcher for changes.')}</p>`;
  }
  return h + '</div>';
}

/* ================= 工长核对 ================= */
function involved(m) {
  const ts = tsOf(m.id);
  if (m.foreman === S.me.id) return true;
  return !!(ts && (ts.segs || []).some(sg => owner(sg, m) === S.me.id));
}
const mineTodo = (ts, m) => (ts.segs || []).filter(sg => (m.by_trip ? sg.n > 0 : true) && owner(sg, m) === S.me.id && !sg.ok_by).length;
function vFmPage() { return narrow(vFm()); }
function vFm() {
  if (S.fmOpen && mach(S.fmOpen)) return vFmDetail(mach(S.fmOpen));
  const all = S.me.role !== 'foreman' || S.fmAll, past = S.date < today();
  const ms = S.machines.filter(m => onSite(m));
  let h = `<div class="fmtop"><div class="seg full"><button data-a="opday" data-v="0" class="${S.date === today() ? 'on' : ''}">${t('today')}</button><button data-a="opday" data-v="-1" class="${S.date === shift(today(), -1) ? 'on' : ''}">${t('yesterday')}</button><button data-a="dayPick">${T('选日期', 'Pick day')}</button></div>${S.me.role === 'foreman' ? seg('fmAll', S.fmAll ? '1' : '0', [['0', t('mine')], ['1', t('all')]]) : ''}</div>
    <p class="fmdate">${esc(fmtDate(S.date))}${S.date === today() ? ' · ' + T('操作手提交后才能核对', 'You can check after the operator submits') : ''}</p>`;
  /* 一台机械一行。分组只看"我的段"（工长）；SE / 管理员看全部段。"全部"只是把其他工长的机械也列出来 */
  const boss = S.me.role !== 'foreman';
  const rows = ms.map(m => ({ m, ts: tsOf(m.id) })).map(r => {
    const segs = r.ts ? (r.ts.segs || []).filter(sg => r.m.by_trip ? sg.n > 0 : true) : [];
    const mine = segs.filter(sg => boss || owner(sg, r.m) === S.me.id);
    const waiting = !r.ts || ['none', 'open', 'idle'].includes(r.ts.status);
    const todo = !waiting && r.ts.status !== 'approved' ? mine.filter(sg => !sg.ok_by).length : 0;
    const k = waiting ? 'waiting' : !mine.length ? 'other' : todo ? 'todo' : 'done';
    return { ...r, segs, mine, k, bd: bdPending(S.bds, r.m.id, S.date) };
  }).filter(r => all || r.mine.length);
  const grp = k => rows.filter(r => r.k === k);
  const where = (m, mine) => [...new Set(mine.map(sg => zoneName(sg.zone)))].join(' / ');
  const hrs = ({ m, ts, mine }) => m.by_trip ? `${mine.reduce((s, sg) => s + (+sg.n || 0), 0)} ${t('trips')}` : `${fh(gross(ts))}h`;
  const todo = grp('todo'), wait = grp('waiting'), done = grp('done'), other = grp('other');
  /* 1 要你核对 */
  if (todo.length) {
    h += `<div class="fmsec"><i style="background:var(--amb)"></i><b>${T('要你核对', 'To check')}</b><span class="n" style="color:var(--amb)">${todo.length}</span><small>${T('台 · 选好工作类别再确认', 'machines · pick the work type, then confirm')}</small></div>`;
    h += todo.map(r => { const noCat = r.mine.filter(sg => !sg.cat).length;
      return `<div class="fcard"><div class="r1"><span><b class="mono">${esc(r.m.reg)}</b> <span class="mut">${esc(r.m.type)}</span></span><b class="mono">${hrs(r)}</b></div>
        <div class="r2">${esc(where(r.m, r.mine))} · ${boss ? T('共', 'total') : T('给你干了', 'worked for you:')} ${r.mine.length} ${T('段', 'seg.')}</div>
        ${noCat || r.bd ? `<div class="tags">${noCat ? `<span class="tg red">${noCat} ${T('段没选工作类别', 'missing work type')}</span>` : ''}${r.bd ? `<span class="tg amb">⚠ ${T('报了故障，等调度确认', 'Breakdown, waiting for dispatcher')}</span>` : ''}</div>` : ''}
        <button class="btn go big" data-a="fmOpen" data-v="${esc(r.m.id)}">${T('去核对', 'Check')} ›</button></div>`; }).join('');
  } else h += `<div class="fmnone"><i>✓</i><b>${T('没有要你核对的', 'Nothing to check')}</b><small>${T('操作手提交后会出现在这里', 'Machines appear here after the operator submits')}</small></div>`;
  /* 2 操作手还没提交 */
  if (wait.length) {
    h += `<div class="fmsec"><i style="background:var(--line2)"></i><b>${T('操作手还没提交', 'Not submitted yet')}</b><span class="n mut">${wait.length}</span></div><div class="fmlist">`;
    h += wait.map(({ m, ts, mine, bd }) => {
      const now = ts && ts.segs && ts.segs.length ? (m.by_trip ? ts.segs[ts.segs.length - 1] : sortedIdx(ts).pop().sg) : null;
      const [pl, pk] = past && now ? [T('已过期', 'Overdue'), 'amb'] : bd ? [T('故障中', 'Broken'), 'red'] : ts && ts.status === 'idle' ? [t('st_idle'), 'none'] : now ? [T('干活中', 'Working'), 'ok'] : [T('未开工', 'Not started'), 'none'];
      const sub = now ? `${past ? T('在', 'At') : T('现在在', 'Now at')} ${zoneName(now.zone)}${all && now.foreman ? ' · ' + pname(owner(now, m)) : ''}${m.by_trip ? ` · ${mine.reduce((s, sg) => s + (+sg.n || 0), 0)} ${t('trips')}` : ''}` : T('还没有记录', 'No record yet');
      return `<button class="fmrow" data-a="fmOpen" data-v="${esc(m.id)}"><span><b class="mono">${esc(m.reg)}</b> <span class="mut">${esc(m.type)}</span><small>${esc(sub)}</small></span><span class="pill p-${pk}">${pl}</span></button>`;
    }).join('') + '</div>';
  }
  /* 3 已确认（默认收起） */
  if (done.length) {
    h += `<button class="fmsec tog" data-a="fmDone"><i style="background:var(--ok)"></i><b>${T('已确认', 'Confirmed')}</b><span class="n" style="color:var(--ok)">${done.length}</span><small class="r">${S.fmDone ? T('收起 ▴', 'Hide ▴') : T('展开 ▾', 'Show ▾')}</small></button>`;
    if (S.fmDone) h += `<div class="fmlist">${done.map(r => `<button class="fmrow" data-a="fmOpen" data-v="${esc(r.m.id)}"><span><span class="okc">✓</span> <b class="mono">${esc(r.m.reg)}</b> <span class="mut">${esc(r.m.type)} · ${esc(where(r.m, r.mine))}</span></span><b class="mono">${hrs(r)}</b></button>`).join('')}</div>`;
  }
  /* 4 其他工长的（只在"全部"里出现，你不用核对） */
  if (other.length) {
    h += `<div class="fmsec"><i style="background:var(--line2)"></i><b>${T('其他工长的', "Other foremen's")}</b><span class="n mut">${other.length}</span><small>${T('不用你核对', 'nothing for you to check')}</small></div><div class="fmlist">`;
    h += other.map(({ m, segs }) => {
      const left = [...new Set(segs.filter(sg => !sg.ok_by).map(sg => pname(owner(sg, m))))];
      return `<button class="fmrow" data-a="fmOpen" data-v="${esc(m.id)}"><span><b class="mono">${esc(m.reg)}</b> <span class="mut">${esc(m.type)}</span><small>${esc(where(m, segs))}${left.length ? ' · ' + esc(left.join('、')) + ' ' + T('待核对', 'to check') : ''}</small></span><span class="pill ${left.length ? 'p-none' : 'p-ok'}">${left.length ? T('等他们核对', 'Waiting') : T('都已确认', 'All confirmed')}</span></button>`;
    }).join('') + '</div>';
  }
  if (!rows.length && !all) h += `<p class="hint c">${T('这天没有机械给你干活', 'No machine worked for you this day')}</p>`;
  if (['foreman', 'se'].includes(S.me.role)) h += `<div style="height:80px"></div><div class="bar"><button class="btn sub" data-a="callM">＋ ${t('callMachine')}</button></div>`;
  return h;
}
function vFmDetail(m, inPane) {
  const ts = tsOf(m.id) || S.drafts[S.date + '_' + m.id];
  let h = `<button class="backb" data-a="${inPane ? 'apEditOff' : 'fmClose'}">‹ ${inPane ? T('返回审核', 'Back to review') : T('返回列表', 'Back to list')}</button>
    <div class="mhead"><div><b>${esc(m.reg)}</b><small>${esc(m.type)} · ${t('operator')}: ${esc(opName(m))}</small></div>${stChip(ts && ts.status)}</div>`;
  if (!ts) return h + (canFill() || isBoss() || m.foreman === S.me.id ? `<button class="wide btn" data-a="fmFill" data-v="${esc(m.id)}">${t('fillFor')}</button>` : `<p class="hint">${T('操作手还没填', 'Operator has not filled it yet')}</p>`);
  const locked = (ts.status === 'approved' || isLocked(ts.date)) && !isAdmin();
  const timesEdit = !locked && (isBoss() || m.foreman === S.me.id);
  const g = gross(ts), bd = bdHours(S.bds, m.id, S.date);
  h += `<div class="pgrid"><div class="pcard"><b>${fh(g)}</b><span>${t('total')}</span></div><div class="pcard">${bdCell(m, S.date, bd)}<span>${t('bdHours')}</span></div><div class="pcard hi"><b>${fh(Math.max(0, g - bd))}</b><span>${t('net')}</span></div></div>`;
  h += timesBlock(ts, timesEdit, 'fm');
  const hrs = calc(ts, m), list = liveSegs(ts, m);
  h += `<div class="lbl" style="margin-top:6px">${T('今天的分段 · 你只需处理自己叫的', 'Segments · handle only the ones you called')}</div>`;
  h += list.map(({ sg, i }, k) => {
    const mine = isBoss() || owner(sg, m) === S.me.id, ed = mine && !locked;
    return `<div class="sgc ${mine ? '' : 'other'} ${sg.ok_by ? 'ok' : ''}">
      <div class="sgh">${m.by_trip ? `<b>${sg.n} ${t('trips')}</b>` : `<button class="tm" style="min-height:40px;font-size:16px" data-a="fsFrom" data-v="${i}" ${ed && k > 0 ? '' : 'disabled'}>${esc(k === 0 ? (ts.am[0] || sg.from) : sg.from)}</button>`}
        <button class="sgz" data-a="fsZone" data-v="${i}" ${ed ? '' : 'disabled'}><b>${esc(zoneName(sg.zone))}</b><small>${t('calledBy')}: ${esc(pname(owner(sg, m)))}${sg.foreman ? '' : ' *'}</small></button>
        <span class="th">${fh(hrs[i].h)}h</span></div>
      ${mine ? `<button class="wfb ${sg.cat ? '' : 'need'}" data-a="fsCat" data-v="${i}" ${ed ? '' : 'disabled'}>${sg.cat ? esc(U.catLabel(sg)) : t('whatWork') + T('（必选）', ' (required)')}</button>
        <div class="chips"><button data-a="fsRoad" data-v="${i}" ${ed ? '' : 'disabled'}>${sg.road ? esc(sg.road + (sg.part ? ' · ' + sg.part : '')) : t('road')}</button>
        <button data-a="fsDetail" data-v="${i}" ${ed ? '' : 'disabled'}>${sg.detail ? esc(sg.detail) : t('detail')}</button>
        ${ed && !m.by_trip && list.length > 1 ? `<button data-a="fsDel" data-v="${i}">${t('delSeg')}</button>` : ''}</div>`
      : `<div class="hint" style="margin:4px 0 0">${sg.cat ? esc(U.catLabel(sg)) : ''}</div>`}
      <div class="sgs">${sg.ok_by ? `✓ ${t('segOk')} · ${esc(pname(sg.ok_by))}` : mine ? (sg.cat ? T('已选好，待确认', 'Ready, not confirmed') : `<span class="red">${T('还没选工作类别', 'Work type missing')}</span>`) : `${T('其他工长', 'Other foreman')} · ${t('segTodo')}`}</div></div>`;
  }).join('');
  if (!locked && !m.by_trip) h += `<button class="add" data-a="fsSplit">${t('split')}</button>`;
  if (g > 10) h += `<div class="card"><span class="lbl">${t('otReason')}</span><div class="chips">${['ot1', 'ot2', 'ot3', 'ot4'].map(k => `<button data-a="ot" data-v="${k}" class="${ts.ot === k ? 'on' : ''}" ${timesEdit ? '' : 'disabled'}>${t(k)}</button>`).join('')}</div></div>`;
  if (ts.status === 'returned') h += `<div class="err">${t('returnedWhy')}：${esc(ts.return_reason || '')}</div>`;
  if (ts.backfill) h += `<p class="hint"><span class="chip fill">${T('补录', 'Back-filled')}</span> ${esc(backfillTxt(ts))}</p>`;
  const mineSegs = list.filter(({ sg }) => isBoss() || owner(sg, m) === S.me.id);
  const ready = mineSegs.length && mineSegs.every(({ sg }) => sg.cat);
  const waitingOp = ts.status === 'open' && S.date >= today() && !ts.filled_by && !isBoss();
  if (waitingOp) h += `<p class="hint">${t('st_open')} — ${t('operator')}</p>`;
  else if (mineSegs.length && !ready) h += `<p class="hint red">${t('needCat')}</p>`;
  else if (!mineSegs.some(({ sg }) => !sg.ok_by) && ts.status === 'submitted') h += `<p class="hint">${t('waitOthers')}</p>`;
  const acts = !locked && ts.status !== 'checked' ? `<button class="btn big" data-a="fmReturn">${t('doReturn')}</button><button class="btn go big" style="flex:1.6" data-a="fmConfirm" ${ready && !waitingOp ? '' : 'disabled'}>${t('confirmMine')}</button>`
    : !locked && isBoss() ? `<button class="btn go big" data-a="fmSave">${t('save')}</button>` : '';
  if (acts) h += inPane ? `<div class="acts">${acts}</div>` : `<div class="bar">${acts}</div>`;
  return h;
}
const REASONS = () => ({ forgot: T('忘记填写', 'Forgot'), phone: T('手机没电 / 坏了', 'Phone dead / broken'), noacc: T('新操作手还没账号', 'New operator, no account'), other: T('其他', 'Other') });
const backfillTxt = ts => ts.backfill ? `${pname(ts.backfill.by)} · ${REASONS()[ts.backfill.reason] || ts.backfill.reason || ''}${ts.backfill.note ? ' · ' + ts.backfill.note : ''}` : '';

/* ================= SE 审核 ================= */
function vApprove() {
  const all = S.machines.filter(m => onSite(m) || tsOf(m.id));
  /* 不再需要工长核对：已提交的直接算「待 SE 审核」 */
  const stOf = m => { const st = (tsOf(m.id) || {}).status || 'none'; return st === 'submitted' ? 'checked' : st; };
  const ms = S.apFilter === 'todo' ? all.filter(m => ['checked', 'submitted', 'returned'].includes(stOf(m))) : all;
  const order = { checked: 0, submitted: 1, returned: 2, open: 3, none: 4, idle: 5, approved: 6 };
  ms.sort((a, b) => order[stOf(a)] - order[stOf(b)]);
  const checked = all.filter(m => stOf(m) === 'checked');
  [...S.apSel].forEach(id => { if (stOf(mach(id) || {}) !== 'checked') S.apSel.delete(id); });
  if (!ms.find(m => m.id === S.apOpen)) { S.apOpen = ms[0] ? ms[0].id : ''; S.apEdit = false; }
  const lockedDay = isLocked(S.date) && !isAdmin();
  const c = st => all.filter(m => stOf(m) === st).length;
  let h = `<div class="toolbar">${dateNav()}${seg('apFilter', S.apFilter, [['todo', `${t('toApprove')} ${c('checked') + c('submitted') + c('returned')}`], ['all', `${t('all')} ${all.length}`]])}<span class="sp"></span>
    ${S.apSel.size && !lockedDay ? `<button class="btn go" data-a="apSelOk">${t('approveSel')} (${S.apSel.size})</button>` : ''}${checked.length && !lockedDay ? `<button class="btn" data-a="apAll">${t('approveAll')} (${checked.length})</button>` : ''}</div>`;
  if (lockedDay) h += `<div class="warn" style="margin-bottom:12px">${T('这个月已锁定，改动需要管理员解锁', 'This month is locked. Ask the admin to unlock it.')}</div>`;
  h += `<div class="kpis">${kpi(c('checked'), T('待 SE 审核', 'Waiting for SE'), 'vio')}${kpi(c('open') + c('submitted') + c('returned'), T('使用中（还没结束）', 'In use'), 'amb')}${kpi(c('none'), T('未开工', 'Not started'), 'icon')}${kpi(c('approved'), T('已审核', 'Approved'), 'ok')}</div>`;
  if (!ms.length) h += `<p class="empty">${t('empty')}</p>`;
  else if (wide()) {
    h += `<div class="tblw"><table class="tbl"><thead><tr><th></th><th>${t('machine')}</th><th>${t('statusCol')}</th><th>${t('timesCol')}</th><th class="n">${t('total')}</th><th class="n">B/D</th><th class="n">${t('net')}</th><th>${T('分段（时间 · 位置 · 工作类别 · 叫机械的工长）', 'Segments (time · place · work · foreman)')}</th></tr></thead><tbody>
    ${ms.map(m => { const ts = tsOf(m.id), bd = bdHours(S.bds, m.id, S.date), g = hasRecord(ts) ? gross(ts) : 0;
      return `<tr class="rowb ${S.apOpen === m.id ? 'sel' : ''}" data-a="apOpen" data-v="${esc(m.id)}"><td>${ts && ['checked', 'submitted'].includes(ts.status) && !lockedDay ? `<button class="ck ${S.apSel.has(m.id) ? 'on' : ''}" data-a="apSel" data-v="${esc(m.id)}" aria-label="${T('选择', 'Select')}" aria-pressed="${S.apSel.has(m.id)}">✓</button>` : ''}</td>
      <td><b class="r">${esc(m.reg)}</b><small>${esc(m.type)}</small></td><td class="nw">${stChip(ts && ts.status)}${ts && ts.backfill ? `<br><span class="chip fill" style="margin-top:4px">${T('补录', 'Back-filled')}</span>` : ''}</td>
      <td class="nw mono" style="font-size:12px">${hasRecord(ts) ? ['am', 'pm', 'nt'].filter(k => ts[k] && ts[k][0]).map(k => `${esc(ts[k][0])}–${esc(ts[k][1])}`).join('<br>') : ''}</td>
      <td class="n">${hasRecord(ts) ? fh(g) : ''}</td><td class="n red">${bd ? fh(bd) : ''}${bdPending(S.bds, m.id, S.date) ? `${bd ? '<br>' : ''}<span class="chip st-submitted" style="font-size:11px">${T('故障待确认', 'B/D pending')}</span>` : ''}</td><td class="n"><b>${hasRecord(ts) ? fh(Math.max(0, g - bd)) : ''}</b></td>
      <td class="segs">${hasRecord(ts) ? segLines(ts, m) : ''}</td></tr>`; }).join('')}</tbody></table></div>`;
  } else {
    h += ms.map(m => { const ts = tsOf(m.id), g = hasRecord(ts) ? gross(ts) : 0, bd = bdHours(S.bds, m.id, S.date);
      return `<button class="lrow ${S.apOpen === m.id ? 'sel' : ''}" style="--bar:var(--${ts && ['checked', 'submitted'].includes(ts.status) ? 'vio' : ts && ts.status === 'submitted' ? 'amb' : 'line2'})" data-a="apOpen" data-v="${esc(m.id)}"><i></i><span><b class="r">${esc(m.reg)}</b> <span class="mut">${esc(m.type)}</span><small>${hasRecord(ts) ? `${fh(Math.max(0, g - bd))}h · ${liveSegs(ts, m).length} ${t('segs')}` : ''}</small></span><span class="rt">${stChip(ts && ts.status)}</span></button>`; }).join('');
  }
  h += `<p class="hint">${T('只有所有分段都扫码结束了（或过了下班自动结束），才能审核通过', 'A timesheet can be approved once every segment has been finished')}</p>`;
  return page(h, S.apOpen ? approvePane(mach(S.apOpen)) : '');
}
function segLines(ts, m) {
  const hrs = calc(ts, m);
  return liveSegs(ts, m).map(({ sg, i }) => `<div><span class="mono mut">${m.by_trip ? `${sg.n} ${t('trips')}` : esc(sg.from || '')}</span> · ${esc(zoneName(sg.zone))} · ${sg.cat ? esc(U.catLabel(sg)) : `<span class="red">${T('未选工作类别', 'no work type')}</span>`} · ${esc(pname(owner(sg, m)))} <b class="mono">${fh(hrs[i].h)}h</b> ${sg.ok_by ? '<span class="okc">✓</span>' : `<span class="ambc">${t('segTodo')}</span>`}</div>`).join('');
}
function approvePane(m, ro) {
  if (!m) return '';
  if (S.apEdit) return vFmDetail(m, true);
  const ts = tsOf(m.id);
  if (!hasRecord(ts)) return `<div class="pane-h"><span>${T('工时单详情', 'Timesheet')} · ${esc(fmtDate(S.date))}</span></div><div class="big">${esc(m.reg)}</div><div class="sub">${esc(m.type)} · ${esc(opName(m))}</div>
    <p class="hint">${ts && ts.status === 'idle' ? t('st_idle') : T('还没有记录。可以到“缺报”里补录。', 'No record yet. It can be back-filled from “Missing”.')}</p>${isBoss() ? `<div class="acts"><button class="btn" data-a="apEdit">${t('fillFor')}</button></div>` : ''}`;
  const g = gross(ts), bd = bdHours(S.bds, m.id, S.date), hrs = calc(ts, m), lockedDay = isLocked(ts.date) && !isAdmin();
  const bdl = S.bds.filter(b => b.machine_id === m.id && b.date === S.date);
  let h = `<div class="pane-h"><span>${T('工时单详情', 'Timesheet')} · ${esc(fmtDate(S.date))}</span><span>${ts.backfill ? T('补录', 'Back-filled') : T('扫码记录', 'Scan record')}</span></div>
    <div class="dtop"><div><div class="big">${esc(m.reg)}</div><div class="sub">${esc(m.type)} · ${esc(tsOp(ts, m))}</div></div>${stChip(ts.status)}</div>
    <div class="pgrid"><div class="pcard"><span>${t('morning')}</span><b style="font-size:14px">${esc(ts.am[0] || '--')}–${esc(ts.am[1] || '--')}</b></div><div class="pcard"><span>${t('afternoon')}</span><b style="font-size:14px">${esc(ts.pm[0] || '--')}–${esc(ts.pm[1] || '--')}</b></div><div class="pcard"><span>${T('表读数', 'Meter')}</span><b style="font-size:14px">${ts.meter && ts.meter[0] ? esc(ts.meter[0]) + '→' + esc(ts.meter[1] || '') : '—'}</b></div></div>
    <div class="pgrid"><div class="pcard"><b>${fh(g)}</b><span>${t('total')}</span></div><div class="pcard">${bdCell(m, S.date, bd)}<span>${T('故障扣除', 'B/D deducted')}</span></div><div class="pcard hi"><b>${fh(Math.max(0, g - bd))}</b><span>${t('net')}</span></div></div>
    <div><div class="lbl">${ro ? T('当天工作清单', 'Work done that day') : T('分段核对情况', 'Segment checks')}</div>${(sp => liveSegs(ts, m).map(({ sg, i }) => `<div class="pcard segck">
      <div class="r1"><b class="mono">${m.by_trip ? `${sg.n} ${t('trips')}` : `${esc(sp[i].from || '--:--')} – ${esc(sp[i].to || '--:--')}`}</b><b class="mono">${fh(hrs[i].h)}h</b></div>
      <div class="r2"><b>${esc(zoneName(sg.zone))}</b> · ${sg.cat ? esc(U.catLabel(sg)) : `<span class="red">${T('未选工作类别', 'no work type')}</span>`}${sg.road ? ` <span class="mut">· ${esc(sg.road + (sg.part ? ' ' + sg.part : ''))}</span>` : ''}</div>
      <div class="r3"><span>${T('工长', 'Foreman')}：<b>${esc(pname(owner(sg, m)))}</b></span><span class="${sg.ok_by ? 'okc' : 'ambc'}">${sg.ok_by ? '✓ ' + (sg.ok_by === owner(sg, m) ? T('已确认', 'confirmed') : T(`${pname(sg.ok_by)} 代确认`, `confirmed by ${pname(sg.ok_by)}`)) : T('待确认', 'to confirm')}</span></div></div>`).join(''))(segSpans(ts))}</div>
    <div class="kv"><span>${T('故障', 'B/D')}</span><span>${bdl.length ? bdl.map(b => `${esc(b.start)}–${esc(b.end || '…')} ${esc(bdPartName(b))} · ${b.status === 'confirmed' ? T('已确认', 'confirmed') + ' ' + fh(b.hours) + 'h' : t('bd_' + b.status)}`).join('<br>') : T('无', 'None')}</span>
      ${arriveRow(ts, m)}<span>${T('超时原因', 'Overtime')}</span><span>${ts.ot ? t(ts.ot) : '—'}</span><span>${T('提交时间', 'Submitted')}</span><span>${esc(fmtAt(ts.submitted_at) || '—')}</span>
      ${ts.backfill ? `<span>${T('补录', 'Back-fill')}</span><span>${esc(backfillTxt(ts))}</span>` : ''}${ts.status === 'returned' ? `<span>${t('returnedWhy')}</span><span class="red">${esc(ts.return_reason || '')}</span>` : ''}</div>
    ${(ts.log || []).length ? `<div><div class="lbl">${T('修改记录', 'History')}</div><div class="pcard loglist">${ts.log.slice().reverse().slice(0, 8).map(l => `<div><span>${esc(fmtAt(l.at))}</span><span>${esc(l.x)} · ${esc(pname(l.by))}</span></div>`).join('')}</div></div>` : ''}`;
  if (ro) return h;
  if (lockedDay) h += `<div class="warn">${T('本月已锁定', 'Month locked')}</div>`;
  else if (ts.status === 'approved') h += `<div class="acts"><button class="btn" data-a="apUnlock">${T('解锁修改（写原因）', 'Unlock to edit')}</button></div>`;
  else h += `<div class="acts"><button class="btn" data-a="apEdit">${t('edit')}</button><button class="btn" data-a="apRet" data-v="${esc(m.id)}">${T('退回', 'Return')}</button><button class="btn ok" data-a="apOk" data-v="${esc(m.id)}" ${ts.status === 'checked' ? '' : 'disabled'}>${ts.status === 'checked' ? t('doApprove') : T('等工长核对完', 'Waiting for foremen')}</button></div>`;
  return h;
}

/* ================= 缺报与补录 ================= */
/* 菜单角标：只数需要处理的事 */
function tabBadge(k) {
  if (!S.me || !['mechanic', 'admin', 'se'].includes(S.me.role)) return '';
  let n = 0, cls = '';
  try {
    if (k === 'bookd') n = SCAN.todoCount();
    else if (k === 'machines') { const al = lpoAlerts(); n = al.length; if (al.some(m => U.lpoState(m).k === 'over')) cls = 'red'; }
    else if (k === 'bd') n = S.bds.filter(b => ['open', 'pending'].includes(b.status)).length;
    else if (k === 'missing') { const D = mxData(); n = D ? D.bad : S.date === today() ? missingRows().length : 0; }
  } catch (e) { n = 0; }
  return n ? ` <i class="tbadge ${cls}">${n}</i>` : '';
}
/* 没干活：sb = 操作手在场没人用（整天待命，计费）；no = 操作手没来（供应商原因，不计费） */
function applyNoWork(ts, k) {
  ts.filled_by = S.me.id; ts.segs = []; ts.nt = ['', ''];
  if (k === 'no') { ts.status = 'idle'; ts.no_op = true; ts.standby_day = false; ts.am = ['', '']; ts.pm = ['', '']; addLog(ts, T('操作手没来（供应商原因），不计费', 'Operator absent (supplier), not billed')); }
  else { const d = L.defaultBlocks; ts.am = [...d.am]; ts.pm = [...d.pm]; ts.arrive = d.am[0]; ts.standby_day = true; ts.no_op = false; ts.status = 'checked'; ts.submitted_at = ts.submitted_at || new Date().toISOString();
    addLog(ts, T('操作手在现场、整天没人用：整天待命，照常计费', 'Operator on site, not used: full-day standby, billed')); }
  return ts;
}
/* ---------- 缺报 · 全部未处理：机械 × 日期格子 ---------- */
const MX_DAYS = 30;
async function loadMx(force) {
  const to = S.mxEnd || today(), from = shift(to, -(MX_DAYS - 1)), key = from + '_' + to;
  if (!force && S.mx && S.mx.key === key) return;
  try { const ts = await DB.list('timesheets', { from, to }); S.mx = { key, from, to, ts }; } catch (e) { console.error(e); toast(t('failed'), true); }
  if (S.tab === 'missing') render();
}
function mxCell(m, d, ts) {
  if (!onSite(m, d)) return 'off';
  if (isLocked(d)) return 'lock';
  const st = (ts && ts.status) || 'none', late = d < today() || nowHM(true) >= '18:30';
  if (st === 'none') return isRest(d) ? 'rest' : late ? 'miss' : 'wait';
  if (st === 'idle') return 'idle';
  if (['open', 'returned'].includes(st)) return late || st === 'returned' ? 'part' : 'wait';
  return 'ok';
}
const MX_BAD = ['miss', 'part'];
function mxData() {
  if (!S.mx) return null;
  const dates = []; for (let d = S.mx.from; d <= S.mx.to; d = shift(d, 1)) dates.push(d);
  const by = {}; for (const x of S.mx.ts) by[x.machine_id + '|' + x.date] = x;
  const rows = S.machines.filter(m => dates.some(d => onSite(m, d))).map(m => {
    const cells = dates.map(d => ({ d, k: mxCell(m, d, by[m.id + '|' + d]) }));
    return { m, cells, miss: cells.filter(c => c.k === 'miss').length, bad: cells.filter(c => MX_BAD.includes(c.k)).length };
  }).sort((a, b) => b.miss - a.miss || b.bad - a.bad || String(a.m.reg).localeCompare(String(b.m.reg)));
  return { dates, rows, miss: rows.reduce((s, r) => s + r.miss, 0), bad: rows.reduce((s, r) => s + r.bad, 0) };
}
function vMissAll() {
  if (!S.mx) { loadMx(); return page(`<div class="toolbar">${missViewSeg()}</div><p class="hint">${t('loading') || '…'}</p>`, ''); }
  const D = mxData(), K = { ok: T('已结束 / 已审核（含整天待命）', 'Finished (incl. full standby)'), part: T('下班后没结束 / 被退回', 'Not finished / returned'), fm: T('工长没核对', 'Foreman not checked'), miss: T('整天没人扫码', 'Nobody scanned'), idle: T('操作手没来（不计费）', 'Operator absent (not billed)'), wait: T('今天，还在进行', 'Today, in progress'), rest: T('休息日 / 不在场', 'Rest day / off site'), off: T('不在场', 'Off site'), lock: T('已锁定', 'Locked') };
  const sel = S.mxSel || (S.mxSel = new Set());
  let h = `<div class="toolbar">${missViewSeg()}<div class="dnav"><button data-a="mxWin" data-v="-1" aria-label="${T('往前 30 天', 'Previous 30 days')}">‹</button><span class="d mono">${esc(D.dates[0].slice(5))} – ${esc(D.dates[D.dates.length - 1].slice(5))}</span><button data-a="mxWin" data-v="1" ${S.mx.to >= today() ? 'disabled' : ''} aria-label="${T('往后 30 天', 'Next 30 days')}">›</button></div><span class="sp"></span>
    ${sel.size ? `<span class="hint" style="margin:0">${T(`已选 ${sel.size} 天`, `${sel.size} selected`)}</span><button class="btn" data-a="mxBatch" data-v="sb">${T('整天待命（计费）', 'Full standby (billed)')}</button><button class="btn" data-a="mxBatch" data-v="no">${T('操作手没来（不计费）', 'Operator absent')}</button><button class="btn" data-a="mxClr">${t('cancel')}</button>`
      : `<span class="hint" style="margin:0">${(wide() ? T('点红格子补录；按住 Shift 或先点「多选」可一次选几天', 'Click a red cell to back-fill; Shift-click to select several') : T('点日期补录；先点「多选」可一次选几天', 'Tap a date to back-fill'))}</span><button class="btn ${S.mxPick ? 'go' : ''}" data-a="mxPick">${T('多选', 'Select')}</button>`}</div>`;
  h += `<div class="mstrip"><div class="mtop"><b>${D.bad ? T(`最近 ${MX_DAYS} 天还有 ${D.bad} 台天没处理`, `${D.bad} machine-days still open in the last ${MX_DAYS} days`) : T('这 30 天都处理完了', 'All handled')}</b><span class="mut">${T(`其中整天没人扫码 ${D.miss} 台天`, `${D.miss} with no scan at all`)}</span></div>
    <div class="mleg">${['miss', 'part', 'ok', 'idle', 'wait', 'rest'].map(k => `<span><i class="mx-${k}"></i>${K[k]}</span>`).join('')}</div></div>`;
  if (wide()) {
    h += `<div class="mxwrap"><table class="mxt"><thead><tr><th class="mxm">${t('machine')}</th>${D.dates.map(d => `<th class="${isRest(d) ? 'r' : ''} ${d === S.date && S.missSel ? 'cur' : ''}"><span>${'日一二三四五六'[U.dow(d)]}</span>${+d.slice(8)}</th>`).join('')}<th class="n">${T('缺', 'Open')}</th></tr></thead><tbody>
      ${D.rows.map(r => `<tr class="${r.m.id === S.missSel ? 'sel' : ''}"><td class="mxm"><b class="mono">${esc(r.m.reg)}</b><small>${esc(SCAN.typeLabel(r.m))}</small></td>${r.cells.map(c => { const id = r.m.id + '|' + c.d, act = !['off', 'lock', 'rest'].includes(c.k);
        return `<td class="${isRest(c.d) ? 'rc' : ''}">${act ? `<button class="mxc mx-${c.k} ${sel.has(id) ? 'pk' : ''} ${r.m.id === S.missSel && c.d === S.date ? 'on' : ''}" data-a="mxCell" data-v="${esc(id)}" title="${esc(r.m.reg)} · ${esc(c.d)} · ${K[c.k]}"></button>` : `<span class="mxc mx-${c.k}" title="${esc(c.d)} · ${K[c.k]}"></span>`}</td>`; }).join('')}
        <td class="n">${r.bad ? `<b class="${r.miss ? 'red' : 'ambc'}">${r.bad}</b>` : '<span class="okc">✓</span>'}</td></tr>`).join('')}</tbody></table></div>`;
  } else {
    const rs = D.rows.filter(r => r.bad);
    h += rs.length ? rs.map(r => `<div class="mgrp"><div class="mgh"><b class="mono">${esc(r.m.reg)}</b><small>${esc(SCAN.typeLabel(r.m))}</small><i>${r.bad}</i></div><p class="cdays mxd">${r.cells.filter(c => MX_BAD.includes(c.k)).map(c => `<button class="mxchip mx-${c.k} ${sel.has(r.m.id + '|' + c.d) ? 'pk' : ''}" data-a="mxCell" data-v="${esc(r.m.id + '|' + c.d)}">${+c.d.slice(5, 7)}.${+c.d.slice(8)}</button>`).join('')}</p></div>`).join('')
      : `<div class="fmnone"><i>✓</i><b>${T('都处理完了', 'All handled')}</b></div>`;
  }
  const top = D.rows.filter(r => r.bad).slice(0, 8);
  let pane = `<div class="pane-h"><span>${T('待处理', 'To handle')}</span><span>${T(`${D.bad} 台天`, `${D.bad} days`)}</span></div><p class="hint">${T('点格子看那台机械那一天：红色、蓝色可以直接补录；其他格子显示当天的工作清单。', 'Click a cell: red/blue to back-fill, others show the work done that day.')}</p>
    ${top.length ? `<div class="lbl">${T('缺得最多的机械', 'Most open days')}</div>` + top.map(r => { const c = r.cells.find(x => MX_BAD.includes(x.k)); return `<button class="mxtop" data-a="mxCell" data-v="${esc(r.m.id + '|' + c.d)}"><span><b class="mono">${esc(r.m.reg)}</b> <span class="mut">${esc(SCAN.typeLabel(r.m))}</span></span><span class="${r.miss ? 'red' : 'ambc'}">${r.bad} ${T('天', 'days')} · ${T('从', 'from')} ${+c.d.slice(5, 7)}.${+c.d.slice(8)}</span></button>`; }).join('') : `<div class="fmnone"><i>✓</i><b>${T('都处理完了', 'All handled')}</b></div>`}`;
  if (S.missSel && S.mxOpen) {
    const r = missingRows().find(x => x.m.id === S.missSel), m = mach(S.missSel), ts = tsOf(S.missSel);
    if (r) pane = missPane(r);
    else if (m) pane = (ts && ts.standby_day ? `<div class="warn" style="margin-bottom:10px">${T('整天待命：操作手在现场、没人用，照常计费', 'Full-day standby: operator on site, not used, billed')}</div>` : '')
      + (ts && ts.status === 'idle' ? `<div class="pane-h"><span>${esc(fmtDate(S.date))}</span></div><div class="big">${esc(m.reg)}</div><p class="hint">${t('st_idle')}</p>${(ts.log || []).length ? `<div class="lbl">${T('修改记录', 'History')}</div><div class="pcard loglist">${ts.log.slice().reverse().slice(0, 5).map(l => `<div><span>${esc(fmtAt(l.at))}</span><span>${esc(l.x)} · ${esc(pname(l.by))}</span></div>`).join('')}</div>` : ''}` : approvePane(m, true));
  }
  return page(h, pane);
}
const missViewSeg = () => seg('missView', S.missView || 'all', [['all', T('全部未处理', 'All open')], ['day', T('按天看', 'By day')]]);
function missingRows() {
  const d = S.date, rest = isRest(d), late = d < today() || nowHM(true) >= '18:30';
  const out = [];
  for (const m of S.machines.filter(x => onSite(x, d))) {
    const ts = tsOf(m.id);
    if (!ts || (ts.status || 'none') === 'none') {
      if (rest) continue;
      let n = 1; for (let k = 1; k <= 10; k++) { const dd = shift(d, -k); if (isRest(dd)) continue; const x = S.recent.find(r => r.machine_id === m.id && r.date === dd); if (x && x.status && x.status !== 'none') break; n++; }
      out.push({ m, kind: 'none', note: T('整天没有记录', 'No record all day') + (n >= 2 ? ` · ${T('已连续', 'missing for')} ${n} ${T('天', 'days')}` : ''), n });
    } else if (['open', 'returned'].includes(ts.status) && (late || ts.status === 'returned')) {
      out.push({ m, ts, kind: 'part', note: ts.status === 'returned' ? T('被退回，还没改好重新提交', 'Returned, not resubmitted') : T('下班后还没点结束', 'Not ended after work') });
    }
  }
  return out;
}
function vMissing() {
  if ((S.missView || 'all') === 'all') return vMissAll();
  const rows = missingRows(), d = S.date;
  if (!rows.find(r => r.m.id === S.missSel && r.kind !== 'fm')) { const first = rows.find(r => r.kind !== 'fm'); if (S.missSel !== (first ? first.m.id : '')) { S.missSel = first ? first.m.id : ''; S.bfd = null; } }
  const ms = S.machines.filter(x => onSite(x, d)), st = m => (tsOf(m.id) || {}).status || 'none';
  const nSub = ms.filter(m => ['submitted', 'checked', 'approved'].includes(st(m))).length, nIdle = ms.filter(m => st(m) === 'idle').length;
  const nNone = rows.filter(r => r.kind === 'none').length, nPart = rows.filter(r => r.kind === 'part').length, nUse = ms.length - nSub - nIdle - nNone - nPart;
  let h = `<div class="toolbar">${missViewSeg()}${dateNav()}<span class="sp"></span><span class="hint" style="margin:0">${isRest(d) ? T('今天是休息日 / 假期：没填的不算缺报', 'Rest day / holiday: missing records are not counted') : T('18:30 后统计「还没提交」', '“Not submitted” counts after 18:30')}</span></div>`;
  /* 一条进度条代替四个统计卡片 */
  const seg = (n, c, l) => n ? `<i class="${c}" style="flex:${n}" title="${esc(l)} ${n}"></i>` : '';
  const leg = (n, c, l) => `<span><i class="${c}"></i>${l} <b>${n}</b></span>`;
  h += `<div class="mstrip"><div class="mtop"><b>${ms.length - nIdle - nNone - nPart === ms.length - nIdle ? T('全部都有记录', 'All recorded') : T(`${nNone + nPart} 台还缺记录`, `${nNone + nPart} still missing`)}</b><span class="mut">${T(`在场 ${ms.length} 台`, `${ms.length} on site`)}</span></div>
    <div class="mbar">${seg(nSub, 'ok', T('已结束', 'Finished'))}${seg(nUse, 'use', T('使用中', 'In use'))}${seg(nIdle, 'idle', T('没干活', 'No work'))}${seg(nPart, 'part', T('下班后没结束', 'Not finished'))}${seg(nNone, 'none', T('没有记录', 'No record'))}</div>
    <div class="mleg">${leg(nSub, 'ok', T('已结束', 'Finished'))}${leg(nUse, 'use', T('使用中', 'In use'))}${leg(nIdle, 'idle', T('没干活', 'No work'))}${leg(nPart, 'part', T('下班后没结束', 'Not finished'))}${leg(nNone, 'none', T('没有记录', 'No record'))}</div></div>`;
  const G = [['none', T('整天没人扫码', 'Nobody scanned all day'), T('干了活就补录；没干活点「没干活」，选是操作手在现场待命（计费）还是没来（不计费）', 'Back-fill if it worked; otherwise “No work”: standby (billed) or operator absent (not billed)')],
    ['part', T('下班后没结束', 'Not finished'), T('18:30 后还没点结束，或被 SE 退回还没改', 'Not ended after 18:30, or returned by SE')]];
  h += `<div class="msgrid"><div class="mlist">`;
  h += G.map(([k, title, sub]) => { const rs = rows.filter(r => r.kind === k); if (!rs.length) return '';
    return `<div class="mgrp"><div class="mgh"><b>${title}</b><i>${rs.length}</i>${sub ? `<small>${sub}</small>` : ''}</div>` + rs.map(r => { const done = r.ts && r.ts.status === 'idle';
      return `<div class="mitem ${r.m.id === S.missSel ? 'sel' : ''}" data-a="missSel" data-v="${esc(r.m.id)}"><div class="mi1"><b class="mono">${esc(r.m.reg)}</b><span class="mut">${esc(SCAN.typeLabel(r.m))}</span></div>
        <div class="mi2">${esc(opName(r.m))}${k === 'none' ? '' : ' · ' + esc(r.note)}</div>
        ${k === 'none' ? `<span class="mday ${r.n >= 2 ? 'hot' : ''}">${r.n >= 2 ? T(`连续 ${r.n} 天`, `${r.n} days`) : T('今天', 'today')}</span>` : '<span></span>'}
        <div class="mi3">${r.kind !== 'fm' && canFill() && !done ? `<button class="btn" data-a="missIdle" data-v="${esc(r.m.id)}">${T('没干活', 'No work')}</button><button class="btn go" data-a="missSel" data-v="${esc(r.m.id)}">${T('补录', 'Back-fill')}</button>` : ''}</div></div>`; }).join('') + '</div>'; }).join('') || `<div class="fmnone"><i>✓</i><b>${T('没有缺报', 'Nothing missing')}</b><small>${T('在场的机械今天都有记录', 'Every machine on site has a record')}</small></div>`;
  const txt = remindText(rows);
  h += `</div>${rows.length ? `<div class="mremind"><div class="mgh"><b>${T('提醒工长', 'Remind the foremen')}</b><small>${T('网站不发推送，复制后发到工作群', 'No push — copy it to the work group')}</small></div><div class="mono" id="remind">${esc(txt)}</div>
    <div class="mi3"><button class="btn go" data-a="copyRemind">${T('复制', 'Copy')}</button><a class="btn wa" href="https://wa.me/?text=${encodeURIComponent(txt)}" target="_blank" rel="noopener">${T('发到 WhatsApp', 'Send via WhatsApp')}</a></div></div>` : ''}</div>`;
  return page(h, missPane(rows.find(r => r.m.id === S.missSel)));
}
function remindText(rows) {
  if (!rows.length) return T('今天都填好了。', 'All done today.');
  const a = rows.filter(r => r.kind !== 'fm'), b = rows.filter(r => r.kind === 'fm');
  let s = '';
  if (a.length) s += `${T('【J2002 机械工时】', '[J2002 Machinery timesheet] ')}${fmtDate(S.date)} ${T('还没提交：', 'not submitted yet:')}\n` + a.map(r => `${r.m.reg} ${opName(r.m)}${r.n >= 2 ? T(`（已连续 ${r.n} 天）`, ` (missing ${r.n} days)`) : ''}${r.kind === 'part' ? T('（填了没提交）', ' (not submitted)') : ''}`).join('\n') + `\n${T('用了这些机械的工长请扫码补上；没干活的请告诉调度员。', 'Foremen who used these machines: please scan in; tell the dispatcher if they did not work.')}`;
  if (b.length) s += (s ? '\n\n' : '') + `${T('工长待核对', 'Foremen to check')}：\n` + b.map(r => `${r.m.reg} → ${r.who.join('、')}`).join('\n');
  return s;
}
function missPane(r) {
  if (!r) return `<p class="hint">${T('选一台机械补录', 'Choose a machine to back-fill')}</p>`;
  if (!canFill()) return `<div class="pane-h"><span>${T('代填补录', 'Back-fill')}</span></div><div class="big">${esc(r.m.reg)}</div><p class="hint">${T('补录由机械调度员或管理员操作', 'Back-fill is done by the equipment dispatcher or admin')}</p>`;
  const m = r.m;
  if (!S.bfd || S.bfd.mid !== m.id || S.bfd.date !== S.date) {
    const ts = r.ts ? JSON.parse(JSON.stringify(r.ts)) : newTs(m, S.me.id);
    if (!m.by_trip && !(ts.segs || []).length) { const lp = lastPlace(m); ts.segs.push({ id: uid('sg'), from: ts.am[0], zone: (lp && lp.zone) || L.zones[0].id, foreman: (lp && lp.foreman) || m.foreman || '' }); }
    S.bfd = { mid: m.id, date: S.date, ts, reason: 'forgot', note: '' };
  }
  const B = S.bfd, ts = B.ts, hrs = calc(ts, m);
  const fmName = pname(liveSegs(ts, m)[0] ? owner(liveSegs(ts, m)[0].sg, m) : m.foreman);
  return `<div class="pane-h"><span>${T('代填补录', 'Back-fill')} · ${esc(fmtDate(S.date))}</span><span>${T('由机械调度员填写', 'by equipment dispatcher')}</span></div>
    <div><div class="big">${esc(m.reg)}</div><div class="sub">${esc(m.type)} · ${esc(opName(m))}</div></div>
    <div class="warn">${T('补录的工时单会标上“补录”，写入修改记录，提交后直接进 SE 审核', 'Back-filled sheets are marked and logged, then go straight to SE approval')}</div>
    <div><div class="lbl">${T('补录原因（必选）', 'Reason (required)')}</div><div class="chips" style="margin:0">${Object.entries(REASONS()).map(([k, l]) => `<button class="${B.reason === k ? 'on' : ''}" data-a="bfReason" data-v="${k}">${l}</button>`).join('')}</div></div>
    ${timesBlock(ts, true, 'bf')}
    ${m.by_trip ? `<div class="pcard"><div class="lbl">${T('趟数', 'Trips')}</div>${L.zones.map(z => { const sg = ts.segs.find(x => x.zone === z.id); const n = sg ? sg.n : 0; return `<div class="trip ${n ? 'on' : ''}"><span><b>${esc(z.name)}</b><small>${n} ${t('trips')}</small></span><button class="st" data-a="bfTrip" data-v="${z.id}" data-d="-1" ${n ? '' : 'disabled'}>−</button><button class="st p" data-a="bfTrip" data-v="${z.id}" data-d="1">+1</button></div>`; }).join('')}</div>`
    : `<div><div class="lbl">${T('在哪干活 · 谁叫的', 'Where · called by')}</div>${sortedIdx(ts).map(({ sg, i }, k) => `<div class="pcard" style="margin-bottom:8px;display:grid;grid-template-columns:60px 1fr auto auto;gap:8px;align-items:center;font-size:13px">
      <button class="mono" data-a="bfFrom" data-v="${i}" ${k ? '' : 'disabled'} style="text-align:left">${esc(k === 0 ? ts.am[0] : sg.from)}</button><button style="text-align:left" data-a="bfZone" data-v="${i}"><b>${esc(zoneName(sg.zone))}</b> · ${esc(pname(sg.foreman))}</button><b class="mono">${fh(hrs[i].h)}h</b>${ts.segs.length > 1 ? `<button class="x" data-a="bfDel" data-v="${i}" aria-label="${t('del')}">×</button>` : '<span></span>'}</div>`).join('')}
      <button class="add" data-a="bfAdd" style="margin:0">+ ${T('加一段（换过地方）', 'Add a move')}</button></div>`}
    <div class="fld2"><span>${T('来源说明', 'Source')}</span><button class="v" data-a="bfNote">${esc(B.note || `${T('按工长', 'Confirmed by')} ${fmName} ${T('电话确认', 'by phone')}`)}</button></div>
    <div class="acts"><button class="btn" data-a="missIdle" data-v="${esc(m.id)}">${T('没干活', 'No work')}</button><button class="btn go" data-a="bfSubmit" ${liveSegs(ts, m).length ? '' : 'disabled'}>${T('提交补录', 'Submit back-fill')}</button></div>`;
}

/* ================= 故障确认 ================= */
/* 故障：按状态 / 机械筛选；选中一台机械时看它一年内的故障记录 */
/* 搜机械：车牌、英文机型、中文叫法（挖机、吊车…）、规格、供应商都能搜 */
const mText = m => `${m.reg} ${m.type} ${SCAN.zhType(m)} ${m.capacity || ''} ${m.supplier || ''}`;
function bdHistOf(mid) {
  if (!(mid in S.bdHist)) { S.bdHist[mid] = null; DB.list('breakdowns', { machine_id: mid, from: shift(today(), -365), to: shift(today(), 1) }).then(r => { S.bdHist[mid] = r; render(); }).catch(() => { S.bdHist[mid] = []; render(); }); }
  return S.bdHist[mid];
}
function vBd() {
  const f = S.bdFilter, q = S.bdQ.trim().toLowerCase();
  const inF = b => f === 'all' || f === 'mach' ? true : f === 'todo' ? ['open', 'pending'].includes(b.status) : b.status === f;
  const partName = b => bdPartName(b) || '';
  const hit = b => { if (!q) return true; const m = mach(b.machine_id) || { reg: b.machine_id, type: '' }; return `${mText(m)} ${partName(b)} ${b.note || ''}`.toLowerCase().includes(q); };
  const ms = q ? S.machines.filter(m => mText(m).toLowerCase().includes(q)) : [];
  const mid = S.bdMid || (ms.length === 1 ? ms[0].id : '');
  const hist = mid ? bdHistOf(mid) : null;
  const src = mid && hist ? [...S.bds.filter(b => b.machine_id === mid), ...hist.filter(x => !S.bds.some(b => b.id === x.id))] : S.bds;
  const list = src.filter(b => inF(b) && (mid ? b.machine_id === mid : hit(b))).sort((a, b) => (b.date + b.start).localeCompare(a.date + a.start));
  const nTodo = S.bds.filter(b => ['open', 'pending'].includes(b.status)).length;
  let h = `<div class="toolbar">${seg('bdFilter', f, [['todo', `${T('待确认', 'To confirm')} ${nTodo}`], ['confirmed', t('bd_confirmed')], ['rejected', t('bd_rejected')], ['all', T('全部', 'All')], ['mach', T('按机械汇总', 'By machine')], ['sup', T('按供应商汇总', 'By supplier')]])}
    ${searchBox('bdq', S.bdQ, T('搜车牌、机型、部位，如：29768、挖机、液压', 'Search reg, type, part'))}${S.bdQ || S.bdMid ? `<button class="btn" data-a="bdClr">${T('清除筛选', 'Clear')}</button>` : ''}<span class="sp"></span>
    <span class="hint" style="margin:0">${T('工长扫码点「机器坏了」后，这里会立即出现', 'Breakdowns reported by scanning appear here')}</span></div>`;
  if (mid) h += bdSummary(mach(mid) || { id: mid, reg: mid }, hist, src.filter(b => b.machine_id === mid));
  if (f === 'sup' && !mid) {
    /* 按供应商：故障次数、故障小时、已扣金额（小时 × 小时单价），续签或要求换车时用 */
    const by = {};
    for (const m of S.machines) { const bs = S.bds.filter(b => b.machine_id === m.id && b.status !== 'rejected'); if (!bs.length) continue;
      const k = m.supplier || '—', o = by[k] = by[k] || { name: k, ms: new Set(), n: 0, hrs: 0, amt: 0, open: 0, worst: {} };
      const hrs = bs.filter(b => b.status === 'confirmed').reduce((x, b) => x + (+b.hours || 0), 0);
      o.ms.add(m.reg); o.n += bs.length; o.hrs += hrs; o.amt += hrs * (+m.rate || 0) / (L.hoursPer[m.hire] || 260); o.open += bs.filter(b => ['open', 'pending'].includes(b.status)).length; o.worst[m.reg] = bs.length; }
    const rows = Object.values(by).sort((a, b) => b.n - a.n || b.hrs - a.hrs);
    h += `<div class="tblw"><table class="tbl"><thead><tr><th>${T('供应商', 'Supplier')}</th><th class="n">${T('出过故障的机械', 'Machines')}</th><th class="n">${T('故障次数', 'Breakdowns')}</th><th class="n">${T('故障小时', 'Hours')}</th><th class="n">${T('已扣金额 AED', 'Deducted AED')}</th><th class="n">${T('待确认', 'To confirm')}</th><th>${T('坏得最多的', 'Most breakdowns')}</th></tr></thead><tbody>
      ${rows.length ? rows.map(r => { const w = Object.entries(r.worst).sort((a, b) => b[1] - a[1])[0]; return `<tr><td><b>${esc(r.name)}</b></td><td class="n">${r.ms.size}</td><td class="n"><b>${r.n}</b></td><td class="n">${fh(r.hrs)}</td><td class="n">${Math.round(r.amt).toLocaleString('en')}</td><td class="n">${r.open || ''}</td><td><span class="mono">${esc(w[0])}</span> <span class="mut">${w[1]} ${T('次', 'x')}</span></td></tr>`; }).join('')
        : `<tr><td colspan="7" class="empty">${T('没有故障记录', 'No breakdowns')}</td></tr>`}</tbody></table></div>
      <p class="hint">${T('近 60 天、不含已驳回的。已扣金额 = 确认的故障小时 × 小时单价。故障多的供应商，续签前可以要求换车或在 LPO 里加条款。', 'Last 60 days, rejected excluded. Deducted = confirmed hours × hourly rate.')}</p>`;
    return page(h, '');
  }
  if (f === 'mach' && !mid) {
    const rows = S.machines.map(m => { const bs = S.bds.filter(b => b.machine_id === m.id && b.status !== 'rejected');
      return { m, n: bs.length, open: bs.filter(b => ['open', 'pending'].includes(b.status)).length, hrs: bs.filter(b => b.status === 'confirmed').reduce((x, b) => x + (+b.hours || 0), 0), last: bs.map(b => b.date).sort().pop() || '', now: bs.some(b => b.status === 'open') }; })
      .filter(r => r.n && (!q || mText(r.m).toLowerCase().includes(q))).sort((a, b) => b.n - a.n || b.hrs - a.hrs);
    if (!wide()) h += rows.map(r => `<button class="lrow" style="--bar:var(--${r.now ? 'red' : r.open ? 'warn' : 'line2'})" data-a="bdMach" data-v="${esc(r.m.id)}"><i></i><span><b class="r">${esc(r.m.reg)}</b> <span class="mut">${esc(SCAN.typeLabel(r.m))}</span><small>${esc(r.m.supplier || '')}${r.last ? ' · ' + T('最近', 'last') + ' ' + esc(fmtDate(r.last)) : ''}</small></span>
      <span class="rt"><span class="mono">${r.n} ${T('次', 'x')} · ${fh(r.hrs)}h</span>${r.now ? `<span class="chip bd-open">${T('故障中', 'Down')}</span>` : r.open ? `<span class="chip bd-pending">${r.open} ${T('待确认', 'to confirm')}</span>` : ''}</span></button>`).join('') || `<p class="empty">${t('empty')}</p>`;
    else h += `<div class="tblw"><table class="tbl"><thead><tr><th>${t('machine')}</th><th>${T('供应商', 'Supplier')}</th><th class="n">${T('近 60 天故障', 'Last 60 days')}</th><th class="n">${T('待确认', 'To confirm')}</th><th class="n">${T('已扣小时', 'Hours deducted')}</th><th>${T('最近一次', 'Last')}</th><th></th></tr></thead><tbody>
      ${rows.map(r => `<tr class="rowb" data-a="bdMach" data-v="${esc(r.m.id)}"><td><b class="r">${esc(r.m.reg)}</b> <small class="mut">${esc(SCAN.typeLabel(r.m))} ${esc(r.m.capacity || '')}</small>${r.now ? ` <span class="chip bd-open">${T('故障中', 'Down')}</span>` : ''}</td><td>${esc(r.m.supplier || '—')}</td><td class="n mono">${r.n}</td><td class="n mono">${r.open || '—'}</td><td class="n mono">${fh(r.hrs)}</td><td class="mono">${esc(r.last ? fmtDate(r.last) : '—')}</td><td><span class="linkb">${T('看记录', 'View')} →</span></td></tr>`).join('') || `<tr><td colspan="7" class="empty">${t('empty')}</td></tr>`}</tbody></table></div>
      <p class="hint">${T('点一台机械，看它一年内的全部故障记录', 'Tap a machine to see its breakdowns for the past year')}</p>`;
    return page(h, '');
  }
  if (!list.find(b => b.id === S.bdSel)) S.bdSel = list[0] ? list[0].id : '';
  h += list.map(b => { const m = mach(b.machine_id) || {};
    return `<button class="lrow ${b.id === S.bdSel ? 'sel' : ''}" style="--bar:var(--${b.status === 'open' ? 'red' : b.status === 'pending' ? 'warn' : 'line2'})" data-a="bdSel" data-v="${esc(b.id)}"><i></i>
      <span><b class="r">${esc(m.reg || b.machine_id)}</b> <span class="mut">${esc(m.type || '')}</span><small><b style="color:var(--ink)">${esc(partName(b))}</b> · ${esc(fmtDate(b.date))}${b.note ? ' · ' + esc(b.note) : ''}</small></span>
      <span class="rt"><span class="mono">${esc(b.start || '--:--')} → ${esc(b.end || T('修理中', 'ongoing'))}</span><span class="chip bd-${b.status}">${t('bd_' + b.status)}${b.status === 'confirmed' ? ' ' + fh(b.hours) + 'h' : ''}</span></span></button>`; }).join('')
    || `<p class="empty">${mid && hist === null ? T('正在读取这台机械的记录…', 'Loading…') : q || mid ? T('没有符合筛选的故障', 'No breakdowns match') : t('empty')}</p>`;
  h += `<p class="hint">${T('只有确认后的故障小时才会从工时里扣除，并写进月度表的 B/D 栏', 'Only confirmed hours are deducted and printed in the B/D column')}${mid ? '' : T('；列表是最近 60 天，看更早的请搜车牌或用「按机械汇总」', '; list covers 60 days — search a reg for older records')}</p>`;
  return page(h, bdPane(src.find(b => b.id === S.bdSel)));
}
/* 一台机械的故障汇总：次数、扣的小时、常坏的部位、按月 */
function bdSummary(m, hist, bs) {
  const ok = bs.filter(b => b.status !== 'rejected'), hrs = ok.filter(b => b.status === 'confirmed').reduce((x, b) => x + (+b.hours || 0), 0);
  const todo = ok.filter(b => ['open', 'pending'].includes(b.status)).length, down = ok.find(b => b.status === 'open');
  const parts = {}; ok.forEach(b => { const n = bdPartName(b) || T('其他', 'Other'); parts[n] = (parts[n] || 0) + 1; });
  const months = {}; ok.forEach(b => { const k = b.date.slice(0, 7); months[k] = months[k] || { n: 0, h: 0 }; months[k].n++; if (b.status === 'confirmed') months[k].h += +b.hours || 0; });
  const mk = Object.keys(months).sort().reverse().slice(0, 6);
  return `<div class="bdsum"><div class="bdsh"><div><b class="r">${esc(m.reg)}</b> <span class="mut">${esc(SCAN.typeLabel(m))} ${esc(m.capacity || '')} · ${esc(m.supplier || '')}</span></div>
      ${down ? `<span class="chip bd-open">${T('现在故障中', 'Down now')} · ${T('自', 'since')} ${esc(fmtDate(down.date))} ${esc(down.start || '')}</span>` : `<span class="chip bd-confirmed">${T('现在正常', 'Running')}</span>`}<span class="sp"></span><span class="mut">${hist === null ? T('正在读取一年内记录…', 'Loading 12 months…') : T('一年内', 'Past 12 months')}</span></div>
    <div class="bdk"><div><b>${ok.length}</b><span>${T('次故障', 'breakdowns')}</span></div><div><b>${fh(hrs)} h</b><span>${T('已扣工时', 'hours deducted')}</span></div><div><b class="${todo ? 'amb' : ''}">${todo}</b><span>${T('待确认', 'to confirm')}</span></div><div><b>${bs.length - ok.length}</b><span>${T('驳回', 'rejected')}</span></div></div>
    <div class="bdrow"><span class="lbl">${T('坏的部位', 'Parts')}</span>${Object.entries(parts).sort((a, b) => b[1] - a[1]).map(([k, n]) => `<span class="chip">${esc(k)} × ${n}</span>`).join('') || '—'}</div>
    <div class="bdrow"><span class="lbl">${T('按月', 'By month')}</span>${mk.map(k => `<span class="chip">${+k.slice(5)}${T('月', '/' + k.slice(2, 4))} · ${months[k].n} ${T('次', 'x')}${months[k].h ? ' · ' + fh(months[k].h) + 'h' : ''}</span>`).join('') || '—'}</div></div>`;
}
function bdPane(b) {
  if (!b) return '';
  const m = mach(b.machine_id) || { id: b.machine_id, reg: b.machine_id };
  const key = b.date + '_' + b.machine_id;
  if (!(key in S.bdTs)) { S.bdTs[key] = undefined; DB.list('timesheets', { date: b.date, machine_id: b.machine_id }).then(r => { S.bdTs[key] = r[0] || null; render(); }).catch(() => { S.bdTs[key] = null; }); }
  const ts = S.bdTs[key], done = ['confirmed', 'rejected'].includes(b.status);
  const base = ts || { date: b.date, am: [...L.defaultBlocks.am], pm: [...L.defaultBlocks.pm], nt: ['', ''] };
  const ov = b.end ? bdOverlap(b, base) : 0;
  const hv = S.bdH[b.id] ?? (b.status === 'confirmed' ? +b.hours : ov);
  const ym = b.date.slice(0, 7), inMonth = S.bds.filter(x => x.machine_id === b.machine_id && x.date.startsWith(ym) && x.status !== 'rejected');
  const okH = inMonth.filter(x => x.status === 'confirmed').reduce((s, x) => s + (+x.hours || 0), 0);
  const C = { open: 'bd-open', pending: 'bd-pending', confirmed: 'bd-confirmed', rejected: 'bd-rejected' };
  return `<div class="pane-h"><span>${T('故障核实', 'Breakdown check')}</span><span>${t('reportedBy')}：${esc((b.reported_name || pname(b.reported_by)))}</span></div>
    <div class="dtop"><div><div class="big">${esc(m.reg)}</div><div class="sub">${esc(m.type || '')} · ${esc(fmtDate(b.date))}</div></div><span class="chip ${C[b.status]}">${t('bd_' + b.status)}</span></div>
    ${b.photo && (/^https:\/\//.test(b.photo) || /^data:image\//.test(b.photo)) ? `<img src="${esc(b.photo)}" alt="${T('故障照片', 'Breakdown photo')}" style="width:100%;border-radius:10px;cursor:zoom-in" data-a="bdPh" data-v="${esc(b.id)}">` : `<div class="pcard hint" style="margin:0;text-align:center;padding:24px">${T('没有上传照片', 'No photo uploaded')}</div>`}
    <div class="pcard" style="display:grid;grid-template-columns:1fr auto 1fr;gap:10px;align-items:center">
      <button style="text-align:left" data-a="bdT" data-v="${esc(b.id)}" data-f="start" ${done ? 'disabled' : ''}><span class="lbl" style="margin:0">${T('开始', 'Start')}</span><b class="mono" style="font-size:22px">${esc(b.start || '--:--')}</b></button><span class="mut">→</span>
      <button style="text-align:left" data-a="bdT" data-v="${esc(b.id)}" data-f="end" ${done ? 'disabled' : ''}><span class="lbl" style="margin:0">${T('结束', 'End')}</span><b class="mono" style="font-size:22px">${esc(b.end || T('修理中', 'ongoing'))}</b></button></div>
    <div><div class="lbl">${T('当天上班时间与故障重叠', 'Overlap with working hours')}${ts === undefined ? ' …' : ts === null ? ` · ${T('没有工时单，按默认上班时间', 'no timesheet, default hours')}` : ''}</div>${trackBar(base, { ...m, by_trip: false }, [b])}</div>
    <div class="pcard"><div class="lbl">${T('扣除工时（默认 = 与上班时间重叠的部分，可修改）', 'Hours to deduct (default = overlap, editable)')}</div>
      <div style="display:flex;align-items:center;gap:10px"><button class="btn" data-a="bdStep" data-v="-0.5" aria-label="−0.5" ${done ? 'disabled' : ''}>−</button><div class="mono" style="font-size:30px;font-weight:600;flex:1;text-align:center">${fh(hv)} h</div><button class="btn go" data-a="bdStep" data-v="0.5" aria-label="+0.5" ${done ? 'disabled' : ''}>+</button></div></div>
    <div class="kv"><span>${T('说明', 'Note')}</span><span>${esc(b.note || '—')}</span><span>${T('供应商', 'Supplier')}</span><span>${esc(m.supplier || '—')}</span><span>${T('本月故障', 'This month')}</span><span>${inMonth.length} ${T('次，已确认', 'times, confirmed')} ${fh(okH)}h${S.bdMid === b.machine_id ? '' : ` · <button class="linkb" data-a="bdMach" data-v="${esc(b.machine_id)}">${T('看这台的全部故障', 'All for this machine')} →</button>`}</span>${b.confirmed_by ? `<span>${T('处理人', 'Handled by')}</span><span>${esc(pname(b.confirmed_by))}</span>` : ''}</div>
    ${done ? (isAdmin() || S.me.role === 'mechanic' ? `<div class="acts"><button class="btn" data-a="bdReopen" data-v="${esc(b.id)}">${T('重新处理', 'Reopen')}</button></div>` : '')
      : ['mechanic', 'admin'].includes(S.me.role) ? `<div class="acts"><button class="btn" data-a="bdRej" data-v="${esc(b.id)}">${t('rejectBd')}</button><button class="btn red" data-a="bdOk" data-v="${esc(b.id)}" ${b.end ? '' : 'disabled'}>${b.end ? `${T('确认扣除', 'Deduct')} ${fh(hv)} h` : T('等修好后确认', 'Confirm after repair')}</button></div>` : ''}`;
}

/* ================= 月度导出 ================= */
function vExport() { return EXPORT.view(S, page); }

/* ================= 机械管理 ================= */
const MF = () => [['reg', T('车牌 / 编号', 'Reg no.'), 'text'], ['type', T('机械类型', 'Machine'), 'text'], ['capacity', T('规格', 'Capacity'), 'text'], ['supplier', T('供应商', 'Supplier'), 'text', 1], ['lpo', 'LPO', 'text'],
  ['hire', T('租赁方式', 'Hire'), 'hire'], ['rate', T('租金 AED', 'Rent AED'), 'num'], ['rateh', T('小时单价（自动）', 'Rate / h (auto)'), 'ro'], ['on_date', T('进场日期', 'On-hire date'), 'date'], ['lpo_n', T('租赁时长', 'Hire period'), 'dur'], ['lpo_to', T('租赁到期日（自动）', 'Hire ends (auto)'), 'endro'], ['by_trip', T('计数方式', 'Counting'), 'trip'],
  ['mob_fee', T('进场费 AED', 'Mobilisation AED'), 'num'], ['demob_fee', T('退场费 AED', 'Demobilisation AED'), 'num'],
  ['operator_name', T('操作手姓名', 'Operator name'), 'text'], ['operator_phone', T('操作手电话', 'Operator phone'), 'text'], ['foreman', T('默认工长', 'Foreman'), 'fm']];
const LPOC = { over: 'st-returned', soon: 'st-submitted', ok: 'st-approved', none: 'st-none' };
function lpoChip(m, long) {
  const x = U.lpoState(m); if (x.k === 'none') return m.lpo_to || mStatus(m) === 'off' ? '' : `<span class="chip st-none">${T('没填到期日', 'No end date')}</span>`;
  const txt = x.k === 'over' ? T(`已超期 ${-x.days} 天`, `${-x.days} d overdue`) : x.days === 0 ? T('今天到期', 'Ends today') : x.k === 'soon' ? T(`${x.days} 天后到期`, `Ends in ${x.days} d`) : long ? T(`还有 ${x.days} 天`, `${x.days} d left`) : '';
  return txt ? `<span class="chip ${LPOC[x.k]}">${txt}</span>` : '';
}
/* 续签时改了开始日或租赁方式，到期日自动跟着算 */
const hireUnit = h => h === 'Weekly' ? T('周', 'weeks') : h === 'Daily' ? T('天', 'days') : T('个月', 'months');
/* 机械表单：没续签过的，LPO 从进场日开始；到期日 = 开始 + 时长 */
function lpoCalc(d) { if (!(d.lpo_hist || []).length) d.lpo_from = d.on_date || d.lpo_from || ''; d.lpo_to = U.lpoEnd(d.lpo_from, d.hire, d.lpo_n); }
function lpoAuto(o, k) {
  const set = (id, v) => { const e = document.getElementById(id); if (e) e.textContent = v; };
  if (o === 'lpoNew' && ['hire', 'from', 'n'].includes(k)) { S.lpoNew.to = U.lpoEnd(S.lpoNew.from, S.lpoNew.hire, S.lpoNew.n); set('end-lpoNew', S.lpoNew.to || '—'); set('unit-lpoNew', hireUnit(S.lpoNew.hire)); }
  if ((o === 'mDraft' || o === 'mNewDraft') && ['hire', 'on_date', 'lpo_n'].includes(k)) { lpoCalc(S[o]); set('end-' + o, S[o].lpo_to || '—'); set('unit-' + o, hireUnit(S[o].hire)); }
}
const lpoAlerts = () => S.machines.filter(m => ['over', 'soon'].includes(U.lpoState(m).k)).sort((a, b) => U.lpoState(a).days - U.lpoState(b).days);
function mStatus(m) { if (m.active === false || (m.off_date && m.off_date < today())) return 'off'; if (m.on_date && m.on_date > today()) return 'soon'; return 'on'; }
function vMachines() {
  const canEdit = ['admin', 'mechanic'].includes(S.me.role);
  const q = S.mQ.toLowerCase();
  const all = S.machines, f = S.mFilter;
  const alerts = lpoAlerts();
  const ms = (f === 'lpo' ? alerts : all).filter(m => (f === 'all' || f === 'lpo' || (f === 'on' ? mStatus(m) !== 'off' : mStatus(m) === 'off')) && (!q || `${mText(m)} ${m.lpo}`.toLowerCase().includes(q)));
  if (!ms.find(m => m.id === S.mSel)) { S.mSel = ms[0] ? ms[0].id : ''; S.mDraft = null; }
  const C = { on: [T('在场', 'On site'), 'st-approved'], soon: [T('待进场', 'Coming'), 'st-open'], off: [T('已退场', 'Off hire'), 'st-none'] };
  let h = `<div class="toolbar">${seg('mFilter', f, [['on', `${T('在场', 'On site')} ${all.filter(m => mStatus(m) !== 'off').length}`], ['lpo', `${T('LPO 提醒', 'LPO alerts')}${alerts.length ? ' ' + alerts.length : ''}`], ['off', T('已退场', 'Off hire')], ['all', T('全部', 'All')]])}${searchBox('mq', S.mQ, T('搜索车牌、供应商、LPO', 'Search reg, supplier, LPO'))}<span class="sp"></span>
    ${canEdit ? `<label class="btn" for="mxl">${T('从 Excel 导入', 'Import Excel')}</label><input type="file" id="mxl" accept=".xlsx" hidden><button class="btn" data-a="qr">${T('打印全部二维码', 'Print all QR')}</button><button class="btn" data-a="lpoXlsx">${T('导出 LPO 清单', 'Export LPO list')}</button><button class="btn go" data-a="mNew">+ ${T('新增机械', 'Add machine')}</button>` : ''}</div>`;
  if (wide()) h += `<div class="tblw"><table class="tbl"><thead><tr><th>${t('statusCol')}</th><th>${t('machine')}</th><th>${T('供应商 · LPO', 'Supplier · LPO')}</th><th>${T('租赁', 'Hire')}</th><th class="n">${T('租金', 'Rent')}</th><th class="n">AED/h</th><th>${T('LPO 到期', 'LPO until')}</th><th>${T('进场', 'On')}</th><th>${T('退场', 'Off')}</th><th>${T('默认操作手', 'Operator')}</th></tr></thead><tbody>
    ${ms.map(m => { const c = C[mStatus(m)]; return `<tr class="rowb ${S.mSel === m.id ? 'sel' : ''} ${mStatus(m) === 'off' ? 'dim' : ''}" data-a="mSel" data-v="${esc(m.id)}"><td><span class="chip ${c[1]}">${c[0]}</span></td><td><b class="r">${esc(m.reg)}</b><small>${esc(m.type)} ${esc(m.capacity || '')}</small></td>
      <td style="max-width:260px"><span style="font-size:12px">${esc(m.supplier || '')}</span><small class="mono">${esc(m.lpo || '')}</small></td><td class="nw">${hireName(m.hire)}</td><td class="n">${money(+m.rate || 0)}</td><td class="n">${rateH(m).toFixed(2)}</td><td class="nw"><span class="mono" style="font-size:12px">${esc((m.lpo_to || '—').slice(2))}</span> ${lpoChip(m)}</td><td class="mono nw" style="font-size:12px">${esc((m.on_date || '').slice(2))}</td><td class="mono nw" style="font-size:12px">${esc((m.off_date || '—').slice(2))}</td><td>${esc(opName(m))}</td></tr>`; }).join('')}</tbody></table></div>`;
  else h += ms.map(m => { const c = C[mStatus(m)]; return `<button class="lrow ${S.mSel === m.id ? 'sel' : ''}" style="--bar:var(--${mStatus(m) === 'on' ? 'ok' : 'line2'})" data-a="mSel" data-v="${esc(m.id)}"><i></i><span><b class="r">${esc(m.reg)}</b> <span class="mut">${esc(m.type)}</span><small>${esc(m.supplier || '')}${m.lpo_to ? ' · LPO ' + esc(m.lpo_to.slice(5)) : ''}</small></span><span class="rt" style="display:flex;flex-direction:column;align-items:flex-end;gap:4px"><span class="chip ${c[1]}">${c[0]}</span>${lpoChip(m)}</span></button>`; }).join('');
  h += `<p class="hint">${T('进场 / 退场日期决定月度表从哪天算到哪天；退场后机械从操作手登录和看板里消失，历史记录保留', 'On/off hire dates bound the monthly card; off-hire machines leave the board but keep their history')}</p>`;
  return page(h, S.mSel ? machinePane(canEdit) : '') + (S.lpoNew && canEdit && mach(S.mSel) ? `<div class="ov"><div class="sheet pane mform">${lpoRenewView(mach(S.mSel))}</div></div>` : '') + (S.mNew && canEdit ? `<div class="ov"><div class="sheet pane mform">${S.mNewDone && mach(S.mNewDone) ? mNewDoneView(mach(S.mNewDone)) : machinePane(canEdit, true)}</div></div>` : '');
}
/* LPO 清单：所有机械（在场、待进场、已退场），每台的当前 LPO 和以前的 LPO */
async function lpoExport() {
  const ST = { on: T('在场', 'On site'), soon: T('待进场', 'Coming'), off: T('已退场', 'Off hire') };
  const LS = m => { const x = U.lpoState(m); return x.k === 'over' ? T('已过期', 'Expired') : x.k === 'soon' ? T('快到期', 'Ends soon') : x.k === 'ok' ? T('正常', 'OK') : ''; };
  const ms = S.machines.slice().sort((a, b) => ['on', 'soon', 'off'].indexOf(mStatus(a)) - ['on', 'soon', 'off'].indexOf(mStatus(b)) || String(a.reg).localeCompare(String(b.reg)));
  const H1 = [T('车牌', 'Reg No.'), T('机械', 'Machine'), T('规格', 'Capacity'), T('供应商', 'Supplier'), T('状态', 'Status'), T('进场日期', 'On hire'), T('退场日期', 'Off hire'), T('当前 LPO', 'Current LPO'), T('租赁方式', 'Hire'), T('租金 AED', 'Rent AED'), T('小时单价', 'Rate / h'), T('LPO 开始', 'LPO from'), T('LPO 到期', 'LPO until'), T('LPO 提醒', 'LPO alert'), T('LPO 份数', 'LPOs'), T('进场费', 'Mob fee'), T('退场费', 'Demob fee')];
  const R1 = ms.map(m => [m.reg, m.type || '', m.capacity || '', m.supplier || '', ST[mStatus(m)], m.on_date || '', m.off_date || '', m.lpo || '', hireName(m.hire), +m.rate || 0, +rateH(m).toFixed(2), m.lpo_from || '', m.lpo_to || '', LS(m), (m.lpo_hist || []).length + 1, +m.mob_fee || 0, +m.demob_fee || 0]);
  const H2 = [T('车牌', 'Reg No.'), T('机械', 'Machine'), T('供应商', 'Supplier'), T('状态', 'Status'), 'LPO', T('租赁方式', 'Hire'), T('租金 AED', 'Rent AED'), T('小时单价', 'Rate / h'), T('开始', 'From'), T('结束', 'Until'), T('当前 / 以前', 'Current / earlier')];
  const R2 = ms.flatMap(m => [...(m.lpo_hist || []).map(h => [m.reg, m.type || '', m.supplier || '', ST[mStatus(m)], h.lpo || '', hireName(h.hire), +h.rate || 0, +rateH(h).toFixed(2), h.from || '', h.to || '', T('以前', 'Earlier')]),
    [m.reg, m.type || '', m.supplier || '', ST[mStatus(m)], m.lpo || '', hireName(m.hire), +m.rate || 0, +rateH(m).toFixed(2), m.lpo_from || '', m.lpo_to || '', T('当前', 'Current')]]);
  const name = `J2002-Machinery-LPO-${today()}`;
  if (!window.ExcelJS) {
    const csv = [H1, ...R1].map(r => r.map(v => { const x = String(v ?? ''); return /[",\n]/.test(x) ? '"' + x.replace(/"/g, '""') + '"' : x; }).join(',')).join('\r\n');
    return U.download(name + '.csv', new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' }));
  }
  const wb = new ExcelJS.Workbook(); wb.creator = 'J2002 Machinery';
  const sheet = (title, H, R, W) => { const ws = wb.addWorksheet(title); ws.addRow(H); R.forEach(r => ws.addRow(r)); ws.getRow(1).font = { bold: true }; ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFC20E' } }; ws.views = [{ state: 'frozen', ySplit: 1 }]; ws.columns.forEach((c, i) => { c.width = W[i] || 12; }); ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: H.length } }; return ws; };
  sheet(T('机械 LPO 清单', 'Machines'), H1, R1, [11, 20, 12, 34, 9, 11, 11, 24, 9, 11, 9, 11, 11, 9, 8, 9, 9]);
  sheet(T('全部 LPO 记录', 'All LPOs'), H2, R2, [11, 20, 34, 9, 24, 9, 11, 9, 11, 11, 10]);
  const buf = await wb.xlsx.writeBuffer();
  U.download(name + '.xlsx', new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  toast(T(`已导出 ${ms.length} 台机械的 LPO`, `Exported LPOs for ${ms.length} machines`));
}
function lpoBlock(m, canEdit) {
  const x = U.lpoState(m), hist = (m.lpo_hist || []).slice().reverse();
  const tone = x.k === 'over' ? 'red' : x.k === 'soon' ? 'amb' : '';
  return `<div class="lpob ${tone}"><div class="r1"><span><b class="mono">${esc(m.lpo || '—')}</b> · ${hireName(m.hire)} ${money(+m.rate || 0)} AED</span>${lpoChip(m, true)}</div>
    <div class="r2">${esc(m.lpo_from || '—')} → ${esc(m.lpo_to || '—')}</div>
    ${x.k === 'over' || x.k === 'soon' ? `<div class="r3">${x.k === 'over' ? T('LPO 已经过期，请尽快安排签延期 LPO', 'This LPO has expired — arrange an extension LPO now') : T('LPO 快到期了，请安排签延期 LPO', 'This LPO ends soon — arrange an extension LPO')}</div>` : ''}
    ${canEdit && mStatus(m) !== 'off' ? `<button class="btn ${x.k === 'over' || x.k === 'soon' ? 'go' : ''}" data-a="lpoRenew">${T('续签 LPO', 'Extend LPO')}</button>` : ''}
    ${hist.length ? `<details><summary>${T(`以前的 LPO（${hist.length}）`, `Earlier LPOs (${hist.length})`)}</summary>${hist.map(h => `<div class="lh"><div class="mono no">${esc(h.lpo || '—')}</div><div class="dt"><span class="mono">${esc(h.from)} → ${esc(h.to)}</span><span>${hireName(h.hire)} ${money(+h.rate || 0)} AED</span></div></div>`).join('')}</details>` : ''}</div>`;
}
function lpoRenewView(m) {
  const d = S.lpoNew;
  return `<div class="pane-h"><h3 style="margin:0;font-size:18px;color:var(--ink)">${T('续签 LPO', 'Extend LPO')} · <span class="mono">${esc(m.reg)}</span></h3><button class="linkb" data-a="lpoCancel" aria-label="${t('cancel')}">✕</button></div>
    <p class="hint" style="margin:0">${T(`现在的 LPO：${esc(m.lpo || '—')}，${esc(m.lpo_from || '—')} → ${esc(m.lpo_to || '—')}，${hireName(m.hire)} ${money(+m.rate || 0)} AED。同一台机械，新 LPO 号和金额可以不同；旧 LPO 会保留，旧日期仍按旧单价结算。`, `Current LPO: ${esc(m.lpo || '—')}, ${esc(m.lpo_from || '—')} → ${esc(m.lpo_to || '—')}, ${hireName(m.hire)} ${money(+m.rate || 0)} AED. Same machine; the new LPO no. and amount may differ. The old LPO is kept and its dates are still billed at the old rate.`)}</p>
    <div class="fgrid">
      <label class="fld2"><span>${T('新 LPO 号', 'New LPO no.')}</span><input data-b="lpoNew.lpo" value="${esc(d.lpo)}"></label>
      <label class="fld2"><span>${T('租赁方式', 'Hire')}</span><select data-b="lpoNew.hire" data-r="lpo">${['Monthly', 'Weekly', 'Daily'].map(v => `<option value="${v}" ${d.hire === v ? 'selected' : ''}>${hireName(v)}</option>`).join('')}</select></label>
      <label class="fld2"><span>${T('租金 AED', 'Rent AED')}</span><input type="number" inputmode="decimal" data-b="lpoNew.rate" value="${esc(d.rate)}"></label>
      <label class="fld2"><span>${T('小时单价', 'Rate / h')}</span><span class="v mono" id="rateh-lpoNew">${rateH(d).toFixed(2)} /h</span></label>
      <label class="fld2"><span>${T('开始', 'From')}</span><input type="date" data-b="lpoNew.from" data-r="lpo" value="${esc(d.from)}"></label>
      <label class="fld2"><span>${T('租赁时长', 'Hire period')}</span><span class="durw"><input type="number" inputmode="numeric" min="1" step="1" data-b="lpoNew.n" value="${esc(d.n)}"><b id="unit-lpoNew">${hireUnit(d.hire)}</b></span></label>
      <label class="fld2"><span>${T('到期日（自动）', 'Ends (auto)')}</span><span class="v mono" id="end-lpoNew">${esc(d.to || '—')}</span></label>
    </div>
    <div class="acts"><button class="btn" data-a="lpoCancel">${t('cancel')}</button><button class="btn go" data-a="lpoSave">${T('保存新 LPO', 'Save new LPO')}</button></div>`;
}
function mNewDoneView(m) {
  return `<div class="pane-h"><h3 style="margin:0;font-size:18px;color:var(--ink)">${T('新增机械', 'New machine')}</h3><button class="linkb" data-a="mCancel" data-v="new" aria-label="${t('cancel')}">✕</button></div>
    <div class="mdone"><i>✓</i><b>${T('已新增', 'Added')}</b><div class="big">${esc(m.reg)}</div><div class="sub">${esc(m.type)} ${esc(m.capacity || '')}</div></div>
    <button class="btn go" style="min-height:52px;font-size:16px" data-a="mQr" data-v="${esc(m.id)}">${T('打印二维码贴纸', 'Print QR sticker')}</button>
    <div class="acts"><button class="btn" data-a="mNew">${T('继续新增', 'Add another')}</button><button class="btn" data-a="mCancel" data-v="new">${T('完成', 'Done')}</button></div>`;
}
function machinePane(canEdit, isNew) {
  const m0 = isNew ? null : mach(S.mSel), dk = isNew ? 'mNewDraft' : 'mDraft';
  if (isNew ? !S.mNewDraft : (!S.mDraft || S.mDraft._for !== S.mSel)) S[dk] = isNew ? { _for: '__new', reg: '', type: '', capacity: '', supplier: '', lpo: '', hire: 'Monthly', rate: 0, operator_name: '', operator_phone: '', pin: String(Math.floor(Math.random() * 10000)).padStart(4, '0'), foreman: '', by_trip: false, active: true, on_date: today(), lpo_n: 1, lpo_from: today(), lpo_to: U.lpoEnd(today(), 'Monthly', 1), mob_fee: 0, demob_fee: 0 } : { ...JSON.parse(JSON.stringify(m0)), lpo_n: U.lpoN(m0), pin: S.pins[m0.id] || '', _for: S.mSel };
  const d = S[dk], dis = canEdit ? '' : 'disabled';
  const fms = foremen();
  const fld = ([k, l, ty, full]) => {
    let inp;
    if (ty === 'text') inp = `<input data-b="${dk}.${k}" value="${esc(d[k] || '')}" ${dis} ${k === 'reg' && !isNew ? 'readonly' : ''}>`;
    else if (ty === 'pin') inp = `<span style="display:flex;gap:6px"><input class="mono" inputmode="numeric" maxlength="4" data-b="${dk}.pin" value="${esc(d.pin || '')}" ${dis} placeholder="—" style="letter-spacing:3px">${canEdit ? `<button class="btn" style="flex:none;white-space:nowrap;padding:6px 10px" data-a="mPinRnd" data-v="${dk}" style="min-height:36px;padding:0 10px">${T('随机', 'Random')}</button>` : ''}</span>`;
    else if (ty === 'num') inp = `<input type="number" inputmode="decimal" data-b="${dk}.${k}" value="${esc(d[k] || 0)}" ${dis}>`;
    else if (ty === 'date') inp = `<input type="date" data-b="${dk}.${k}" value="${esc(d[k] || '')}" ${dis}>`;
    else if (ty === 'dur') inp = `<span class="durw"><input type="number" inputmode="numeric" min="1" step="1" data-b="${dk}.lpo_n" value="${esc(d.lpo_n || 1)}" ${dis}><b id="unit-${dk}">${hireUnit(d.hire)}</b></span>`;
    else if (ty === 'endro') inp = `<span class="v mono" id="end-${dk}">${esc(d.lpo_to || '—')}</span>`;
    else if (ty === 'ro') inp = `<span class="v mono" id="rateh-${dk}">${rateH(d).toFixed(2)} /h</span>`;
    else if (ty === 'hire') inp = `<select data-b="${dk}.hire" ${dis}>${['Monthly', 'Weekly', 'Daily'].map(v => `<option value="${v}" ${d.hire === v ? 'selected' : ''}>${hireName(v)}</option>`).join('')}</select>`;
    else if (ty === 'trip') inp = `<select data-b="${dk}.by_trip" ${dis}><option value="0" ${d.by_trip ? '' : 'selected'}>${T('按小时', 'By hours')}</option><option value="1" ${d.by_trip ? 'selected' : ''}>${T('按趟数（水车）', 'By trips (tanker)')}</option></select>`;
    else inp = `<select data-b="${dk}.${k}" ${dis}><option value="">—</option>${fms.map(p => `<option value="${esc(p.id)}" ${d[k] === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select>`;
    return `<label class="fld2 ${full ? 'full' : ''}"><span>${l}</span>${inp}</label>`;
  };
  return `<div class="pane-h">${isNew ? `<h3 style="margin:0;font-size:18px;color:var(--ink)">${T('新增机械', 'New machine')}</h3><button class="linkb" data-a="mCancel" data-v="new" aria-label="${t('cancel')}">✕</button></div><div style="display:none">` : ''}<span>${isNew ? T('新增机械', 'New machine') : T('机械资料 · 编辑', 'Machine · edit')}</span><span>${isNew ? '' : esc({ on: T('在场', 'On site'), soon: T('待进场', 'Coming'), off: T('已退场', 'Off hire') }[mStatus(m0)])}</span></div>
    ${isNew ? '' : `<div><div class="big">${esc(m0.reg)}</div><div class="sub">${esc(m0.type)} ${esc(m0.capacity || '')}${m0.off_date ? ` · ${T('退场', 'off hire')} ${esc(m0.off_date)}` : ''}</div></div>`}
    ${!isNew ? lpoBlock(m0, canEdit) : ''}
    <div class="fgrid">${MF().map(fld).join('')}</div>
    ${!isNew && canEdit ? `<div class="brow" style="margin:0"><button class="btn" data-a="mSwap">${T('换车（同 LPO）', 'Swap (same LPO)')}</button><button class="btn" data-a="mQr">${T('打印二维码贴纸', 'Print QR sticker')}</button>${mStatus(m0) === 'off' ? `<button class="btn" data-a="mBack">${T('恢复在场', 'Back on site')}</button>` : `<button class="btn redo" data-a="mOff">${T('办理退场', 'Off hire')}</button>`}</div>` : ''}
    ${!isNew && (m0.log || []).length ? `<div><div class="lbl">${T('修改记录', 'History')}</div><div class="pcard loglist">${m0.log.slice().reverse().slice(0, 10).map(l => `<div><span>${esc(fmtAt(l.at))}</span><span>${esc(l.x)} · ${esc(pname(l.by))}</span></div>`).join('')}</div></div>` : ''}
    ${canEdit ? `<div class="acts"><button class="btn" data-a="mCancel" data-v="${isNew ? 'new' : ''}">${t('cancel')}</button><button class="btn go" data-a="mSave" data-v="${isNew ? 'new' : ''}">${isNew ? T('新增', 'Add') : T('保存修改', 'Save')}</button></div>` : ''}`;
}
async function saveMachine(isNew) {
  const d = isNew ? S.mNewDraft : S.mDraft;
  d.reg = String(d.reg || '').trim(); d.type = String(d.type || '').trim();
  if (!d.reg || !d.type) return toast(T('车牌和机械类型必填', 'Reg no. and machine are required'), true);
  if (isNew && mach(d.reg)) return toast(T('这个车牌已经存在', 'This reg no. already exists'), true);
  d.rate = +d.rate || 0; d.by_trip = d.by_trip === true || d.by_trip === '1'; d.mob_fee = +d.mob_fee || 0; d.demob_fee = +d.demob_fee || 0;
  d.lpo_n = Math.max(1, Math.round(+d.lpo_n || 1)); lpoCalc(d);
  const pin = String(d.pin || '').trim();
  if (pin && !/^\d{4}$/.test(pin)) return toast(T('PIN 要 4 位数字', 'PIN must be 4 digits'), true);
  const pinChanged = pin !== (S.pins[d._for] || '');
  const old = isNew ? {} : mach(d._for);
  const m = { ...old, ...d }; delete m._for; delete m.pin;
  if (isNew) { m.id = m.reg; addLog(m, T('新增机械', 'Added')); }
  else {
    const lbl = Object.fromEntries(MF().map(x => [x[0], x[1]]));
    const show = (k, v) => k === 'foreman' ? pname(v) : k === 'by_trip' ? (v ? T('按趟数', 'trips') : T('按小时', 'hours')) : k === 'hire' ? hireName(v) : (k === 'rate' || k === 'mob_fee' || k === 'demob_fee') ? money(+v || 0) : (v || '—');
    const ch = ['type', 'capacity', 'supplier', 'lpo', 'hire', 'rate', 'lpo_n', 'lpo_to', 'mob_fee', 'demob_fee', 'on_date', 'by_trip', 'operator_name', 'operator_phone', 'foreman'].filter(k => String(k === 'lpo_n' && old.lpo_n == null ? U.lpoN(old) : old[k] ?? '') !== String(m[k] ?? ''));
    if (!ch.length && !pinChanged) return toast(T('没有改动', 'No changes'));
    addLog(m, [...ch.map(k => `${lbl[k]} ${show(k, old[k])} → ${show(k, m[k])}`), ...(pinChanged ? [T('修改了扫码 PIN', 'Scan PIN changed')] : [])].join('；'));
  }
  upsertLocal(S.machines, m); S.mSel = m.id; S.mDraft = null; if (isNew) { S.mNewDone = m.id; S.mNewDraft = null; }
  if (pinChanged) { try { await DB.setPin(m.id, pin); if (pin) S.pins[m.id] = pin; else delete S.pins[m.id]; } catch (e) { console.error(e); toast(T('PIN 没保存成功', 'PIN not saved'), true); } }
  render();
  await save('machines', m, t('saved'));
}
/* Excel 导入：按表头认列（REG# / MACHINES / Capacity / SUPPLIER / Hire Type / Monthly Rate / LPO REF# / MOBILIZE DATE …） */
async function importMachines(file) {
  if (!window.ExcelJS) return toast(T('表格库没有加载成功，请检查网络后刷新', 'Excel library not loaded'), true);
  const wb = new ExcelJS.Workbook();
  try { await wb.xlsx.load(await file.arrayBuffer()); } catch (e) { return toast(T('读不了这个文件', 'Cannot read this file'), true); }
  const ws = wb.worksheets[0];
  const norm = v => String(v == null ? '' : (v.richText ? v.richText.map(x => x.text).join('') : v)).replace(/\s+/g, '').toUpperCase();
  const KEYS = { reg: ['REG#', 'REGNO', 'REG', 'PLATE', 'PLATENO'], type: ['MACHINES', 'MACHINE', 'MACHINERY', 'TYPE', 'DESCRIPTION'], capacity: ['CAPACITY', 'SIZE'], supplier: ['SUPPLIER', 'VENDOR'],
    hire: ['HIRETYPE', 'HIRE'], rate: ['MONTHLYRATE', 'RATE', 'RENT', 'MONTHLYRENT'], lpo: ['LPOREF#', 'LPO', 'LPONO'], on_date: ['MOBILIZEDATE', 'ONHIRE'], off_date: ['DEMOBILIZEDATE', 'OFFHIRE'],
    lpo_from: ['LPOFROM', 'LPOSTART', 'LPOSTARTDATE'], lpo_to: ['LPOTO', 'LPOEND', 'LPOEXPIRY', 'LPOEXPIRYDATE', 'LPOENDDATE', 'EXPIRYDATE'], mob_fee: ['MOBFEE', 'MOBILIZATIONFEE', 'MOBILISATIONFEE', 'MOBILIZATION', 'MOBILISATION'], demob_fee: ['DEMOBFEE', 'DEMOBILIZATIONFEE', 'DEMOBILISATIONFEE', 'DEMOBILIZATION', 'DEMOBILISATION'],
    status: ['ACTIVITY', 'STATUS'], operator: ['OPERATORNAME', 'OPERATOR'], phone: ['MOBILENO', 'OPERATORMOBILE'], foreman: ['ENGINEER/FORMAN', 'ENGINEER/FOREMAN', 'FOREMAN'] };
  let hr = 0, col = {};
  ws.eachRow((row, n) => { if (hr || n > 15) return; const vals = row.values.map(norm); if (vals.some(v => KEYS.reg.includes(v))) { hr = n; vals.forEach((v, i) => { for (const [k, list] of Object.entries(KEYS)) if (!col[k] && list.includes(v)) col[k] = i; }); } });
  if (!hr) return toast(T('没找到表头（需要有 REG# 列）', 'No header row with REG# found'), true);
  const iso = v => { if (v instanceof Date) return v.toISOString().slice(0, 10); if (v && v.result instanceof Date) return v.result.toISOString().slice(0, 10); return ''; };
  const cell = (row, k) => { const v = col[k] ? row.getCell(col[k]).value : ''; return v && typeof v === 'object' && !(v instanceof Date) ? (v.result ?? v.text ?? (v.richText ? v.richText.map(x => x.text).join('') : '')) : v; };
  const byName = (name, roles) => { const n = String(name || '').replace(/\s+|mr\.?/gi, '').toLowerCase(); if (!n) return ''; const p = S.people.find(x => roles.includes(x.role) && String(x.name).replace(/\s+|mr\.?/gi, '').toLowerCase() === n); return p ? p.id : ''; };
  const found = [];
  ws.eachRow((row, n) => {
    if (n <= hr) return;
    const reg = String(cell(row, 'reg') ?? '').trim(); if (!reg || reg === 'null') return;
    const hire = String(cell(row, 'hire') || '').trim(); const st = String(cell(row, 'status') || '').trim().toLowerCase();
    found.push({ id: reg, reg, type: String(cell(row, 'type') || '').trim(), capacity: String(cell(row, 'capacity') || '').trim(), supplier: String(cell(row, 'supplier') || '').trim(), lpo: String(cell(row, 'lpo') || '').trim(),
      hire: /week/i.test(hire) ? 'Weekly' : /day|daily/i.test(hire) ? 'Daily' : 'Monthly', rate: +cell(row, 'rate') || 0, on_date: iso(row.getCell(col.on_date || 1).value), off_date: col.off_date ? iso(row.getCell(col.off_date).value) : '', lpo_from: col.lpo_from ? iso(row.getCell(col.lpo_from).value) : '', lpo_to: col.lpo_to ? iso(row.getCell(col.lpo_to).value) : '', mob_fee: col.mob_fee ? +cell(row, 'mob_fee') || 0 : '', demob_fee: col.demob_fee ? +cell(row, 'demob_fee') || 0 : '',
      active: !/deactive|inactive|off/.test(st), by_trip: /water tanker/i.test(String(cell(row, 'type') || '')), operator_name: String(cell(row, 'operator') || '').trim(), operator_phone: String(cell(row, 'phone') || '').trim(), _fm: byName(cell(row, 'foreman'), ['foreman', 'se']) });
  });
  const nNew = found.filter(x => !mach(x.id)).length;
  sheet(`<h3>${T('从 Excel 导入机械', 'Import machines')}</h3><p>${T('读到', 'Found')} <b>${found.length}</b> ${T('台：新增', 'machines: new')} <b>${nNew}</b>，${T('更新', 'update')} <b>${found.length - nNew}</b>。</p>
    <p class="hint">${T('已有机械更新供应商、LPO、LPO 起止日期、租赁、租金、进出场费、进退场日期、操作手姓名和电话；工长按姓名自动匹配。新机械自动生成 4 位扫码 PIN。', 'Updates supplier, LPO, hire, rent, dates and operator; foremen are matched by name. New machines get a random 4-digit scan PIN.')}</p>
    <div class="brow"><button class="btn" data-k="x">${t('cancel')}</button><button class="btn go" data-k="ok" ${found.length ? '' : 'disabled'}>${T('导入', 'Import')}</button></div>`, async (k, b, close) => {
    close(); if (k !== 'ok') return;
    for (const x of found) {
      const old = mach(x.id), fm = x._fm; delete x._fm;
      const m = old ? { ...old, ...Object.fromEntries(Object.entries(x).filter(([k2, v]) => v !== '' && k2 !== 'by_trip')) } : { ...x, operator: '', foreman: '' };
      if (fm) m.foreman = fm;
      if (!S.pins[m.id]) { const p = String(Math.floor(Math.random() * 10000)).padStart(4, '0'); try { await DB.setPin(m.id, p); S.pins[m.id] = p; } catch (e) { console.error(e); } }
      addLog(m, old ? T('Excel 导入更新', 'Updated from Excel') : T('Excel 导入新增', 'Added from Excel'));
      upsertLocal(S.machines, m); await DB.put('machines', m).catch(e => console.error(e));
    }
    S.machines.sort((a, b) => String(a.reg).localeCompare(String(b.reg), 'en', { numeric: true }));
    toast(t('saved')); render();
  });
}

/* ================= 人员与账号 ================= */
const ROLES = ['foreman', 'se', 'mechanic', 'admin'];
function vPeople() {
  const q = S.pQ.toLowerCase(), f = S.pFilter;
  const ps = S.people.filter(p => (f === 'all' || p.role === f) && (!q || `${p.name} ${p.username}`.toLowerCase().includes(q))).sort((a, b) => (a.active === false) - (b.active === false) || String(a.name).localeCompare(String(b.name)));
  if (S.pSel !== '__new' && !ps.find(p => p.id === S.pSel)) { S.pSel = ps[0] ? ps[0].id : ''; S.pDraft = null; S.pPin = ''; }
  const duty = p => p.role === 'foreman' ? (p.zones || []).map(zoneName).join(' · ') || S.machines.filter(m => m.foreman === p.id).length + ' ' + T('台默认', 'default') : '';
  let h = `<div class="toolbar">${seg('pFilter', f, [...ROLES.map(r => [r, `${t('role_' + r)} ${S.people.filter(p => p.role === r).length}`]), ['all', T('全部', 'All')]])}${searchBox('pq', S.pQ, T('搜索姓名或用户名', 'Search name or username'))}<span class="sp"></span>
    <button class="btn" data-a="pCards">${T('批量打印登录卡', 'Print login cards')}</button>${isAdmin() ? `<button class="btn go" data-a="pNew">+ ${T('新增人员', 'Add person')}</button>` : ''}</div>`;
  if (wide()) h += `<div class="tblw"><table class="tbl"><thead><tr><th>${T('姓名', 'Name')}</th><th>${T('角色', 'Role')}</th><th>${t('username')}</th><th>${T('电话', 'Phone')}</th><th>${T('负责', 'Responsible for')}</th><th>${T('语言', 'Language')}</th><th>${t('statusCol')}</th></tr></thead><tbody>
    ${ps.map(p => `<tr class="rowb ${S.pSel === p.id ? 'sel' : ''}" data-a="pSel" data-v="${esc(p.id)}"><td><b>${esc(p.name)}</b></td><td class="nw">${t('role_' + p.role)}</td><td class="mono">${esc(p.username)}</td><td class="mono">${esc(p.phone || '')}</td><td>${esc(duty(p))}</td><td>${p.lang === 'zh' ? '中文' : 'English'}</td><td><span class="chip ${p.active === false ? 'st-none' : 'st-approved'}">${p.active === false ? t('inactive') : T('启用', 'Active')}</span></td></tr>`).join('')}</tbody></table></div>`;
  else h += ps.map(p => `<button class="lrow ${S.pSel === p.id ? 'sel' : ''} ${p.active === false ? 'dim' : ''}" data-a="pSel" data-v="${esc(p.id)}"><i></i><span><b>${esc(p.name)}</b><small>${t('role_' + p.role)} · ${esc(p.username)}</small></span><span class="rt mut" style="font-size:12px">${esc(duty(p))}</span></button>`).join('');
  h += `<p class="hint">${T('用户名 + 6 位 PIN 登录，不需要邮箱；离职或换人后停用账号，已填的记录保留原名字', 'Username + 6-digit PIN, no email needed. Deactivate people who leave; their records keep their name.')}</p>`;
  return page(h, S.pSel ? personPane() : '');
}
function personPane() {
  const isNew = S.pSel === '__new', p0 = isNew ? null : person(S.pSel);
  if (!S.pDraft || S.pDraft._for !== S.pSel) S.pDraft = isNew ? { _for: '__new', username: '', name: '', role: 'foreman', lang: 'en', phone: '', active: true, zones: [], _pin: '' } : { ...JSON.parse(JSON.stringify(p0)), _for: S.pSel };
  const d = S.pDraft, ed = isAdmin(), dis = ed ? '' : 'disabled';
  const base = location.origin + location.pathname;
  const duty = d.role === 'foreman' ? (d.zones || []).map(zoneName) : [];
  return `<div class="pane-h"><span>${isNew ? T('新增人员', 'New person') : T('账号详情', 'Account')}</span><span>${t('role_' + d.role)}</span></div>
    ${isNew ? '' : `<div><div style="font-size:22px;font-weight:600">${esc(p0.name)}</div><div class="sub">${t('role_' + p0.role)}</div></div>`}
    <div class="fgrid">
      <label class="fld2"><span>${t('username')}</span><input data-b="pDraft.username" value="${esc(d.username)}" ${isNew ? '' : 'readonly'} ${dis} autocapitalize="off" placeholder="hazrat"></label>
      <label class="fld2"><span>${T('姓名', 'Name')}</span><input data-b="pDraft.name" value="${esc(d.name)}" ${dis}></label>
      <label class="fld2"><span>${T('角色', 'Role')}</span><select data-b="pDraft.role" ${dis}>${ROLES.map(r => `<option value="${r}" ${d.role === r ? 'selected' : ''}>${t('role_' + r)}</option>`).join('')}</select></label>
      <label class="fld2"><span>${T('电话', 'Phone')}</span><input data-b="pDraft.phone" value="${esc(d.phone || '')}" inputmode="tel" ${dis}></label>
      <label class="fld2"><span>${T('界面语言', 'Language')}</span><select data-b="pDraft.lang" ${dis}><option value="en" ${d.lang !== 'zh' ? 'selected' : ''}>English</option><option value="zh" ${d.lang === 'zh' ? 'selected' : ''}>中文</option></select></label>
      <label class="fld2"><span>${t('statusCol')}</span><span class="v">${d.active === false ? t('inactive') : T('启用', 'Active')}</span></label>
    </div>
    ${isNew ? `<label class="fld2"><span>${T('登录 PIN（6 位数字）', 'PIN (6 digits)')}</span><input data-b="pDraft._pin" value="${esc(d._pin)}" inputmode="numeric" maxlength="6" class="mono"></label>`
    : `<div class="pcard" style="display:flex;align-items:center;gap:12px"><div style="flex:1"><div class="lbl" style="margin:0">${T('登录 PIN', 'PIN')}</div><div class="mono" style="font-size:22px;font-weight:600;letter-spacing:4px">${S.pPin ? esc(S.pPin.slice(0, 3) + ' ' + S.pPin.slice(3)) : '••• •••'}</div><div class="hint" style="margin:0;font-size:11px">${S.pPin ? T('新 PIN 只显示这一次，请告诉本人', 'Shown once — tell the person') : T('PIN 不保存明文，忘了就重置', 'PINs are not stored; reset if forgotten')}</div></div>${['admin', 'mechanic'].includes(S.me.role) ? `<button class="btn go" data-a="pReset">${T('重置 PIN', 'Reset PIN')}</button>` : ''}</div>`}
    ${d.role === 'foreman' && !isNew ? `<div><div class="lbl">${d.role === 'operator' ? T('负责机械（换车时在这里改，历史记录保留）', 'Machines (change here when swapped)') : T('负责区域（只用于显示和筛选）', 'Zones (for display and filters)')}</div><div class="chips" style="margin:0">${duty.map(x => `<span class="chip" style="font-size:13px;padding:6px 10px">${esc(x)}</span>`).join('')}${ed ? `<button data-a="pDuty">+ ${T('更改', 'Change')}</button>` : ''}</div></div>` : ''}
    ${!isNew ? `<div><div class="lbl">${T('登录卡预览（打印后发给本人）', 'Login card (print and hand over)')}</div><div style="background:#fff;color:#111;border-radius:8px;padding:12px;display:flex;gap:12px;align-items:center"><div data-qr="${esc(base + '?u=' + encodeURIComponent(d.username))}" style="width:72px;height:72px;flex:none"></div><div style="font-family:Arial,sans-serif"><div style="font-size:11px;color:#555">${T('J2002 机械工时 · 扫码登录', 'J2002 Machinery · scan to log in')}</div><div style="font-size:16px;font-weight:700">${esc(d.name)}</div><div style="font-size:12px">User: <b>${esc(d.username)}</b> · ${T('PIN 单独告知', 'PIN given separately')}</div></div></div></div>` : ''}
    ${ed ? `<div class="acts">${isNew ? `<button class="btn" data-a="pCancel">${t('cancel')}</button>` : `<button class="btn ${d.active === false ? '' : 'redo'}" data-a="pActive">${d.active === false ? T('重新启用', 'Reactivate') : T('停用账号', 'Deactivate')}</button>`}<button class="btn go" data-a="pSave">${isNew ? T('创建账号', 'Create') : t('save')}</button></div>` : ''}`;
}
async function savePerson() {
  const d = S.pDraft, isNew = d._for === '__new';
  d.username = String(d.username || '').toLowerCase().replace(/[^a-z0-9._-]/g, ''); d.name = String(d.name || '').trim();
  if (!d.username || !d.name) return toast(T('用户名和姓名必填', 'Username and name are required'), true);
  if (isNew && !/^\d{6}$/.test(d._pin || '')) return toast(T('PIN 要 6 位数字', 'PIN must be 6 digits'), true);
  const row = { username: d.username, name: d.name, role: d.role, lang: d.lang || 'en', active: d.active !== false, phone: d.phone || '', zones: d.zones || [] };
  try {
    if (isNew) { const r = await DB.createUser(row, d._pin); S.people.push(r); S.pSel = r.id; }
    else { row.id = d.id; await DB.put('profiles', row); upsertLocal(S.people, row); }
    S.pDraft = null; toast(t('saved')); render();
  } catch (e) { console.error(e); toast(e.code === 'exists' ? T('用户名已存在', 'Username already exists') : t('failed'), true); }
}
function printCards(ps) {
  const base = location.origin + location.pathname, box = $('#print');
  box.innerHTML = `<div class="qrs">${ps.map(p => `<div class="qr"><div class="qri" data-u="${esc(base + '?u=' + encodeURIComponent(p.username))}"></div><b>${esc(p.name)}</b><span>User: ${esc(p.username)}</span><small>${T('J2002 机械工时', 'J2002 Machinery')} · ${t('role_' + p.role)}</small></div>`).join('')}</div>`;
  box.querySelectorAll('.qri').forEach(el => { if (window.QRCode) new QRCode(el, { text: el.dataset.u, width: 150, height: 150, correctLevel: QRCode.CorrectLevel.M }); else el.textContent = el.dataset.u; });
  document.body.classList.add('printing'); setTimeout(() => window.print(), 200);
}

/* ================= 基础设置 ================= */
async function saveSettings(msg) {
  const o = { id: 'main' }; for (const k of window.SETTING_KEYS) o[k] = L[k];
  render(); return save('settings', o, msg || t('saved'));
}
function vSettings() {
  const ed = isAdmin(), wk = d => T('周' + '日一二三四五六'[d], ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d]);
  const card = (title, sub, body, act) => `<section class="setc"><h3>${title}<small>${sub}</small>${ed && act ? `<button class="btn" data-a="${act}">${T('编辑', 'Edit')}</button>` : ''}</h3>${body}</section>`;
  const h = `<div class="setg">
    ${card(T('区域与道路', 'Zones & roads'), T('操作手和工长选位置用的列表', 'Places to choose from'), `<div class="zl">${L.zones.map(z => `<div><b>${esc(z.name)}</b><span class="mut">${esc(z.sub || '')}</span><span class="mono mut">${roadsOf(z.id).length ? roadsOf(z.id).length + ' ' + T('条路', 'roads') : '—'}</span></div>`).join('')}</div>`, 'setZones')}
    ${card(T('工作类别', 'Work types'), `${T('两步点选：给什么干的 → 干的什么活', 'Two steps: what for → what work')} · ${L.work.reduce((s, g) => s + g.items.length, 0)}`, `<div class="zl">${L.work.map(g => `<div style="grid-template-columns:96px 1fr"><b>${esc(L2(g))}</b><span class="mut">${g.items.map(it => esc(L2(it))).join(' · ')}</span></div>`).join('')}</div>`, 'setWork')}
    ${card(T('故障部位', 'Breakdown parts'), T('操作手报故障时选', 'Chosen by operators'), `<div class="tagl">${L.bdParts.map(c => `<span>${esc(L2(c))}</span>`).join('')}</div>`, 'setParts')}
    ${card(T('上班时间与计费', 'Hours & billing'), T('计算工时和金额用', 'Used for hours and amounts'), `<div class="kv2"><span>${t('morning')}</span><b class="mono">${esc(L.defaultBlocks.am.join(' – '))}</b><span>${t('afternoon')}</span><b class="mono">${esc(L.defaultBlocks.pm.join(' – '))}</b>
      <span>${T('日租折算', 'Daily hire')}</span><span class="mono">${L.hoursPer.Daily} h / ${T('天', 'day')}</span><span>${T('周租折算', 'Weekly hire')}</span><span class="mono">${L.hoursPer.Weekly} h / ${T('周', 'week')}</span><span>${T('月租折算', 'Monthly hire')}</span><span class="mono">${L.hoursPer.Monthly} h / ${T('月', 'month')}</span>
      <span>${T('超过 10 小时', 'Over 10 h')}</span><span>${T('同样单价，超时原因选填', 'Same rate, reason optional')}</span><span>${T('水车', 'Water tanker')}</span><span>${T('按趟数分摊当天工时', 'Day hours split by trips')}</span></div>`, 'setHours')}
    ${card(T('休息日与假期', 'Rest days & holidays'), T('影响“缺报”统计和月度表灰色日期', 'Affects “Missing” and grey rows'), `<div class="kv2"><span>${T('每周休息', 'Weekly rest')}</span><span>${(L.restDays || []).map(wk).join('、') || '—'}</span><span>${T('公共假期', 'Holidays')}</span><span class="mono">${(L.holidays || []).map(x => x.slice(5)).join('、') || '—'}</span><span>${T('休息日 / 假期开工', 'Working on rest days')}</span><span>${T('照常按小时单价计费', 'Billed at the normal hourly rate')}</span></div>`, 'setRest')}
    ${card(T('审核与修改规则', 'Review rules'), T('保证记录能对账、能追溯', 'Keeps records traceable'), `<div class="kv2"><span>${T('工长核对期限', 'Foreman check')}</span><span>${T('次日 10:00 前，过期出现在“缺报”', 'by 10:00 next day, else listed in “Missing”')}</span><span>${T('审核后修改', 'After approval')}</span><span>${T('必须由 SE 先解锁，写原因', 'SE unlocks with a reason')}</span>
      <span>${T('补录', 'Back-fill')}</span><span>${T('只有机械调度员 / 管理员，必须写原因', 'Dispatcher / admin only, with a reason')}</span><span>${T('修改记录', 'History')}</span><span>${T('每次修改都记下谁、什么时候、改了什么', 'Who, when and what for every change')}</span>
      <span>${T('已锁定月份', 'Locked months')}</span><span>${(L.locked || []).length ? L.locked.map(x => `<span class="chip" style="margin:0 6px 4px 0">${esc(x)}${ed ? ` <button data-a="unlockMonth" data-v="${esc(x)}" aria-label="${T('解锁', 'Unlock')}" style="color:var(--redt)">×</button>` : ''}</span>`).join('') : '—'}</span></div>`)}
  </div>`;
  return page(h, '', true);
}
function editList(title, key, cb) {
  const draw = () => sheet(`<h3>${esc(title)}</h3><div class="edl">${L[key].map((c, i) => `<div><span>${esc(c.zh)} / ${esc(c.en)}</span><button class="btn" data-k="e${i}">${T('改', 'Edit')}</button><button class="btn redo" data-k="d${i}">${t('del')}</button></div>`).join('')}</div>
    <button class="add" data-k="add">+ ${T('新增', 'Add')}</button><div class="brow"><button class="btn go" data-k="x">${T('完成', 'Done')}</button></div>`, (k, b, close) => {
    if (k === 'x') { close(); return cb(); }
    if (k === 'add') return pickText(T('中文名称', 'Chinese name'), '', zh => zh && pickText(T('英文名称', 'English name'), '', en => {
      /* 新项放在“其他”前面 */
      const other = L[key].find(x => x.id === 'other');
      L[key] = L[key].filter(x => x.id !== 'other').concat([{ id: uid('c'), zh, en: en || zh }], other ? [other] : []); draw();
    }));
    const i = +k.slice(1);
    if (k[0] === 'd') { if (confirm(T('删除后，已经选过它的旧记录仍保留原值。确定删除？', 'Old records keep their value. Delete?'))) { L[key] = L[key].filter((_, j) => j !== i); } return draw(); }
    if (k[0] === 'e') return pickText(T('中文名称', 'Chinese name'), L[key][i].zh, zh => pickText(T('英文名称', 'English name'), L[key][i].en, en => { L[key][i] = { ...L[key][i], zh: zh || L[key][i].zh, en: en || L[key][i].en }; draw(); }));
  });
  draw();
}

/* ================= 点击处理 ================= */
const fmTs = () => tsOf(S.fmOpen) || S.drafts[S.date + '_' + S.fmOpen];
/* 不再需要工长核对：谁改的就算谁确认，SE 审核时把关 */
const clearOk = sg => { if (S.me) { sg.ok_by = S.me.id; sg.ok_at = new Date().toISOString(); } else { delete sg.ok_by; delete sg.ok_at; } };
function addMove(ts, defFm, after, askTime) {
  const go = from => pickZone('', z => pickFm(defFm, f => { ts.segs.push({ id: uid('sg'), from, zone: z, foreman: f }); after(); }));
  if (S.date === today() && !askTime) go(nowHM()); else pickTime(t('callTime'), '', v => v && go(v));
}
const closePaneAfter = () => { S.paneOpen = false; };
const A = {
  toLpo: () => { const al = lpoAlerts(); S.mFilter = 'lpo'; S.mQ = ''; if (al[0]) { S.mSel = al[0].id; S.mDraft = null; } A.tab('machines'); },
  tab: v => { if (S.scanReg) { S.scanReg = ''; S.scStep = ''; history.replaceState(null, '', location.pathname); } S.tab = v; S.fmOpen = ''; S.paneOpen = false; S.apEdit = false; if (v === 'export') EXPORT._E.loaded = ''; if (v === 'cost') COST._C.loaded = ''; if (v === 'missing') { S.mxOpen = false; loadMx(true); } render(); if (v === 'export') EXPORT.load(S); if (v === 'cost') COST.load(S); },
  fmDone: () => { S.fmDone = !S.fmDone; render(); },
  set: (v, el) => { S[el.dataset.k] = el.dataset.k === 'fmAll' ? v === '1' : v; S.paneOpen = false; render(); },
  paneClose: () => { S.paneOpen = false; S.apEdit = false; render(); },
  day: v => { S.date = shift(S.date, +v); S.fmOpen = ''; S.drafts = {}; S.bfd = null; loadDay(); },
  dayPick: () => { const i = document.createElement('input'); i.type = 'date'; i.value = S.date; i.max = today(); i.style.cssText = 'position:fixed;opacity:0;top:0'; document.body.appendChild(i); i.onchange = () => { if (i.value) { S.date = i.value; S.drafts = {}; S.fmOpen = ''; loadDay(); } i.remove(); }; i.showPicker ? i.showPicker() : i.click(); setTimeout(() => i.remove(), 60000); },
  opday: v => { S.date = shift(today(), +v); S.drafts = {}; S.fmOpen = ''; loadDay(); },
  opM: v => { S.opM = v; render(); },
  opDate: v => { S.date = v; S.drafts = {}; render(); window.scrollTo(0, 0); },
  night: () => { S.showNt = true; render(); },
  refresh: () => loadDay(),
  /* 看板 */
  bsel: v => { S.bsel = v; S.paneOpen = true; render(); },
  bf: (v, el) => { const k = el.dataset.k; S.bf[k] = S.bf[k] === v ? '' : v; render(); },
  bfs: v => { S.bf.s = S.bf.s === v ? '' : v; render(); },
  bfClear: () => { S.bf = { s: '', z: '', c: '', f: '', q: '' }; render(); },
  toApprove: v => { S.tab = 'approve'; S.apFilter = 'all'; S.apOpen = v; S.apEdit = false; S.paneOpen = true; render(); },
  toMonth: v => { S.tab = 'export'; EXPORT._E.focus = v; EXPORT._E.loaded = ''; S.paneOpen = true; render(); EXPORT.load(S); },
  /* 操作手 */
  opFirst: v => { const ts = getTs(S.opM); pickFm(mach(S.opM).foreman, f => { ts.segs.push({ id: uid('sg'), from: ts.am[0] || L.defaultBlocks.am[0], zone: v, foreman: f }); saveTs(ts, t('saved')); }); },
  opStep: v => { S.opStep = v; if (v !== 'part') S.opPhoto = null; render(); window.scrollTo(0, 0); },
  opGo: v => { S.opWhy = v; S.opStep = 'place'; render(); window.scrollTo(0, 0); },
  opZone: v => { S.opZone = v; S.opStep = 'fm'; render(); window.scrollTo(0, 0); },
  opFm: async v => {
    const m = mach(S.opM), ts = getTs(m.id), now = nowHM(), z = S.opZone;
    if (!ts.segs.length || S.opWhy === 'start') { ts.segs = []; opSetStart(ts, now); }
    if (m.by_trip) { const j = ts.segs.findIndex(x => x.zone === z && (x.foreman || '') === v); const sg = j >= 0 ? ts.segs.splice(j, 1)[0] : { id: uid('sg'), from: now, zone: z, foreman: v, n: 0 }; ts.segs.push(sg); ts.tripFm = v; }
    else ts.segs.push({ id: uid('sg'), from: now, zone: z, foreman: v });
    S.opStep = ''; S.opWhy = ''; window.scrollTo(0, 0);
    await saveTs(ts, ts.segs.length === 1 ? T('开始计时', 'Started') : t('saved'));
  },
  opTrip: async () => { const ts = getTs(S.opM), sg = ts.segs[ts.segs.length - 1]; sg.n = (+sg.n || 0) + 1; await saveTs(ts, '+1'); },
  opPart: async v => {
    const mid = S.opM; let photo = '';
    if (S.opPhoto) { try { photo = await DB.photo(await U.shrink(S.opPhoto, DB.live ? 1280 : 640)); } catch (e) { toast(t('failed'), true); } }
    const bd = { id: uid('bd'), machine_id: mid, date: S.date, start: nowHM(), end: '', part: v, note: '', photo, reported_by: S.me.id, reported_name: S.me.name, status: 'open', created_at: new Date().toISOString() };
    S.bds.push(bd); S.opStep = ''; S.opPhoto = null; render(); window.scrollTo(0, 0); await save('breakdowns', bd, t('saved'));
  },
  opFinish: () => { const ts = getTs(S.opM); if (S.date === today()) opSetEnd(ts, nowHM()); S.opStep = 'finish'; render(); window.scrollTo(0, 0); },
  opMove: () => { const ts = getTs(S.opM); addMove(ts, '', () => saveTs(ts, t('saved'))); },
  sgFrom: v => { const ts = getTs(S.opM), sg = ts.segs[+v]; pickTime(t('fromTime'), sg.from, x => { if (x) { sg.from = x; saveTs(ts); } }); },
  sgZone: v => { const ts = getTs(S.opM), sg = ts.segs[+v]; pickZone(sg.zone, z => pickFm(sg.foreman, f => { if (z !== sg.zone || f !== sg.foreman) clearOk(sg); sg.zone = z; sg.foreman = f; saveTs(ts); })); },
  sgDel: v => { const ts = getTs(S.opM); ts.segs.splice(+v, 1); saveTs(ts); },
  tripFm: () => { const ts = getTs(S.opM); pickFm(ts.tripFm, f => { ts.tripFm = f; render(); }); },
  trip: (v, el) => {
    const ts = getTs(S.opM), fm = ts.tripFm ?? mach(S.opM).foreman ?? '', d = +el.dataset.d;
    let sg = ts.segs.find(x => x.zone === v && (x.foreman || '') === fm);
    if (!sg) { if (d < 0) return; sg = { id: uid('sg'), zone: v, foreman: fm, n: 0 }; ts.segs.push(sg); }
    sg.n = Math.max(0, (sg.n || 0) + d); clearOk(sg);
    if (!sg.n) ts.segs = ts.segs.filter(x => x !== sg);
    saveTs(ts);
  },
  optime: (v, el) => timeEdit(getTs(S.opM), el.dataset.f),
  opMeter: v => { const ts = getTs(S.opM); pickNum(t(v === '0' ? 'mStart' : 'mEnd'), ts.meter?.[v], x => { ts.meter = ts.meter || ['', '']; ts.meter[+v] = x; saveTs(ts); }); },
  opSubmit: async () => { const ts = getTs(S.opM); S.opStep = ''; const re = ts.status === 'returned'; ts.status = 'submitted'; ts.operator_name = ts.operator_name || opName(mach(S.opM)); ts.submitted_at = new Date().toISOString(); addLog(ts, re ? T('操作手改好重新提交', 'Resubmitted') : T('操作手提交', 'Submitted')); await saveTs(ts, t('submitted')); },
  /* 故障（操作手） */
  bdNew: () => bdReport(S.opM),
  bdFix: async v => { const b = byId(S.bds, v); b.end = nowHM(); b.status = 'pending'; render(); await save('breakdowns', b, t('saved')); },
  bdAdd: () => pickTime(t('bdTime') + ' – ' + t('in'), '', a => a && pickTime(t('bdTime') + ' – ' + t('out'), '', e => e && pickOne(t('bdPart'), L.bdParts.map(p => ({ v: p.id, l: L2(p) })), '', async p => {
    const b = { id: uid('bd'), machine_id: S.opM, date: S.date, start: a, end: e, part: p, note: '', photo: '', reported_by: S.me.id, reported_name: S.me.name, status: 'pending', created_at: new Date().toISOString() };
    S.bds.push(b); render(); await save('breakdowns', b, t('saved'));
  }))),
  bdStill: async v => {
    const old = byId(S.bds, v), ts = await findTs(old.date, old.machine_id);
    old.end = (ts && (ts.nt?.[1] || ts.pm?.[1] || ts.am?.[1])) || L.defaultBlocks.pm[1]; old.status = 'pending';
    const b = { ...old, id: uid('bd'), date: S.date, start: L.defaultBlocks.am[0], end: '', status: 'open', carried_from: old.id, created_at: new Date().toISOString() };
    S.bds.push(b); render(); await save('breakdowns', old); await save('breakdowns', b, t('saved'));
  },
  bdFixedBefore: async v => { const old = byId(S.bds, v); old.end = old.end || L.defaultBlocks.pm[1]; old.status = 'pending'; render(); await save('breakdowns', old, t('saved')); },
  /* 工长 */
  fmOpen: v => { S.fmOpen = v; render(); window.scrollTo(0, 0); },
  fmClose: () => { S.fmOpen = ''; render(); },
  fmFill: v => { const ts = newTs(mach(v), S.me.id); S.drafts[ts.id] = ts; if (!ts.segs.length && !mach(v).by_trip) ts.segs.push({ id: uid('sg'), from: ts.am[0], zone: L.zones[0].id, foreman: S.me.role === 'foreman' ? S.me.id : mach(v).foreman || '' }); S.fmOpen = v; render(); },
  callM: () => pickOne(t('pickMachine'), S.machines.filter(m => onSite(m) && !m.by_trip).map(m => { const ts = tsOf(m.id), now = ts && ts.segs && ts.segs.length ? sortedIdx(ts).pop().sg : null; return { v: m.id, l: `${m.reg} ${m.type}`, s: now ? `${zoneName(now.zone)} · ${pname(now.foreman)}` : '' }; }), '', mid => {
    const ts = getTs(mid);
    const go = from => pickZone('', z => { ts.segs.push({ id: uid('sg'), from, zone: z, foreman: S.me.id }); saveTs(ts, t('saved')); });
    if (S.date === today()) go(nowHM()); else pickTime(t('callTime'), '', v => v && go(v));
  }),
  fmtime: (v, el) => timeEdit(fmTs(), el.dataset.f),
  fsFrom: v => { const ts = fmTs(), sg = ts.segs[+v]; pickTime(t('fromTime'), sg.from, x => { if (x) { sg.from = x; render(); } }); },
  fsZone: v => { const ts = fmTs(), sg = ts.segs[+v]; pickZone(sg.zone, z => pickFm(owner(sg, mach(S.fmOpen)), f => { if (z !== sg.zone) { sg.road = ''; sg.part = ''; } sg.zone = z; sg.foreman = f; clearOk(sg); render(); })); },
  fsCat: v => { const sg = fmTs().segs[+v]; pickWork(sg, (c, note) => { sg.cat = c; if (note) sg.catNote = note; else delete sg.catNote; render(); }); },
  fsRoad: v => { const sg = fmTs().segs[+v]; pickRoad(sg, (r, p) => { sg.road = r; sg.part = p; render(); }); },
  fsDetail: v => { const sg = fmTs().segs[+v]; pickText(t('detail'), sg.detail, x => { sg.detail = x; render(); }, 'MH-12 / CH 0+700'); },
  fsDel: v => { fmTs().segs.splice(+v, 1); render(); },
  fsSplit: () => { const ts = fmTs(); addMove(ts, S.me.role === 'foreman' ? S.me.id : '', () => render(), true); },
  ot: v => { const ts = fmTs(); ts.ot = ts.ot === v ? '' : v; render(); },
  fmConfirm: async () => {
    const ts = fmTs(), m = mach(S.fmOpen), now = new Date().toISOString();
    const sp = segSpans(ts), done = [];
    ts.segs.forEach((sg, i) => { if ((m.by_trip ? sg.n > 0 : true) && (isBoss() || owner(sg, m) === S.me.id)) {
      if (!sg.ok_by) { const who = owner(sg, m); done.push(`${m.by_trip ? sg.n + ' ' + t('trips') : (sp[i].from || '') + '–' + (sp[i].to || '')} ${zoneName(sg.zone)} · ${sg.cat ? U.catLabel(sg) : T('未选类别', 'no work type')}${who && who !== S.me.id ? ` (${T('代', 'for')} ${pname(who)})` : ''}`); }
      sg.ok_by = S.me.id; sg.ok_at = now; } });
    const all = ts.segs.filter(sg => m.by_trip ? sg.n > 0 : true).every(sg => sg.ok_by);
    if (all || ['open', 'none', 'returned', 'idle', 'submitted'].includes(ts.status)) ts.status = 'checked';
    if (!ts.submitted_at) ts.submitted_at = now;
    ts.return_reason = '';
    addLog(ts, `${t('role_' + S.me.role)} ${T('确认分段', 'confirmed')}${done.length ? '：' + done.join('；') : ''}`);
    if (await saveTs(ts, t('saved'))) { if (S.tab === 'approve') S.apEdit = false; else S.fmOpen = ''; render(); }
  },
  fmSave: async () => { const ts = fmTs(); addLog(ts, T('修改', 'Edited')); await saveTs(ts, t('saved')); if (S.tab === 'approve') { S.apEdit = false; render(); } },
  fmReturn: () => askText(t('returnedWhy'), async r => { const ts = fmTs(); ts.status = 'returned'; ts.return_reason = r; ts.returned_by = S.me.id; ts.returned_at = new Date().toISOString(); addLog(ts, `${T('退回', 'Returned')}：${r}`); if (await saveTs(ts, t('saved'))) { if (S.tab === 'approve') S.apEdit = false; else S.fmOpen = ''; render(); } }, T('例如：下午下班时间写错了', 'e.g. finish time is wrong')),
  /* SE 审核 */
  apOpen: v => { S.apOpen = v; S.apEdit = false; S.paneOpen = true; render(); },
  apSel: (v, el, e) => { e && e.stopPropagation(); S.apSel.has(v) ? S.apSel.delete(v) : S.apSel.add(v); render(); },
  apSelOk: async () => { for (const id of [...S.apSel]) { const ts = tsOf(id); if (ts && ['checked', 'submitted'].includes(ts.status)) { approve(ts); await save('timesheets', ts); } } S.apSel.clear(); toast(t('saved')); render(); },
  apOk: async v => { const ts = tsOf(v); approve(ts); await saveTs(ts, t('saved')); },
  apAll: async () => { for (const m of S.machines) { const ts = tsOf(m.id); if (ts && ['checked', 'submitted'].includes(ts.status)) { approve(ts); await save('timesheets', ts); } } toast(t('saved')); render(); },
  apRet: v => askText(t('returnedWhy'), async r => { const ts = tsOf(v); ts.status = 'returned'; ts.return_reason = r; ts.returned_by = S.me.id; ts.returned_at = new Date().toISOString(); addLog(ts, `${T('退回', 'Returned')}：${r}`); await saveTs(ts, t('saved')); }, T('例如：下午下班时间写错了', 'e.g. finish time is wrong')),
  apEdit: () => { S.fmOpen = S.apOpen; if (!tsOf(S.apOpen)) A.fmFill(S.apOpen); S.apEdit = true; render(); },
  apEditOff: () => { S.apEdit = false; S.fmOpen = ''; render(); },
  apUnlock: () => askText(T('解锁原因', 'Reason to unlock'), async r => { const ts = tsOf(S.apOpen); ts.status = 'checked'; addLog(ts, `${T('解锁修改', 'Unlocked')}：${r}`); await saveTs(ts, t('saved')); }),
  /* 缺报与补录 */
  /* 全部未处理（格子图） */
  mxCell: async (v, el, e) => {
    const [mid, date] = v.split('|');
    if (S.mxPick || (e && e.shiftKey)) { const st = S.mxSel || (S.mxSel = new Set()); st.has(v) ? st.delete(v) : st.add(v); return render(); }
    S.missSel = mid; S.mxOpen = true; S.bfd = null; S.paneOpen = true;
    if (date !== S.date) { S.date = date; await loadDay(true); } else render();
  },
  mxWin: async v => { const end = shift(S.mx ? S.mx.to : today(), +v * MX_DAYS); S.mxEnd = end > today() ? today() : end; S.mxSel = new Set(); await loadMx(); },
  mxPick: () => { S.mxPick = !S.mxPick; if (!S.mxPick) S.mxSel = new Set(); render(); },
  mxClr: () => { S.mxSel = new Set(); S.mxPick = false; render(); },
  mxBatch: v => {
    const ids = [...(S.mxSel || [])]; if (!ids.length) return;
    const label = v === 'no' ? T('操作手没来（不计费）', 'Operator absent (not billed)') : T('整天待命（计费）', 'Full-day standby (billed)');
    confirmBox(T(`把选中的 ${ids.length} 天都标成「${label}」？`, `Mark ${ids.length} days as “${label}”?`), async () => {
      for (const id of ids) {
        const [mid, date] = id.split('|'), m = mach(mid); if (!m) continue;
        const ex = S.mx.ts.find(x => x.machine_id === mid && x.date === date);
        const ts = ex ? JSON.parse(JSON.stringify(ex)) : { ...newTs(m, S.me.id), id: date + '_' + mid, date };
        applyNoWork(ts, v); ts.updated = new Date().toISOString();
        upsertLocal(S.mx.ts, ts); if (date === S.date) upsertLocal(S.ts, ts); if (date.slice(0, 7) === S.date.slice(0, 7)) upsertLocal(S.mts, ts);
        await save('timesheets', ts);
      }
      S.mxSel = new Set(); S.mxPick = false; toast(T(`已处理 ${ids.length} 天`, `${ids.length} days updated`)); render();
    });
  },
  missSel: v => { S.missSel = v; S.bfd = null; S.paneOpen = true; render(); },
  /* 整天没人扫码：问清楚是哪种。只有供应商的操作手没来才不计费；操作手在现场没人用，照常计费（整天待命） */
  missIdle: v => sheet(`<h3>${T('这台今天为什么没干活？', 'Why no work today?')}</h3><p class="hint">${esc((mach(v) || {}).reg || v)} · ${T('按合同：操作手到场就计费，待命也算钱', 'Billed once the operator is on site, standby included')}</p>
      <button class="choice" data-k="sb"><b>${T('操作手在现场，没人用', 'Operator on site, not used')}</b><small>${T('整天待命，照常计费（06:30–18:00）', 'Full-day standby, billed as normal')}</small></button>
      <button class="choice" data-k="no"><b>${T('操作手没来（供应商原因）', 'Operator did not come (supplier)')}</b><small>${T('不计费，记到供应商名下', 'Not billed, counted against the supplier')}</small></button>
      <div class="brow"><button class="btn" data-k="x">${t('cancel')}</button></div>`,
    async (k, b, close) => {
      if (k === 'x') return close();
      close();
      const m = mach(v), ts = tsOf(v) ? JSON.parse(JSON.stringify(tsOf(v))) : newTs(m, S.me.id);
      applyNoWork(ts, k);
      S.bfd = null; S.paneOpen = S.missView === 'all'; await saveTs(ts, t('saved'));
    }),
  bfReason: v => { S.bfd.reason = v; if (v === 'other') askText(T('补录原因', 'Reason'), x => { S.bfd.note = x; render(); }); render(); },
  bftime: (v, el) => { const [k, i] = el.dataset.f.split('.'); pickTime(`${t({ am: 'morning', pm: 'afternoon', nt: 'night' }[k])} · ${t(i === '0' ? 'in' : 'out')}`, S.bfd.ts[k][+i], x => { S.bfd.ts[k][+i] = x; render(); }); },
  bfFrom: v => { const sg = S.bfd.ts.segs[+v]; pickTime(t('fromTime'), sg.from, x => { if (x) { sg.from = x; render(); } }); },
  bfZone: v => { const sg = S.bfd.ts.segs[+v]; pickZone(sg.zone, z => pickFm(sg.foreman, f => { sg.zone = z; sg.foreman = f; render(); })); },
  bfDel: v => { S.bfd.ts.segs.splice(+v, 1); render(); },
  bfAdd: () => addMove(S.bfd.ts, '', () => render(), true),
  bfTrip: (v, el) => { const ts = S.bfd.ts, d = +el.dataset.d, m = mach(S.bfd.mid); let sg = ts.segs.find(x => x.zone === v); if (!sg) { if (d < 0) return; sg = { id: uid('sg'), zone: v, foreman: m.foreman || '', n: 0 }; ts.segs.push(sg); } sg.n = Math.max(0, (sg.n || 0) + d); if (!sg.n) ts.segs = ts.segs.filter(x => x !== sg); render(); },
  bfNote: () => askText(T('来源说明', 'Source'), x => { S.bfd.note = x; render(); }, T('例如：按工长 Mr. CAO 电话确认', 'e.g. confirmed by phone with the foreman'), S.bfd.note),
  bfSubmit: async () => {
    const B = S.bfd, ts = B.ts, m = mach(B.mid);
    const fmName = pname(liveSegs(ts, m)[0] ? owner(liveSegs(ts, m)[0].sg, m) : m.foreman);
    const now = new Date().toISOString();
    (ts.segs || []).forEach(sg => { if (!sg.ok_by) { sg.ok_by = S.me.id; sg.ok_at = now; } });
    ts.status = 'checked'; ts.filled_by = S.me.id; ts.operator_name = ts.operator_name || opName(m); ts.submitted_at = now;
    ts.backfill = { reason: B.reason, note: B.note || `${T('按工长', 'Confirmed by')} ${fmName} ${T('电话确认', 'by phone')}`, by: S.me.id, at: new Date().toISOString() };
    addLog(ts, `${T('补录', 'Back-filled')}（${REASONS()[B.reason]}）`);
    S.bfd = null; S.paneOpen = false; await saveTs(ts, T('已提交补录', 'Back-fill submitted'));
  },
  copyRemind: async () => { const txt = $('#remind').textContent; try { await navigator.clipboard.writeText(txt); toast(T('已复制', 'Copied')); } catch (e) { const r = document.createRange(); r.selectNodeContents($('#remind')); const s = getSelection(); s.removeAllRanges(); s.addRange(r); toast(T('已选中，按 Ctrl+C 复制', 'Selected — press Ctrl+C')); } },
  /* 故障（机械调度员） */
  bdSel: v => { S.bdSel = v; S.paneOpen = true; render(); },
  bdMach: v => { const m = mach(v); S.bdMid = v; S.bdQ = m ? m.reg : ''; S.bdFilter = 'all'; S.bdSel = ''; render(); },
  bdClr: () => { S.bdQ = ''; S.bdMid = ''; S.bdSel = ''; if (S.bdFilter === 'all') S.bdFilter = 'todo'; render(); },
  bdT: (v, el) => { const b = byId(S.bds, v), f = el.dataset.f; pickTime(t('bdTime'), b[f], async x => { b[f] = x; delete S.bdH[b.id]; if (f === 'end' && x && b.status === 'open') b.status = 'pending'; render(); await save('breakdowns', b); }); },
  bdStep: v => { const b = byId(S.bds, S.bdSel), key = b.date + '_' + b.machine_id, base = S.bdTs[key] || { am: [...L.defaultBlocks.am], pm: [...L.defaultBlocks.pm], nt: ['', ''] }; const cur = S.bdH[b.id] ?? bdOverlap(b, base); S.bdH[b.id] = Math.max(0, r2(cur + +v)); render(); },
  bdOk: async v => {
    const b = byId(S.bds, v), key = b.date + '_' + b.machine_id, base = S.bdTs[key] || { am: [...L.defaultBlocks.am], pm: [...L.defaultBlocks.pm], nt: ['', ''] };
    b.hours = r2(S.bdH[b.id] ?? bdOverlap(b, base)); b.status = 'confirmed'; b.confirmed_by = S.me.id; b.confirmed_at = new Date().toISOString(); addLog(b, `${T('确认扣除', 'Deducted')} ${fh(b.hours)}h`);
    delete S.bdH[b.id]; S.paneOpen = false; render(); await save('breakdowns', b, t('saved'));
  },
  bdRej: async v => { const b = byId(S.bds, v); b.status = 'rejected'; b.hours = 0; b.confirmed_by = S.me.id; addLog(b, T('不算故障', 'Not a breakdown')); S.paneOpen = false; render(); await save('breakdowns', b, t('saved')); },
  bdReopen: async v => { const b = byId(S.bds, v); b.status = b.end ? 'pending' : 'open'; addLog(b, T('重新处理', 'Reopened')); render(); await save('breakdowns', b, t('saved')); },
  bdPh: v => { const b = byId(S.bds, v); sheet(`<img style="width:100%;border-radius:8px" src="${esc(b.photo)}" alt="${T('故障照片', 'Breakdown photo')}"><div class="brow"><button class="btn" data-k="x">${t('back')}</button></div>`, (k, x, close) => close()); },
  /* 机械管理 */
  mSel: v => { S.mSel = v; S.mDraft = null; S.paneOpen = true; render(); },
  lpoRenew: () => { const m = mach(S.mSel), from = m.lpo_to ? shift(m.lpo_to, 1) : today(); S.lpoNew = { lpo: '', hire: m.hire || 'Monthly', rate: +m.rate || 0, from, n: 1, to: U.lpoEnd(from, m.hire || 'Monthly', 1) }; render(); },
  lpoCancel: () => { S.lpoNew = null; render(); },
  lpoSave: async () => {
    const m = mach(S.mSel), d = S.lpoNew; d.lpo = String(d.lpo || '').trim(); d.rate = +d.rate || 0; d.to = U.lpoEnd(d.from, d.hire, d.n);
    if (!d.lpo) return toast(T('请填新 LPO 号', 'Enter the new LPO no.'), true);
    if (!d.from || !d.to || d.to < d.from) return toast(T('请检查开始和到期日期', 'Check the dates'), true);
    const oldFrom = m.lpo_from || m.on_date || '', oldTo = U.shift(d.from, -1);
    if (m.lpo || m.rate) m.lpo_hist = [...(m.lpo_hist || []), { lpo: m.lpo || '', hire: m.hire, rate: +m.rate || 0, from: oldFrom, to: oldTo < oldFrom ? oldFrom : oldTo }];
    addLog(m, `${T('续签 LPO', 'LPO extended')}: ${m.lpo || '—'} → ${d.lpo}, ${hireName(d.hire)} ${money(d.rate)} AED, ${d.from} → ${d.to}`);
    Object.assign(m, { lpo: d.lpo, hire: d.hire, rate: d.rate, lpo_from: d.from, lpo_n: Math.max(1, Math.round(+d.n || 1)), lpo_to: d.to });
    S.lpoNew = null; S.mDraft = null; render(); await save('machines', m, T('已保存新 LPO', 'New LPO saved'));
  },
  mNew: () => { S.mNew = true; S.mNewDone = ''; S.mNewDraft = null; render(); },
  mCancel: v => { if (v === 'new') { S.mNew = false; S.mNewDone = ''; S.mNewDraft = null; } else { S.mDraft = null; S.paneOpen = false; } render(); },
  mSave: v => saveMachine(v === 'new'),
  mQr: v => EXPORT.qr(S, [mach(v || S.mSel)]),
  mPinRnd: v => { S[v || 'mDraft'].pin = String(Math.floor(Math.random() * 10000)).padStart(4, '0'); render(); },
  qr: () => EXPORT.qr(S),
  lpoXlsx: () => lpoExport(),
  mOff: () => pickDate(T('退场日期', 'Off-hire date'), today(), async d => { const m = mach(S.mSel); m.off_date = d; if (d <= today()) m.active = false; addLog(m, `${T('办理退场', 'Off hire')} ${d}`); S.mDraft = null; render(); await save('machines', m, t('saved')); }),
  mBack: async () => { const m = mach(S.mSel); m.active = true; m.off_date = ''; addLog(m, T('恢复在场', 'Back on site')); S.mDraft = null; render(); await save('machines', m, t('saved')); },
  mSwap: () => pickText(T('新车的车牌 / 编号', 'New reg no.'), '', async reg => {
    reg = String(reg || '').trim(); if (!reg) return; if (mach(reg)) return toast(T('这个车牌已经存在', 'This reg no. already exists'), true);
    const old = mach(S.mSel), d = today();
    const nw = { ...JSON.parse(JSON.stringify(old)), id: reg, reg, on_date: d, off_date: '', active: true, log: [] };
    addLog(nw, `${T('换车：替换', 'Swap: replaces')} ${old.reg}（LPO ${old.lpo || '—'}）`);
    old.off_date = d; old.active = false; addLog(old, `${T('换车为', 'Swapped for')} ${reg}`);
    upsertLocal(S.machines, nw); S.machines.sort((a, b) => String(a.reg).localeCompare(String(b.reg), 'en', { numeric: true })); S.mSel = reg; S.mDraft = null; render();
    if (S.pins[old.id]) { try { await DB.setPin(reg, S.pins[old.id]); S.pins[reg] = S.pins[old.id]; } catch (e) { console.error(e); } }
    await save('machines', old); await save('machines', nw, t('saved'));
  }),
  /* 人员 */
  pSel: v => { S.pSel = v; S.pDraft = null; S.pPin = ''; S.paneOpen = true; render(); },
  pNew: () => { S.pSel = '__new'; S.pDraft = null; S.pPin = ''; S.paneOpen = true; render(); },
  pCancel: () => { S.pSel = ''; S.pDraft = null; S.paneOpen = false; render(); },
  pSave: () => savePerson(),
  pActive: async () => { const p = person(S.pSel); p.active = p.active === false; S.pDraft = null; render(); await save('profiles', p, t('saved')); },
  pReset: async () => {
    const pin = String(Math.floor(100000 + Math.random() * 900000));
    try { await DB.resetPin(S.pSel, pin); S.pPin = pin; render(); }
    catch (e) { console.error(e); toast(T('重置失败：数据库里还没有 reset_pin 函数，或没有权限', 'Reset failed (reset_pin function missing or no permission)'), true); }
  },
  pDuty: () => {
    const p = person(S.pSel);
    if (p.role === 'operator') return pickOne(T('给他分配哪台机械？', 'Assign which machine?'), S.machines.filter(m => mStatus(m) !== 'off').map(m => ({ v: m.id, l: m.reg, s: `${m.type} · ${opName(m)}` })), '', async mid => {
      const m = mach(mid); const was = m.operator; m.operator = p.id; addLog(m, `${T('默认操作手', 'Operator')} ${pname(was)} → ${p.name}`); render(); await save('machines', m, t('saved'));
    });
    const sel = new Set(p.zones || []);
    const draw = () => sheet(`<h3>${T('负责区域', 'Zones')}</h3><div class="grid">${L.zones.map(z => `<button class="tile ${sel.has(z.id) ? 'on' : ''}" data-k="${z.id}">${esc(z.name)}</button>`).join('')}</div><div class="brow"><button class="btn go" data-k="__ok">${t('ok')}</button></div>`,
      async (k, b, close) => { if (k === '__ok') { close(); p.zones = [...sel]; S.pDraft = null; render(); await save('profiles', p, t('saved')); return; } sel.has(k) ? sel.delete(k) : sel.add(k); draw(); });
    draw();
  },
  pCards: () => { const f = S.pFilter; printCards(S.people.filter(p => p.active !== false && (f === 'all' || p.role === f))); },
  /* 设置 */
  setWork: () => {
    /* 只改名称；成本代码对应关系不在这里改 */
    const groups = () => sheet(`<h3>${T('工作类别：改名称', 'Work types: rename')}</h3><p class="hint">${T('成本代码对应关系不在这里改。', 'Cost-code mapping is not changed here.')}</p><div class="edl">${L.work.map((g, i) => `<div><span><b>${esc(g.zh)}</b> <span class="mut">${esc(g.en)}</span></span><button class="btn" data-k="g${i}">${T('改名', 'Rename')}</button><button class="btn" data-k="i${i}">${T('第二步', 'Step 2')}</button></div>`).join('')}</div><div class="brow"><button class="btn go" data-k="x">${T('完成', 'Done')}</button></div>`, (k, b, close) => {
      if (k === 'x') { close(); return saveSettings(); }
      const i = +k.slice(1), g = L.work[i];
      if (k[0] === 'g') return pickText(T('中文名称', 'Chinese name'), g.zh, zh => pickText(T('英文名称', 'English name'), g.en, en => { L.work = L.work.map((x, j) => j === i ? { ...x, zh: zh || x.zh, en: en || x.en } : x); groups(); }));
      items(i);
    });
    const items = gi => { const g = L.work[gi]; sheet(`<h3>${esc(g.zh)}</h3><div class="edl">${g.items.map((it, j) => `<div><span>${esc(it.zh)} <span class="mut">${esc(it.en)}</span><br><small class="mono mut">${esc(it.code || T('待定', 'TBD'))}</small></span><button class="btn" data-k="${j}">${T('改名', 'Rename')}</button></div>`).join('')}</div><div class="brow"><button class="btn" data-k="back">‹ ${T('返回', 'Back')}</button></div>`, (k, b, close) => {
      if (k === 'back') return groups();
      const j = +k, it = g.items[j];
      pickText(T('中文名称', 'Chinese name'), it.zh, zh => pickText(T('英文名称', 'English name'), it.en, en => { L.work = L.work.map((x, q) => q === gi ? { ...x, items: x.items.map((y, r) => r === j ? { ...y, zh: zh || y.zh, en: en || y.en } : y) } : x); items(gi); }));
    }); };
    groups();
  },
  setParts: () => editList(T('故障部位', 'Breakdown parts'), 'bdParts', () => saveSettings()),
  setZones: () => {
    const draw = () => sheet(`<h3>${T('区域与道路', 'Zones & roads')}</h3><div class="edl">${L.zones.map((z, i) => `<div><span><b>${esc(z.name)}</b> <span class="mut">${esc(z.sub || '')}</span><br><small class="mut">${roadsOf(z.id).length} ${T('条路', 'roads')}</small></span><button class="btn" data-k="e${i}">${T('改', 'Edit')}</button><button class="btn" data-k="r${i}">${T('道路', 'Roads')}</button></div>`).join('')}</div>
      <button class="add" data-k="add">+ ${T('新增区域', 'Add zone')}</button><div class="brow"><button class="btn go" data-k="x">${T('完成', 'Done')}</button></div>`, (k, b, close) => {
      if (k === 'x') { close(); return saveSettings(); }
      if (k === 'add') return pickText(T('区域名称', 'Zone name'), '', n => { if (n) L.zones = [...L.zones, { id: uid('Z'), name: n, sub: '', roads: [] }]; draw(); });
      const i = +k.slice(1), z = L.zones[i];
      if (k[0] === 'e') return pickText(T('区域名称', 'Zone name'), z.name, n => pickText(T('说明（例如 Phase 2A / 2B）', 'Note (e.g. Phase 2A / 2B)'), z.sub, s => { L.zones[i] = { ...z, name: n || z.name, sub: s }; draw(); }));
      if (k[0] === 'r') return askText(T('道路（用逗号隔开）', 'Roads (comma separated)'), v => { L.zones[i] = { ...z, roads: v.split(/[,，\n]/).map(x => x.trim()).filter(Boolean) }; draw(); }, 'ROAD 4, ROAD 5', roadsOf(z.id).join(', '));
    });
    draw();
  },
  setHours: () => {
    const draw = () => sheet(`<h3>${T('上班时间与计费', 'Hours & billing')}</h3><div class="form" style="display:grid;gap:8px">
      ${['am', 'pm'].map(k => [0, 1].map(i => `<button class="fld" data-k="${k}${i}"><span>${t(k === 'am' ? 'morning' : 'afternoon')} · ${t(i ? 'out' : 'in')}</span><b class="mono">${esc(L.defaultBlocks[k][i])}</b></button>`).join('')).join('')}
      ${['Daily', 'Weekly', 'Monthly'].map(k => `<button class="fld" data-k="h${k}"><span>${hireName(k)} ${T('折算小时', 'hours')}</span><b class="mono">${L.hoursPer[k]}</b></button>`).join('')}</div>
      <div class="brow"><button class="btn go" data-k="x">${T('完成', 'Done')}</button></div>`, (k, b, close) => {
      if (k === 'x') { close(); return saveSettings(); }
      if (k[0] === 'h') return pickNum(hireName(k.slice(1)), L.hoursPer[k.slice(1)], v => { if (+v > 0) L.hoursPer = { ...L.hoursPer, [k.slice(1)]: +v }; draw(); }, 'h');
      const blk = k.slice(0, 2), i = +k[2];
      pickTime(t(blk === 'am' ? 'morning' : 'afternoon'), L.defaultBlocks[blk][i], v => { if (v) { const db = JSON.parse(JSON.stringify(L.defaultBlocks)); db[blk][i] = v; L.defaultBlocks = db; } draw(); });
    });
    draw();
  },
  setRest: () => {
    const wk = d => T('周' + '日一二三四五六'[d], ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d]);
    const draw = () => sheet(`<h3>${T('休息日与假期', 'Rest days & holidays')}</h3><div class="lbl">${T('每周休息（可多选）', 'Weekly rest days')}</div><div class="grid sm">${[0, 1, 2, 3, 4, 5, 6].map(d => `<button class="tile ${(L.restDays || []).includes(d) ? 'on' : ''}" data-k="w${d}">${wk(d)}</button>`).join('')}</div>
      <div class="lbl" style="margin-top:14px">${T('公共假期', 'Holidays')}</div><div class="edl">${(L.holidays || []).map((h, i) => `<div><span class="mono">${esc(h)}</span><button class="btn redo" data-k="d${i}">${t('del')}</button></div>`).join('')}</div>
      <button class="add" data-k="add">+ ${T('加一天', 'Add a day')}</button><div class="brow"><button class="btn go" data-k="x">${T('完成', 'Done')}</button></div>`, (k, b, close) => {
      if (k === 'x') { close(); return saveSettings(); }
      if (k === 'add') { close(); return pickDate(T('假期日期', 'Holiday'), today(), d => { L.holidays = [...new Set([...(L.holidays || []), d])].sort(); draw(); }); }
      if (k[0] === 'w') { const d = +k.slice(1), s = new Set(L.restDays || []); s.has(d) ? s.delete(d) : s.add(d); L.restDays = [...s].sort(); return draw(); }
      if (k[0] === 'd') { L.holidays = L.holidays.filter((_, i) => i !== +k.slice(1)); return draw(); }
    });
    draw();
  },
  arrive: v => { const ts = tsOf(v); if (!ts) return;
    const first = (ts.segs || []).map(sg => sg.from).filter(Boolean).sort()[0];
    pickTime(T('实际到场时间（操作手到场）', 'Actual arrival (operator on site)'), ts.arrive || L.defaultBlocks.am[0], async x => { if (!x) return;
      if (first && mins(x) > mins(first)) return toast(T(`${first} 已经有工长扫码开工，到场时间不能晚于 ${first}`, `A foreman started it at ${first}; arrival can't be later`));
      setArrive(ts, x); render(); await save('timesheets', ts, T('已更新到场时间', 'Arrival updated')); }); },
  unlockMonth: v => { if (!confirm(`${T('解锁', 'Unlock')} ${v}？`)) return; L.locked = (L.locked || []).filter(x => x !== v); saveSettings(T('已解锁', 'Unlocked')); }
};
/* 到场时间：默认上班时间；迟到的改成实际到场，计费从到场开始 */
function setArrive(ts, v) {
  const d = L.defaultBlocks, d0 = d.am[0], old = ts.arrive || d0;
  const late = v && mins(v) > mins(d0);
  ts.arrive = late ? v : '';
  const amEnd = ts.am[1] || d.am[1], pmStart = (ts.pm[0] && mins(ts.pm[0]) > mins(d.pm[0]) && ts.pm_late) ? d.pm[0] : ts.pm[0];
  ts.am = [d0, amEnd]; ts.pm = [pmStart || d.pm[0], ts.pm[1] || d.pm[1]]; delete ts.pm_late;
  if (late) { if (mins(v) < mins(amEnd)) ts.am[0] = v; else { ts.am = ['', '']; if (mins(v) > mins(ts.pm[0])) { ts.pm[0] = v; ts.pm_late = true; } } }
  addLog(ts, late ? T(`到场时间改为 ${v}（原 ${old}）`, `Arrival set to ${v} (was ${old})`) : T(`到场时间改回 ${d0}`, `Arrival reset to ${d0}`));
}
const lateH = ts => ts && ts.arrive ? Math.max(0, (mins(ts.arrive) - mins(L.defaultBlocks.am[0])) / 60) : 0;
const arriveRow = (ts, m) => { if (!ts || !hasRecord(ts)) return '';
  const can = ['mechanic', 'admin', 'se'].includes(S.me.role) && ts.status !== 'approved' && !(L.locked || []).includes(ts.date.slice(0, 7));
  return `<span>${T('到场时间', 'Arrived')}</span><span><b class="mono">${esc(ts.arrive || L.defaultBlocks.am[0])}</b>${ts.arrive ? ` <span class="chip bd-open">${T(`迟到 ${fh(lateH(ts))}h，不计费`, `late ${fh(lateH(ts))}h, not paid`)}</span>` : ` <span class="mut">${T('按时', 'on time')}</span>`}${can ? ` <button class="linkb" data-a="arrive" data-v="${esc(m.id)}">${T('改', 'Edit')}</button>` : ''}</span>`; };
function approve(ts) { ts.status = 'approved'; ts.se_id = S.me.id; ts.approved_at = new Date().toISOString(); addLog(ts, T('审核通过', 'Approved')); }
function timeEdit(ts, f) {
  const [k, i] = f.split('.');
  pickTime(`${t({ am: 'morning', pm: 'afternoon', nt: 'night' }[k])} · ${t(i === '0' ? 'in' : 'out')}`, ts[k][+i], v => {
    ts[k][+i] = v;
    if (S.tab === 'op') saveTs(ts); else render();
  });
}
function bdReport(mid) {
  const st = { part: '', photo: null, note: '' };
  const draw = () => sheet(`<h3>${t('broke')}</h3><p class="lbl">${t('bdPart')}</p>
    <div class="grid">${L.bdParts.map(p => `<button class="tile ${st.part === p.id ? 'on' : ''}" data-k="p:${p.id}">${esc(L2(p))}</button>`).join('')}</div>
    <label class="add" for="bdph">${st.photo ? '✓ ' : ''}${t('bdPhoto')}</label><input id="bdph" type="file" accept="image/*" capture="environment" hidden>
    <button class="add" data-k="note">${st.note ? esc(st.note) : t('bdNote')}</button>
    <div class="brow"><button class="btn" data-k="x">${t('cancel')}</button><button class="btn red" data-k="ok">${t('broke')}</button></div>`,
    async (k, b, close) => {
      if (k === 'x') return close();
      if (k.startsWith('p:')) { st.part = st.part === k.slice(2) ? '' : k.slice(2); return draw(); }
      if (k === 'note') return pickText(t('bdNote'), st.note, v => { st.note = v; draw(); });
      if (k === 'ok') {
        close();
        let photo = '';
        if (st.photo) { try { photo = await DB.photo(await U.shrink(st.photo, DB.live ? 1280 : 640)); } catch (e) { toast(t('failed'), true); } }
        const bd = { id: uid('bd'), machine_id: mid, date: S.date, start: nowHM(), end: '', part: st.part, note: st.note, photo, reported_by: S.me.id, reported_name: S.me.name, status: 'open', created_at: new Date().toISOString() };
        S.bds.push(bd); render(); await save('breakdowns', bd, t('saved'));
      }
    });
  draw();
  document.getElementById('ovl').onchange = e => { if (e.target.id === 'bdph' && e.target.files[0]) { st.photo = e.target.files[0]; draw(); } };
}

/* 全局点击 / 输入 */
document.addEventListener('click', e => {
  const b = e.target.closest('[data-a]');
  if (!b || b.disabled || b.closest('#ovl')) return;
  const fn = A[b.dataset.a] || SCAN.actions[b.dataset.a];
  if (fn) { if (b.dataset.a === 'apSel') e.stopPropagation(); fn(b.dataset.v, b, e); }
});
document.addEventListener('input', e => {
  const el = e.target;
  if (el.id === 'bq') { S.bf.q = el.value; const g = $('#mgrid'); if (g) { render(); } return; }
  if (el.id === 'mq') { S.mQ = el.value; render(); return; }
  if (el.id === 'bdq') { S.bdQ = el.value; S.bdMid = ''; render(); return; }
  if (el.id === 'bkq') { S.bkQ = el.value; render(); return; }
  if (el.id === 'bkaq') { S.bkAQ = el.value; render(); return; }
  if (el.id === 'pq') { S.pQ = el.value; render(); return; }
  if (el.dataset.b) { const [o, k] = el.dataset.b.split('.'); if (S[o]) { S[o][k] = el.value; if (k === 'rate' && $("#rateh-" + o)) $("#rateh-" + o).textContent = rateH(S[o]).toFixed(2) + ' /h'; lpoAuto(o, k); } }
});
document.addEventListener('change', e => {
  if (e.target.id === 'opph' && e.target.files[0]) { S.opPhoto = e.target.files[0]; render(); return; }
  const el = e.target;
  if (el.id === 'mxl' && el.files[0]) { importMachines(el.files[0]); el.value = ''; return; }
  if (el.dataset.b && el.tagName === 'SELECT') { const [o, k] = el.dataset.b.split('.'); if (S[o]) { S[o][k] = el.value; if (k === 'hire' && $("#rateh-" + o)) $("#rateh-" + o).textContent = rateH(S[o]).toFixed(2) + ' /h'; lpoAuto(o, k); } }
});
/* 手指抬起立即算点击，避免连点放大（微信浏览器也适用） */
let tx = 0, ty = 0, moved = false;
document.addEventListener('touchstart', e => { const p = e.touches[0]; tx = p.clientX; ty = p.clientY; moved = false; }, { passive: true });
document.addEventListener('touchmove', e => { const p = e.touches[0]; if (Math.abs(p.clientX - tx) > 10 || Math.abs(p.clientY - ty) > 10) moved = true; }, { passive: true });
document.addEventListener('touchend', e => { const el = e.target.closest('button,label'); if (!el || moved || el.disabled || el.tagName === 'LABEL') return; e.preventDefault(); el.click(); }, { passive: false });

/* ---------- 登录 ---------- */
async function loginView() {
  $('#tabs').style.display = 'none'; $('#who').textContent = ''; $('#lang').textContent = U.lang() === 'zh' ? 'EN' : '中文'; drawTheme();
  document.body.classList.remove('office');
  const app = $('#app');
  if (!DB.live) {
    const roles = ['foreman', 'se', 'mechanic', 'admin'];
    const scanNote = qm ? `<div class="warn" style="margin:0 0 12px">${T(`扫到了机械 ${esc(qm)}：先选你是谁，登录后直接打开这台机械`, `Scanned ${esc(qm)}: pick who you are, then it opens`)}</div>` : '';
    app.innerHTML = `<div class="login" style="max-width:640px"><h2>${t('pickUser')}</h2>${scanNote}` + roles.map(r => `<h3 class="grp">${t('role_' + r)}</h3><div class="grid">${SEED.people.filter(p => p.role === r).map(p => `<button class="tile" data-l="${esc(p.id)}">${esc(p.name)}</button>`).join('')}</div>`).join('')
      + `<h3 class="grp">${T('扫码演示：点一台机械，相当于用手机扫它的二维码（工长 / SE 登录后可以开始、结束）', 'Scan demo: tap a machine = scanning its QR (foremen / SEs can start and finish)')}</h3><div class="grid sm">${SEED.machines.map(m => `<a class="tile" style="text-decoration:none;color:inherit;text-align:center" href="?m=${encodeURIComponent(m.reg)}">${esc(m.reg)}</a>`).join('')}</div>`
      + `<div class="demobox"><h3 class="grp">${T('演示数据', 'Demo data')}<small>${T('只存在这台设备的浏览器里，不影响真实数据', 'Kept in this browser only')}</small></h3><div class="dgrid">
        <button data-l="__sample"><b>${T('生成今天和昨天', 'Today + yesterday')}</b><small>${T('用来试核对、审核', 'To try checking and approving')}</small></button>
        <button data-l="__month"><b>${T('生成一个月', 'One month')}</b><small>${T('上个月整月 + 本月至今', 'Last month + this month to date')}</small></button>
        <button data-l="__reset" class="red"><b>${T('清空演示数据', 'Reset demo data')}</b><small>${T('删掉这台设备上的全部演示记录', 'Delete all demo records here')}</small></button></div></div></div>`;
    app.onclick = async e => { const b = e.target.closest('[data-l]'); if (!b) return; if (b.dataset.l === '__reset') { if (!confirm(T('清空这台设备上的全部演示数据？', 'Delete all demo data on this device?'))) return; DB.resetDemo(); location.reload(); return; } if (b.dataset.l === '__sample') { await DEMO.fill(); toast(T('已生成今天和昨天的演示数据', 'Sample data created')); return; }
      if (b.dataset.l === '__month') { b.disabled = true; const n = await DEMO.fillMonth(); b.disabled = false; toast(T(`已生成一个月的演示数据（${n} 张工时单）`, `One month of sample data created (${n} timesheets)`)); return; } await DB.login(b.dataset.l); app.onclick = null; start(); };
    return;
  }
  if (await DB.needsBootstrap()) return bootstrapView();
  const st = { u: qu || localStorage.getItem('mts_user') || '', p: '', busy: false };
  const draw = (err) => {
    app.innerHTML = `<div class="login"><h2>${T('登录', 'Log in')} · ${T('Log in', '登录')}</h2>
      <div class="lcard"><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true" style="color:var(--icon);flex:none"><path d="M3 7V4h3M21 7V4h-3M3 17v3h3M21 17v3h-3M7 12h10"/></svg><span><b>${T('用手机相机扫登录卡', 'Scan your login card')}</b><small>${T('扫码后自动填好用户名，不用打字', 'Your username fills in by itself')}</small></span></div>
      <button class="lcard ${st.u ? 'on' : ''}" data-l="u"><span class="av">${esc((st.u || '?').slice(0, 2).toUpperCase())}</span><span style="flex:1"><b>${esc(st.u || T('输入用户名', 'Enter username'))}</b><small>${t('username')}</small></span><span style="color:var(--icon);font-size:13px">${T('更改', 'Change')}</span></button>
      <div style="text-align:center;font-size:14px;color:var(--mut)">${T('输入 6 位 PIN', 'Enter your 6-digit PIN')}</div>
      <div class="pins">${[0, 1, 2, 3, 4, 5].map(i => `<i class="${i < st.p.length ? 'on' : ''}"></i>`).join('')}</div>
      ${err ? `<p class="err" style="margin:0">${esc(err)}</p>` : ''}
      <div class="keys">${['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'].map(k => `<button data-l="k${k}" ${k ? '' : 'disabled'} aria-label="${k === '⌫' ? t('del') : k}">${k}</button>`).join('')}</div>
      <p class="hint" style="text-align:center">${T('忘了 PIN？找机械调度员重置', 'Forgot your PIN? Ask the equipment dispatcher')}</p></div>`;
  };
  draw();
  app.onclick = async e => {
    const b = e.target.closest('[data-l]'); if (!b || b.disabled || st.busy) return; const k = b.dataset.l;
    if (k === 'u') return pickText(t('username'), st.u, v => { st.u = v.toLowerCase().trim(); draw(); });
    if (k === 'k⌫') { st.p = st.p.slice(0, -1); return draw(); }
    if (k[0] === 'k' && st.p.length < 6) { st.p += k.slice(1); draw(); }
    if (st.p.length === 6) {
      if (!st.u) { st.p = ''; return draw(T('先填用户名', 'Enter your username first')); }
      st.busy = true;
      try { await DB.login(st.u, st.p); localStorage.setItem('mts_user', st.u); app.onclick = null; start(); }
      catch (err) { st.p = ''; st.busy = false; draw(err.code === 'noprofile' ? t('noProfile') : t('loginFail')); }
    }
  };
}
function bootstrapView() {
  const app = $('#app'); const st = { u: '', n: '', p: '' };
  const draw = () => { app.innerHTML = `<div class="login"><h2>${T('第一次使用：创建管理员账号', 'First use: create the admin account')}</h2>
    <button class="fld" data-l="u"><span>${t('username')}</span><b>${esc(st.u || '—')}</b></button><button class="fld" data-l="n"><span>${T('姓名', 'Name')}</span><b>${esc(st.n || '—')}</b></button>
    <button class="fld" data-l="p"><span>${t('pin')}</span><b>${st.p ? '••••••' : '—'}</b></button>
    <button class="btn go wide" data-l="go" ${st.u && st.n && st.p.length >= 6 ? '' : 'disabled'}>${t('save')}</button></div>`; };
  draw();
  app.onclick = async e => {
    const b = e.target.closest('[data-l]'); if (!b || b.disabled) return; const k = b.dataset.l;
    if (k === 'u') return pickText(t('username'), st.u, v => { st.u = v.toLowerCase().replace(/[^a-z0-9._-]/g, ''); draw(); });
    if (k === 'n') return pickText(T('姓名', 'Name'), st.n, v => { st.n = v; draw(); });
    if (k === 'p') return pickNum(t('pin'), '', v => { st.p = String(v).replace(/\D/g, '').slice(0, 6); draw(); });
    if (k === 'go') { try { await DB.bootstrap(st.u, st.n, st.p); localStorage.setItem('mts_user', st.u); app.onclick = null; start(); } catch (err) { toast(err.message || t('failed'), true); } }
  };
}

/* ---------- 扫码填写：操作手不登录，扫机械上的二维码（?m=车牌）+ 这台机械的 4 位 PIN ---------- */
function applyOp(r) {
  const m = r.machine;
  S.opMode = true; S.machines = [m]; S.people = r.foremen || [];
  applySettings(r.settings);
  S.me = { id: 'op:' + m.id, name: m.operator_name || T('操作手', 'Operator'), role: 'operator' };
  S.opM = m.id; S.ts = r.ts || []; S.recent = S.ts; S.mts = S.ts; S.bds = r.bds || [];
  if (!S.date || S.date > today()) S.date = today();
  S.loadedAt = nowHM();
}
async function opStart(pinTry, err) {
  document.body.classList.remove('office'); $('#tabs').style.display = 'none'; drawTheme();
  const key = 'mts_mpin_' + qm, pin = pinTry || localStorage.getItem(key) || '';
  if (!pin) return opPinView(err || '');
  try {
    const r = await DB.opLoad(qm, pin);
    localStorage.setItem(key, pin);
    applyOp(r); S.tab = 'op'; S.date = today(); window.scrollTo(0, 0); render();
  } catch (e) {
    console.error(e); localStorage.removeItem(key);
    const msg = { pin: T('PIN 不对，请再试一次', 'Wrong PIN, try again'), nopin: T('这台机械还没设置 PIN，请联系机械调度员', 'No PIN set for this machine. Ask the equipment dispatcher.'), nomachine: T('找不到这台机械（可能已退场），请联系机械调度员', 'Machine not found (maybe off hire). Ask the equipment dispatcher.'), tries: T('PIN 错太多次，请 15 分钟后再试', 'Too many wrong PINs. Try again in 15 minutes.') }[e.code] || t('failed');
    opPinView(msg);
  }
}
function opPinView(err) {
  const app = $('#app'); let p = '';
  $('#who').textContent = qm; $('#lang').textContent = U.lang() === 'zh' ? 'EN' : '中文';
  const draw = e2 => {
    app.innerHTML = `<div class="login"><div><div class="lbl" style="margin:0">${T('机械', 'Machine')}</div><div class="mono" style="font-size:34px;font-weight:600;line-height:1.1">${esc(qm)}</div></div>
      <div style="font-size:16px">${T('输入这台机械的 4 位 PIN', "Enter this machine's 4-digit PIN")}</div>
      <div class="pins">${[0, 1, 2, 3].map(i => `<i class="${i < p.length ? 'on' : ''}"></i>`).join('')}</div>
      ${e2 ? `<p class="err" style="margin:0">${esc(e2)}</p>` : ''}
      <div class="keys">${['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'].map(k => `<button data-p="${k}" ${k ? '' : 'disabled'} aria-label="${k === '⌫' ? t('del') : k}">${k}</button>`).join('')}</div>
      <p class="hint" style="text-align:center">${T('PIN 问机械调度员。这台手机会记住，下次扫码直接进入。', 'Ask the equipment dispatcher for the PIN. This phone remembers it.')}</p>
      <a class="linkb" style="text-align:center" href="${esc(location.pathname)}">${T('办公人员登录', 'Office staff log in')} ›</a></div>`;
  };
  draw(err);
  app.onclick = e => {
    const b = e.target.closest('[data-p]'); if (!b || b.disabled) return;
    const k = b.dataset.p;
    if (k === '⌫') p = p.slice(0, -1); else if (p.length < 4) p += k;
    draw();
    if (p.length === 4) { app.onclick = null; opStart(p); }
  };
}

async function start() {
  S.me = DB.me();
  if (!S.me) return loginView();
  if (!localStorage.getItem('mts_lang') && S.me.lang) U.setLang(S.me.lang);
  S.tab = S.tour ? S.tour.tab : ''; S.date = today();
  if (S.tour && S.tour.sub && S.tour.tab === 'bookd') S.bkTab = S.tour.sub;
  try { await loadBase(); } catch (e) { console.error(e); toast(t('failed'), true); }
  if (S.me.role === 'operator') S.tab = 'op';
  window.scrollTo(0, 0);
  await loadDay();
  if (S.me && ['mechanic', 'admin', 'se'].includes(S.me.role)) loadMx(true);
  /* 演示链接：直接打开指定页面（月度导出要先加载，成本分析报告再自动打开） */
  const tr = S.tour; S.tour = null;
  if (tr && tr.rpt && isAdmin()) { S.tab = 'cost'; COST._C.view = 'code'; }
  if (tr && S.tab === 'export') { EXPORT._E.loaded = ''; await EXPORT.load(S); render(); }
  if (tr && S.tab === 'cost') { if (tr.sub) COST._C.view = tr.sub; COST._C.loaded = ''; await COST.load(S); render(); }
}
$('#lang').onclick = () => { U.setLang(U.lang() === 'zh' ? 'en' : 'zh'); S.me ? render() : loginView(); };
$('#thL').onclick = () => { U.setTheme('light'); drawTheme(); };
$('#thD').onclick = () => { U.setTheme('dark'); drawTheme(); };
$('#who').onclick = () => { if (!S.me) return;
  if (S.opMode) return sheet(`<h3>${esc(qm)}</h3><p class="hint">${T('换一台机械：直接扫那台机械上的二维码。', 'Other machine: scan the QR code on that machine.')}</p><div class="brow"><button class="btn" data-k="x">${t('cancel')}</button><button class="btn redo" data-k="forget">${T('这台手机不再记住 PIN', 'Forget PIN on this phone')}</button></div>`, (k, b, close) => { close(); if (k === 'forget') { localStorage.removeItem('mts_mpin_' + qm); location.reload(); } }); sheet(`<h3>${esc(S.me.name)}</h3><p class="hint">${t('role_' + S.me.role)}</p><div class="brow"><button class="btn" data-k="x">${t('cancel')}</button><button class="btn red" data-k="out">${t('logout')}</button></div>`, async (k, b, close) => { close(); if (k === 'out') { await DB.logout(); S.me = null; loginView(); } }); };
let rz, lastWide = wide(); window.addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { if (wide() !== lastWide) { lastWide = wide(); S.me && !document.querySelector('#ovl .ov') && render(); } }, 200); });
const idle = () => S.me && !document.querySelector('#ovl .ov') && !(document.activeElement && ['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement.tagName));
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && idle() && !S.fmOpen && !S.apEdit && !S.bfd) loadDay(true); });
setInterval(() => { if (document.visibilityState === 'visible' && idle() && S.tab === 'board' && S.date === today()) loadDay(true); }, 60000);

/* ---------- 演示数据（只在演示模式下用）：生成今天和昨天的记录，方便看界面 ---------- */
window.DEMO = {
  async fill() {
    const d0 = today(), d1 = shift(d0, -1), iso = new Date().toISOString();
    const P = { am: ['06:30', '11:30'], pm: ['13:00', '18:00'], nt: ['', ''] };
    const mk = (date, id, st, segs, extra = {}) => ({ id: date + '_' + id, date, machine_id: id, operator_name: '', ...JSON.parse(JSON.stringify(P)), meter: ['', ''], status: st, segs: segs.map(s => ({ id: uid('sg'), ...s })), submitted_at: st === 'open' ? undefined : iso, ...extra });
    const ok = (fm, cat, more = {}) => ({ foreman: fm, cat, ok_by: fm, ok_at: iso, ...more });
    const list = [
      mk(d0, '29768', 'open', [{ from: '06:30', zone: 'Z02', ...ok('nabeel', '1016-SWD-02', { road: 'ROAD 4', part: 'PART-03' }) }, { from: '09:00', zone: 'STORE', ...ok('cao', '3014-6-P') }, { from: '13:00', zone: 'Z02', foreman: 'nabeel' }]),
      mk(d0, '99286', 'open', [{ from: '06:30', zone: 'Z02', foreman: 'nabeel' }]),
      mk(d0, '79190', 'open', [{ from: '06:30', zone: 'P4A', foreman: 'rizwan' }, { from: '14:00', zone: 'P3B', foreman: 'nabeel' }]),
      mk(d0, '18273', 'open', [{ from: '06:30', zone: 'Z01', foreman: 'cao' }]),
      mk(d0, '92934', 'open', [{ zone: 'Z01', foreman: 'cao', n: 3 }, { zone: 'STORE', foreman: 'nabeel', n: 1 }]),
      mk(d0, '16714', 'open', [{ from: '06:30', to: '12:00', zone: 'PRECAST', foreman: 'cao' }]),
      mk(d0, '32560', 'open', [{ from: '07:00', to: '10:30', zone: 'Z02', foreman: 'rizwan' }]),
      mk(d0, '11742', 'open', [{ from: '06:30', to: '08:30', zone: 'STORE', foreman: 'cao' }]),
      mk(d0, '81317', 'open', [{ from: '07:30', to: '11:30', zone: 'P4A', foreman: 'rizwan' }]),
      mk(d0, '18173', 'open', [{ from: '10:00', zone: 'PRECAST', foreman: 'cao', over: { bk: 'bk_demo12', by: 'rizwan', from: '09:00', to: '15:00', reason: '吊预制件，急用，打电话 Rizwan 没接' } }]),
      mk(d0, 'SW-214', 'open', [{ from: '06:30', zone: 'Z02', foreman: 'rizwan' }]),
      mk(d0, 'SW-215', 'open', [{ from: '06:30', to: '09:00', zone: 'Z02', foreman: 'nabeel' }]),
      mk(d0, 'SG-266', 'open', [{ from: '08:30', zone: 'STORE', foreman: 'rizwan' }], { arrive: '08:00', am: ['08:00', '11:30'] }),
      mk(d0, 'SB-19', 'open', [{ from: '06:30', to: '09:00', zone: 'PRECAST', ...ok('cao', 'OTHER', { catNote: '钢筋加工' }) }]),
      mk(d1, '29768', 'checked', [{ from: '06:30', zone: 'Z02', ...ok('nabeel', '1016-SWD-02') }, { from: '13:00', zone: 'Z02', ...ok('nabeel', '1016-EW-01') }]),
      mk(d1, '92934', 'checked', [{ zone: 'Z01', ...ok('cao', '3014-7-P'), n: 3 }, { zone: 'STORE', ...ok('nabeel', '3014-6-P'), n: 1 }]),
      mk(d1, '11742', 'checked', [{ from: '06:30', zone: 'STORE', ...ok('cao', '3014-6-P') }]),
      mk(d1, 'SB-19', 'checked', [{ from: '06:30', zone: 'PRECAST', ...ok('cao', 'OTHER', { catNote: '钢筋加工' }) }]),
      mk(d1, '79190', 'submitted', [{ from: '06:30', zone: 'P4A', foreman: 'rizwan' }, { from: '14:00', zone: 'P3B', ...ok('nabeel', '1016-EW-03') }], { pm: ['13:00', '19:00'], ot: 'ot1' }),
      mk(d1, '16714', 'submitted', [{ from: '06:30', zone: 'PRECAST', foreman: 'cao' }]),
      mk(d1, '18273', 'returned', [{ from: '06:30', zone: 'Z01', foreman: 'cao' }], { return_reason: '下午下班时间写错了，实际 17:00 走的 / PM finish time is wrong, you left at 17:00', returned_by: 'mao', returned_at: iso }),
      mk(d1, '99286', 'checked', [{ from: '06:30', zone: 'Z02', ...ok('nabeel', '1016-EW-01') }]),
      mk(d1, '32560', 'checked', [{ from: '06:30', zone: 'Z02', ...ok('rizwan', '1016-EW-03') }]),
      mk(d1, 'SW-214', 'checked', [{ from: '06:30', zone: 'Z02', ...ok('rizwan', '3014-9-P') }])
    ];
    list.forEach(x => { const m = SEED.machines.find(y => y.id === x.machine_id); x.operator_name = m ? m.operator_name : ''; this.norm(x, x.date === d0 && x.status === 'open'); });
    for (const x of list) await DB.put('timesheets', x);
    /* 预约：今天到后天，含两处冲突 */
    const d2 = shift(d0, 1), d3 = shift(d0, 2), at = (h, d = 0) => shift(d0, d - 1) + 'T' + h + ':00.000Z';
    /* 今天的演示预约跟着现在的时间走（整点，限制在上班时间内），什么时候打开都能看到 */
    const rel = dm => { const n = new Date(), v = Math.max(390, Math.min(1080, Math.floor((n.getHours() * 60 + n.getMinutes() + dm) / 60) * 60)); return String(Math.floor(v / 60)).padStart(2, '0') + ':' + String(v % 60).padStart(2, '0'); };
    const bk = (id, mid, date, from, to, zone, by, st, a, cat = '') => ({ id: 'bk_demo' + id, machine_id: mid, date, from, to, zone, cat, by, at: a, status: st });
    const books = [
      bk(1, '29768', d0, '07:00', '10:00', 'Z01', 'nabeel', 'ok', at('08:00', -1), '1016-SEW-01'), bk(2, '29768', d0, '13:00', '17:00', 'P3B', 'mao', 'ok', at('09:00', -1)),
      bk(3, '79190', d0, '08:00', '12:00', 'Z02', 'cao', 'ok', at('10:00', -1), '1016-SWD-02'), bk(4, '29768', d2, '06:30', '11:30', 'P4A', 'rizwan', 'ok', at('13:05', 0), '1016-EW-01'),
      bk(5, '29768', d2, '09:00', '12:00', 'Z02', 'cao', 'wait', at('11:58', 1), '1016-SEW-02'), bk(6, '79190', d3, '06:30', '12:00', 'Z01', 'nabeel', 'ok', at('04:12', 1), '1016-EW-01'),
      bk(7, '79190', d3, '10:00', '14:00', 'P4A', 'rizwan', 'wait', at('10:40', 1), '3014-6-P'), bk(8, '79190', d2, '08:00', '18:00', 'P3B', 'mao', 'ok', at('06:00', 1)),
      bk(9, '16714', d2, '13:00', '17:00', 'Z02', 'cao', 'ok', at('07:30', 1)), bk(10, '18273', d3, '07:00', '11:00', 'Z01', 'nabeel', 'ok', at('09:10', 1)),
      bk(11, 'SW-217', d0, rel(-120), rel(180), 'Z01', 'nabeel', 'ok', at('15:20', -1)), bk(12, '18173', d0, '09:00', '15:00', 'P4A', 'rizwan', 'ok', at('16:40', -1)), bk(13, '16714', d0, rel(-60), rel(180), 'Z02', 'cao', 'ok', at('18:10', -1), '1016-EW-01')
    ];
    for (const b of books) await DB.put('bookings', b);
    const bds = [
      { id: 'bd_demo1', machine_id: '99286', date: d0, start: '08:10', end: '', part: 'hydraulic', note: '液压油管爆裂，等供应商派技工', photo: '', reported_by: 'rasab', status: 'open', created_at: iso },
      { id: 'bd_demo2', machine_id: '29768', date: d0, start: '10:00', end: '11:00', part: 'engine', note: '水温报警，停机检查', photo: '', reported_by: 'saifoor', status: 'pending', created_at: iso },
      { id: 'bd_demo3', machine_id: '16714', date: d1, start: '13:00', end: '15:30', part: 'tyre', note: '右前轮漏气，现场更换', photo: '', reported_by: 'mehmood', status: 'pending', created_at: iso },
      { id: 'bd_demo4', machine_id: '29768', date: d1, start: '09:00', end: '10:00', part: 'hydraulic', note: '', photo: '', reported_by: 'saifoor', status: 'confirmed', hours: 1, confirmed_by: 'mech', created_at: iso }
    ];
    for (const b of bds) await DB.put('breakdowns', b);
    localStorage.setItem('mts_demo_day', d0); localStorage.setItem('mts_demo_v', DEMO_V);
  },
  /* 演示数据改成扫码填报的样子：每段有开始 / 结束，工长自己报的段就是已确认；还在用的保持进行中 */
  norm(ts, keepRunning) {
    const m = SEED.machines.find(y => y.id === ts.machine_id) || {}, end = ts.pm[1] || '18:00', segs = (ts.segs || []).slice().sort((a, b) => mins(a.from || '06:30') - mins(b.from || '06:30'));
    const CATS = ['1016-SWD-02', '1016-SEW-02', '1016-RP-02', '3014-6-P', '1016-EW-01', '1016-ELE-01'];
    segs.forEach((sg, k) => { sg.foreman = sg.foreman || m.foreman || 'cao'; if (!sg.cat && ts.machine_id !== '18273') sg.cat = CATS[(k + ts.machine_id.length) % CATS.length]; sg.from = sg.from || ts.am[0] || '06:30'; sg.ok_by = sg.ok_by || sg.foreman; sg.ok_at = sg.ok_at || new Date().toISOString();
      const nx = segs[k + 1]; sg.to = nx ? (nx.from || end) : (sg.to || (keepRunning ? undefined : end)); if (sg.to === undefined) delete sg.to; });
    /* 今天的演示：还没到时间的段不显示，结束时间还没到的段算正在干 */
    if (ts.date === today()) { const n = nowMin(); while (segs.length > 1 && mins(segs[segs.length - 1].from) > n) segs.pop();
      const last = segs[segs.length - 1]; if (last && last.to && mins(last.to) > n && mins(last.from) <= n) { delete last.to; keepRunning = true; } }
    ts.segs = segs;
    ts.status = keepRunning && segs.some(sg => !sg.to) ? 'open' : ts.status === 'approved' ? 'approved' : segs.length ? 'checked' : ts.status;
    return ts;
  },
  /* 上个月整月 + 本月到前天：每台在场机械每天一张工时单，大多已审核 */
  async fillMonth() {
    await this.fill();
    const d0 = today(), iso = new Date().toISOString();
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, pick = a => a[Math.floor(rnd() * a.length)];
    const fms = ['cao', 'nabeel', 'rizwan', 'mao'], zones = L.zones.map(z => z.id);
    const cats = L.work.flatMap(g => g.items).filter(i => i.code).map(i => i.id);
    const ms = await DB.list('machines');   /* 按进场 / 退场日期出记录 */
    const home = Object.fromEntries(ms.map((m, k) => [m.id, { fm: fms[k % 4], zone: zones[k % zones.length] }]));
    const out = [], bds = [];
    const [y, mo] = d0.split('-').map(Number), start = new Date(Date.UTC(mo === 1 ? y - 1 : y, (mo + 10) % 12, 1)).toISOString().slice(0, 10);
    for (let date = start; date <= shift(d0, -2); date = shift(date, 1)) {
      const rest = isRest(date), age = Math.round((new Date(d0) - new Date(date)) / 864e5);
      for (const m of ms) {
        if ((m.on_date && date < m.on_date) || (m.off_date && date > m.off_date)) continue;
        const low = ['SB-19', 'FC12', '17392', 'SW-215', '59509'].includes(m.id);   /* 演示：几台用得少的机械，成本分析里看闲置 */
        if (rest && rnd() > 0.3) continue;
        if (!rest && rnd() < (low ? 0.4 : 0.06)) {   /* 没干活的日子：大多已处理（整天待命 / 操作手没来），少数留着待补报 */
          const r = rnd(), base = { id: date + '_' + m.id, date, machine_id: m.id, operator_name: m.operator_name || '', nt: ['', ''], meter: ['', ''], segs: [], submitted_at: iso, filled_by: 'mech' };
          if (age > 3 && r < 0.55) out.push({ ...base, am: ['06:30', '11:30'], pm: ['13:00', '18:00'], arrive: '06:30', standby_day: true, status: age >= 4 ? 'approved' : 'checked', se_id: 'mao', approved_at: iso });
          else if (age > 3 && r < 0.85) out.push({ ...base, am: ['', ''], pm: ['', ''], status: 'idle', no_op: true });
          continue;
        }
        const h = home[m.id], ok = (fm, more = {}) => ({ id: uid('sg'), foreman: fm, cat: pick(cats), ok_by: fm, ok_at: iso, ...more });
        let segs;
        if (m.by_trip) { const n = 4 + Math.floor(rnd() * 5), k = Math.floor(rnd() * n); segs = [ok(h.fm, { zone: h.zone, n: n - k })]; if (k) segs.push(ok(pick(fms), { zone: pick(zones), n: k })); }
        else { segs = [ok(h.fm, { from: '06:30', zone: h.zone })]; if (rnd() < 0.25) segs.push(ok(pick(fms), { from: pick(['09:00', '10:00', '14:00', '15:00']), zone: pick(zones) }));
          const last = segs[segs.length - 1]; if (rnd() < (low ? 0.5 : 0.2)) last.to = pick(['15:00', '15:30', '16:00', '16:30'].filter(x => !last.from || x > last.from)) || undefined; if (!last.to) delete last.to; }
        const ts = { id: date + '_' + m.id, date, machine_id: m.id, operator_name: m.operator_name || '', am: ['06:30', '11:30'], pm: ['13:00', rnd() < 0.15 ? pick(['19:00', '20:00']) : '18:00'], nt: ['', ''], meter: ['', ''],
          status: age >= 4 ? 'approved' : 'checked', segs, submitted_at: iso };
        if (ts.pm[1] !== '18:00') ts.ot = 'ot1';
        if (age >= 4) { ts.se_id = 'mao'; ts.approved_at = iso; }
        out.push(ts);
        if (!m.by_trip && rnd() < 0.05) { const st = pick(['08:00', '09:30', '14:00', '15:00']), hrs = 1 + Math.floor(rnd() * 3);
          bds.push({ id: 'bdm_' + date + '_' + m.id, machine_id: m.id, date, start: st, end: String(Math.floor((mins(st) + hrs * 60) / 60)).padStart(2, '0') + st.slice(2), part: pick(L.bdParts).id, note: '', photo: '', reported_by: 'op:' + m.id, status: 'confirmed', hours: hrs, confirmed_by: 'mech', created_at: iso }); }
      }
    }
    out.forEach(x => this.norm(x, false));
    if (DB.putMany) { await DB.putMany('timesheets', out); await DB.putMany('breakdowns', bds); }
    else { for (const x of out) await DB.put('timesheets', x); for (const b of bds) await DB.put('breakdowns', b); }
    return out.length;
  }
};

/* ================= 扫码填报 + 预约（原 scan.js） ================= */
/* 工长扫码填报 + 预约机械
   - 扫机械二维码（?m=车牌）→ 已登录的工长 / SE 直接进入这台机械：开始工作（区域 + 工作内容）/ 结束工作 / 改为给我干 / 机器坏了
   - 预约：三天内，先约先得；和别人重叠也能约，标"待协调"，由机械调度员调整日期、时间、机械后确认
   依赖 app.js 里的全局：S, A, T, t, esc, render, toast, save, saveTs, tsOf, mach, owner, pname, zoneName, pickZone, pickWork, pickTime, pickOne, sheet, uid, nowHM, today, shift, fmtDate, mins, foremen, L, U, DB */
const SCAN = window.SCAN = (() => {
  const RUNNING = sg => !sg.to;
  const canScan = () => S.me && ['foreman', 'se', 'admin'].includes(S.me.role);
  const dayEnd = ts => (ts.nt && ts.nt[1]) || (ts.pm && ts.pm[1]) || (ts.am && ts.am[1]) || L.defaultBlocks.pm[1];
  /* 中文机型别名：搜「挖机」也能找到 Excavator */
  const ZH = [[/excavator/i, '挖机 挖掘机'], [/wheel loader|loader/i, '装载机 铲车'], [/back hoe/i, '挖掘装载机 两头忙'], [/crane/i, '吊车 汽车吊'], [/hiab/i, '随车吊'], [/roller/i, '压路机'], [/grader/i, '平地机'],
    [/water tanker/i, '水车 洒水车'], [/diesel tanker/i, '油罐车 油车'], [/generator/i, '发电机'], [/pump/i, '水泵 抽水泵'], [/telehandler/i, '伸缩臂叉车 叉车'], [/bar bending/i, '弯筋机 钢筋'], [/vibrator/i, '振动棒']];
  const zhType = m => (ZH.find(([re]) => re.test(m.type || '')) || [0, ''])[1];
  const typeLabel = m => U.lang() === 'zh' && zhType(m) ? `${zhType(m).split(' ')[0]} · ${m.type}` : m.type;

  /* ---------- 工时单：先读最新的再改，避免两个人同时扫码互相覆盖 ---------- */
  async function fresh(mid) {
    const d = today();
    try { const got = (await DB.list('timesheets', { date: d, machine_id: mid }))[0]; if (got) { const i = S.ts.findIndex(x => x.id === got.id); if (i >= 0) S.ts[i] = got; else S.ts.push(got); return got; } } catch (e) { console.error(e); }
    const have = S.ts.find(x => x.machine_id === mid && x.date === d); if (have) return have;
    const m = mach(mid), b = L.defaultBlocks;
    return { id: d + '_' + mid, date: d, machine_id: mid, operator_name: m.operator_name || '', am: [...b.am], pm: [...b.pm], nt: [...(b.nt || ['', ''])], meter: ['', ''], status: 'open', segs: [] };
  }
  const running = ts => (ts && ts.segs || []).filter(RUNNING);
  const curSeg = ts => running(ts).sort((a, b) => mins(a.from) - mins(b.from)).pop() || null;
  function closeSeg(ts, sg, hm, why) {
    sg.to = hm; if (why) sg.ended = why;
    if (mins(hm) > mins(ts.pm[1] || '00:00')) ts.pm[1] = hm;              /* 下班后才结束：算加班 */
  }
  function settle(ts) { ts.status = running(ts).length ? 'open' : (ts.segs.length ? 'checked' : 'open'); }

  /* 过去的日子 / 今天已过下班：还没结束的段按下班时间自动结束（只在内存里，SE 审核时一起保存），并标出来给调度员核实 */
  function autoClose(list) {
    const d = today(), now = nowHM();
    for (const ts of list || []) {
      const end = dayEnd(ts);
      if (!(ts.date < d || (ts.date === d && mins(now) >= mins(end)))) continue;
      let hit = false;
      for (const sg of ts.segs || []) if (!sg.n && RUNNING(sg) && !mach(ts.machine_id)?.by_trip) { sg.to = mins(sg.from) < mins(end) ? end : sg.from; sg.auto = true; hit = true; }
      if (hit && ts.status === 'open') ts.status = 'checked';
    }
  }

  /* ---------- 扫码页 ---------- */
  /* 扫码那一刻，这台机械和预约的关系 */
  const bkLive = b => b && b.status !== 'cancelled';
  function bkCtx(m, ts) {
    const d = today(), n = mins(nowHM()), me = S.me && S.me.id;
    const bs = (S.books || []).filter(b => bkLive(b) && b.machine_id === m.id && b.date === d);
    const at = b => mins(b.from) <= n && n < mins(b.to);
    return { myNow: bs.find(b => b.by === me && at(b)), otherNow: bs.find(b => b.by !== me && at(b)),
      soon: bs.filter(b => b.by !== me && mins(b.from) > n && mins(b.from) - n <= 60).sort((a, b) => a.from.localeCompare(b.from))[0],
      of: who => bs.find(b => b.by === who && at(b)) };
  }
  const callBtns = who => { const p = S.people.find(x => x.id === who) || {}, wa = waNo(p.phone);
    return p.phone ? `<div class="sccall"><a class="btn" href="tel:${esc(String(p.phone).replace(/\s/g, ''))}">☎ ${T('打电话给', 'Call')} ${esc(short(pname(who)))}</a>${wa ? `<a class="btn wa" href="https://wa.me/${wa}" target="_blank" rel="noopener">WhatsApp</a>` : ''}</div>` : ''; };
  /* 占用别人预约的记录（看板「使用冲突」、预约人看到「被占用」） */
  function overUses(date) {
    const out = []; S.ts.filter(x => x.date === date).forEach(ts => (ts.segs || []).forEach(sg => { if (sg.over) out.push({ ts, sg, m: mach(ts.machine_id), bk: (S.books || []).find(b => b.id === sg.over.bk) }); })); return out;
  }
  /* 预约时间已经开始 30 分钟，预约人还没扫码用这台 */
  function noShows(all) {
    const d = today(), n = mins(nowHM());
    return (S.books || []).filter(b => b.status === 'ok' && b.date === d && mins(b.from) + 30 <= n && n < mins(b.to) && (all || !(b.snooze && mins(b.snooze) > n))).filter(b => {
      const ts = S.ts.find(x => x.machine_id === b.machine_id && x.date === d);
      return !(ts && (ts.segs || []).some(sg => (sg.foreman === b.by && mins(sg.to || nowHM()) > mins(b.from)) || (sg.over && sg.over.bk === b.id))); });
  }

  /* 预约页角标：待协调 + 使用冲突没查看 + 预约未使用 */
  const todoCount = () => conflicts().length + overUses(today()).filter(x => !x.sg.over.ack).length + noShows().length;
  /* 今天动态：使用冲突、预约未使用 */
  function vToday() {
    const d = today(), n = mins(nowHM()), ov = overUses(d), ns = noShows(true);
    const ended = (S.books || []).filter(b => b.status === 'ok' && b.date === d && mins(b.to) <= n).filter(b => { const ts = S.ts.find(x => x.machine_id === b.machine_id && x.date === d); return !(ts && (ts.segs || []).some(sg => (sg.foreman === b.by && (!sg.to || mins(sg.to) > mins(b.from)) && mins(sg.from) < mins(b.to)) || (sg.over && sg.over.bk === b.id))); });
    const reg = id => esc((mach(id) || {}).reg || id);
    let h = `<div class="lbl">⇄ ${T('使用冲突', 'Bookings used by someone else')} <span class="mut">${T('工长扫码时占用了别人的预约', 'A foreman scanned in during someone else\'s booking')}</span></div>`;
    h += ov.map(x => { const a = x.sg.over.ack;
      return `<div class="tdc ${a ? 'done' : 'vio'}"><div class="r1"><b>${esc(pname(x.sg.foreman))} ${T('占用了', 'used')} ${esc(pname(x.sg.over.by))} ${T('的预约', "'s booking")}</b><span class="mono">${reg(x.ts.machine_id)} · ${esc(x.sg.over.from)}–${esc(x.sg.over.to)}</span></div>
        <div class="r2">${T(`${x.sg.from} 开始用`, `used from ${x.sg.from}`)}${x.sg.to ? '–' + esc(x.sg.to) : ' · ' + T('还在用', 'still using')} · ${esc(zoneName(x.sg.zone))}${x.sg.over.reason ? ` · ${T('原因', 'reason')}：${esc(x.sg.over.reason)}` : ` · <span class="mut">${T('没写原因', 'no reason given')}</span>`}</div>
        ${a ? `<div class="r3 mut">✓ ${T('已知晓', 'Noted')} · ${esc(pname(a.by))} ${esc(String(a.at).slice(11, 16))}${a.note ? ' · ' + esc(a.note) : ''}</div>`
          : `<div class="r3">${callBtns(x.sg.foreman)}${callBtns(x.sg.over.by)}<span class="sp"></span><button class="btn go" data-a="ovAck" data-v="${esc(x.ts.id + '|' + x.sg.id)}">${T('已知晓', 'Noted')}</button></div>`}</div>`; }).join('') || `<p class="empty">${T('今天没有', 'None today')}</p>`;
    h += `<div class="lbl" style="margin-top:16px">⏱ ${T('预约未使用', 'Booked but not used')} <span class="mut">${T('预约开始 30 分钟还没扫码，预约不作废，由你决定', 'Not scanned 30 min after start — you decide')}</span></div>`;
    h += ns.map(b => { const sn = b.snooze && mins(b.snooze) > n;
      return `<div class="tdc ${sn ? 'done' : 'amb'}"><div class="r1"><b>${esc(pname(b.by))} ${T('约了', 'booked')} ${reg(b.machine_id)}</b><span class="mono">${esc(b.from)}–${esc(b.to)}</span></div>
        <div class="r2">${T(`已过 ${n - mins(b.from)} 分钟还没扫码`, `${n - mins(b.from)} min since start, not scanned`)} · ${esc(zoneName(b.zone))}${sn ? ` · ${T(`再等到 ${b.snooze}`, `waiting until ${b.snooze}`)}` : ''}</div>
        <div class="r3">${callBtns(b.by)}<span class="sp"></span>${sn ? '' : `<button class="btn" data-a="bkSnooze" data-v="${esc(b.id)}">${T('再等 30 分钟', 'Wait 30 min')}</button>`}<button class="btn redo" data-a="bkRelease" data-v="${esc(b.id)}">${T('释放预约', 'Release')}</button></div></div>`; }).join('') || `<p class="empty">${T('现在没有', 'None right now')}</p>`;
    if (ended.length) h += `<div class="lbl" style="margin-top:16px">${T('今天预约结束了也没用', 'Ended unused today')}</div>` + ended.map(b => `<div class="tdc done"><div class="r1"><b>${esc(pname(b.by))} ${T('约了', 'booked')} ${reg(b.machine_id)}</b><span class="mono">${esc(b.from)}–${esc(b.to)}</span></div><div class="r2 mut">${T('一直没扫码，记录留档', 'Never scanned — kept on record')}</div></div>`).join('');
    return h;
  }

  function view() {
    const m = S.machines.find(x => x.reg === S.scanReg || x.id === S.scanReg);
    if (!m) return `<div class="scanx"><p class="warn">${T('没找到这台机械：', 'Machine not found: ')}${esc(S.scanReg)}</p><button class="btn" data-a="scClose">${T('返回', 'Back')}</button></div>`;
    const d = today(), ts = S.ts.find(x => x.machine_id === m.id && x.date === d), cur = curSeg(ts), mine = cur && cur.foreman === S.me.id;
    const bd = S.bds.find(b => b.machine_id === m.id && b.status === 'open');
    const step = S.scStep || '';
    let h = `<div class="scanx"><div class="schd"><div><b class="mono">${esc(m.reg)}</b><small>${esc(typeLabel(m))} ${esc(m.capacity || '')}</small></div><button class="linkb" data-a="scClose">${T('关闭', 'Close')}</button></div>`;
    h += `<div class="scdate"><span>${esc(fmtDate(d))}</span><span class="mono">${esc(nowHM())}</span></div>`;
    if (m.active === false || (m.off_date && m.off_date < d)) return h + `<p class="warn">${T('这台机械已退场', 'This machine is off hire')}</p></div>`;
    if (step === 'zone') {
      return h + `<div class="opsteps"><i class="on"></i><i></i></div><div class="bi"><b>${T('在哪个区域？', 'Which area?')}</b><small>${T('然后选工作内容', 'Then the work')}</small></div>
        <div class="optiles">${L.zones.map(z => `<button data-a="scZone" data-v="${esc(z.id)}"><b>${esc(z.name)}</b>${z.sub ? `<small>${esc(z.sub)}</small>` : ''}</button>`).join('')}</div>
        <button class="opback" data-a="scStep" data-v="">‹ ${T('返回', 'Back')}</button></div>`;
    }
    if (bd) h += `<div class="opbd"><div class="r"><span>● ${T('故障中', 'BROKEN')}</span><span class="mono">${T('自', 'since')} ${esc(bd.start)}</span></div><div class="z">${esc(bdPartName(bd))}</div><div class="f">${T('机械调度员已收到', 'Dispatcher notified')}</div></div>
      ${canScan() ? `<button class="ophero fix" data-a="bdFix" data-v="${esc(bd.id)}"><i>✓</i><b>${T('修好了', 'Fixed')}</b><small>${T('可以继续干活', 'Back to work')}</small></button>` : ''}`;
    else if (!cur) {
      const last = ts && (ts.segs || []).filter(s => s.to).sort((a, b) => mins(a.to) - mins(b.to)).pop();
      h += `<div class="scidle"><b>${last ? T('待命', 'Standby') : T('未开工', 'Not started')}</b><small>${last ? T(`上一段 ${last.from}–${last.to} 给 ${pname(last.foreman)}`, `Last: ${last.from}–${last.to} for ${pname(last.foreman)}`) : T('今天还没开工', 'Not used today yet')}</small></div>`;
      const c = bkCtx(m, ts);
      if (!canScan()) h += `<p class="hint c">${T('只有工长 / SE 可以扫码开始', 'Only foremen / SEs can start')}</p>`;
      else if (c.myNow) h += `<div class="scbk ok"><b>${T(`你约了 ${c.myNow.from}–${c.myNow.to}`, `You booked ${c.myNow.from}–${c.myNow.to}`)}</b></div><button class="ophero" data-a="scStep" data-v="zone"><i>▶</i><b>${T('开始（我的预约）', 'Start (my booking)')}</b><small>${T('然后选区域 → 工作内容', 'Then area → work')}</small></button>`;
      else if (c.otherNow) h += `<div class="scbk w"><b>⚠ ${T(`${pname(c.otherNow.by)} 约了这台 ${c.otherNow.from}–${c.otherNow.to}`, `${pname(c.otherNow.by)} booked it ${c.otherNow.from}–${c.otherNow.to}`)}</b><small>${T('最好先问一下他。', 'Better ask first.')}${c.otherNow.status === 'wait' ? T('（这条还在等调度员协调）', ' (still waiting for the dispatcher)') : ''}</small>${callBtns(c.otherNow.by)}</div>
        <button class="ophero warn" data-a="scForce" data-v="${esc(c.otherNow.id)}"><i>▶</i><b>${T('仍然开始', 'Start anyway')}</b><small>${T(`会通知 ${short(pname(c.otherNow.by))} 和调度员`, `${short(pname(c.otherNow.by))} and the dispatcher will be told`)}</small></button>`;
      else h += `${c.soon ? `<div class="scbk i"><b>${T(`${c.soon.from} 起 ${pname(c.soon.by)} 约了`, `${pname(c.soon.by)} booked from ${c.soon.from}`)}</b><small>${T(`请在 ${c.soon.from} 前结束`, `Please finish before ${c.soon.from}`)}</small></div>` : ''}<button class="ophero" data-a="scStep" data-v="zone"><i>▶</i><b>${T('开始工作', 'Start work')}</b><small>${T('然后选区域 → 工作内容', 'Then area → work')}</small></button>`;
    } else if (mine) {
      const c = bkCtx(m, ts);
      if (c.otherNow) h += `<div class="scbk w"><b>⚠ ${T(`${pname(c.otherNow.by)} 约了这台 ${c.otherNow.from}–${c.otherNow.to}`, `${pname(c.otherNow.by)} booked it ${c.otherNow.from}–${c.otherNow.to}`)}</b><small>${T('他来要的时候请结束，让给他', 'Please hand it over when he comes')}</small>${callBtns(c.otherNow.by)}</div>`;
      else if (c.soon) h += `<div class="scbk i"><b>${T(`${c.soon.from} 起 ${pname(c.soon.by)} 约了`, `${pname(c.soon.by)} booked from ${c.soon.from}`)}</b><small>${T(`请在 ${c.soon.from} 前结束`, `Please finish before ${c.soon.from}`)}</small></div>`;
      h += `<div class="opnow"><div class="r"><span>● ${T('正在给你干活', 'WORKING FOR YOU')}</span><span class="mono">${T('自', 'since')} ${esc(cur.from)}</span></div><div class="z">${esc(zoneName(cur.zone))}</div><div class="f">${esc(U.catLabel(cur) || T('没选工作内容', 'No work type'))}</div></div>
        ${m.by_trip ? `<button class="optrip" data-a="scTrip"><b>+1 ${T('趟', 'trip')}</b><small>${T('这一段已经', 'so far')} ${+cur.n || 0} ${T('趟', 'trips')}</small></button>` : ''}
        <button class="ophero end" data-a="scEnd"><i>■</i><b>${T('结束工作', 'Finish')}</b><small>${T('机械离开，这一段到现在为止', 'Machine leaves; this part ends now')}</small></button>
        <button class="opbroke" data-a="scBroke">${T('⚠ 机器坏了', '⚠ Broke down')}</button>`;
    } else {
      h += `<div class="opother"><div class="r"><span>● ${T('正在给别人干活', 'WORKING FOR SOMEONE ELSE')}</span><span class="mono">${T('自', 'since')} ${esc(cur.from)}</span></div><div class="z">${esc(pname(cur.foreman))} · ${esc(zoneName(cur.zone))}</div><div class="f">${esc(U.catLabel(cur) || '')}</div></div>
        ${(() => { if (!canScan()) return ''; const c = bkCtx(m, ts), his = c.of(cur.foreman);
          if (c.myNow) return `<div class="scbk ok"><b>${T(`你约了 ${c.myNow.from}–${c.myNow.to}，${pname(cur.foreman)} 还在用`, `You booked ${c.myNow.from}–${c.myNow.to}; ${pname(cur.foreman)} is still on it`)}</b>${callBtns(cur.foreman)}</div><button class="ophero" data-a="scStep" data-v="zone"><i>⇄</i><b>${T('接手（我的预约）', 'Take over (my booking)')}</b><small>${T(`${pname(cur.foreman)} 这一段到现在结束，会通知他`, `${pname(cur.foreman)}'s part ends now; he'll be told`)}</small></button>`;
          if (his) return `<div class="scbk w"><b>⚠ ${T(`${pname(cur.foreman)} 约了到 ${his.to}，接手会打断他`, `${pname(cur.foreman)} booked it until ${his.to}`)}</b>${callBtns(cur.foreman)}</div><button class="ophero warn" data-a="scForce" data-v="${esc(his.id)}"><i>⇄</i><b>${T('仍然接手', 'Take over anyway')}</b><small>${T(`会通知 ${short(pname(cur.foreman))} 和调度员`, `${short(pname(cur.foreman))} and the dispatcher will be told`)}</small></button>`;
          if (c.otherNow && !(ts.segs || []).some(sg => sg.over && sg.over.bk === c.otherNow.id)) return `<div class="scbk w"><b>⚠ ${T(`${pname(c.otherNow.by)} 约了这台 ${c.otherNow.from}–${c.otherNow.to}`, `${pname(c.otherNow.by)} booked it ${c.otherNow.from}–${c.otherNow.to}`)}</b>${callBtns(c.otherNow.by)}</div><button class="ophero warn" data-a="scForce" data-v="${esc(c.otherNow.id)}"><i>⇄</i><b>${T('仍然接手', 'Take over anyway')}</b><small>${T(`会通知 ${short(pname(c.otherNow.by))}、${short(pname(cur.foreman))} 和调度员`, `${short(pname(c.otherNow.by))}, ${short(pname(cur.foreman))} and the dispatcher will be told`)}</small></button>`;
          return `<button class="ophero" data-a="scStep" data-v="zone"><i>⇄</i><b>${T('改为给我干', 'Take it over')}</b><small>${T(`${pname(cur.foreman)} 这一段到现在结束，会通知他`, `${pname(cur.foreman)}'s part ends now; he'll be told`)}</small></button>
        <p class="hint">${T('机械已经到你这边了再点。', 'Only when the machine is with you.')}</p>`; })()}`;
    }
    /* 今天的预约 */
    const bk = (S.books || []).filter(b => b.machine_id === m.id && b.date === d && b.status !== 'cancelled').sort((a, b) => a.from.localeCompare(b.from));
    if (bk.length) h += `<div class="lbl">${T('今天这台的预约', "Today's bookings")}</div><div class="oprows">${bk.map(b => `<div class="oprow"><span class="mono mut">${esc(b.from)}–${esc(b.to)}</span><span><b>${esc(pname(b.by))}</b> <small>· ${esc(zoneName(b.zone))}</small></span><span>${bookChip(b)}</span></div>`).join('')}</div>`;
    /* 今天的分段 */
    const segs = (ts && ts.segs || []).slice().sort((a, b) => mins(a.from) - mins(b.from));
    if (segs.length) h += `<div class="lbl">${T('今天这台机械（全部工长）', 'Today (all foremen)')}</div><div class="oprows">${segs.map(s => `<div class="oprow"><span class="mono mut">${esc(s.from)}–${esc(s.to || '')}</span><span><b>${esc(zoneName(s.zone))}</b> <small>· ${esc(pname(s.foreman))} · ${esc(U.catLabel(s) || '')}</small></span><span class="${s.to ? '' : 'okc'}">${s.to ? fhSpan(s) : T('进行中', 'now')}</span></div>`).join('')}</div>`;
    return h + '</div>';
  }
  const fhSpan = s => U.fh(Math.max(0, (mins(s.to) - mins(s.from)) / 60)) + 'h';

  async function startSeg(zone, cat, note) {
    const m = mach(S.scanMid), ts = await fresh(m.id), now = nowHM();
    for (const sg of running(ts)) { if (sg.from === now) { ts.segs.splice(ts.segs.indexOf(sg), 1); continue; } closeSeg(ts, sg, now, sg.foreman !== S.me.id ? 'taken:' + S.me.id : ''); }   /* 同一分钟内就被接走的空段直接去掉 */
    const sg = { id: uid('sg'), from: now, zone, foreman: S.me.id, cat, ok_by: S.me.id, ok_at: new Date().toISOString() };
    if (note) sg.catNote = note; if (m.by_trip) sg.n = 0;
    if (S.scForce) { const b = (S.books || []).find(x => x.id === S.scForce.bk); if (b) sg.over = { bk: b.id, by: b.by, from: b.from, to: b.to, reason: S.scForce.reason || '' }; S.scForce = null; }
    ts.segs.push(sg);
    if (mins(now) < mins(ts.am[0] || '23:59')) ts.am[0] = now;
    ts.log = [...(ts.log || []), { at: new Date().toISOString(), by: S.me.id, x: `${T('扫码开始', 'Started')} ${now} ${zoneName(zone)} · ${U.catLabel(sg)}${sg.over ? T(` · 占用了 ${pname(sg.over.by)} ${sg.over.from}–${sg.over.to} 的预约${sg.over.reason ? '（' + sg.over.reason + '）' : ''}`, ` · used ${pname(sg.over.by)}'s booking ${sg.over.from}–${sg.over.to}${sg.over.reason ? ' (' + sg.over.reason + ')' : ''}`) : ''}` }].slice(-60);
    settle(ts); S.scStep = ''; await saveTs(ts, T('开始计时', 'Started'));
  }
  const actions = {
    scClose: () => { S.scanReg = ''; S.scStep = ''; history.replaceState(null, '', location.pathname); S.tab = ''; render(); },
    ovAck: async v => { const [tid, sid] = v.split('|'), ts = S.ts.find(x => x.id === tid), sg = ts && (ts.segs || []).find(x => x.id === sid); if (!sg) return;
      const note = prompt(T('处理结果（选填，比如：已协调，CAO 改用 79190）', 'Outcome (optional)'), ''); if (note === null) return;
      sg.over.ack = { by: S.me.id, at: new Date().toISOString(), note: note.trim() }; addLog(ts, T(`调度员已知晓使用冲突${note.trim() ? '：' + note.trim() : ''}`, 'Dispatcher noted the override')); await saveTs(ts, T('已记下', 'Noted')); },
    bkSnooze: async v => { const b = S.books.find(x => x.id === v); if (!b) return; const n = mins(nowHM()) + 30; b.snooze = String(Math.floor(n / 60)).padStart(2, '0') + ':' + String(n % 60).padStart(2, '0'); await save('bookings', b); render(); toast(T(`先等到 ${b.snooze}，到时还没来会再提醒`, `Waiting until ${b.snooze}`)); },
    bkRelease: async v => { const b = S.books.find(x => x.id === v); if (!b) return;
      const r = prompt(T(`释放 ${pname(b.by)} ${b.from}–${b.to} 的预约？别人扫码时不会再提示冲突，${pname(b.by)} 会看到「调度员已释放」。\n原因（选填）：`, `Release ${pname(b.by)}'s booking?\nReason (optional):`), T('预约开始后没来', 'Did not show up')); if (r === null) return;
      Object.assign(b, { status: 'cancelled', cancelled_by: S.me.id, cancel_note: T('调度员已释放', 'Released by dispatcher') + (r.trim() ? '：' + r.trim() : ''), cancelled_at: new Date().toISOString() }); await save('bookings', b); render(); toast(T('已释放', 'Released')); },
    scStep: v => { S.scStep = v; if (!v) S.scForce = null; render(); window.scrollTo(0, 0); },
    /* 占用别人的预约：先确认，原因选填，再选区域和工作内容 */
    scForce: v => { const b = (S.books || []).find(x => x.id === v); if (!b) return;
      const r = prompt(T(`这会占用 ${pname(b.by)} ${b.from}–${b.to} 的预约，系统会通知他和调度员。\n原因（选填，比如：紧急，问过他了）：`, `This uses ${pname(b.by)}'s booking ${b.from}–${b.to}; he and the dispatcher will be told.\nReason (optional):`), '');
      if (r === null) return; S.scForce = { bk: b.id, reason: r.trim() }; S.scStep = 'zone'; render(); window.scrollTo(0, 0); },
    scZone: v => { const z = v; pickWork({ cat: '' }, (c, note) => startSeg(z, c, note)); },
    scEnd: async () => {
      const ts = await fresh(S.scanMid), now = nowHM(), cur = running(ts).filter(s => s.foreman === S.me.id);
      if (!cur.length) { render(); return toast(T('这段已经被结束了', 'Already ended')); }
      cur.forEach(sg => closeSeg(ts, sg, now));
      ts.log = [...(ts.log || []), { at: new Date().toISOString(), by: S.me.id, x: `${T('扫码结束', 'Finished')} ${now}` }].slice(-60);
      settle(ts); await saveTs(ts, T('这一段已结束', 'Finished'));
    },
    scTrip: async () => { const ts = await fresh(S.scanMid), sg = curSeg(ts); if (!sg) return render(); sg.n = (+sg.n || 0) + 1; await saveTs(ts, '+1'); },
    /* 机器坏了：故障原因选填，不选也能直接报 */
    scBroke: () => {
      const st = { part: '', note: '' };
      const draw = () => sheet(`<h3>${T('机器坏了', 'Broke down')}</h3><p class="lbl">${T('哪里坏了？（选填，不知道可以不选）', 'What broke? (optional)')}</p>
        <div class="grid">${L.bdParts.map(p => `<button class="tile ${st.part === p.id ? 'on' : ''}" data-k="p:${p.id}">${esc(U.L2(p))}</button>`).join('')}</div>
        <button class="add" data-k="note">${st.note ? esc(st.note) : T('+ 补充说明（选填）', '+ Note (optional)')}</button>
        <div class="brow"><button class="btn" data-k="x">${t('cancel')}</button><button class="btn red" data-k="ok">${T('报故障', 'Report')}</button></div>`,
        async (k, b, close) => {
          if (k === 'x') return close();
          if (k.startsWith('p:')) { st.part = st.part === k.slice(2) ? '' : k.slice(2); return draw(); }
          if (k === 'note') return pickText(T('补充说明', 'Note'), st.note, v => { st.note = v; draw(); });
          if (k === 'ok') {
            close();
            const bd = { id: uid('bd'), machine_id: S.scanMid, date: today(), start: nowHM(), end: '', part: st.part, note: st.note, photo: '', reported_by: S.me.id, reported_name: S.me.name, status: 'open', created_at: new Date().toISOString() };
            S.bds.push(bd); render(); await save('breakdowns', bd, T('已通知机械调度员', 'Dispatcher notified'));
          }
        });
      draw();
    },
    /* 「我的机械」页：远程结束 / 改工作内容 */
    myEnd: async v => { const [mid, sid] = v.split('|'); S.scanMid = mid; const ts = await fresh(mid), sg = ts.segs.find(s => s.id === sid); if (!sg || sg.to) return render(); closeSeg(ts, sg, nowHM()); settle(ts); await saveTs(ts, T('这一段已结束', 'Finished')); },
    myCat: v => { const [date, mid, sid] = v.split('|'); const ts = S.ts.find(x => x.date === date && x.machine_id === mid), sg = ts && ts.segs.find(s => s.id === sid); if (!sg) return;
      pickWork(sg, async (c, note) => { sg.cat = c; if (note) sg.catNote = note; else delete sg.catNote; await saveTs(ts, t('saved')); }); },
    /* ---- 预约 ---- */
    bkNew: v => { const m = mach(v); S.bkNew = { mid: m.id, d: 0, from: '07:00', to: '12:00', zone: '', cat: '' }; render(); },
    bkDay: v => { S.bkNew.d = +v; render(); },
    bkTime: v => pickTime(v === 'from' ? T('从几点', 'From') : T('到几点', 'Until'), S.bkNew[v], x => { if (x) { S.bkNew[v] = x; render(); } }),
    bkZone: () => pickZone(S.bkNew.zone, z => { S.bkNew.zone = z; render(); }),
    bkCat: () => pickWork({ cat: S.bkNew.cat }, (c, note) => { S.bkNew.cat = c; S.bkNew.catNote = note || ''; render(); }),
    bkCancelNew: () => { S.bkNew = null; render(); },
    bkSave: async () => {
      const n = S.bkNew; if (mins(n.to) <= mins(n.from)) return toast(T('结束时间要晚于开始时间', 'End must be after start'), true);
      if (!n.zone) return toast(T('请选区域', 'Pick the area'), true);
      const date = shift(today(), n.d), clash = overlaps({ machine_id: n.mid, date, from: n.from, to: n.to, by: S.me.id });
      const b = { id: uid('bk'), machine_id: n.mid, date, from: n.from, to: n.to, zone: n.zone, cat: n.cat, catNote: n.catNote || '', by: S.me.id, at: new Date().toISOString(), status: clash.length ? 'wait' : 'ok' };
      S.books.push(b); S.bkNew = null; render(); await save('bookings', b, clash.length ? T('已提交，有冲突，等机械调度员协调', 'Booked — conflict, the dispatcher will sort it out') : T('已预约', 'Booked'));
    },
    bkCancel: async v => { const b = S.books.find(x => x.id === v); if (!b || !confirm(T('取消这个预约？', 'Cancel this booking?'))) return; b.status = 'cancelled'; render(); await save('bookings', b, T('已取消', 'Cancelled')); },
    /* 调度员：实在排不开，先取消其中一段；剩下的没冲突就自动变成已确认 */
    bkDrop: async v => { const b = S.books.find(x => x.id === v); if (!b) return;
      const note = prompt(T(`取消 ${pname(b.by)} ${b.date.slice(5)} ${b.from}–${b.to} 的预约？\n可以写个原因（工长会看到）：`, `Cancel ${pname(b.by)}'s booking ${b.from}–${b.to}?\nReason (the foreman will see it):`), T('时间排不开', 'Could not fit it in'));
      if (note === null) return;
      const grp = (conflicts().find(g => g.some(x => x.id === v)) || []).filter(x => x.id !== v);
      Object.assign(b, { status: 'cancelled', cancelled_by: S.me.id, cancel_note: note.trim(), cancelled_at: new Date().toISOString() }); delete S.bkDraft[v];
      await save('bookings', b);
      for (const o of grp) if (o.status === 'wait' && !overlaps(o).length) { o.status = 'ok'; o.resolved_by = S.me.id; delete S.bkDraft[o.id]; await save('bookings', o); }
      render(); toast(T('已取消这段，工长会在预约页看到', 'Cancelled — the foreman will see it'));
    },
    /* 调度员：同时调整冲突两边的日期 / 时间 / 机械 */
    bkSel: v => { if (S.bkSel === v) return; S.bkSel = v; S.bkVd = ''; render(); },
    bkVd: v => { S.bkVd = v; render(); },
    bkAllD: v => { S.bkAllD = v; render(); },
    bkOnly: () => { S.bkOnly = S.bkOnly === false; render(); },
    bkSug: v => { const [id, date, from, to, mid] = v.split('|'); Object.assign(draftOf(id), { date, from, to, machine_id: mid }); S.bkVd = date; render(); toast(T('已填好，看一下再按「确认安排」', 'Filled in — check it, then Confirm')); },
    bkAdj: v => { const [id, k, x] = v.split('|'); const d = draftOf(id); const g = conflicts().find(c => c.some(b => b.id === id)); if (g) S.bkSel = gkey(g);
      if (k === 'd') { d.date = shift(today(), +x); S.bkVd = d.date; } if (k === 'm') d.machine_id = x;
      if (k === 'a' || k === 'b') { const key = k === 'a' ? 'from' : 'to', nv = Math.max(390, Math.min(1080, mins(d[key]) + +x)); d[key] = hm(nv); if (mins(d.to) <= mins(d.from)) d.to = hm(mins(d.from) + 30); }
      render(); },
    bkOk: async v => {
      const ids = v.split(','), now = new Date().toISOString();
      for (const id of ids) { const b = S.books.find(x => x.id === id), d = S.bkDraft[id]; if (!b) continue;
        const changed = d && (d.date !== b.date || d.from !== b.from || d.to !== b.to || d.machine_id !== b.machine_id);
        if (changed) { b.adj = { from: { date: b.date, from: b.from, to: b.to, machine_id: b.machine_id }, by: S.me.id, at: now }; Object.assign(b, { date: d.date, from: d.from, to: d.to, machine_id: d.machine_id }); }
        b.status = 'ok'; b.resolved_by = S.me.id; delete S.bkDraft[id]; await save('bookings', b); }
      toast(T('已确认安排，两边的工长会在预约页看到', 'Arranged — both foremen will see it'));
      render();
    }
  };
  const hm = m => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');

  /* ---------- 预约 ---------- */
  const active = b => b.status !== 'cancelled';
  const overlaps = (x, list = S.books) => list.filter(b => active(b) && b.id !== x.id && b.machine_id === x.machine_id && b.date === x.date && mins(b.from) < mins(x.to) && mins(x.from) < mins(b.to) && b.by !== x.by);
  function bookChip(b) {
    if (b.status === 'cancelled') return `<span class="chip st-returned">${T('调度员已取消', 'Cancelled by dispatcher')}</span>`;
    if (b.status === 'wait') return `<span class="chip st-submitted">${T('待协调', 'To arrange')}</span>`;
    const used = S.ts.flatMap(x => x.segs || []).find(sg => sg.over && sg.over.bk === b.id);
    if (used) return `<span class="chip vio" title="${esc(used.over.reason || '')}">${T(`被 ${pname(used.foreman).replace(/^Mr\.\s*/, '')} 占用`, `Used by ${pname(used.foreman)}`)}</span>`;
    if (b.adj) return `<span class="chip st-open">${T('调度员已调整', 'Adjusted')}</span>`;
    return `<span class="chip st-approved">${T('已确认', 'Confirmed')}</span>`;
  }
  /* 冲突组：每条"待协调"的预约 + 和它重叠的预约 */
  function conflicts() {
    const out = [], seen = new Set();
    for (const w of S.books.filter(b => b.status === 'wait' && b.date >= today()).sort((a, b) => a.at.localeCompare(b.at))) {
      if (seen.has(w.id)) continue;
      const others = overlaps(w).sort((a, b) => a.at.localeCompare(b.at)); const grp = [...others.filter(o => !seen.has(o.id)), w];
      grp.forEach(x => seen.add(x.id)); out.push(grp);
    }
    return out;
  }
  const draftOf = id => S.bkDraft[id] || (S.bkDraft[id] = (b => ({ date: b.date, from: b.from, to: b.to, machine_id: b.machine_id }))(S.books.find(x => x.id === id)));
  const dayLbl = d => [T('今天', 'Today'), T('明天', 'Tomorrow'), T('后天', 'Day after')][d] + ' ' + shift(today(), d).slice(8);
  const dLbl = d => { const x = shift(today(), d); return `${+x.slice(5, 7)}.${+x.slice(8)}`; };
  /* 时间轴：06:30–18:00，每小时一条线，单数点写刻度 */
  const HRS = [7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17], AX = [7, 9, 11, 13, 15, 17];
  const nowMin = () => { const n = new Date(); return n.getHours() * 60 + n.getMinutes(); };
  const W0 = 390, W1 = 1080, px = v => Math.max(0, Math.min(100, (mins(v) - W0) / (W1 - W0) * 100));

  function vBook() {
    const q = (S.bkQ || '').trim().toLowerCase(), d0 = today();
    const ms = S.machines.filter(m => m.active !== false && !(m.off_date && m.off_date < d0) && (!q || `${m.reg} ${m.type} ${m.capacity || ''} ${zhType(m)}`.toLowerCase().includes(q)));
    let h = `<div class="bkx">`;
    const mine = (S.books || []).filter(b => b.by === S.me.id && (active(b) || (b.cancelled_by && b.cancelled_by !== b.by)) && b.date >= d0).sort((a, b) => (a.date + a.from).localeCompare(b.date + b.from));
    if (mine.length) h += `<div class="lbl">${T('我的预约', 'My bookings')}</div><div class="oprows">${mine.map(b => { const m = mach(b.machine_id) || { reg: b.machine_id };
      return `<div class="oprow bkrow"><span class="mono mut">${esc(b.date.slice(5))} ${esc(b.from)}–${esc(b.to)}</span><span><b class="mono">${esc(m.reg)}</b> <small>· ${esc(zoneName(b.zone))}${b.adj ? ' · ' + T(`原 ${b.adj.from.date.slice(5)} ${b.adj.from.from}–${b.adj.from.to} ${(mach(b.adj.from.machine_id) || {}).reg || ''}`, `was ${b.adj.from.date.slice(5)} ${b.adj.from.from}–${b.adj.from.to}`) : ''}</small></span><span style="display:flex;gap:6px;align-items:center">${bookChip(b)}${active(b) ? `<button class="linkb" data-a="bkCancel" data-v="${esc(b.id)}">${T('取消', 'Cancel')}</button>` : ''}</span></div>${b.status === 'cancelled' && b.cancel_note ? `<div class="bkcn">${T('原因', 'Reason')}：${esc(b.cancel_note)}</div>` : ''}`; }).join('')}</div>`;
    h += `<label class="search" style="margin-top:12px">${ICONS}<input id="bkq" value="${esc(S.bkQ || '')}" placeholder="${esc(T('搜机型或车牌，如：挖机、吊车、29768', 'Search type or reg, e.g. excavator'))}" autocomplete="off"></label>
      <div class="bklg"><span><i style="background:var(--pri)"></i>${T('我的', 'Mine')}</span><span><i style="background:var(--line2)"></i>${T('别人的', 'Others')}</span><span><i style="background:var(--amb)"></i>${T('待协调', 'To arrange')}</span><span class="r">${T(`找到 ${ms.length} 台 · 06:30–18:00`, `${ms.length} found · 06:30–18:00`)}</span></div>`;
    h += ms.map(m => { const now = curSeg(S.ts.find(x => x.machine_id === m.id && x.date === d0));
      return `<div class="bkcard"><div class="r1"><span><b class="mono">${esc(m.reg)}</b> <span class="mut">${esc(typeLabel(m))} ${esc(m.capacity || '')}</span></span><small class="${now ? 'okc' : 'mut'}">${now ? T(`现在 · ${zoneName(now.zone)} 给 ${pname(now.foreman)}`, `Now · ${zoneName(now.zone)} for ${pname(now.foreman)}`) : T('现在空闲', 'Free now')}</small></div>
        <div class="bkday bkax"><span></span><div>${AX.map(x => `<em style="left:${px(String(x).padStart(2, '0') + ':00')}%">${x}</em>`).join('')}</div></div>
        ${[0, 1, 2].map(d => { const date = shift(d0, d), bs = S.books.filter(b => active(b) && b.machine_id === m.id && b.date === date);
          const rowOf = {}; bs.slice().sort((p, q) => p.from.localeCompare(q.from)).forEach((b, i, arr) => { rowOf[b.id] = arr.slice(0, i).some(o => rowOf[o.id] === 0 && mins(o.to) > mins(b.from)) ? 1 : 0; });
          const stk = bs.some(b => rowOf[b.id]);
          return `<div class="bkday"><span>${dayLbl(d)}</span><div><div class="bkbar${stk ? ' stk' : ''}">${HRS.map(x => `<u style="left:${px(String(x).padStart(2, '0') + ':00')}%"></u>`).join('')}${d === 0 ? `<s style="left:${px(hm(Math.max(W0, Math.min(W1, nowMin()))))}%"></s>` : ''}${bs.map(b => `<i class="${b.status === 'wait' ? 'w' : b.by === S.me.id ? 'me' : ''}" style="left:${px(b.from)}%;width:${px(b.to) - px(b.from)}%" data-r="${stk ? rowOf[b.id] : ''}" title="${esc(`${b.from}–${b.to} ${pname(b.by)} ${zoneName(b.zone)}`)}">${esc(pname(b.by).replace(/^Mr\.\s*/, ''))}<span class="tt"> ${esc(`${b.from.replace(/:00$/, '')}–${b.to.replace(/:00$/, '')}`)}</span></i>`).join('')}</div>${bs.length ? `<div class="bkls">${bs.slice().sort((p, q) => p.from.localeCompare(q.from)).map(b => `<span class="${b.status === 'wait' ? 'w' : b.by === S.me.id ? 'me' : ''}">${esc(b.from)}–${esc(b.to)} ${esc(pname(b.by).replace(/^Mr\.\s*/, ''))}</span>`).join('')}</div>` : ''}</div></div>`; }).join('')}
        <button class="btn" data-a="bkNew" data-v="${esc(m.id)}">＋ ${T('预约这台', 'Book this one')}</button></div>`; }).join('') || `<p class="empty">${T('没找到', 'Nothing found')}</p>`;
    h += '</div>';
    if (S.bkNew) {
      const n = S.bkNew, m = mach(n.mid), date = shift(d0, n.d), cl = overlaps({ machine_id: n.mid, date, from: n.from, to: n.to, by: S.me.id });
      h += `<div class="ov"><div class="sheet pane mform"><div class="pane-h"><h3 style="margin:0;font-size:18px;color:var(--ink)">${T('预约', 'Book')} <span class="mono">${esc(m.reg)}</span></h3><button class="linkb" data-a="bkCancelNew">✕</button></div>
        <div class="seg full">${[0, 1, 2].map(d => `<button data-a="bkDay" data-v="${d}" class="${n.d === d ? 'on' : ''}">${dayLbl(d)}</button>`).join('')}</div>
        <div class="fgrid"><button class="fld2 pickf" data-a="bkTime" data-v="from"><span>${T('从', 'From')}</span><b class="mono">${esc(n.from)}</b></button><button class="fld2 pickf" data-a="bkTime" data-v="to"><span>${T('到', 'Until')}</span><b class="mono">${esc(n.to)}</b></button>
          <button class="fld2 pickf" data-a="bkZone"><span>${T('区域', 'Area')}</span><b>${esc(n.zone ? zoneName(n.zone) : T('请选择', 'Pick'))}</b></button><button class="fld2 pickf" data-a="bkCat"><span>${T('干什么（选填）', 'Work (optional)')}</span><b>${esc(n.cat ? U.catLabel({ cat: n.cat, catNote: n.catNote }) : '—')}</b></button></div>
        ${cl.length ? `<div class="warn" style="margin:0"><b>⚠ ${T('和已有预约冲突', 'Clashes with')}</b><br>${cl.map(b => `${b.from}–${b.to} ${pname(b.by)} · ${zoneName(b.zone)}${b.status === 'wait' ? T('（也在待协调）', ' (also waiting)') : T('（先约）', ' (booked first)')}`).map(esc).join('<br>')}<br>${T('仍然可以提交，会标成「待协调」，机械调度员统一安排。', 'You can still submit; it will wait for the dispatcher.')}</div>` : ''}
        <div class="acts"><button class="btn" data-a="bkCancelNew">${t('cancel')}</button><button class="btn go" data-a="bkSave">${cl.length ? T('仍然提交（待协调）', 'Submit anyway') : T(`确认预约 ${n.from}–${n.to}`, `Book ${n.from}–${n.to}`)}</button></div></div></div>`;
    }
    return h;
  }

  const gkey = g => g.map(b => b.id).sort().join(',');
  const bkCol = ['#2c6be0', '#e08a1e'];
  const openBd = m => S.bds.find(b => b.machine_id === m.id && b.status === 'open');
  /* 时间轴刻度：整点写时间，半点画细线 */
  const tlAxis = () => `<div class="tlr tlax"><span></span><div>${[7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17].map(x => `<em class="${x % 2 ? '' : 'ev'}" style="left:${px(hm(x * 60))}%">${x}:00</em>`).join('')}</div></div>`;
  const tlGrid = () => [...Array(23)].map((_, i) => 420 + i * 30).filter(v => v < W1).map(v => `<u class="${v % 60 ? 'h' : ''}" style="left:${px(hm(v))}%"></u>`).join('');
  const short = s => s.replace(/^Mr\.\s*/, '');
  const busyOn = (mid, date, skip = []) => S.books.filter(b => active(b) && !skip.includes(b.id) && b.machine_id === mid && b.date === date).map(b => [mins(b.from), mins(b.to)]);
  const fits = (mid, date, a, b, extra = []) => { const m = mach(mid); if (!m || a < W0 || b > W1 || b <= a) return false; if (date === today() && openBd(m)) return false;
    return ![...busyOn(mid, date, extra.ids || []), ...(extra.iv || [])].some(([x, y]) => a < y && x < b); };
  /* 系统建议：只改一条，让这一组不再冲突 */
  function bkSuggest(grp) {
    const ids = grp.map(b => b.id), ds = ids.map(draftOf), out = [], seen = new Set(), d0 = today(), fm = mach(grp[0].machine_id);
    const same = S.machines.filter(x => x.active !== false && fm && x.type === fm.type && !(x.off_date && x.off_date < d0));
    const order = grp.map((b, k) => k).sort((p, q) => (grp[q].status === 'wait') - (grp[p].status === 'wait') || String(grp[q].at).localeCompare(String(grp[p].at)));
    const add = (k, date, a, b, mid, txt, cost) => { const key = [ids[k], date, a, b, mid].join('|'); if (seen.has(key)) return; seen.add(key); out.push({ k, v: key, txt, cost }); };
    for (const k of order) {
      const d = ds[k], a = mins(d.from), b = mins(d.to), dur = b - a, others = ds.filter((_, j) => j !== k);
      const ex = (mid, date) => ({ ids, iv: others.filter(o => o.machine_id === mid && o.date === date).map(o => [mins(o.from), mins(o.to)]) });
      const who = short(pname(grp[k].by)), mreg = mid => (mach(mid) || {}).reg || mid;
      for (let s = a + 30; s + dur <= W1; s += 30) if (fits(d.machine_id, d.date, s, s + dur, ex(d.machine_id, d.date))) { add(k, d.date, hm(s), hm(s + dur), d.machine_id, T(`${who} 改到 ${hm(s)}–${hm(s + dur)}（同一台 ${mreg(d.machine_id)}）`, `${who} → ${hm(s)}–${hm(s + dur)} on ${mreg(d.machine_id)}`), T(`推迟 ${(s - a) / 60} 小时`, `${(s - a) / 60} h later`)); break; }
      for (let s = a - 30; s >= W0; s -= 30) if (fits(d.machine_id, d.date, s, s + dur, ex(d.machine_id, d.date))) { add(k, d.date, hm(s), hm(s + dur), d.machine_id, T(`${who} 提前到 ${hm(s)}–${hm(s + dur)}`, `${who} → ${hm(s)}–${hm(s + dur)}`), T(`提前 ${(a - s) / 60} 小时`, `${(a - s) / 60} h earlier`)); break; }
      for (const m of same) if (m.id !== d.machine_id && fits(m.id, d.date, a, b, ex(m.id, d.date))) { const big = parseFloat(m.capacity) < parseFloat((mach(d.machine_id) || {}).capacity); add(k, d.date, d.from, d.to, m.id, T(`${who} 换到 ${m.reg}，时间不变`, `${who} → ${m.reg}, same time`), T(`换车${m.capacity ? ' · ' + m.capacity : ''}${big ? ' · 比原来小' : ''}`, `other machine${big ? ' (smaller)' : ''}`)); }
      for (let x = 0; x < 3; x++) { const dt = shift(d0, x); if (dt === d.date) continue; if (fits(d.machine_id, dt, a, b, ex(d.machine_id, dt))) add(k, dt, d.from, d.to, d.machine_id, T(`${who} 改到 ${+dt.slice(5, 7)}.${+dt.slice(8)} 同一时间`, `${who} → ${dt.slice(5)} same time`), T('换一天', 'other day')); }
    }
    /* 缩短先开始的那条，到后一条开始为止 */
    if (ds.length === 2 && ds[0].machine_id === ds[1].machine_id && ds[0].date === ds[1].date) {
      const [p, q] = mins(ds[0].from) <= mins(ds[1].from) ? [0, 1] : [1, 0], cut = mins(ds[q].from);
      if (cut - mins(ds[p].from) >= 60 && mins(ds[p].to) > cut) add(p, ds[p].date, ds[p].from, hm(cut), ds[p].machine_id, T(`${short(pname(grp[p].by))} 提前结束到 ${hm(cut)}`, `${short(pname(grp[p].by))} ends at ${hm(cut)}`), T(`少用 ${(mins(ds[p].to) - cut) / 60} 小时`, `${(mins(ds[p].to) - cut) / 60} h less`));
    }
    return out.slice(0, 4);
  }
  const waNo = ph => { const d = String(ph || '').replace(/\D/g, ''); return !d ? '' : d.startsWith('971') ? d : d.startsWith('0') ? '971' + d.slice(1) : d; };
  /* 一条机械一天的时间条（协调页和全部预约页共用） */
  function tlLane(m, date, opt = {}) {
    const ids = opt.ids || [], ds = opt.ds || [], grp = opt.grp || [];
    const oth = S.books.filter(b => active(b) && !ids.includes(b.id) && b.machine_id === m.id && b.date === date);
    const mine = ds.map((d, k) => ({ d, k, b: grp[k] })).filter(x => x.d.machine_id === m.id && x.d.date === date);
    const iv = [...oth.map(b => [mins(b.from), mins(b.to)]), ...mine.map(x => [mins(x.d.from), mins(x.d.to)])];
    const hits = [];
    const allIv = [...oth.map(b => [mins(b.from), mins(b.to), 'o']), ...mine.map(x => [mins(x.d.from), mins(x.d.to), x.k])];
    (opt.all ? allIv : mine.map(x => [mins(x.d.from), mins(x.d.to), x.k])).forEach((p, i) => allIv.forEach((q, j) => { if (opt.all ? j <= i : (q[2] === p[2] || (typeof q[2] === 'number' && q[2] < p[2]))) return; const a = Math.max(p[0], q[0]), b = Math.min(p[1], q[1]); if (a < b) hits.push([a, b]); }));
    const bd = openBd(m), bdNow = bd && date === today();
    const bar = (a, b, cls, txt, tip, st = '') => `<i class="${cls}" style="left:${px(a)}%;width:${Math.max(0.8, px(b) - px(a))}%${st}" title="${esc(tip)}">${txt}</i>`;
    const lab = s => esc(s);
    const html = `<div class="tlbar">${tlGrid()}
      ${bdNow ? `<i class="bdx">${T('故障中，不能安排', 'Broken — cannot book')}</i>` : ''}
      ${oth.map(b => bar(b.from, b.to, b.status === 'wait' ? 'w' : b.adj ? 'adj' : opt.all ? 'okb' : '', `${lab(short(pname(b.by)))}<span class="tt"> ${lab(b.from)}–${lab(b.to)}${b.status === 'wait' ? ' · ' + T('待协调', 'waiting') : ''}</span>`, `${b.from}–${b.to} ${pname(b.by)} · ${zoneName(b.zone)}${b.cat ? ' · ' + U.catLabel({ cat: b.cat, catNote: b.catNote }) : ''}`)).join('')}
      ${mine.map(x => bar(x.d.from, x.d.to, 'g' + x.k, `${lab(short(pname(x.b.by)))}<span class="tt"> ${lab(x.d.from)}–${lab(x.d.to)}</span>`, `${pname(x.b.by)} · ${zoneName(x.b.zone)}`, `;background:${bkCol[x.k]}`)).join('')}
      ${hits.map(([a, b]) => `<b class="hit" style="left:${px(hm(a))}%;width:${px(hm(b)) - px(hm(a))}%"></b>`).join('')}</div>`;
    let free;
    if (bdNow) free = `<span class="red">${T('故障中', 'Broken')}</span>`;
    else { iv.sort((a, b) => a[0] - b[0]); let cur = W0; const out = []; iv.forEach(([a, b]) => { if (a - cur >= 60) out.push(hm(cur) + '–' + hm(a)); cur = Math.max(cur, b); }); if (W1 - cur >= 60) out.push(hm(cur) + '–' + hm(W1));
      free = out.length ? `<span class="okc">${out.join(T('，', ', '))}</span>` : `<span class="mut">${T('全天已排满', 'Fully booked')}</span>`; }
    const ls = U.lpoState(m, date);
    const tags = [bd ? `<span class="tg r">${T('故障中', 'Broken')}${bd.date ? ' · ' + T('自 ', 'since ') + +bd.date.slice(5, 7) + '.' + +bd.date.slice(8) : ''}</span>` : '', ls.k === 'over' ? `<span class="tg r">${T('LPO 已过期', 'LPO expired')}</span>` : ls.k === 'soon' ? `<span class="tg a">${T(`LPO ${+m.lpo_to.slice(5, 7)}月${+m.lpo_to.slice(8)}日到期`, `LPO ends ${m.lpo_to.slice(5)}`)}</span>` : ''].join('');
    const now = date === today() ? curSeg(S.ts.find(x => x.machine_id === m.id && x.date === date)) : null;
    const nowTxt = now ? `<div class="tlnow">${T(`现在 ${zoneName(now.zone)} · ${short(pname(now.foreman))}`, `Now ${zoneName(now.zone)} · ${short(pname(now.foreman))}`)}</div>` : '';
    const items = [...oth.map(b => ({ a: b.from, b: b.to, who: pname(b.by), z: b.zone, c: b.status === 'wait' ? 'w' : b.adj ? 'adj' : 'o' })), ...mine.map(x => ({ a: x.d.from, b: x.d.to, who: pname(x.b.by), z: x.b.zone, c: 'g' + x.k }))].sort((p, q) => p.a.localeCompare(q.a));
    const ls2 = items.length ? `<div class="tlls">${items.map(x => `<span><i class="${x.c}"></i><b class="mono">${esc(x.a)}–${esc(x.b)}</b> ${esc(short(x.who))} · ${esc(zoneName(x.z))}</span>`).join('')}</div>` : '';
    return { row: `<div class="tlr"><div><b class="mono">${esc(m.reg)}</b> <small class="mut">${esc(m.capacity || typeLabel(m))}</small>${nowTxt}${tags ? `<div class="tgs">${tags}</div>` : ''}</div><div>${html}${ls2}</div></div>`, free, n: oth.length + mine.length };
  }
  const dd = d => `${+d.slice(5, 7)}.${+d.slice(8)}`;
  /* 选中那组冲突：那天同类机械的时间轴 + 系统建议 + 两位工长 */
  function bkTimeline(grp) {
    const d0 = today(), ids = grp.map(b => b.id), ds = ids.map(draftOf), fm = mach(grp[0].machine_id);
    const vd = S.bkVd || ds[0].date;
    const ms = S.machines.filter(x => x.active !== false && !(x.off_date && x.off_date < vd) && (!fm || x.type === fm.type));
    const lanes = ms.map(m => ({ m, ...tlLane(m, vd, { ids, ds, grp }) }));
    const sug = bkSuggest(grp);
    const people = grp.map((b, k) => { const p = S.people.find(x => x.id === b.by) || {}, d = ds[k], wa = waNo(p.phone);
      return `<div class="fmc" style="border-left:4px solid ${bkCol[k]}"><div class="r1"><b>${esc(pname(b.by))}</b><span class="mut">${T('约于', 'booked')} ${esc(String(b.at).slice(5, 16).replace('T', ' '))}</span></div>
        <div class="kv"><span>${T('原来约的', 'Booked')}</span><b class="mono">${esc(dd(b.date))} ${esc(b.from)}–${esc(b.to)} · ${esc((mach(b.machine_id) || {}).reg || '')}</b></div>
        <div class="kv"><span>${T('区域', 'Area')}</span><b>${esc(zoneName(b.zone))}</b></div>
        <div class="kv"><span>${T('干什么', 'Work')}</span><b>${esc(b.cat ? U.catLabel({ cat: b.cat, catNote: b.catNote }) : T('没填', 'not given'))}</b></div>
        <div class="acts2">${p.phone ? `<a class="btn" href="tel:${esc(String(p.phone).replace(/\s/g, ''))}">☎ ${esc(p.phone)}</a>${wa ? `<a class="btn wa" href="https://wa.me/${wa}" target="_blank" rel="noopener">WhatsApp</a>` : ''}` : `<span class="mut">${T('没有电话，可以在「人员」里补上', 'No phone — add it under People')}</span>`}</div></div>`; }).join('');
    return `<div class="tlp"><div class="tlh"><b>${esc(fmtDate(vd))}</b><span class="mut">${T('同类机械时间轴', 'Same-type machines')}</span><span class="sp"></span>${[0, 1, 2].map(x => { const d = shift(d0, x); return `<button class="${d === vd ? 'on' : ''}" data-a="bkVd" data-v="${d}">${dd(d)}</button>`; }).join('')}</div>
      ${tlAxis()}${lanes.map(l => l.row).join('')}
      <div class="tllg"><span><i style="background:${bkCol[0]}"></i>${T('选中这组 · 第一条', 'Selected · 1st')}</span><span><i style="background:${bkCol[1]}"></i>${T('第二条', '2nd')}</span><span><i class="o"></i>${T('已确认的别人预约', 'Other bookings')}</span><span><i class="w"></i>${T('别的待协调', 'Other waiting')}</span><span><i class="h"></i>${T('重叠', 'Overlap')}</span></div>
      <div class="tlfree"><b>${T('这天还空着的时段（1 小时以上）', 'Free slots this day (1 h+)')}</b>${lanes.map(l => `<div><b class="mono">${esc(l.m.reg)}</b>${l.free}</div>`).join('')}</div>
      <div class="tlsec"><b>${T('系统建议', 'Suggestions')}</b><small class="mut">${T('点一条自动填好，看一下再按「确认安排」', 'Tap one to fill it in, then Confirm')}</small>
        ${sug.map(x => `<button class="sug" data-a="bkSug" data-v="${esc(x.v)}"><i style="background:${bkCol[x.k]}"></i><span>${esc(x.txt)}</span><em>${esc(x.cost)}</em></button>`).join('') || `<p class="mut" style="margin:4px 0 0">${T('三天内找不到不冲突的排法，可以「取消这段」或者「仍然确认」', 'No clash-free option in 3 days — cancel one or confirm anyway')}</p>`}</div>
      <div class="tlsec"><b>${T('两位工长', 'The foremen')}</b><div class="fmcs">${people}</div></div></div>`;
  }
  /* 三天内全部预约：按机械看时间轴 */
  function vBookAll(h) {
    const d0 = today(), vd = S.bkAllD || d0, q = (S.bkAQ || '').trim().toLowerCase(), onlyB = S.bkOnly !== false;
    const ms = S.machines.filter(m => m.active !== false && !(m.off_date && m.off_date < vd) && (!q || `${m.reg} ${m.type} ${m.capacity || ''} ${zhType(m)}`.toLowerCase().includes(q)))
      .map(m => ({ m, ...tlLane(m, vd, { all: true }) })).filter(x => !onlyB || x.n).sort((a, b) => String(a.m.type).localeCompare(String(b.m.type)) || String(a.m.reg).localeCompare(String(b.m.reg)));
    const list = S.books.filter(b => active(b) && b.date === vd && (!q || ms.some(x => x.m.id === b.machine_id))).sort((a, b) => ((mach(a.machine_id) || {}).reg + a.from).localeCompare((mach(b.machine_id) || {}).reg + b.from));
    const cnt = x => S.books.filter(b => active(b) && b.date === shift(d0, x)).length;
    h = `<div class="bkall">${h.replace('class="toolbar"', 'class="toolbar" style="margin:0"')}<div class="tlh2">${[0, 1, 2].map(x => { const d = shift(d0, x); return `<button class="${d === vd ? 'on' : ''}" data-a="bkAllD" data-v="${d}">${dd(d)} <small>${['今天', '明天', '后天'][x] ? T(['今天', '明天', '后天'][x], ['Today', 'Tomorrow', 'Day after'][x]) : ''} · ${cnt(x)}</small></button>`; }).join('')}
      <label class="search">${ICONS}<input id="bkaq" value="${esc(S.bkAQ || '')}" placeholder="${esc(T('搜机型或车牌，如：挖机、29768', 'Search type or reg'))}" autocomplete="off"></label>
      <label class="chk"><input type="checkbox" data-a="bkOnly" ${onlyB ? 'checked' : ''}> ${T('只看有预约的机械', 'Only machines with bookings')}</label></div>
      <div class="tlp tlwide"><div class="tlh"><b>${esc(fmtDate(vd))}</b><span class="mut">${T(`${ms.length} 台机械 · ${list.length} 条预约`, `${ms.length} machines · ${list.length} bookings`)}</span><span class="sp"></span>
        <span class="tllg" style="margin:0"><span><i class="ok"></i>${T('已确认', 'Confirmed')}</span><span><i class="adj"></i>${T('调度员已调整', 'Adjusted')}</span><span><i class="w"></i>${T('待协调', 'To arrange')}</span><span><i class="h"></i>${T('重叠', 'Overlap')}</span></span></div>
        ${tlAxis()}${ms.map(x => x.row).join('') || `<p class="empty">${T('这天没有预约', 'No bookings this day')}</p>`}</div>
      <div class="lbl" style="margin-top:6px">${T('预约明细', 'Booking list')}</div>
      <div class="tblw"><table class="tbl"><thead><tr><th>${t('machine')}</th><th>${T('时间', 'Time')}</th><th>${T('预约人', 'Booked by')}</th><th>${T('区域', 'Area')}</th><th>${T('干什么', 'Work')}</th><th>${T('状态', 'Status')}</th><th></th></tr></thead><tbody>
      ${list.map(b => `<tr><td><b class="mono">${esc((mach(b.machine_id) || {}).reg || b.machine_id)}</b> <small class="mut">${esc(typeLabel(mach(b.machine_id) || { type: '' }))}</small></td><td class="mono">${esc(b.from)}–${esc(b.to)}${b.adj ? `<br><small class="mut">${T('原', 'was')} ${esc(dd(b.adj.from.date))} ${esc(b.adj.from.from)}–${esc(b.adj.from.to)} ${esc((mach(b.adj.from.machine_id) || {}).reg || '')}</small>` : ''}</td><td>${esc(pname(b.by))}</td><td>${esc(zoneName(b.zone))}</td><td>${esc(b.cat ? U.catLabel({ cat: b.cat, catNote: b.catNote }) : '—')}</td><td>${bookChip(b)}</td><td><button class="linkb red" data-a="bkDrop" data-v="${esc(b.id)}">${T('取消', 'Cancel')}</button></td></tr>`).join('') || `<tr><td colspan="7" class="empty">${t('empty')}</td></tr>`}</tbody></table></div></div>`;
    return h;
  }

  function vBookDisp() {
    const C = conflicts(), d0 = today();
    const nT = overUses(d0).filter(x => !x.sg.over.ack).length + noShows().length;
    let h = `<div class="toolbar">${seg('bkTab', S.bkTab || 'todo', [['todo', `${T('待协调', 'To arrange')} ${C.length}`], ['today', `${T('今天动态', 'Today')}${nT ? ' ' + nT : ''}`], ['all', T('三天全部', 'All (3 days)')]])}</div>`;
    if (S.bkTab === 'today') return `<div class="bktoday">${h}${vToday()}</div>`;
    if ((S.bkTab || 'todo') === 'todo') {
      if (!C.length) return h + `<div class="fmnone"><i>✓</i><b>${T('没有冲突', 'No clashes')}</b><small>${T('工长预约撞时间时会出现在这里', 'Clashing bookings show up here')}</small></div>`;
      const keys = C.map(gkey); if (!keys.includes(S.bkSel)) { S.bkSel = keys[0]; S.bkVd = ''; }
      const selG = C[keys.indexOf(S.bkSel)], panel = bkTimeline(selG);
      h = `<div class="bkwrap"><div class="bkl">${h}<p class="hint" style="margin:0">${T('点一组冲突，右边显示那天同类机械的时间轴', 'Tap a clash to see that day for all machines of the same type')}</p>` + C.map(grp => {
        const ids = grp.map(b => b.id), ds = ids.map(draftOf), first = grp[0], on = gkey(grp) === S.bkSel;
        const sameType = mach(first.machine_id) ? S.machines.filter(x => x.active !== false && x.type === mach(first.machine_id).type) : [];
        let warn = '';
        for (let i = 0; i < ds.length && !warn; i++) { const a = ds[i];
          for (let j = i + 1; j < ds.length; j++) { const b = ds[j]; if (a.machine_id === b.machine_id && a.date === b.date && mins(a.from) < mins(b.to) && mins(b.from) < mins(a.to)) { warn = T('两条在同一天同一台机械上仍然重叠', 'Still overlapping on the same machine'); break; } }
          if (!warn) { const o = S.books.filter(x => active(x) && !ids.includes(x.id) && x.machine_id === a.machine_id && x.date === a.date && mins(x.from) < mins(a.to) && mins(a.from) < mins(x.to))[0]; if (o) warn = T(`${(mach(o.machine_id) || {}).reg} ${o.date.slice(5)} ${o.from}–${o.to} 已有 ${pname(o.by)} 的预约`, `${(mach(o.machine_id) || {}).reg} already booked ${o.from}–${o.to} by ${pname(o.by)}`); }
          if (!warn && a.date === d0 && mach(a.machine_id) && openBd(mach(a.machine_id))) warn = T(`${mach(a.machine_id).reg} 今天故障中`, `${mach(a.machine_id).reg} is broken today`); }
        return `<div class="bkc${on ? ' on' : ''}" data-a="bkSel" data-v="${esc(gkey(grp))}"><div class="r0"><b>${esc(fmtDate(first.date))}</b><span class="mut">${esc(typeLabel(mach(first.machine_id) || { type: '' }))} · ${T('原来都约了', 'all booked')} <b class="mono">${esc((mach(first.machine_id) || {}).reg || '')}</b></span></div>
          ${grp.map((b, k) => { const d = ds[k], di = Math.round((new Date(d.date) - new Date(d0)) / 864e5);
            return `<div class="bki" style="border-left:4px solid ${bkCol[k]}"><div><b>${esc(pname(b.by))}</b><small>${esc(zoneName(b.zone))} · ${k === 0 && b.status !== 'wait' ? T('先约', 'first') : T('后约', 'later')} · ${T('约于', 'at')} ${esc(String(b.at).slice(5, 16).replace('T', ' '))}</small></div>
              <div class="bkdays">${[0, 1, 2].map(x => `<button class="${di === x ? 'on' : ''}" data-a="bkAdj" data-v="${esc(b.id)}|d|${x}">${dLbl(x)}</button>`).join('')}</div>
              <div class="bkt"><button data-a="bkAdj" data-v="${esc(b.id)}|a|-30">−</button><b class="mono">${esc(d.from)}</b><button data-a="bkAdj" data-v="${esc(b.id)}|a|30">+</button><span>→</span><button data-a="bkAdj" data-v="${esc(b.id)}|b|-30">−</button><b class="mono">${esc(d.to)}</b><button data-a="bkAdj" data-v="${esc(b.id)}|b|30">+</button></div>
              <div class="bkms">${sameType.map(x => `<button class="${d.machine_id === x.id ? 'on' : ''}" data-a="bkAdj" data-v="${esc(b.id)}|m|${esc(x.id)}"><b class="mono">${esc(x.reg)}</b> ${esc(x.capacity || '')}</button>`).join('')}</div><button class="btn bkdrop" data-a="bkDrop" data-v="${esc(b.id)}">${T('取消这段', 'Cancel this one')}</button></div>`; }).join('')}
          <div class="r9"><span class="${warn ? 'red' : 'okc'}">${warn ? '⚠ ' + esc(warn) : '✓ ' + T('日期、时间和机械都不冲突了', 'No clash any more')}</span><button class="btn ${warn ? '' : 'go'}" data-a="bkOk" data-v="${esc(ids.join(','))}">${warn ? T('仍然确认', 'Confirm anyway') : T('确认安排', 'Confirm')}</button></div>${on ? `<div class="tlin">${panel}</div>` : ''}</div>`;
      }).join('') + `</div><aside class="tlside">${panel}</aside></div>`;
      return h + `<p class="hint">${T('确认后两条都变成「已确认」，两位工长在预约页看到调整后的日期、时间和机械（标「调度员已调整」）。实在排不开，可以先「取消这段」，工长会看到「调度员已取消」和原因。', 'Both bookings become confirmed; the foremen see the new date, time and machine. If it cannot fit, cancel one — the foreman sees it with your reason.')}</p>`;
    }
    return vBookAll(h);
  }

  /* ---------- 「我的机械」：工长看自己叫过的段，可以远程结束、改工作内容 ---------- */
  function vMine() {
    const d0 = S.date, list = S.ts.filter(ts => ts.date === d0 && (ts.segs || []).some(s => s.foreman === S.me.id));
    let h = `<div class="fmtop"><div class="seg full"><button data-a="opday" data-v="0" class="${S.date === today() ? 'on' : ''}">${t('today')}</button><button data-a="opday" data-v="-1" class="${S.date === shift(today(), -1) ? 'on' : ''}">${t('yesterday')}</button><button data-a="dayPick">${T('选日期', 'Pick day')}</button></div></div>
      <p class="fmdate">${esc(fmtDate(d0))} · ${T('扫机械上的二维码开始 / 结束', 'Scan the machine QR to start / finish')}</p>`;
    /* 我的预约被别人占用了 */
    const took = overUses(d0).filter(x => x.sg.over.by === S.me.id);
    if (d0 === today()) h += noShows(true).filter(b => b.by === S.me.id).map(b => `<div class="scbk i"><b>⏱ ${T(`你约的 ${(mach(b.machine_id) || {}).reg} ${b.from}–${b.to} 已开始 ${mins(nowHM()) - mins(b.from)} 分钟，还没扫码`, `Your ${(mach(b.machine_id) || {}).reg} booking started ${mins(nowHM()) - mins(b.from)} min ago — not scanned`)}</b><small>${T('机械到了请扫码开始；不用了请在「预约」里取消，让给别人', 'Scan when it arrives, or cancel it under Book')}</small></div>`).join('');
    h += took.map(x => `<div class="scbk w"><b>⇄ ${T(`你约的 ${(x.m || {}).reg} ${x.sg.over.from}–${x.sg.over.to} 被 ${pname(x.sg.foreman)} 占用了`, `${pname(x.sg.foreman)} used your ${(x.m || {}).reg} booking ${x.sg.over.from}–${x.sg.over.to}`)}</b><small>${T(`${x.sg.from} 开始`, `from ${x.sg.from}`)}${x.sg.over.reason ? ' · ' + T('原因', 'reason') + '：' + esc(x.sg.over.reason) : ''} · ${T('调度员已收到', 'Dispatcher notified')}</small>${callBtns(x.sg.foreman)}</div>`).join('');
    if (!list.length) return h + `<div class="fmnone"><i>⌁</i><b>${T('这天没有机械给你干活', 'No machine worked for you')}</b><small>${T('叫来的机械到了，扫它的二维码点「开始工作」', 'When a machine arrives, scan its QR and tap Start')}</small></div>`;
    return h + list.map(ts => { const m = mach(ts.machine_id) || { reg: ts.machine_id, type: '' }, mine = ts.segs.filter(s => s.foreman === S.me.id).sort((a, b) => mins(a.from) - mins(b.from)), lock = ts.status === 'approved';
      return `<div class="fcard" style="border-color:${mine.some(RUNNING) ? 'var(--ok)' : 'var(--line)'}"><div class="r1"><span><b class="mono">${esc(m.reg)}</b> <span class="mut">${esc(typeLabel(m))}</span></span>${U.t ? `<span class="chip st-${ts.status}">${t('st_' + ts.status)}</span>` : ''}</div>
        ${mine.map(s => `<div class="myseg"><div><b class="mono">${esc(s.from)}–${esc(s.to || T('进行中', 'now'))}</b>${s.auto ? ` <span class="chip st-submitted">${T('自动结束', 'auto-ended')}</span>` : ''}${s.ended && s.ended.startsWith('taken:') ? ` <small class="mut">${T('被 ' + pname(s.ended.slice(6)) + ' 接走', 'taken by ' + pname(s.ended.slice(6)))}</small>` : ''}<small>${esc(zoneName(s.zone))} · ${s.cat ? esc(U.catLabel(s)) : `<span class="red">${T('没选工作内容', 'No work type')}</span>`}</small></div>
          <div class="acts2">${!lock ? `<button class="btn" data-a="myCat" data-v="${esc(ts.date + '|' + ts.machine_id + '|' + s.id)}">${T('改工作内容', 'Edit work')}</button>` : ''}${RUNNING(s) && ts.date === today() ? `<button class="btn go" data-a="myEnd" data-v="${esc(ts.machine_id + '|' + s.id)}">${T('结束', 'Finish')}</button>` : ''}</div></div>`).join('')}</div>`; }).join('');
  }

  const ICONS = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>';
  return { view, vBook, vBookDisp, vMine, actions, autoClose, conflicts, running, curSeg, zhType, typeLabel, bookChip, overUses, noShows, todoCount };
})();

/* 演示数据的版本：改了演示数据就加一，旧数据会在打开时自动重新生成 */
const DEMO_V = '9';
(async () => {
  if (DB.broken) { $('#app').innerHTML = `<div class="err">${T('连不上数据库（网络问题或数据库组件没加载）。请检查网络后刷新页面。', 'Cannot reach the database. Check the network and reload.')}</div><button class="btn go wide" onclick="location.reload()">${t('refresh')}</button>`; return; }
  if (!DB.live) { const b = $('#demo'); b.hidden = false; b.textContent = t('demo'); }
  try { await DB.restore(); } catch (e) { console.error(e); }
  /* 演示：换了一天，自动把今天和昨天的演示数据重新生成，看板不会全是「未开工」 */
  /* 演示链接（幻灯片上的二维码）：?demo=用户&tab=页面[&sub=子页][&rpt=1][&m=车牌]，只在演示模式下有效。
     第一次打开会先生成一个月的演示数据，然后直接以这个身份登录、打开对应页面 */
  const QP = new URLSearchParams(location.search), qDemo = QP.get('demo');
  if (!DB.live && qDemo && SEED.people.some(p => p.id === qDemo)) {
    S.tour = { tab: QP.get('tab') || '', sub: QP.get('sub') || '', rpt: QP.get('rpt') === '1' };
    ['demo', 'tab', 'sub', 'rpt'].forEach(k => QP.delete(k));
    history.replaceState(null, '', location.pathname + (QP.toString() ? '?' + QP : ''));
    if (localStorage.getItem('mts_demo_month') !== today().slice(0, 7) + '_' + DEMO_V) {
      $('#app').innerHTML = `<div class="login" style="text-align:center"><h2>${T('正在准备演示数据…', 'Preparing demo data…')}</h2><p class="hint">${T('只存在这台手机的浏览器里，几秒钟就好', 'Kept in this browser only. A few seconds.')}</p></div>`;
      try { await DEMO.fillMonth(); localStorage.setItem('mts_demo_month', today().slice(0, 7) + '_' + DEMO_V); } catch (e) { console.error(e); }
    }
    await DB.login(qDemo);
  }
  if (!DB.live) { const dd = localStorage.getItem('mts_demo_day'); if (dd && (dd !== today() || localStorage.getItem('mts_demo_v') !== DEMO_V)) { try { await DEMO.fill(); } catch (e) { console.error(e); } } }
  start();
})();
}
