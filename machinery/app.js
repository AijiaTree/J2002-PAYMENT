/* 主程序：登录、各角色页面
   流程：操作手按“换地方”记录一天的轨迹（Zone + 哪位工长叫的）→ 提交
        → 每位工长核对自己叫过的那几段（补工作类别、道路）→ 全部确认后 SE 审核 */
{
const { t, L2, $, esc, today, shift, fmtDate, nowHM, r2, fh, uid, gross, bdOverlap, bdHours, bdPending, zoneName, roadsOf, segLabel, segCalc, sheet, toast, pickTime, pickNum, pickOne, pickText } = U;
const L = LISTS;
const TABS = {
  operator: ['op'], foreman: ['fm'], mechanic: ['board', 'bd', 'export'],
  se: ['board', 'approve', 'fm', 'export'],
  admin: ['board', 'fm', 'approve', 'bd', 'export', 'machines', 'people', 'op']
};
const S = { apSel: new Set(), apFilter: 'todo', me: null, tab: '', date: today(), machines: [], people: [], ts: [], recent: [], bds: [], drafts: {}, opM: '', fmOpen: '', fmAll: false, bdFilter: 'todo', loading: false, showNt: false };
window.APP = S;
const qm = new URLSearchParams(location.search).get('m') || '';
const wide = () => window.matchMedia('(min-width:1024px)').matches;

const byId = (arr, id) => arr.find(x => x.id === id);
const person = id => byId(S.people, id);
const pname = id => (person(id) || {}).name || '—';
const mach = id => byId(S.machines, id);
const tsOf = (mid, date = S.date) => S.ts.find(x => x.machine_id === mid && x.date === date);
const isAdmin = () => S.me && S.me.role === 'admin';
const isBoss = () => S.me && ['se', 'admin'].includes(S.me.role);
const stChip = st => `<span class="chip st-${st || 'none'}">${t('st_' + (st || 'none'))}</span>`;
const owner = (sg, m) => sg.foreman || m.foreman || '';
const bdsOk = (mid, date) => S.bds.filter(b => b.machine_id === mid && b.date === date && b.status === 'confirmed');
const calc = (ts, m) => segCalc(ts, m.by_trip, bdsOk(m.id, ts.date));
const foremen = () => S.people.filter(p => ['foreman', 'se'].includes(p.role) && p.active !== false);
const sortedIdx = ts => (ts.segs || []).map((sg, i) => ({ sg, i })).sort((a, b) => U.mins(a.sg.from || '00:00') - U.mins(b.sg.from || '00:00'));

async function save(tbl, o, msg) {
  try { await DB.put(tbl, o); if (msg) toast(msg); return true; }
  catch (e) { console.error(e); toast(t('failed'), true); return false; }
}
function upsertLocal(arr, o) { const i = arr.findIndex(x => x.id === o.id); if (i >= 0) arr[i] = o; else arr.push(o); }
async function saveTs(ts, msg) {
  if (ts.status === 'none' || !ts.status) ts.status = 'open';
  ts.updated = new Date().toISOString();
  upsertLocal(S.ts, ts); delete S.drafts[ts.id];
  render();
  return save('timesheets', ts, msg);
}

/* ---------- 读取数据 ---------- */
async function loadBase() {
  [S.machines, S.people] = await Promise.all([DB.list('machines'), DB.list('profiles')]);
  S.machines.sort((a, b) => String(a.reg).localeCompare(String(b.reg), 'en', { numeric: true }));
}
async function loadDay() {
  S.loading = true; render();
  try {
    const [ts, recent, bds] = await Promise.all([DB.list('timesheets', { date: S.date }), DB.list('timesheets', { from: shift(S.date, -10), to: shift(S.date, -1) }), DB.list('breakdowns', { from: shift(S.date, -60), to: shift(S.date, 1) })]);
    S.ts = ts; S.recent = recent; S.bds = bds;
  } catch (e) { console.error(e); toast(t('failed'), true); }
  S.loading = false; render();
}
/* 上一次的位置和工长（默认接着用） */
function lastPlace(m) {
  const prev = S.recent.filter(x => x.machine_id === m.id && x.date < S.date && x.segs && x.segs.length).sort((a, b) => a.date.localeCompare(b.date)).pop();
  if (!prev) return null;
  const sg = m.by_trip ? prev.segs[prev.segs.length - 1] : sortedIdx(prev).pop().sg;
  return { zone: sg.zone, foreman: sg.foreman || '' };
}
function newTs(m, by) {
  const d = L.defaultBlocks, key = S.date + '_' + m.id;
  const ts = { id: key, date: S.date, machine_id: m.id, operator_id: m.operator || '', am: [...d.am], pm: [...d.pm], nt: [...d.nt], meter: ['', ''], status: 'none', segs: [] };
  if (by) ts.filled_by = by;
  const lp = lastPlace(m);
  if (lp && lp.zone && !m.by_trip) ts.segs.push({ id: uid('sg'), from: d.am[0], zone: lp.zone, foreman: lp.foreman });
  if (m.by_trip) ts.tripFm = (lp && lp.foreman) || m.foreman || '';
  return ts;
}
function getTs(mid) { const have = tsOf(mid); if (have) return have; const key = S.date + '_' + mid; return S.drafts[key] || (S.drafts[key] = newTs(mach(mid))); }

/* ---------- 外框 ---------- */
function render() {
  const app = $('#app');
  if (!S.me) return;
  const tabs = TABS[S.me.role] || [];
  if (!tabs.includes(S.tab)) S.tab = tabs[0];
  $('#who').textContent = S.me.name;
  $('#lang').textContent = U.lang() === 'zh' ? 'EN' : '中文';
  $('#tabs').innerHTML = tabs.length > 1 ? tabs.map(k => `<button data-a="tab" data-v="${k}" class="${k === S.tab ? 'on' : ''}">${t('tab_' + k)}</button>`).join('') : '';
  $('#tabs').style.display = tabs.length > 1 ? '' : 'none';
  document.body.classList.toggle('hasnav', tabs.length > 1);
  document.body.classList.toggle('office', wide() && tabs.length > 1);
  const v = { board: vBoard, op: vOp, fm: vFm, approve: vApprove, bd: vBd, export: vExport, machines: vMachines, people: vPeople }[S.tab];
  app.innerHTML = (S.loading ? `<p class="hint">${t('loading')}</p>` : '') + v();
}
function dateNav() {
  return `<div class="dnav"><button data-a="day" data-v="-1" aria-label="prev">‹</button>
    <button class="d" data-a="dayPick">${esc(fmtDate(S.date))}${S.date === today() ? ` · ${t('today')}` : ''}</button>
    <button data-a="day" data-v="1" aria-label="next" ${S.date >= today() ? 'disabled' : ''}>›</button></div>`;
}
function timesBlock(ts, edit, pre) {
  const row = (k, lb) => `<div class="tb"><span class="tl">${t(lb)}</span>
    <button class="tm" data-a="${pre}time" data-f="${k}.0" ${edit ? '' : 'disabled'}>${esc(ts[k][0] || '--:--')}</button><span class="to">→</span>
    <button class="tm" data-a="${pre}time" data-f="${k}.1" ${edit ? '' : 'disabled'}>${esc(ts[k][1] || '--:--')}</button>
    <span class="th">${fh(U.span(ts[k][0], ts[k][1]))}</span></div>`;
  const showNt = ts.nt[0] || ts.nt[1] || S.showNt;
  return `<div class="card times">${row('am', 'morning')}${row('pm', 'afternoon')}${showNt ? row('nt', 'night') : (edit ? `<button class="add" data-a="night">${t('addNight')}</button>` : '')}</div>`;
}
function hoursBar(ts, mid, date) {
  const g = gross(ts), bd = bdHours(S.bds, mid, date), pend = bdPending(S.bds, mid, date);
  return `<div class="hbar"><div><b>${fh(g)}</b>${t('total')}</div><div class="${bd ? 'red' : ''}"><b>${fh(bd)}</b>${t('bdHours')}${pend ? `<small>+${pend} ${t('pendingBd')}</small>` : ''}</div><div class="big"><b>${fh(Math.max(0, g - bd))}</b>${t('net')}</div></div>`;
}
/* 选位置 / 选工长 */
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

/* ================= 操作手 ================= */
function myMachines() {
  if (isAdmin()) return S.machines.filter(m => m.active !== false);
  return S.machines.filter(m => m.active !== false && m.operator === S.me.id);
}
const opEditable = ts => ['none', 'open', 'submitted', 'returned'].includes(ts.status || 'none');
function vOp() {
  const ms = myMachines();
  if (!ms.length) return `<p class="empty">${t('noMachines')}</p>`;
  if (!ms.find(m => m.id === S.opM)) S.opM = (ms.find(m => m.reg === qm) || ms[0]).id;
  const m = mach(S.opM), ts = getTs(m.id), st = ts.status, edit = opEditable(ts);
  const open = S.bds.filter(b => b.machine_id === m.id && b.status === 'open');
  const old = open.find(b => b.date < S.date), cur = open.find(b => b.date === S.date);
  let h = `<div class="seg"><button data-a="opday" data-v="0" class="${S.date === today() ? 'on' : ''}">${t('today')}</button><button data-a="opday" data-v="-1" class="${S.date === shift(today(), -1) ? 'on' : ''}">${t('yesterday')}</button></div>`;
  if (ms.length > 1) h += `<div class="mchips">${ms.map(x => `<button data-a="opM" data-v="${esc(x.id)}" class="${x.id === m.id ? 'on' : ''}">${esc(x.reg)}<small>${esc(x.type)}</small></button>`).join('')}</div>`;
  h += `<div class="mhead"><div><b>${esc(m.reg)}</b> ${esc(m.type)} ${esc(m.capacity || '')}<br><small>${esc(m.supplier || '')}</small></div>${stChip(st)}</div>`;
  if (st === 'returned') h += `<div class="err">${t('returnedWhy')}：${esc(ts.return_reason || '')}</div>`;
  if (old) h += `<div class="card alarm"><b>${t('stillBroken')}</b><small>${esc(fmtDate(old.date))} ${esc(old.start)} · ${esc(L2(L.bdParts.find(p => p.id === old.part)))}</small>
    <div class="brow"><button class="btn red" data-a="bdStill" data-v="${esc(old.id)}">${t('stillBrokenYes')}</button><button class="btn" data-a="bdFixedBefore" data-v="${esc(old.id)}">${t('fixedEarlier')}</button></div></div>`;
  if (cur) h += `<div class="card alarm"><b>${t('bdSince')} ${esc(cur.start)}</b><small>${esc(L2(L.bdParts.find(p => p.id === cur.part)))}</small><button class="btn ok wide" data-a="bdFix" data-v="${esc(cur.id)}">${t('fixed')}</button></div>`;
  else if (S.date === today() && !old) h += `<button class="broke" data-a="bdNew">${t('broke')}</button>`;
  h += m.by_trip ? opTrips(m, ts, edit) : opMoves(m, ts, edit);
  h += timesBlock(ts, edit, 'op');
  h += `<div class="card meter"><span class="lbl">${t('meter')}</span><div class="mrow2"><button class="tm" data-a="opMeter" data-v="0" ${edit ? '' : 'disabled'}>${esc(ts.meter?.[0] || t('mStart'))}</button><span class="to">→</span><button class="tm" data-a="opMeter" data-v="1" ${edit ? '' : 'disabled'}>${esc(ts.meter?.[1] || t('mEnd'))}</button></div></div>`;
  h += hoursBar(ts, m.id, S.date);
  const todays = S.bds.filter(b => b.machine_id === m.id && b.date === S.date && b.status !== 'open');
  if (todays.length) h += `<div class="card"><span class="lbl">${t('bdTime')}</span>${todays.map(b => `<div class="bdl">${esc(b.start)}–${esc(b.end)} · ${esc(L2(L.bdParts.find(p => p.id === b.part)))} · ${t('bd_' + b.status)}${b.status === 'confirmed' ? ` ${fh(b.hours)}h` : ''}</div>`).join('')}</div>`;
  if (edit) h += `<button class="add" data-a="bdAdd">${t('addBd')}</button>`;
  if (edit) h += `<div class="bar"><button class="btn go" data-a="opSubmit" ${(ts.segs || []).length ? '' : 'disabled'}>${['none', 'open'].includes(st) ? t('submit') : t('save')}</button></div>`;
  return h;
}
/* 普通机械：现在在哪 + 换地方 + 时间轴 */
function opMoves(m, ts, edit) {
  const idx = sortedIdx(ts);
  if (!idx.length) return `<div class="card info"><b class="q">${t('whereToday')}</b><div class="grid">${L.zones.map(z => `<button class="tile" data-a="opFirst" data-v="${z.id}" ${edit ? '' : 'disabled'}>${esc(z.name)}${z.sub ? `<small>${esc(z.sub)}</small>` : ''}</button>`).join('')}</div></div>`;
  const now = idx[idx.length - 1].sg, hrs = calc(ts, m);
  let h = `<div class="card now"><span class="lbl">${t('nowAt')}</span><div class="nowz">${esc(zoneName(now.zone))}</div><div class="nowf">${t('calledBy')}: <b>${esc(pname(now.foreman))}</b></div>
    ${edit ? `<button class="btn go wide moved" data-a="opMove">${t('moved')}</button>` : ''}</div>`;
  h += `<div class="card"><span class="lbl">${t('timeline')}</span>` + idx.map(({ sg, i }, k) => `<div class="sgr">
    <button class="tm sm" data-a="sgFrom" data-v="${i}" ${edit && k > 0 ? '' : 'disabled'}>${esc(k === 0 ? (ts.am[0] || sg.from) : sg.from)}</button>
    <button class="sgz" data-a="sgZone" data-v="${i}" ${edit ? '' : 'disabled'}><b>${esc(zoneName(sg.zone))}</b><small>${esc(pname(sg.foreman))}</small></button>
    <span class="th">${fh(hrs[i].h)}h</span>
    ${edit && idx.length > 1 ? `<button class="x" data-a="sgDel" data-v="${i}" aria-label="delete">×</button>` : ''}</div>`).join('') + '</div>';
  return h;
}
/* 水车：给谁干活 + 每个地方 +1 趟 */
function opTrips(m, ts, edit) {
  const fm = ts.tripFm ?? m.foreman ?? '';
  let h = `<div class="card info"><span class="lbl">${t('forFm')}</span><button class="fld" data-a="tripFm" ${edit ? '' : 'disabled'}><b>${esc(pname(fm))}</b><span>${t('change')}</span></button>
    <p class="hint">${t('tripsTap')}</p><div class="tripg">`;
  h += L.zones.map(z => { const sg = (ts.segs || []).find(x => x.zone === z.id && (x.foreman || '') === fm); const n = sg ? sg.n : 0;
    return `<div class="trip ${n ? 'on' : ''}"><span><b>${esc(z.name)}</b><small>${n} ${t('trips')}</small></span>
      <button class="st" data-a="trip" data-v="${z.id}" data-d="-1" ${edit && n ? '' : 'disabled'}>−</button><button class="st p plus" data-a="trip" data-v="${z.id}" data-d="1" ${edit ? '' : 'disabled'}>+1</button></div>`; }).join('');
  h += '</div></div>';
  const rows = (ts.segs || []).filter(x => x.n > 0);
  if (rows.length) { const hrs = calc(ts, m); h += `<div class="card"><span class="lbl">${t('timeline')}</span>${ts.segs.map((x, i) => x.n > 0 ? `<div class="bdl">${esc(zoneName(x.zone))} · ${esc(pname(x.foreman))} · <b>${x.n} ${t('trips')}</b> · ${fh(hrs[i].h)}h</div>` : '').join('')}</div>`; }
  return h;
}

/* ================= 工长核对 ================= */
function involved(m) {
  const ts = tsOf(m.id);
  if (m.foreman === S.me.id) return true;
  return !!(ts && (ts.segs || []).some(sg => owner(sg, m) === S.me.id));
}
const mineTodo = (ts, m) => (ts.segs || []).filter(sg => (m.by_trip ? sg.n > 0 : true) && owner(sg, m) === S.me.id && !sg.ok_by).length;
function vFmM() {
  if (S.fmOpen && mach(S.fmOpen)) return vFmDetail(mach(S.fmOpen));
  const all = S.me.role !== 'foreman' || S.fmAll;
  const ms = S.machines.filter(m => m.active !== false && (all || involved(m)));
  let h = dateNav();
  if (['foreman', 'se'].includes(S.me.role)) h += `<button class="btn go wide" data-a="callM">${t('callMachine')}</button>`;
  if (S.me.role === 'foreman') h += `<div class="seg"><button data-a="fmAll" data-v="0" class="${!S.fmAll ? 'on' : ''}">${t('mine')}</button><button data-a="fmAll" data-v="1" class="${S.fmAll ? 'on' : ''}">${t('all')}</button></div>`;
  const order = { submitted: 0, returned: 1, open: 2, none: 3, checked: 4, approved: 5 };
  const rows = ms.map(m => ({ m, ts: tsOf(m.id) })).map(r => ({ ...r, todo: r.ts ? mineTodo(r.ts, r.m) : 0 }))
    .sort((a, b) => (b.todo > 0) - (a.todo > 0) || order[a.ts?.status || 'none'] - order[b.ts?.status || 'none']);
  h += rows.map(({ m, ts, todo }) => { const now = ts && ts.segs && ts.segs.length ? (m.by_trip ? null : sortedIdx(ts).pop().sg) : null;
    return `<button class="mrowb" data-a="fmOpen" data-v="${esc(m.id)}">
    <span><b>${esc(m.reg)}</b> ${esc(m.type)}<small>${esc(pname(m.operator))}${now ? ` · ${esc(zoneName(now.zone))} · ${esc(pname(now.foreman))}` : ''}</small></span>
    <span class="r">${todo && ts.status !== 'open' ? `<span class="chip todo">${t('toCheck')} ${todo}</span>` : ''}${ts ? `<b>${fh(gross(ts))}h</b>` : ''}${bdPending(S.bds, m.id, S.date) ? '<i class="dotr"></i>' : ''}${stChip(ts?.status)}</span></button>`; }).join('') || `<p class="empty">${t('empty')}</p>`;
  return h;
}
function vFmDetail(m) {
  let ts = tsOf(m.id) || S.drafts[S.date + '_' + m.id];
  let h = `<button class="backb" data-a="fmClose">‹ ${t('back')}</button>
    <div class="mhead"><div><b>${esc(m.reg)}</b> ${esc(m.type)} ${esc(m.capacity || '')}<br><small>${esc(fmtDate(S.date))} · ${t('operator')}: ${esc(pname(m.operator))}</small></div>${stChip(ts?.status)}</div>`;
  if (!ts) return h + `<button class="wide btn" data-a="fmFill" data-v="${esc(m.id)}">${t('fillFor')}</button>`;
  const locked = ts.status === 'approved' && !isAdmin();
  const timesEdit = !locked && (isBoss() || m.foreman === S.me.id);
  h += timesBlock(ts, timesEdit, 'fm');
  h += hoursBar(ts, m.id, S.date);
  const hrs = calc(ts, m);
  const list = m.by_trip ? ts.segs.map((sg, i) => ({ sg, i })).filter(x => x.sg.n > 0) : sortedIdx(ts);
  h += `<div class="card"><span class="lbl">${t('timeline')}</span>`;
  h += list.map(({ sg, i }, k) => {
    const mine = isBoss() || owner(sg, m) === S.me.id, ed = mine && !locked;
    return `<div class="sgc ${mine ? '' : 'other'} ${sg.ok_by ? 'ok' : ''}">
      <div class="sgh">${m.by_trip ? `<b>${sg.n} ${t('trips')}</b>` : `<button class="tm sm" data-a="fsFrom" data-v="${i}" ${ed && k > 0 ? '' : 'disabled'}>${esc(k === 0 ? (ts.am[0] || sg.from) : sg.from)}</button>`}
        <button class="sgz" data-a="fsZone" data-v="${i}" ${ed ? '' : 'disabled'}><b>${esc(zoneName(sg.zone))}</b><small>${t('calledBy')}: ${esc(pname(owner(sg, m)))}${sg.foreman ? '' : ' *'}</small></button>
        <span class="th">${fh(hrs[i].h)}h</span></div>
      ${mine ? `<div class="sgb"><button class="wfb ${sg.cat ? '' : 'need'}" data-a="fsCat" data-v="${i}" ${ed ? '' : 'disabled'}>${sg.cat ? esc(L2(U.catOf(sg.cat))) : t('whatWork')}</button>
        <div class="chips"><button data-a="fsRoad" data-v="${i}" ${ed ? '' : 'disabled'}>${sg.road ? esc(sg.road + (sg.part ? ' ' + sg.part : '')) : t('road')}</button>
        <button data-a="fsDetail" data-v="${i}" ${ed ? '' : 'disabled'}>${sg.detail ? esc(sg.detail) : t('detail')}</button>
        ${ed && !m.by_trip && list.length > 1 ? `<button data-a="fsDel" data-v="${i}">${t('delSeg')}</button>` : ''}</div></div>`
      : `<div class="hint">${sg.cat ? esc(L2(U.catOf(sg.cat))) : ''}</div>`}
      <div class="sgs">${sg.ok_by ? `✓ ${t('segOk')} · ${esc(pname(sg.ok_by))}` : t('segTodo')}</div></div>`;
  }).join('');
  if (!locked && !m.by_trip) h += `<button class="add" data-a="fsSplit">${t('split')}</button>`;
  h += '</div>';
  if (gross(ts) > 10) h += `<div class="card"><span class="lbl">${t('otReason')}</span><div class="chips">${['ot1', 'ot2', 'ot3', 'ot4'].map(k => `<button data-a="ot" data-v="${k}" class="${ts.ot === k ? 'on' : ''}" ${timesEdit ? '' : 'disabled'}>${t(k)}</button>`).join('')}</div></div>`;
  if (ts.status === 'returned') h += `<div class="err">${t('returnedWhy')}：${esc(ts.return_reason || '')}</div>`;
  const mineSegs = list.filter(({ sg }) => isBoss() || owner(sg, m) === S.me.id);
  const ready = mineSegs.length && mineSegs.every(({ sg }) => sg.cat);
  const waitingOp = ts.status === 'open' && S.date >= today() && !ts.filled_by;
  if (waitingOp) h += `<p class="hint">${t('st_open')} — ${t('operator')}</p>`;
  else if (mineSegs.length && !ready) h += `<p class="hint red">${t('needCat')}</p>`;
  else if (!mineSegs.some(({ sg }) => !sg.ok_by) && ts.status === 'submitted') h += `<p class="hint">${t('waitOthers')}</p>`;
  if (!locked && ts.status !== 'checked') h += `<div class="bar"><button class="btn" data-a="fmReturn">${t('doReturn')}</button><button class="btn go" data-a="fmConfirm" ${ready && !waitingOp ? '' : 'disabled'}>${t('confirmMine')}</button></div>`;
  else if (!locked && isBoss()) h += `<div class="bar"><button class="btn go" data-a="fmSave">${t('save')}</button></div>`;
  return h;
}

/* ================= SE 审核 ================= */
function vApproveM() {
  let h = dateNav();
  const ms = S.machines.filter(m => m.active !== false);
  const checked = ms.filter(m => tsOf(m.id)?.status === 'checked');
  if (checked.length > 1) h += `<button class="btn go wide" data-a="apAll">${t('approveAll')} (${checked.length})</button>`;
  const order = { checked: 0, submitted: 1, returned: 2, open: 3, none: 4, approved: 5 };
  h += ms.map(m => ({ m, ts: tsOf(m.id) })).sort((a, b) => order[a.ts?.status || 'none'] - order[b.ts?.status || 'none']).map(({ m, ts }) => {
    if (!ts) return `<div class="card ap dim"><div class="dtop"><span><b>${esc(m.reg)}</b> ${esc(m.type)}<small>${esc(pname(m.operator))}</small></span>${stChip('none')}</div></div>`;
    const bd = bdHours(S.bds, m.id, S.date), hrs = calc(ts, m);
    return `<div class="card ap"><div class="dtop"><span><b>${esc(m.reg)}</b> ${esc(m.type)}<small>${esc(pname(m.operator))}</small></span>${stChip(ts.status)}</div>
      <div class="apt">${['am', 'pm', 'nt'].filter(k => ts[k] && ts[k][0]).map(k => `${esc(ts[k][0])}–${esc(ts[k][1])}`).join(' · ')}　<b>${fh(gross(ts))}h</b>${bd ? ` − B/D ${fh(bd)}h` : ''}${bdPending(S.bds, m.id, S.date) ? ` <span class="red">(${t('pendingBd')})</span>` : ''}${ts.ot ? ` · ${t(ts.ot)}` : ''}</div>
      ${(m.by_trip ? ts.segs.map((sg, i) => ({ sg, i })).filter(x => x.sg.n > 0) : sortedIdx(ts)).map(({ sg, i }) => `<div class="wfline">${m.by_trip ? `${sg.n} ${t('trips')}` : esc(sg.from)} · ${esc(segLabel(sg))} · ${esc(pname(owner(sg, m)))} — ${fh(hrs[i].h)}h ${sg.ok_by ? '✓' : ''}</div>`).join('')}
      ${ts.status === 'checked' ? `<div class="brow"><button class="btn" data-a="apRet" data-v="${esc(m.id)}">${t('doReturn')}</button><button class="btn go" data-a="apOk" data-v="${esc(m.id)}">${t('doApprove')}</button></div>` : ''}
      ${['open', 'submitted', 'returned', 'checked'].includes(ts.status) ? `<button class="linkb" data-a="apEdit" data-v="${esc(m.id)}">${t('edit')} ›</button>` : ''}</div>`;
  }).join('');
  return h;
}

/* ================= 机械员：故障 ================= */
function vBdM() {
  const f = S.bdFilter;
  const list = S.bds.filter(b => f === 'todo' ? ['open', 'pending'].includes(b.status) : b.status === f).sort((a, b) => (b.date + b.start).localeCompare(a.date + a.start));
  let h = `<div class="seg">${[['todo', 'bd_pending'], ['confirmed', 'bd_confirmed'], ['rejected', 'bd_rejected']].map(([k, l]) => `<button data-a="bdF" data-v="${k}" class="${f === k ? 'on' : ''}">${t(l)}${k === 'todo' ? ` (${S.bds.filter(b => ['open', 'pending'].includes(b.status)).length})` : ''}</button>`).join('')}</div>`;
  h += list.map(b => { const m = mach(b.machine_id) || {};
    return `<div class="card bdc"><div class="dtop"><span><b>${esc(m.reg || b.machine_id)}</b> ${esc(m.type || '')}<small>${esc(fmtDate(b.date))} · ${t('reportedBy')}: ${esc(pname(b.reported_by))}</small></span><span class="chip bd-${b.status}">${t('bd_' + b.status)}</span></div>
      <div class="bdrow"><button class="tm" data-a="bdT" data-v="${esc(b.id)}" data-f="start">${esc(b.start || '--:--')}</button><span class="to">→</span><button class="tm" data-a="bdT" data-v="${esc(b.id)}" data-f="end">${esc(b.end || '--:--')}</button>
        <span>${esc(L2(L.bdParts.find(p => p.id === b.part)))}</span></div>
      ${b.note ? `<p class="hint">${esc(b.note)}</p>` : ''}
      ${b.photo && (/^https:\/\//.test(b.photo) || /^data:image\//.test(b.photo)) ? `<img class="ph" src="${esc(b.photo)}" alt="photo" data-a="bdPh" data-v="${esc(b.id)}">` : ''}
      ${b.status !== 'confirmed' && b.status !== 'rejected' ? `<div class="brow"><button class="btn" data-a="bdRej" data-v="${esc(b.id)}">${t('rejectBd')}</button><button class="btn go" data-a="bdOk" data-v="${esc(b.id)}" ${b.end ? '' : 'disabled'}>${t('confirmBd')}</button></div>` : `<p class="hint">${b.status === 'confirmed' ? `${t('bdHours')} ${fh(b.hours)}h` : ''}</p>`}</div>`; }).join('') || `<p class="empty">${t('empty')}</p>`;
  return h;
}

/* ================= 机械（管理员） ================= */
function vMachinesM() {
  return `<div class="brow"><button class="btn go" data-a="mNew">+ ${t('machine')}</button><button class="btn" data-a="qr">QR</button></div>` +
    S.machines.map(m => `<button class="mrowb ${m.active === false ? 'dim' : ''}" data-a="mEdit" data-v="${esc(m.id)}"><span><b>${esc(m.reg)}</b> ${esc(m.type)} ${esc(m.capacity || '')}<small>${esc(m.supplier || '')}</small><small>${t('operator')}: ${esc(pname(m.operator))} · ${t('foreman')}: ${esc(pname(m.foreman))}</small></span>
      <span class="r"><small>${esc(m.hire || '')} ${m.rate ? (+m.rate).toLocaleString('en') : ''}</small></span></button>`).join('');
}
function editMachine(m) {
  const F = [['reg', 'Reg No.', 'text'], ['type', 'Machine', 'text'], ['capacity', 'Capacity', 'text'], ['supplier', 'Supplier', 'text'], ['lpo', 'LPO', 'text'],
    ['hire', 'Hire type', 'hire'], ['rate', 'Rate (AED)', 'num'], ['operator', t('operator'), 'op'], ['foreman', t('foreman'), 'fm'], ['by_trip', t('trips'), 'bool'], ['active', t('active'), 'bool']];
  const val = (k, ty) => ty === 'op' || ty === 'fm' ? pname(m[k]) : ty === 'bool' ? (m[k] === false || !m[k] && k === 'by_trip' ? '✗' : '✓') : (m[k] ?? '');
  sheet(`<h3>${esc(m.reg || t('machine'))}</h3><div class="form">${F.map(([k, l, ty]) => `<button class="fld" data-k="${k}"><span>${esc(l)}</span><b>${esc(val(k, ty)) || '—'}</b></button>`).join('')}</div>
    <div class="brow"><button class="btn" data-k="x">${t('cancel')}</button><button class="btn go" data-k="ok" ${m.reg && m.type ? '' : 'disabled'}>${t('save')}</button></div>`,
    async (k, b, close) => {
      const f = F.find(x => x[0] === k);
      if (k === 'x') return close();
      if (k === 'ok') { close(); m.id = m.id || String(m.reg).trim(); upsertLocal(S.machines, m); render(); await save('machines', m, t('saved')); return; }
      const re = () => editMachine(m);
      if (f[2] === 'text') pickText(f[1], m[k], v => { m[k] = v; re(); });
      else if (f[2] === 'num') pickNum(f[1], m[k], v => { m[k] = v === '' ? 0 : v; re(); });
      else if (f[2] === 'hire') pickOne(f[1], ['Monthly', 'Weekly', 'Daily'].map(v => ({ v, l: v })), m.hire, v => { m.hire = v; re(); });
      else if (f[2] === 'bool') { m[k] = k === 'by_trip' ? !m[k] : m[k] === false; re(); }
      else { const role = f[2] === 'op' ? 'operator' : 'foreman'; pickOne(f[1], [{ v: '', l: t('none') }, ...S.people.filter(p => p.role === role || (role === 'foreman' && p.role === 'se')).map(p => ({ v: p.id, l: p.name, s: p.username }))], m[k], v => { m[k] = v; re(); }); }
    });
}

/* ================= 人员（管理员） ================= */
function vPeopleM() {
  const roles = ['admin', 'se', 'foreman', 'mechanic', 'operator'];
  return `<button class="btn go wide" data-a="pNew">+ ${t('tab_people')}</button>` + roles.map(r => {
    const ps = S.people.filter(p => p.role === r); if (!ps.length) return '';
    return `<h3 class="grp">${t('role_' + r)} (${ps.length})</h3>` + ps.map(p => `<button class="mrowb ${p.active === false ? 'dim' : ''}" data-a="pEdit" data-v="${esc(p.id)}"><span><b>${esc(p.name)}</b><small>${esc(p.username)}</small></span>
      <span class="r"><small>${S.machines.filter(m => m.operator === p.id || m.foreman === p.id).map(m => esc(m.reg)).join(', ')}</small></span></button>`).join('');
  }).join('') + (DB.live ? `<p class="hint">${U.lang() === 'zh' ? '忘记密码：在 Supabase 控制台 Authentication → Users 里给该用户重设密码。' : 'Forgotten PIN: reset it in Supabase → Authentication → Users.'}</p>` : '');
}
function personSheet(p, isNew) {
  const roles = ['operator', 'foreman', 'se', 'mechanic', 'admin'];
  sheet(`<h3>${isNew ? '+ ' + t('tab_people') : esc(p.name)}</h3><div class="form">
    <button class="fld" data-k="username" ${isNew ? '' : 'disabled'}><span>${t('username')}</span><b>${esc(p.username || '—')}</b></button>
    <button class="fld" data-k="name"><span>Name</span><b>${esc(p.name || '—')}</b></button>
    <button class="fld" data-k="role"><span>Role</span><b>${t('role_' + p.role)}</b></button>
    ${isNew ? `<button class="fld" data-k="pin"><span>${t('pin')}</span><b>${p._pin ? '••••••' : '—'}</b></button>` : `<button class="fld" data-k="active"><span>${t('active')}</span><b>${p.active === false ? '✗' : '✓'}</b></button>`}
    <button class="fld" data-k="lang"><span>Language</span><b>${p.lang === 'zh' ? '中文' : 'English'}</b></button></div>
    <div class="brow"><button class="btn" data-k="x">${t('cancel')}</button><button class="btn go" data-k="ok" ${p.username && p.name && (!isNew || (p._pin && String(p._pin).length >= 6)) ? '' : 'disabled'}>${t('save')}</button></div>`,
    async (k, b, close) => {
      const re = () => personSheet(p, isNew);
      if (k === 'x') return close();
      if (k === 'username') return pickText(t('username'), p.username, v => { p.username = v.toLowerCase().replace(/[^a-z0-9._-]/g, ''); re(); }, 'e.g. hazrat / 92934');
      if (k === 'name') return pickText('Name', p.name, v => { p.name = v; re(); });
      if (k === 'role') return pickOne('Role', roles.map(r => ({ v: r, l: t('role_' + r) })), p.role, v => { p.role = v; re(); });
      if (k === 'pin') return pickNum(t('pin'), '', v => { p._pin = String(v).replace(/\D/g, '').slice(0, 6); re(); });
      if (k === 'active') { p.active = p.active === false; return re(); }
      if (k === 'lang') { p.lang = p.lang === 'zh' ? 'en' : 'zh'; return re(); }
      if (k === 'ok') {
        close();
        const row = { username: p.username, name: p.name, role: p.role, lang: p.lang || 'en', active: p.active !== false };
        try {
          if (isNew) { const r = await DB.createUser(row, p._pin); S.people.push(r); }
          else { row.id = p.id; await DB.put('profiles', row); upsertLocal(S.people, row); }
          toast(t('saved')); render();
        } catch (e) { toast(e.code === 'exists' ? (U.lang() === 'zh' ? '用户名已存在' : 'Username already exists') : t('failed'), true); }
      }
    });
}


/* ================= 电脑端页面（≥1024px）；手机仍用上面的卡片版 ================= */
function segsLines(ts, m) {
  if (!ts || !ts.segs) return '';
  const hrs = calc(ts, m), list = m.by_trip ? ts.segs.map((sg, i) => ({ sg, i })).filter(x => x.sg.n > 0) : sortedIdx(ts);
  return list.map(({ sg, i }) => `<div>${m.by_trip ? `${sg.n} ${t('trips')}` : esc(sg.from)} · ${esc(segLabel(sg))} · ${esc(pname(owner(sg, m)))} <b>${fh(hrs[i].h)}h</b> ${sg.ok_by ? '<span style="color:var(--ok)">✓</span>' : ''}</div>`).join('');
}
const shiftTxt = ts => ts ? ['am', 'pm', 'nt'].filter(k => ts[k] && ts[k][0]).map(k => `${esc(ts[k][0])}–${esc(ts[k][1])}`).join('<br>') : '';
function dayTable(ms, opt) {
  const sel = opt.select;
  return `<div class="tblw"><table class="tbl ${S.fmOpen ? 'compact' : ''}"><thead><tr>${sel ? '<th></th>' : ''}<th>${t('machine')}</th><th>${t('statusCol')}</th><th class="c-x">${t('operator')}</th><th class="c-x">${t('timesCol')}</th><th class="n c-x">${t('total')}</th><th class="n">B/D</th><th class="n">${t('net')}</th><th>${t('segCol')}</th>${opt.acts ? `<th>${t('actions')}</th>` : ''}</tr></thead><tbody>
    ${ms.map(m => { const ts = tsOf(m.id), bd = bdHours(S.bds, m.id, S.date), g = ts ? gross(ts) : 0, todo = ts && S.me.role === 'foreman' ? mineTodo(ts, m) : 0;
      return `<tr class="rowb ${S.fmOpen === m.id ? 'sel' : ''}" data-a="${opt.row}" data-v="${esc(m.id)}">
      ${sel ? `<td>${ts && ts.status === 'checked' ? `<button class="ck ${S.apSel.has(m.id) ? 'on' : ''}" data-a="apSel" data-v="${esc(m.id)}" aria-label="select">✓</button>` : ''}</td>` : ''}
      <td><b>${esc(m.reg)}</b><small>${esc(m.type)} ${esc(m.capacity || '')}</small></td><td class="nw">${stChip(ts?.status)}${todo && ts.status !== 'open' ? `<br><span class="chip todo" style="margin-top:4px">${t('toCheck')} ${todo}</span>` : ''}</td><td class="c-x">${esc(pname(m.operator))}</td><td class="c-x nw">${shiftTxt(ts)}</td>
      <td class="n c-x">${ts ? fh(g) : ''}</td><td class="n ${bd ? 'red' : ''}">${bd ? fh(bd) : ''}${bdPending(S.bds, m.id, S.date) ? ' <i class="dotr"></i>' : ''}</td><td class="n"><b>${ts ? fh(Math.max(0, g - bd)) : ''}</b></td>
      <td class="segs">${segsLines(ts, m)}</td>
      ${opt.acts ? `<td class="acts">${ts && ts.status === 'checked' ? `<button class="btn go" data-a="apOk" data-v="${esc(m.id)}">${t('doApprove')}</button><button class="btn" data-a="apRet" data-v="${esc(m.id)}">${t('doReturn')}</button>` : ''}</td>` : ''}</tr>`; }).join('')}
    </tbody></table></div>`;
}
const withPanel = body => S.fmOpen && mach(S.fmOpen) ? `<div class="split"><div>${body}</div><aside class="panel">${vFmDetail(mach(S.fmOpen))}</aside></div>` : body;
function kpis() {
  const ms = S.machines.filter(m => m.active !== false), c = st => ms.filter(m => (tsOf(m.id)?.status || 'none') === st).length;
  const open = S.bds.filter(b => b.status === 'open').length;
  return `<div class="kpis"><div><b>${ms.length}</b>${t('tab_machines')}</div><div><b>${c('none') + c('open')}</b>${t('st_none')} / ${t('st_open')}</div><div><b>${c('submitted')}</b>${t('st_submitted')}</div><div><b>${c('checked')}</b>${t('st_checked')}</div><div><b>${c('approved')}</b>${t('st_approved')}</div><div class="${open ? 'r' : ''}"><b>${open}</b>${t('bdOpen')}</div></div>`;
}
function vFm() {
  if (!wide()) return vFmM();
  const all = S.me.role !== 'foreman' || S.fmAll;
  const ms = S.machines.filter(m => m.active !== false && (all || involved(m)));
  const bar = `<div class="toolbar">${dateNav()}<span class="sp"></span>${S.me.role === 'foreman' ? `<div class="seg"><button data-a="fmAll" data-v="0" class="${!S.fmAll ? 'on' : ''}">${t('mine')}</button><button data-a="fmAll" data-v="1" class="${S.fmAll ? 'on' : ''}">${t('all')}</button></div>` : ''}${['foreman', 'se'].includes(S.me.role) ? `<button class="btn go" data-a="callM">${t('callMachine')}</button>` : ''}</div>`;
  return bar + withPanel(dayTable(ms, { row: 'fmOpen' }));
}
function vApprove() {
  if (!wide()) return vApproveM();
  const all = S.machines.filter(m => m.active !== false);
  const ms = S.apFilter === 'todo' ? all.filter(m => ['checked', 'submitted', 'returned'].includes(tsOf(m.id)?.status)) : all;
  const checked = all.filter(m => tsOf(m.id)?.status === 'checked');
  [...S.apSel].forEach(id => { if (tsOf(id)?.status !== 'checked') S.apSel.delete(id); });
  const bar = `<div class="toolbar">${dateNav()}<div class="seg"><button data-a="apF" data-v="todo" class="${S.apFilter === 'todo' ? 'on' : ''}">${t('toApprove')}</button><button data-a="apF" data-v="all" class="${S.apFilter === 'all' ? 'on' : ''}">${t('all')}</button></div><span class="sp"></span>
    ${S.apSel.size ? `<button class="btn go" data-a="apSelOk">${t('approveSel')} (${S.apSel.size})</button>` : ''}${checked.length ? `<button class="btn" data-a="apAll">${t('approveAll')} (${checked.length})</button>` : ''}</div>`;
  return bar + kpis() + withPanel(ms.length ? dayTable(ms, { row: 'fmOpen', select: true, acts: true }) : `<p class="empty">${t('empty')}</p>`);
}
function vBoard() {
  const ms = S.machines.filter(m => m.active !== false);
  const where = m => { const ts = tsOf(m.id); if (!ts || !ts.segs || !ts.segs.length) return null; const sg = m.by_trip ? ts.segs[ts.segs.length - 1] : sortedIdx(ts).pop().sg; return { sg, ts }; };
  const cols = [...L.zones.map(z => ({ id: z.id, name: z.name, sub: z.sub })), { id: '', name: t('noRecord'), sub: '' }];
  const card = m => { const w = where(m), bdn = S.bds.some(b => b.machine_id === m.id && b.status === 'open');
    return `<button class="mc ${bdn ? 'bdn' : w ? '' : 'idle'}" data-a="boardM" data-v="${esc(m.id)}"><b>${esc(m.reg)}</b> ${esc(m.type)}
      <small>${esc(pname(m.operator))}</small>${w ? `<small>${m.by_trip ? `${w.ts.segs.reduce((s, x) => s + (+x.n || 0), 0)} ${t('trips')}` : `${t('since')} ${esc(w.sg.from)}`} · ${esc(pname(owner(w.sg, m)))}</small>` : ''}${bdn ? `<small class="red">● ${t('bdOpen')}</small>` : ''}</button>`; };
  let h = `<div class="toolbar">${dateNav()}<span class="sp"></span><button class="btn" data-a="refresh">${t('refresh')}</button></div>` + kpis();
  h += `<div class="board">${cols.map(c => { const list = ms.filter(m => (where(m)?.sg.zone || '') === c.id); if (!list.length && c.id) return '';
    return `<div class="zcol"><h4>${esc(c.name)} <small>${c.sub ? esc(c.sub) + ' · ' : ''}${list.length}</small></h4>${list.map(card).join('') || `<p class="hint">${t('empty')}</p>`}</div>`; }).join('')}</div>`;
  return h;
}
function vBd() {
  if (!wide()) return vBdM();
  const f = S.bdFilter;
  const list = S.bds.filter(b => f === 'todo' ? ['open', 'pending'].includes(b.status) : b.status === f).sort((a, b) => (b.date + b.start).localeCompare(a.date + a.start));
  const bar = `<div class="toolbar"><div class="seg">${[['todo', 'bd_pending'], ['confirmed', 'bd_confirmed'], ['rejected', 'bd_rejected']].map(([k, l]) => `<button data-a="bdF" data-v="${k}" class="${f === k ? 'on' : ''}">${t(l)}${k === 'todo' ? ` (${S.bds.filter(b => ['open', 'pending'].includes(b.status)).length})` : ''}</button>`).join('')}</div></div>`;
  if (!list.length) return bar + `<p class="empty">${t('empty')}</p>`;
  return bar + `<div class="tblw"><table class="tbl"><thead><tr><th>${t('machine')}</th><th>${t('dateCol')}</th><th>${t('bdTime')}</th><th>${t('partCol')}</th><th>${t('bdNote')}</th><th>${t('photo')}</th><th>${t('reportedBy')}</th><th>${t('statusCol')}</th><th class="n">${t('hoursCol')}</th><th>${t('actions')}</th></tr></thead><tbody>
    ${list.map(b => { const m = mach(b.machine_id) || {}; const done = ['confirmed', 'rejected'].includes(b.status);
      return `<tr><td><b>${esc(m.reg || b.machine_id)}</b><small>${esc(m.type || '')}</small></td><td>${esc(fmtDate(b.date))}</td>
      <td class="acts"><button class="btn" data-a="bdT" data-v="${esc(b.id)}" data-f="start" ${done ? 'disabled' : ''}>${esc(b.start || '--:--')}</button> → <button class="btn" data-a="bdT" data-v="${esc(b.id)}" data-f="end" ${done ? 'disabled' : ''}>${esc(b.end || '--:--')}</button></td>
      <td>${esc(L2(L.bdParts.find(p => p.id === b.part)))}</td><td>${esc(b.note || '')}</td>
      <td>${b.photo && (/^https:\/\//.test(b.photo) || /^data:image\//.test(b.photo)) ? `<img class="ph" style="max-width:64px;max-height:64px;margin:0" src="${esc(b.photo)}" alt="photo" data-a="bdPh" data-v="${esc(b.id)}">` : ''}</td>
      <td>${esc(pname(b.reported_by))}</td><td><span class="chip bd-${b.status}">${t('bd_' + b.status)}</span></td><td class="n">${b.status === 'confirmed' ? fh(b.hours) : ''}</td>
      <td class="acts">${done ? '' : `<button class="btn go" data-a="bdOk" data-v="${esc(b.id)}" ${b.end ? '' : 'disabled'}>${t('confirmBd')}</button> <button class="btn" data-a="bdRej" data-v="${esc(b.id)}">${t('rejectBd')}</button>`}</td></tr>`; }).join('')}
    </tbody></table></div>`;
}
function vMachines() {
  if (!wide()) return vMachinesM();
  return `<div class="toolbar"><span class="sp"></span><button class="btn go" data-a="mNew">+ ${t('machine')}</button><button class="btn" data-a="qr">QR</button></div>
    <div class="tblw"><table class="tbl"><thead><tr><th>Reg No.</th><th>Machine</th><th>Supplier</th><th>LPO</th><th>Hire</th><th class="n">Rent</th><th>${t('operator')}</th><th>${t('foreman')}</th><th>${t('trips')}</th><th>${t('statusCol')}</th></tr></thead><tbody>
    ${S.machines.map(m => `<tr class="rowb ${m.active === false ? 'dim' : ''}" data-a="mEdit" data-v="${esc(m.id)}"><td><b>${esc(m.reg)}</b></td><td>${esc(m.type)}<small>${esc(m.capacity || '')}</small></td><td><small style="color:var(--ink)">${esc(m.supplier || '')}</small></td><td><small>${esc(m.lpo || '')}</small></td><td>${esc(m.hire || '')}</td><td class="n">${m.rate ? (+m.rate).toLocaleString('en') : ''}</td><td>${esc(pname(m.operator))}</td><td>${esc(pname(m.foreman))}</td><td>${m.by_trip ? '✓' : ''}</td><td class="nw">${m.active === false ? t('inactive') : t('active')}</td></tr>`).join('')}
    </tbody></table></div>`;
}
function vPeople() {
  if (!wide()) return vPeopleM();
  const order = ['admin', 'se', 'foreman', 'mechanic', 'operator'];
  const ps = [...S.people].sort((a, b) => order.indexOf(a.role) - order.indexOf(b.role) || String(a.name).localeCompare(String(b.name)));
  return `<div class="toolbar"><span class="sp"></span><button class="btn go" data-a="pNew">+ ${t('tab_people')}</button></div>
    <div class="tblw"><table class="tbl"><thead><tr><th>Name</th><th>${t('username')}</th><th>Role</th><th>${t('tab_machines')}</th><th>Language</th><th>${t('statusCol')}</th></tr></thead><tbody>
    ${ps.map(p => `<tr class="rowb ${p.active === false ? 'dim' : ''}" data-a="pEdit" data-v="${esc(p.id)}"><td><b>${esc(p.name)}</b></td><td>${esc(p.username)}</td><td>${t('role_' + p.role)}</td><td>${S.machines.filter(m => m.operator === p.id || m.foreman === p.id).map(m => esc(m.reg)).join(', ')}</td><td>${p.lang === 'zh' ? '中文' : 'English'}</td><td class="nw">${p.active === false ? t('inactive') : t('active')}</td></tr>`).join('')}
    </tbody></table></div>` + (DB.live ? `<p class="hint">${U.lang() === 'zh' ? '忘记密码：在 Supabase 控制台 Authentication → Users 里给该用户重设密码。' : 'Forgotten PIN: reset it in Supabase → Authentication → Users.'}</p>` : '');
}

/* ================= 月度导出 ================= */
function vExport() { return EXPORT.view(S); }

/* ================= 点击处理 ================= */
const fmTs = () => tsOf(S.fmOpen) || S.drafts[S.date + '_' + S.fmOpen];
const clearOk = sg => { delete sg.ok_by; delete sg.ok_at; };
/* 记一次换地方：先选位置，再选工长，时间 = 现在（补填昨天时选时间） */
function addMove(ts, defFm, after) {
  const go = from => pickZone('', z => pickFm(defFm, f => { ts.segs.push({ id: uid('sg'), from, zone: z, foreman: f }); after(); }));
  if (S.date === today()) go(nowHM()); else pickTime(t('callTime'), '', v => v && go(v));
}
const A = {
  tab: v => { S.tab = v; S.fmOpen = ''; if (v === 'export') EXPORT._E.loaded = ''; render(); if (v === 'export') EXPORT.load(S); },
  day: v => { S.date = shift(S.date, +v); S.fmOpen = ''; S.drafts = {}; loadDay(); },
  dayPick: () => { const i = document.createElement('input'); i.type = 'date'; i.value = S.date; i.max = today(); i.style.cssText = 'position:fixed;opacity:0;top:0'; document.body.appendChild(i); i.onchange = () => { if (i.value) { S.date = i.value; S.drafts = {}; loadDay(); } i.remove(); }; i.showPicker ? i.showPicker() : i.click(); setTimeout(() => i.remove(), 60000); },
  opday: v => { S.date = shift(today(), +v); S.drafts = {}; loadDay(); },
  opM: v => { S.opM = v; render(); },
  night: () => { S.showNt = true; render(); },
  /* 操作手 */
  opFirst: v => { const ts = getTs(S.opM); pickFm(mach(S.opM).foreman, f => { ts.segs.push({ id: uid('sg'), from: ts.am[0] || L.defaultBlocks.am[0], zone: v, foreman: f }); saveTs(ts, t('saved')); }); },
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
  opSubmit: async () => { const ts = getTs(S.opM); ts.status = 'submitted'; ts.operator_id = ts.operator_id || S.me.id; ts.submitted_at = new Date().toISOString(); await saveTs(ts, t('submitted')); },
  /* 故障 */
  bdNew: () => bdReport(S.opM),
  bdFix: async v => { const b = byId(S.bds, v); b.end = nowHM(); b.status = 'pending'; render(); await save('breakdowns', b, t('saved')); },
  bdAdd: () => pickTime(t('bdTime') + ' – ' + t('in'), '', a => a && pickTime(t('bdTime') + ' – ' + t('out'), '', e => e && pickOne(t('bdPart'), L.bdParts.map(p => ({ v: p.id, l: L2(p) })), '', async p => {
    const b = { id: uid('bd'), machine_id: S.opM, date: S.date, start: a, end: e, part: p, note: '', photo: '', reported_by: S.me.id, status: 'pending', created_at: new Date().toISOString() };
    S.bds.push(b); render(); await save('breakdowns', b, t('saved'));
  }))),
  bdStill: async v => {
    const old = byId(S.bds, v), ts = (await DB.list('timesheets', { date: old.date, machine_id: old.machine_id }))[0];
    old.end = (ts && (ts.nt?.[1] || ts.pm?.[1] || ts.am?.[1])) || L.defaultBlocks.pm[1]; old.status = 'pending';
    const b = { ...old, id: uid('bd'), date: S.date, start: L.defaultBlocks.am[0], end: '', status: 'open', carried_from: old.id, created_at: new Date().toISOString() };
    S.bds.push(b); render(); await save('breakdowns', old); await save('breakdowns', b, t('saved'));
  },
  bdFixedBefore: async v => { const old = byId(S.bds, v); old.end = old.end || L.defaultBlocks.pm[1]; old.status = 'pending'; render(); await save('breakdowns', old, t('saved')); },
  /* 工长 */
  fmAll: v => { S.fmAll = v === '1'; render(); },
  fmOpen: v => { S.fmOpen = v; render(); },
  fmClose: () => { S.fmOpen = ''; render(); },
  fmFill: v => { const ts = newTs(mach(v), S.me.id); S.drafts[ts.id] = ts; if (!ts.segs.length && !mach(v).by_trip) ts.segs.push({ id: uid('sg'), from: ts.am[0], zone: L.zones[0].id, foreman: S.me.id }); render(); },
  callM: () => pickOne(t('pickMachine'), S.machines.filter(m => m.active !== false && !m.by_trip).map(m => { const ts = tsOf(m.id), now = ts && ts.segs && ts.segs.length ? sortedIdx(ts).pop().sg : null; return { v: m.id, l: `${m.reg} ${m.type}`, s: now ? `${zoneName(now.zone)} · ${pname(now.foreman)}` : '' }; }), '', mid => {
    const ts = getTs(mid);
    const go = from => pickZone('', z => { ts.segs.push({ id: uid('sg'), from, zone: z, foreman: S.me.id }); saveTs(ts, t('saved')); });
    if (S.date === today()) go(nowHM()); else pickTime(t('callTime'), '', v => v && go(v));
  }),
  fmtime: (v, el) => timeEdit(fmTs(), el.dataset.f),
  fsFrom: v => { const ts = fmTs(), sg = ts.segs[+v]; pickTime(t('fromTime'), sg.from, x => { if (x) { sg.from = x; render(); } }); },
  fsZone: v => { const ts = fmTs(), sg = ts.segs[+v]; pickZone(sg.zone, z => pickFm(owner(sg, mach(S.fmOpen)), f => { if (z !== sg.zone) { sg.road = ''; sg.part = ''; } sg.zone = z; sg.foreman = f; clearOk(sg); render(); })); },
  fsCat: v => { const sg = fmTs().segs[+v]; pickOne(t('whatWork'), L.cats.map(c => ({ v: c.id, l: L2(c) })), sg.cat, c => { sg.cat = c; render(); }); },
  fsRoad: v => { const sg = fmTs().segs[+v]; pickRoad(sg, (r, p) => { sg.road = r; sg.part = p; render(); }); },
  fsDetail: v => { const sg = fmTs().segs[+v]; pickText(t('detail'), sg.detail, x => { sg.detail = x; render(); }, 'MH-12 / CH 0+700'); },
  fsDel: v => { fmTs().segs.splice(+v, 1); render(); },
  fsSplit: () => { const ts = fmTs(); addMove(ts, S.me.role === 'foreman' ? S.me.id : '', () => render()); },
  ot: v => { const ts = fmTs(); ts.ot = ts.ot === v ? '' : v; render(); },
  fmConfirm: async () => {
    const ts = fmTs(), m = mach(S.fmOpen), now = new Date().toISOString();
    ts.segs.forEach(sg => { if ((m.by_trip ? sg.n > 0 : true) && (isBoss() || owner(sg, m) === S.me.id)) { sg.ok_by = S.me.id; sg.ok_at = now; } });
    const all = ts.segs.filter(sg => m.by_trip ? sg.n > 0 : true).every(sg => sg.ok_by);
    if (all) ts.status = 'checked'; else if (['open', 'none', 'returned'].includes(ts.status)) ts.status = 'submitted';
    ts.return_reason = '';
    if (await saveTs(ts, t('saved'))) { S.fmOpen = ''; render(); }
  },
  fmSave: async () => { await saveTs(fmTs(), t('saved')); },
  fmReturn: () => pickText(t('returnedWhy'), '', async r => { const ts = fmTs(); ts.status = 'returned'; ts.return_reason = r; ts.returned_by = S.me.id; if (await saveTs(ts, t('saved'))) { S.fmOpen = ''; render(); } }),
  /* SE */
  apF: v => { S.apFilter = v; render(); },
  apSel: v => { S.apSel.has(v) ? S.apSel.delete(v) : S.apSel.add(v); render(); },
  apSelOk: async () => { for (const id of [...S.apSel]) { const ts = tsOf(id); if (ts && ts.status === 'checked') { ts.status = 'approved'; ts.se_id = S.me.id; ts.approved_at = new Date().toISOString(); await save('timesheets', ts); } } S.apSel.clear(); toast(t('saved')); render(); },
  boardM: v => { if (['se', 'admin'].includes(S.me.role)) { S.tab = 'fm'; S.fmOpen = v; render(); } },
  refresh: () => loadDay(),
  apOk: async v => { const ts = tsOf(v); ts.status = 'approved'; ts.se_id = S.me.id; ts.approved_at = new Date().toISOString(); await saveTs(ts, t('saved')); },
  apAll: async () => { for (const m of S.machines) { const ts = tsOf(m.id); if (ts && ts.status === 'checked') { ts.status = 'approved'; ts.se_id = S.me.id; ts.approved_at = new Date().toISOString(); await save('timesheets', ts); } } toast(t('saved')); render(); },
  apRet: v => pickText(t('returnedWhy'), '', async r => { const ts = tsOf(v); ts.status = 'returned'; ts.return_reason = r; ts.returned_by = S.me.id; await saveTs(ts, t('saved')); }),
  apEdit: v => { S.tab = 'fm'; S.fmOpen = v; render(); },
  /* 机械员 */
  bdF: v => { S.bdFilter = v; render(); },
  bdT: (v, el) => { const b = byId(S.bds, v), f = el.dataset.f; pickTime(t('bdTime'), b[f], async x => { b[f] = x; if (f === 'end' && x && b.status === 'open') b.status = 'pending'; render(); await save('breakdowns', b); }); },
  bdOk: async v => {
    const b = byId(S.bds, v); const ts = (await DB.list('timesheets', { date: b.date, machine_id: b.machine_id }))[0];
    pickNum(`${t('bdHours')} (${t('hrs')})`, bdOverlap(b, ts), async x => { b.hours = r2(+x || 0); b.status = 'confirmed'; b.confirmed_by = S.me.id; b.confirmed_at = new Date().toISOString(); render(); await save('breakdowns', b, t('saved')); });
  },
  bdRej: async v => { const b = byId(S.bds, v); b.status = 'rejected'; b.hours = 0; b.confirmed_by = S.me.id; render(); await save('breakdowns', b, t('saved')); },
  bdPh: v => { const b = byId(S.bds, v); sheet(`<img class="phbig" src="${esc(b.photo)}" alt="photo"><div class="brow"><button class="btn" data-k="x">${t('back')}</button></div>`, (k, x, close) => close()); },
  /* 管理员 */
  mNew: () => editMachine({ reg: '', type: '', capacity: '', supplier: '', lpo: '', hire: 'Monthly', rate: 0, operator: '', foreman: '', by_trip: false, active: true }),
  mEdit: v => editMachine(JSON.parse(JSON.stringify(mach(v)))),
  qr: () => EXPORT.qr(S),
  pNew: () => personSheet({ username: '', name: '', role: 'operator', lang: 'en' }, true),
  pEdit: v => personSheet(JSON.parse(JSON.stringify(person(v))), false)
};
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
    <div class="brow"><button class="btn" data-k="x">${t('cancel')}</button><button class="btn red" data-k="ok" ${st.part ? '' : 'disabled'}>${t('broke')}</button></div>`,
    async (k, b, close) => {
      if (k === 'x') return close();
      if (k.startsWith('p:')) { st.part = k.slice(2); return draw(); }
      if (k === 'note') return pickText(t('bdNote'), st.note, v => { st.note = v; draw(); });
      if (k === 'ok') {
        close();
        let photo = '';
        if (st.photo) { try { photo = await DB.photo(await U.shrink(st.photo, DB.live ? 1280 : 640)); } catch (e) { toast(t('failed'), true); } }
        const bd = { id: uid('bd'), machine_id: mid, date: S.date, start: nowHM(), end: '', part: st.part, note: st.note, photo, reported_by: S.me.id, status: 'open', created_at: new Date().toISOString() };
        S.bds.push(bd); render(); await save('breakdowns', bd, t('saved'));
      }
    });
  draw();
  document.getElementById('ovl').onchange = e => { if (e.target.id === 'bdph' && e.target.files[0]) { st.photo = e.target.files[0]; draw(); } };
}

/* 全局点击 */
document.addEventListener('click', e => {
  const b = e.target.closest('[data-a]');
  if (!b || b.disabled || b.closest('#ovl')) return;
  const fn = A[b.dataset.a];
  if (fn) fn(b.dataset.v, b);
});
/* 手指抬起立即算点击，避免连点放大（微信浏览器也适用） */
let tx = 0, ty = 0, moved = false;
document.addEventListener('touchstart', e => { const p = e.touches[0]; tx = p.clientX; ty = p.clientY; moved = false; }, { passive: true });
document.addEventListener('touchmove', e => { const p = e.touches[0]; if (Math.abs(p.clientX - tx) > 10 || Math.abs(p.clientY - ty) > 10) moved = true; }, { passive: true });
document.addEventListener('touchend', e => { const el = e.target.closest('button,label'); if (!el || moved || el.disabled || el.tagName === 'LABEL' && el.htmlFor) return; e.preventDefault(); el.click(); }, { passive: false });

/* ---------- 登录 ---------- */
async function loginView() {
  $('#tabs').style.display = 'none'; $('#who').textContent = ''; $('#lang').textContent = U.lang() === 'zh' ? 'EN' : '中文';
  const app = $('#app');
  if (!DB.live) {
    const roles = ['operator', 'foreman', 'se', 'mechanic', 'admin'];
    app.innerHTML = `<h2>${t('pickUser')}</h2>` + roles.map(r => `<h3 class="grp">${t('role_' + r)}</h3><div class="grid">${SEED.people.filter(p => p.role === r).map(p => `<button class="tile" data-l="${esc(p.id)}">${esc(p.name)}</button>`).join('')}</div>`).join('')
      + `<button class="linkb" data-l="__reset">${U.lang() === 'zh' ? '清空演示数据' : 'Reset demo data'}</button>`;
    app.onclick = async e => { const b = e.target.closest('[data-l]'); if (!b) return; if (b.dataset.l === '__reset') { DB.resetDemo(); location.reload(); return; } await DB.login(b.dataset.l); app.onclick = null; start(); };
    return;
  }
  if (await DB.needsBootstrap()) return bootstrapView();
  const st = { u: localStorage.getItem('mts_user') || '', p: '' };
  const draw = () => {
    app.innerHTML = `<div class="login"><h2>${t('login')}</h2><button class="fld" data-l="u"><span>${t('username')}</span><b>${esc(st.u || '—')}</b></button>
      <div class="pd">${'●'.repeat(st.p.length)}${'○'.repeat(6 - st.p.length)}</div>
      <div class="keys">${['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'].map(k => `<button data-l="k${k}" ${k ? '' : 'disabled'}>${k}</button>`).join('')}</div>
      <button class="btn go wide" data-l="go" ${st.u && st.p.length >= 6 ? '' : 'disabled'}>${t('login')}</button><p class="err" id="lerr" hidden></p></div>`;
  };
  draw();
  app.onclick = async e => {
    const b = e.target.closest('[data-l]'); if (!b || b.disabled) return; const k = b.dataset.l;
    if (k === 'u') return pickText(t('username'), st.u, v => { st.u = v.toLowerCase(); draw(); });
    if (k === 'k⌫') { st.p = st.p.slice(0, -1); return draw(); }
    if (k[0] === 'k') { if (st.p.length < 6) st.p += k.slice(1); return draw(); }
    if (k === 'go') {
      try { await DB.login(st.u, st.p); localStorage.setItem('mts_user', st.u); app.onclick = null; start(); }
      catch (err) { st.p = ''; draw(); const el = $('#lerr'); el.hidden = false; el.textContent = err.code === 'noprofile' ? t('noProfile') : t('loginFail'); }
    }
  };
}
function bootstrapView() {
  const app = $('#app'); const st = { u: '', n: '', p: '' };
  const draw = () => { app.innerHTML = `<div class="login"><h2>${U.lang() === 'zh' ? '第一次使用：创建管理员账号' : 'First use: create the admin account'}</h2>
    <button class="fld" data-l="u"><span>${t('username')}</span><b>${esc(st.u || '—')}</b></button><button class="fld" data-l="n"><span>Name</span><b>${esc(st.n || '—')}</b></button>
    <button class="fld" data-l="p"><span>${t('pin')}</span><b>${st.p ? '••••••' : '—'}</b></button>
    <button class="btn go wide" data-l="go" ${st.u && st.n && st.p.length >= 6 ? '' : 'disabled'}>${t('save')}</button></div>`; };
  draw();
  app.onclick = async e => {
    const b = e.target.closest('[data-l]'); if (!b || b.disabled) return; const k = b.dataset.l;
    if (k === 'u') return pickText(t('username'), st.u, v => { st.u = v.toLowerCase().replace(/[^a-z0-9._-]/g, ''); draw(); });
    if (k === 'n') return pickText('Name', st.n, v => { st.n = v; draw(); });
    if (k === 'p') return pickNum(t('pin'), '', v => { st.p = String(v).replace(/\D/g, '').slice(0, 6); draw(); });
    if (k === 'go') { try { await DB.bootstrap(st.u, st.n, st.p); localStorage.setItem('mts_user', st.u); app.onclick = null; start(); } catch (err) { toast(err.message || t('failed'), true); } }
  };
}

async function start() {
  S.me = DB.me();
  if (!S.me) return loginView();
  if (!localStorage.getItem('mts_lang') && S.me.lang) U.setLang(S.me.lang);
  S.tab = ''; S.date = today();
  try { await loadBase(); } catch (e) { console.error(e); toast(t('failed'), true); }
  if (S.me.role === 'operator') S.tab = 'op';
  await loadDay();
}
$('#lang').onclick = () => { U.setLang(U.lang() === 'zh' ? 'en' : 'zh'); S.me ? render() : loginView(); };
$('#who').onclick = () => { if (!S.me) return; sheet(`<h3>${esc(S.me.name)}</h3><p class="hint">${t('role_' + S.me.role)}</p><div class="brow"><button class="btn" data-k="x">${t('cancel')}</button><button class="btn red" data-k="out">${t('logout')}</button></div>`, async (k, b, close) => { close(); if (k === 'out') { await DB.logout(); S.me = null; loginView(); } }); };
let rz; window.addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => S.me && !document.querySelector('#ovl .ov') && render(), 200); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && S.me && !S.fmOpen && !document.querySelector('#ovl .ov')) loadDay(); });

(async () => {
  if (DB.broken) { $('#app').innerHTML = `<div class="err">${U.lang() === 'zh' ? '连不上数据库（网络问题或数据库组件没加载）。请检查网络后刷新页面。' : 'Cannot reach the database. Check the network and reload.'}</div><button class="btn go wide" onclick="location.reload()">${t('refresh')}</button>`; return; }
  if (!DB.live) { const b = $('#demo'); b.hidden = false; b.textContent = t('demo'); }
  try { await DB.restore(); } catch (e) { console.error(e); }
  start();
})();
}
