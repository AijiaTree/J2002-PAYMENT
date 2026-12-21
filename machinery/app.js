/* 主程序：登录、各角色页面 */
{
const { t, L2, $, esc, today, shift, fmtDate, nowHM, r2, fh, uid, gross, bdOverlap, bdHours, bdPending, wfLabel, sheet, toast, pickTime, pickNum, pickOne, pickText, pickWorkface } = U;
const L = LISTS;
const TABS = {
  operator: ['op'], foreman: ['fm'], mechanic: ['bd'],
  se: ['dispatch', 'approve', 'fm', 'wf', 'export'],
  admin: ['dispatch', 'fm', 'approve', 'bd', 'export', 'machines', 'people', 'wf', 'op']
};
const S = { me: null, tab: '', date: today(), machines: [], people: [], wfs: [], ts: [], disp: [], bds: [], drafts: {}, opM: '', fmOpen: '', fmAll: false, bdFilter: 'todo', loading: false };
window.APP = S;
const qm = new URLSearchParams(location.search).get('m') || '';

const byId = (arr, id) => arr.find(x => x.id === id);
const person = id => byId(S.people, id);
const pname = id => (person(id) || {}).name || '—';
const mach = id => byId(S.machines, id);
const mlabel = m => m ? `${m.reg} · ${m.type}${m.capacity ? ' ' + m.capacity : ''}` : '—';
const tsOf = (mid, date = S.date) => S.ts.find(x => x.machine_id === mid && x.date === date);
const dispOf = (mid, date = S.date) => S.disp.find(x => x.machine_id === mid && x.date === date);
const isAdmin = () => S.me && S.me.role === 'admin';
const canFm = () => ['foreman', 'se', 'admin'].includes(S.me.role);
const stChip = st => `<span class="chip st-${st || 'none'}">${t('st_' + (st || 'none'))}</span>`;
const net = (ts, mid, date) => Math.max(0, r2(gross(ts) - bdHours(S.bds, mid, date)));

async function save(tbl, o, msg) {
  try { await DB.put(tbl, o); if (msg) toast(msg); return true; }
  catch (e) { console.error(e); toast(t('failed'), true); return false; }
}
function upsertLocal(arr, o) { const i = arr.findIndex(x => x.id === o.id); if (i >= 0) arr[i] = o; else arr.push(o); }

/* ---------- 读取数据 ---------- */
async function loadBase() {
  [S.machines, S.people, S.wfs] = await Promise.all([DB.list('machines'), DB.list('profiles'), DB.list('workfaces')]);
  S.machines.sort((a, b) => String(a.reg).localeCompare(String(b.reg), 'en', { numeric: true }));
}
async function loadDay() {
  S.loading = true; render();
  try {
    const from = shift(S.date, -14);
    const [ts, disp, bds] = await Promise.all([DB.list('timesheets', { date: S.date }), DB.list('dispatch', { from, to: S.date }), DB.list('breakdowns', { from: shift(S.date, -60), to: shift(S.date, 1) })]);
    S.ts = ts; S.disp = disp; S.bds = bds;
  } catch (e) { console.error(e); toast(t('failed'), true); }
  S.loading = false; render();
}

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
  const v = { op: vOp, fm: vFm, dispatch: vDispatch, approve: vApprove, bd: vBd, wf: vWf, export: vExport, machines: vMachines, people: vPeople }[S.tab];
  app.innerHTML = (S.loading ? `<p class="hint">${t('loading')}</p>` : '') + v();
}
function dateNav(allowFuture) {
  return `<div class="dnav"><button data-a="day" data-v="-1" aria-label="prev">‹</button>
    <button class="d" data-a="dayPick">${esc(fmtDate(S.date))}${S.date === today() ? ` · ${t('today')}` : ''}</button>
    <button data-a="day" data-v="1" aria-label="next" ${!allowFuture && S.date >= today() ? 'disabled' : ''}>›</button></div>`;
}

/* ================= 操作手 ================= */
function myMachines() {
  if (isAdmin()) return S.machines.filter(m => m.active !== false);
  return S.machines.filter(m => m.active !== false && m.operator === S.me.id);
}
function draftTs(mid) {
  const key = S.date + '_' + mid, have = tsOf(mid);
  if (have) return have;
  if (!S.drafts[key]) { const d = L.defaultBlocks; S.drafts[key] = { id: key, date: S.date, machine_id: mid, operator_id: S.me.id, am: [...d.am], pm: [...d.pm], nt: [...d.nt], meter: ['', ''], status: 'none', lines: [] }; }
  return S.drafts[key];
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
function vOp() {
  const ms = myMachines();
  if (!ms.length) return `<p class="empty">${t('noMachines')}</p>`;
  if (!ms.find(m => m.id === S.opM)) S.opM = (ms.find(m => m.reg === qm) || ms[0]).id;
  const m = mach(S.opM), ts = draftTs(m.id), st = ts.status, edit = ['none', 'submitted', 'returned'].includes(st);
  const d = dispOf(m.id), open = S.bds.filter(b => b.machine_id === m.id && b.status === 'open');
  const old = open.find(b => b.date < S.date), cur = open.find(b => b.date === S.date);
  let h = `<div class="seg">${S.date === today() ? '' : ''}<button data-a="opday" data-v="0" class="${S.date === today() ? 'on' : ''}">${t('today')}</button><button data-a="opday" data-v="-1" class="${S.date === shift(today(), -1) ? 'on' : ''}">${t('yesterday')}</button></div>`;
  if (ms.length > 1) h += `<div class="mchips">${ms.map(x => `<button data-a="opM" data-v="${esc(x.id)}" class="${x.id === m.id ? 'on' : ''}">${esc(x.reg)}<small>${esc(x.type)}</small></button>`).join('')}</div>`;
  h += `<div class="mhead"><div><b>${esc(m.reg)}</b> ${esc(m.type)} ${esc(m.capacity || '')}<br><small>${esc(m.supplier || '')}</small></div>${stChip(st)}</div>`;
  h += `<div class="card info"><span class="lbl">${t('todayWork')}</span>${d && d.wfs && d.wfs.length ? d.wfs.map(id => `<div class="wfline">${esc(wfLabel(byId(S.wfs, id)))}</div>`).join('') : `<div class="hint">${t('noDispatch')}</div>`}</div>`;
  if (st === 'returned') h += `<div class="err">${t('returnedWhy')}：${esc(ts.return_reason || '')}</div>`;
  if (old) h += `<div class="card alarm"><b>${t('stillBroken')}</b><small>${esc(fmtDate(old.date))} ${esc(old.start)} · ${esc(L2(L.bdParts.find(p => p.id === old.part)))}</small>
    <div class="brow"><button class="btn red" data-a="bdStill" data-v="${esc(old.id)}">${t('stillBrokenYes')}</button><button class="btn" data-a="bdFixedBefore" data-v="${esc(old.id)}">${t('fixedEarlier')}</button></div></div>`;
  if (cur) h += `<div class="card alarm"><b>${t('bdSince')} ${esc(cur.start)}</b><small>${esc(L2(L.bdParts.find(p => p.id === cur.part)))}</small><button class="btn ok wide" data-a="bdFix" data-v="${esc(cur.id)}">${t('fixed')}</button></div>`;
  else if (S.date === today() && !old) h += `<button class="broke" data-a="bdNew">${t('broke')}</button>`;
  h += timesBlock(ts, edit, 'op');
  h += `<div class="card meter"><span class="lbl">${t('meter')}</span><div class="mrow2"><button class="tm" data-a="opMeter" data-v="0" ${edit ? '' : 'disabled'}>${esc(ts.meter?.[0] || t('mStart'))}</button><span class="to">→</span><button class="tm" data-a="opMeter" data-v="1" ${edit ? '' : 'disabled'}>${esc(ts.meter?.[1] || t('mEnd'))}</button></div></div>`;
  h += hoursBar(ts, m.id, S.date);
  const todays = S.bds.filter(b => b.machine_id === m.id && b.date === S.date && b.status !== 'open');
  if (todays.length) h += `<div class="card"><span class="lbl">${t('bdTime')}</span>${todays.map(b => `<div class="bdl">${esc(b.start)}–${esc(b.end)} · ${esc(L2(L.bdParts.find(p => p.id === b.part)))} · ${t('bd_' + b.status)}${b.status === 'confirmed' ? ` ${fh(b.hours)}h` : ''}</div>`).join('')}</div>`;
  if (edit) h += `<button class="add" data-a="bdAdd">${t('addBd')}</button>`;
  h += edit ? `<div class="bar"><button class="btn go" data-a="opSubmit">${st === 'none' ? t('submit') : t('save')}</button></div>` : '';
  return h;
}

/* ================= 工长核对 ================= */
function fmMachines() {
  const all = S.me.role !== 'foreman' || S.fmAll;
  return S.machines.filter(m => m.active !== false && (all || m.foreman === S.me.id));
}
function defaultLines(m, ts) {
  const d = dispOf(m.id), ids = (d && d.wfs) || [];
  if (!ids.length) return [];
  const n = net(ts, m.id, S.date);
  return ids.map((id, i) => m.by_trip ? { wf: id, trips: 0 } : { wf: id, hours: i === 0 ? n : 0 });
}
function vFm() {
  if (S.fmOpen && mach(S.fmOpen)) return vFmDetail(mach(S.fmOpen));
  const ms = fmMachines();
  let h = dateNav();
  if (S.me.role === 'foreman') h += `<div class="seg"><button data-a="fmAll" data-v="0" class="${!S.fmAll ? 'on' : ''}">${esc(S.me.name)}</button><button data-a="fmAll" data-v="1" class="${S.fmAll ? 'on' : ''}">${t('all')}</button></div>`;
  const order = { submitted: 0, returned: 1, none: 2, checked: 3, approved: 4 };
  const rows = ms.map(m => ({ m, ts: tsOf(m.id) })).sort((a, b) => order[a.ts?.status || 'none'] - order[b.ts?.status || 'none']);
  h += rows.map(({ m, ts }) => `<button class="mrowb" data-a="fmOpen" data-v="${esc(m.id)}">
    <span><b>${esc(m.reg)}</b> ${esc(m.type)}<small>${esc(pname(m.operator))}</small></span>
    <span class="r">${ts ? `<b>${fh(gross(ts))}h</b>` : ''}${bdPending(S.bds, m.id, S.date) ? '<i class="dotr"></i>' : ''}${stChip(ts?.status)}</span></button>`).join('') || `<p class="empty">${t('empty')}</p>`;
  return h;
}
function vFmDetail(m) {
  let ts = tsOf(m.id);
  let h = `<button class="backb" data-a="fmClose">‹ ${t('back')}</button>
    <div class="mhead"><div><b>${esc(m.reg)}</b> ${esc(m.type)} ${esc(m.capacity || '')}<br><small>${esc(fmtDate(S.date))} · ${t('operator')}: ${esc(pname(m.operator))}</small></div>${stChip(ts?.status)}</div>`;
  if (!ts) {
    const key = S.date + '_' + m.id;
    if (!S.drafts[key]) return h + `<button class="wide btn" data-a="fmFill" data-v="${esc(m.id)}">${t('fillFor')}</button>`;
    ts = S.drafts[key];
  }
  const locked = ts.status === 'approved' && !isAdmin();
  const edit = !locked;
  if (!ts.lines || !ts.lines.length) ts.lines = defaultLines(m, ts);
  h += timesBlock(ts, edit, 'fm');
  h += hoursBar(ts, m.id, S.date);
  const n = net(ts, m.id, S.date);
  h += `<div class="card"><span class="lbl">${t('lines')}</span>`;
  h += ts.lines.map((ln, i) => `<div class="ln"><button class="wfb" data-a="lnWf" data-v="${i}" ${edit ? '' : 'disabled'}>${esc(wfLabel(byId(S.wfs, ln.wf)))}</button>
    <div class="lnq">${m.by_trip
      ? `<button class="st" data-a="lnQ" data-v="${i}" data-d="-1" ${edit ? '' : 'disabled'}>−</button><button class="num" data-a="lnN" data-v="${i}" ${edit ? '' : 'disabled'}>${ln.trips || 0}</button><button class="st p" data-a="lnQ" data-v="${i}" data-d="1" ${edit ? '' : 'disabled'}>+</button><span>${t('trips')}</span>`
      : `<button class="st" data-a="lnQ" data-v="${i}" data-d="-0.5" ${edit ? '' : 'disabled'}>−</button><button class="num" data-a="lnN" data-v="${i}" ${edit ? '' : 'disabled'}>${fh(ln.hours || 0)}</button><button class="st p" data-a="lnQ" data-v="${i}" data-d="0.5" ${edit ? '' : 'disabled'}>+</button><span>${t('hrs')}</span>`}
      ${edit ? `<button class="x" data-a="lnDel" data-v="${i}" aria-label="remove">×</button>` : ''}</div></div>`).join('');
  if (edit) h += `<button class="add" data-a="lnAdd">${t('addLine')}</button>`;
  if (!m.by_trip) { const sum = r2(ts.lines.reduce((s, l) => s + (+l.hours || 0), 0)), diff = r2(n - sum); h += `<p class="alloc ${diff ? 'bad' : 'good'}">${diff > 0 ? `${t('remaining')} ${fh(diff)}h` : diff < 0 ? `${t('over')} ${fh(-diff)}h` : t('allocOk')}</p>`; }
  h += '</div>';
  if (gross(ts) > 10) h += `<div class="card"><span class="lbl">${t('otReason')}</span><div class="chips">${['ot1', 'ot2', 'ot3', 'ot4'].map(k => `<button data-a="ot" data-v="${k}" class="${ts.ot === k ? 'on' : ''}" ${edit ? '' : 'disabled'}>${t(k)}</button>`).join('')}</div></div>`;
  if (ts.status === 'returned') h += `<div class="err">${t('returnedWhy')}：${esc(ts.return_reason || '')}</div>`;
  const ok = ts.lines.length && (m.by_trip ? ts.lines.some(l => l.trips > 0) : Math.abs(r2(ts.lines.reduce((s, l) => s + (+l.hours || 0), 0)) - n) < 0.01) && ts.lines.every(l => l.wf);
  if (edit) h += `<div class="bar"><button class="btn" data-a="fmReturn">${t('doReturn')}</button><button class="btn go" data-a="fmConfirm" ${ok ? '' : 'disabled'}>${['se', 'admin'].includes(S.me.role) && ts.status === 'checked' ? t('save') : t('doConfirm')}</button></div>`;
  return h;
}

/* ================= SE 派工 ================= */
function vDispatch() {
  const ms = S.machines.filter(m => m.active !== false).sort((a, b) => String(a.foreman).localeCompare(String(b.foreman)));
  let h = dateNav(true) + `<button class="add" data-a="dCopy">${t('copyPrev')}</button>`;
  h += ms.map(m => { const d = dispOf(m.id) || {}; const fm = d.foreman || m.foreman;
    return `<div class="card drow"><div class="dtop"><span><b>${esc(m.reg)}</b> ${esc(m.type)}<small>${esc(pname(m.operator))}</small></span>
      <button class="chip fmchip" data-a="dFm" data-v="${esc(m.id)}">${t('foreman')}: ${esc(pname(fm))}</button></div>
      <div class="chips">${(d.wfs || []).map((id, i) => `<span class="wfc">${esc(wfLabel(byId(S.wfs, id)))}<button data-a="dDel" data-v="${esc(m.id)}" data-i="${i}" aria-label="remove">×</button></span>`).join('')}
      <button class="chip addc" data-a="dAdd" data-v="${esc(m.id)}">${t('addLine')}</button></div></div>`; }).join('');
  return h;
}
async function setDispatch(mid, fn) {
  const cur = dispOf(mid) || { id: S.date + '_' + mid, date: S.date, machine_id: mid, foreman: mach(mid).foreman || '', wfs: [] };
  const o = JSON.parse(JSON.stringify(cur)); fn(o); o.by = S.me.id;
  upsertLocal(S.disp, o); render();
  await save('dispatch', o);
}

/* ================= SE 审核 ================= */
function vApprove() {
  let h = dateNav();
  const ms = S.machines.filter(m => m.active !== false);
  const checked = ms.filter(m => tsOf(m.id)?.status === 'checked');
  if (checked.length > 1) h += `<button class="btn go wide" data-a="apAll">${t('approveAll')} (${checked.length})</button>`;
  const order = { checked: 0, submitted: 1, returned: 2, none: 3, approved: 4 };
  h += ms.map(m => ({ m, ts: tsOf(m.id) })).sort((a, b) => order[a.ts?.status || 'none'] - order[b.ts?.status || 'none']).map(({ m, ts }) => {
    if (!ts) return `<div class="card ap dim"><div class="dtop"><span><b>${esc(m.reg)}</b> ${esc(m.type)}<small>${esc(pname(m.operator))}</small></span>${stChip('none')}</div></div>`;
    const bd = bdHours(S.bds, m.id, S.date);
    return `<div class="card ap"><div class="dtop"><span><b>${esc(m.reg)}</b> ${esc(m.type)}<small>${esc(pname(m.operator))} · ${t('foreman')}: ${esc(pname(ts.foreman_id))}</small></span>${stChip(ts.status)}</div>
      <div class="apt">${['am', 'pm', 'nt'].filter(k => ts[k] && ts[k][0]).map(k => `${esc(ts[k][0])}–${esc(ts[k][1])}`).join(' · ')}　<b>${fh(gross(ts))}h</b>${bd ? ` − B/D ${fh(bd)}h` : ''}${bdPending(S.bds, m.id, S.date) ? ` <span class="red">(${t('pendingBd')})</span>` : ''}${ts.ot ? ` · ${t(ts.ot)}` : ''}</div>
      ${(ts.lines || []).map(l => `<div class="wfline">${esc(wfLabel(byId(S.wfs, l.wf)))} — ${m.by_trip ? `${l.trips || 0} ${t('trips')}` : `${fh(l.hours)}h`}</div>`).join('')}
      ${ts.status === 'checked' ? `<div class="brow"><button class="btn" data-a="apRet" data-v="${esc(m.id)}">${t('doReturn')}</button><button class="btn go" data-a="apOk" data-v="${esc(m.id)}">${t('doApprove')}</button></div>` : ''}
      ${['submitted', 'returned', 'checked'].includes(ts.status) ? `<button class="linkb" data-a="apEdit" data-v="${esc(m.id)}">${t('edit')} ›</button>` : ''}</div>`;
  }).join('');
  return h;
}

/* ================= 机械员：故障 ================= */
function vBd() {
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

/* ================= 工作面 ================= */
function vWf() {
  const list = [...S.wfs].sort((a, b) => (b.active !== false) - (a.active !== false) || wfLabel(a).localeCompare(wfLabel(b)));
  return `<button class="btn go wide" data-a="wfNew">${t('newWf')}</button>` + list.map(w => `<div class="card wfrow ${w.active === false ? 'dim' : ''}"><span>${esc(wfLabel(w))}</span>
    <button class="chip" data-a="wfTog" data-v="${esc(w.id)}">${w.active === false ? t('inactive') : t('active')}</button></div>`).join('');
}

/* ================= 机械（管理员） ================= */
function vMachines() {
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
function vPeople() {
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

/* ================= 月度导出 ================= */
function vExport() { return EXPORT.view(S); }

/* ================= 点击处理 ================= */
const A = {
  tab: v => { S.tab = v; S.fmOpen = ''; if (v === 'export') EXPORT._E.loaded = ''; render(); if (v === 'export') EXPORT.load(S); },
  day: v => { S.date = shift(S.date, +v); S.fmOpen = ''; loadDay(); },
  dayPick: () => { const i = document.createElement('input'); i.type = 'date'; i.value = S.date; i.style.cssText = 'position:fixed;opacity:0;top:0'; document.body.appendChild(i); i.onchange = () => { if (i.value) { S.date = i.value; loadDay(); } i.remove(); }; i.showPicker ? i.showPicker() : i.click(); setTimeout(() => i.remove(), 60000); },
  opday: v => { S.date = shift(today(), +v); loadDay(); },
  opM: v => { S.opM = v; render(); },
  night: () => { S.showNt = true; render(); },
  optime: (v, el) => timeEdit(draftTs(S.opM), el.dataset.f, false),
  fmtime: (v, el) => timeEdit(curFmTs(), el.dataset.f, true),
  opMeter: v => { const ts = draftTs(S.opM); pickNum(t(v === '0' ? 'mStart' : 'mEnd'), ts.meter?.[v], x => { ts.meter = ts.meter || ['', '']; ts.meter[+v] = x; render(); }); },
  opSubmit: async () => {
    const ts = draftTs(S.opM); const o = { ...ts, status: 'submitted', operator_id: ts.operator_id || S.me.id, submitted_at: new Date().toISOString() };
    if (ts.status === 'returned') o.return_reason = ts.return_reason;
    if (await save('timesheets', o, t('submitted'))) { upsertLocal(S.ts, o); delete S.drafts[o.id]; render(); }
  },
  bdNew: () => bdReport(S.opM),
  bdFix: async v => { const b = byId(S.bds, v); b.end = U.nowHM(); b.status = 'pending'; await save('breakdowns', b, t('saved')); render(); },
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
  fmAll: v => { S.fmAll = v === '1'; render(); },
  fmOpen: v => { S.fmOpen = v; render(); },
  fmClose: () => { S.fmOpen = ''; render(); },
  fmFill: v => { const d = L.defaultBlocks, key = S.date + '_' + v; S.drafts[key] = { id: key, date: S.date, machine_id: v, operator_id: mach(v).operator || '', am: [...d.am], pm: [...d.pm], nt: [...d.nt], meter: ['', ''], status: 'none', lines: [], filled_by: S.me.id }; render(); },
  lnWf: v => pickWf(id => { curFmTs().lines[+v].wf = id; render(); }),
  lnAdd: () => pickWf(id => { const m = mach(S.fmOpen); curFmTs().lines.push(m.by_trip ? { wf: id, trips: 1 } : { wf: id, hours: 0 }); render(); }),
  lnDel: v => { curFmTs().lines.splice(+v, 1); render(); },
  lnQ: (v, el) => { const ln = curFmTs().lines[+v], d = +el.dataset.d, k = mach(S.fmOpen).by_trip ? 'trips' : 'hours'; ln[k] = Math.max(0, r2((+ln[k] || 0) + d)); render(); },
  lnN: v => { const ln = curFmTs().lines[+v], k = mach(S.fmOpen).by_trip ? 'trips' : 'hours'; pickNum(t(k === 'trips' ? 'trips' : 'hrs'), ln[k], x => { ln[k] = x === '' ? 0 : (k === 'trips' ? Math.round(x) : r2(x)); render(); }); },
  ot: v => { const ts = curFmTs(); ts.ot = ts.ot === v ? '' : v; render(); },
  fmConfirm: async () => {
    const ts = curFmTs(), keep = ts.status === 'checked' && ['se', 'admin'].includes(S.me.role);
    const o = { ...ts, status: keep ? 'checked' : 'checked', foreman_id: keep ? ts.foreman_id : S.me.id, checked_at: keep ? ts.checked_at : new Date().toISOString(), return_reason: '' };
    if (await save('timesheets', o, t('saved'))) { upsertLocal(S.ts, o); delete S.drafts[o.id]; S.fmOpen = ''; render(); }
  },
  fmReturn: () => pickText(t('returnedWhy'), '', async r => { const ts = curFmTs(); const o = { ...ts, status: 'returned', return_reason: r, returned_by: S.me.id }; if (await save('timesheets', o, t('saved'))) { upsertLocal(S.ts, o); S.fmOpen = ''; render(); } }),
  dCopy: async () => {
    const prev = S.disp.filter(d => d.date < S.date && d.wfs && d.wfs.length).map(d => d.date).sort().pop();
    if (!prev) return toast(t('empty'));
    for (const d of S.disp.filter(x => x.date === prev)) { if (dispOf(d.machine_id)) continue; const o = { ...d, id: S.date + '_' + d.machine_id, date: S.date, by: S.me.id }; upsertLocal(S.disp, o); await save('dispatch', o); }
    toast(t('saved') + ' ← ' + fmtDate(prev)); render();
  },
  dFm: v => pickOne(t('foreman'), S.people.filter(p => ['foreman', 'se'].includes(p.role)).map(p => ({ v: p.id, l: p.name })), (dispOf(v) || {}).foreman || mach(v).foreman, x => setDispatch(v, o => o.foreman = x)),
  dAdd: v => pickWf(id => setDispatch(v, o => { if (!o.wfs.includes(id)) o.wfs.push(id); })),
  dDel: (v, el) => setDispatch(v, o => o.wfs.splice(+el.dataset.i, 1)),
  apOk: async v => { const ts = tsOf(v); const o = { ...ts, status: 'approved', se_id: S.me.id, approved_at: new Date().toISOString() }; if (await save('timesheets', o, t('saved'))) { upsertLocal(S.ts, o); render(); } },
  apAll: async () => { for (const m of S.machines) { const ts = tsOf(m.id); if (ts && ts.status === 'checked') { const o = { ...ts, status: 'approved', se_id: S.me.id, approved_at: new Date().toISOString() }; if (await save('timesheets', o)) upsertLocal(S.ts, o); } } toast(t('saved')); render(); },
  apRet: v => pickText(t('returnedWhy'), '', async r => { const ts = tsOf(v); const o = { ...ts, status: 'returned', return_reason: r, returned_by: S.me.id }; if (await save('timesheets', o, t('saved'))) { upsertLocal(S.ts, o); render(); } }),
  apEdit: v => { S.tab = 'fm'; S.fmOpen = v; render(); },
  bdF: v => { S.bdFilter = v; render(); },
  bdT: (v, el) => { const b = byId(S.bds, v), f = el.dataset.f; pickTime(t('bdTime'), b[f], async x => { b[f] = x; if (f === 'end' && x && b.status === 'open') b.status = 'pending'; render(); await save('breakdowns', b); }); },
  bdOk: async v => {
    const b = byId(S.bds, v); const ts = (await DB.list('timesheets', { date: b.date, machine_id: b.machine_id }))[0];
    pickNum(`${t('bdHours')} (${t('hrs')})`, bdOverlap(b, ts), async x => { b.hours = r2(+x || 0); b.status = 'confirmed'; b.confirmed_by = S.me.id; b.confirmed_at = new Date().toISOString(); render(); await save('breakdowns', b, t('saved')); });
  },
  bdRej: async v => { const b = byId(S.bds, v); b.status = 'rejected'; b.hours = 0; b.confirmed_by = S.me.id; render(); await save('breakdowns', b, t('saved')); },
  bdPh: v => { const b = byId(S.bds, v); sheet(`<img class="phbig" src="${esc(b.photo)}" alt="photo"><div class="brow"><button class="btn" data-k="x">${t('back')}</button></div>`, (k, x, close) => close()); },
  wfNew: () => U.pickWorkface([], async (id, nw) => { if (nw) { S.wfs.push(nw); render(); await save('workfaces', nw, t('saved')); } }),
  wfTog: async v => { const w = byId(S.wfs, v); w.active = w.active === false; render(); await save('workfaces', w); },
  mNew: () => editMachine({ reg: '', type: '', capacity: '', supplier: '', lpo: '', hire: 'Monthly', rate: 0, operator: '', foreman: '', by_trip: false, active: true }),
  mEdit: v => editMachine(JSON.parse(JSON.stringify(mach(v)))),
  qr: () => EXPORT.qr(S),
  pNew: () => personSheet({ username: '', name: '', role: 'operator', lang: 'en' }, true),
  pEdit: v => personSheet(JSON.parse(JSON.stringify(person(v))), false)
};
function curFmTs() { return tsOf(S.fmOpen) || S.drafts[S.date + '_' + S.fmOpen]; }
function timeEdit(ts, f, isFm) {
  const [k, i] = f.split('.');
  pickTime(`${t({ am: 'morning', pm: 'afternoon', nt: 'night' }[k])} · ${t(i === '0' ? 'in' : 'out')}`, ts[k][+i], v => {
    ts[k][+i] = v;
    if (isFm && !mach(S.fmOpen).by_trip && ts.lines && ts.lines.length === 1) ts.lines[0].hours = net(ts, S.fmOpen, S.date);
    render();
  });
}
function pickWf(cb) {
  U.pickWorkface(S.wfs, async (id, nw) => {
    if (nw) { S.wfs.push(nw); await save('workfaces', nw); id = nw.id; }
    cb(id);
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
        const bd = { id: uid('bd'), machine_id: mid, date: S.date, start: U.nowHM(), end: '', part: st.part, note: st.note, photo, reported_by: S.me.id, status: 'open', created_at: new Date().toISOString() };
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
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && S.me && !S.fmOpen && !document.querySelector('#ovl .ov')) loadDay(); });

(async () => {
  if (DB.broken) { $('#app').innerHTML = `<div class="err">${U.lang() === 'zh' ? '连不上数据库（网络问题或数据库组件没加载）。请检查网络后刷新页面。' : 'Cannot reach the database. Check the network and reload.'}</div><button class="btn go wide" onclick="location.reload()">${t('refresh')}</button>`; return; }
  if (!DB.live) { const b = $('#demo'); b.hidden = false; b.textContent = t('demo'); }
  try { await DB.restore(); } catch (e) { console.error(e); }
  start();
})();
}
