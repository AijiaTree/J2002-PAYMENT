/* 公共工具：双语、日期时间、计算、弹窗选择器 */
window.U = (() => {
  const L = window.LISTS;
  const DICT = {
    app: ['机械工时', 'Machinery Timesheet'],
    demo: ['演示模式：数据只存在这台设备上，未连接数据库', 'Demo mode: data is saved on this device only'],
    login: ['登录', 'Log in'], username: ['用户名', 'Username'], pin: ['密码（6 位数字）', 'PIN (6 digits)'],
    loginFail: ['用户名或密码不对', 'Wrong username or PIN'], noProfile: ['这个账号还没有登记，请联系管理员', 'Account not registered. Ask the admin.'],
    pickUser: ['演示：选一个身份进入', 'Demo: choose who you are'], logout: ['退出登录', 'Log out'],
    role_admin: ['管理员', 'Admin'], role_se: ['现场工程师', 'Site Engineer'], role_foreman: ['工长', 'Foreman'], role_operator: ['操作手', 'Operator'], role_mechanic: ['机械调度员', 'Equipment Dispatcher'],
    tab_op: ['我的工时', 'My timesheet'], tab_fm: ['核对', 'Check'], tab_dispatch: ['派工', 'Dispatch'], tab_approve: ['审核', 'Approve'],
    tab_bd: ['故障', 'Breakdowns'], tab_board: ['现场看板', 'Site board'], tab_wf: ['工作面', 'Work faces'], tab_export: ['月度导出', 'Monthly'], tab_machines: ['机械', 'Machines'], tab_people: ['人员', 'People'],
    today: ['今天', 'Today'], yesterday: ['昨天', 'Yesterday'],
    morning: ['上午', 'Morning'], afternoon: ['下午', 'Afternoon'], night: ['晚上', 'Night'], in: ['开始', 'Start'], out: ['结束', 'Stop'],
    addNight: ['+ 晚上加班', '+ Night work'], total: ['合计', 'Total'], hours: ['小时', 'h'], hrs: ['小时', 'hours'],
    meter: ['里程 / 小时表读数', 'Odometer / hour meter'], mStart: ['开始读数', 'Start reading'], mEnd: ['结束读数', 'End reading'],
    todayWork: ['今天派工', "Today's work"], noDispatch: ['还没有派工', 'No work assigned yet'],
    broke: ['机器坏了', 'Machine broke down'], fixed: ['修好了', 'Fixed now'], bdSince: ['故障中，开始于', 'Breakdown since'],
    stillBroken: ['上次故障还没修好，现在怎么样？', 'Last breakdown is still open. What now?'], stillBrokenYes: ['还坏着', 'Still broken'], fixedEarlier: ['已经修好了', 'It was fixed'],
    addBd: ['补报故障时间', 'Add breakdown time'], bdPart: ['哪里坏了？', 'What broke?'], bdPhoto: ['拍照（可选）', 'Photo (optional)'], bdNote: ['说明（可选）', 'Note (optional)'],
    bdTime: ['故障时间', 'Breakdown time'], bdHours: ['故障', 'B/D'], pendingBd: ['待机械员确认', 'awaiting officer'], net: ['计费工时', 'Billable'],
    submit: ['提交', 'Submit'], save: ['保存', 'Save'], cancel: ['取消', 'Cancel'], ok: ['确定', 'OK'], clear: ['清空', 'Clear'], edit: ['修改', 'Edit'], del: ['删除', 'Delete'], back: ['返回', 'Back'],
    st_none: ['未开工', 'Not started'], st_submitted: ['待工长核对', 'Waiting for foreman'], st_checked: ['待 SE 审核', 'Waiting for SE'], st_approved: ['已审核', 'Approved'], st_returned: ['被退回', 'Returned'],
    returnedWhy: ['退回原因', 'Reason returned'], doReturn: ['退回', 'Return'], doConfirm: ['确认无误', 'Confirm'], doApprove: ['审核通过', 'Approve'], approveAll: ['全部通过', 'Approve all'],
    lines: ['工作地点和内容', 'Work location & content'], addLine: ['+ 加一个工作面', '+ Add work face'], trips: ['趟', 'trips'],
    remaining: ['还差', 'Still to assign'], over: ['多了', 'Over by'], allocOk: ['工时已分配完', 'All hours assigned'],
    otReason: ['超时原因（选填）', 'Overtime reason (optional)'], ot1: ['没有午休', 'No lunch break'], ot2: ['赶工', 'Urgent work'], ot3: ['夜间施工', 'Night work'], ot4: ['其他', 'Other'],
    fillFor: ['操作手还没交，替他填写', 'Operator has not submitted – fill in'],
    pickWf: ['选工作面', 'Choose work face'], newWf: ['+ 新建工作面', '+ New work face'], area: ['区域', 'Area'], part: ['分段', 'Part'], cat: ['工作类别', 'Work type'],
    detail: ['细节（井号、桩号等，选填）', 'Detail (manhole, chainage… optional)'], none: ['无', 'None'],
    copyPrev: ['复制上一次派工', 'Copy last dispatch'], foreman: ['工长', 'Foreman'], operator: ['操作手', 'Operator'], machine: ['机械', 'Machine'],
    noMachines: ['你名下还没有机械，请联系管理员', 'No machine assigned to you yet. Ask the admin.'],
    confirmBd: ['确认扣除', 'Confirm deduction'], rejectBd: ['不算故障', 'Not a breakdown'], bd_open: ['故障中', 'Open'], bd_pending: ['待确认', 'To confirm'], bd_confirmed: ['已确认', 'Confirmed'], bd_rejected: ['不扣除', 'Rejected'],
    reportedBy: ['上报人', 'Reported by'], saved: ['已保存', 'Saved'], submitted: ['已提交', 'Submitted'], failed: ['保存失败，请检查网络再试', 'Could not save. Check the network and retry.'],
    empty: ['暂无', 'Nothing yet'], all: ['全部', 'All'], month: ['月份', 'Month'], active: ['在用', 'Active'], inactive: ['停用', 'Inactive'],
    loading: ['正在读取…', 'Loading…'], refresh: ['刷新', 'Refresh'],
    moved: ['换地方', 'Moved'], nowAt: ['现在在', 'Now at'], calledBy: ['谁叫的', 'Called by'], whereToday: ['今天在哪里？', 'Where are you today?'],
    pickZone: ['去了哪里？', 'Where are you now?'], pickFm: ['哪位工长叫的？', 'Which foreman called you?'], timeline: ['今天的记录', "Today's record"],
    forFm: ['现在给谁干活', 'Working for'], callMachine: ['调用机械', 'Call a machine'], toCheck: ['待你核对', 'To check'], road: ['道路（选填）', 'Road (optional)'],
    otherRoads: ['其他道路', 'Other roads'], split: ['+ 插入一次换地方', '+ Insert a move'], st_open: ['使用中', 'In use'], segOk: ['已核对', 'Checked'],
    segTodo: ['待核对', 'To check'], needCat: ['每段都要选工作类别', 'Choose a work type for every segment'], fromTime: ['几点开始', 'From'],
    change: ['改', 'Change'], delSeg: ['删除这段', 'Delete'], notSet: ['未选', 'Not set'], tripsTap: ['每到一个地方，点那个地方的 +1', 'Tap +1 at each stop'],
    confirmMine: ['确认我的部分', 'Confirm my part'], pickMachine: ['选机械', 'Choose machine'], mine: ['我的', 'Mine'], segs: ['段', 'segments'],
    noRecord: ['还没人扫码开工', 'Nobody has scanned in yet'], since: ['自', 'since'], working: ['在用', 'Working'], bdOpen: ['故障中', 'Broken down'],
    approveSel: ['通过所选', 'Approve selected'], toApprove: ['待审核', 'To approve'], hoursCol: ['工时', 'Hours'], segCol: ['分段', 'Segments'], statusCol: ['状态', 'Status'],
    timesCol: ['上下班', 'Shift'], dateCol: ['日期', 'Date'], actions: ['操作', 'Actions'], photo: ['照片', 'Photo'], partCol: ['部位', 'Part'],
    st_idle: ['操作手没来（不计费）', 'Operator absent (not billed)'],
    waitOthers: ['等其他工长核对', 'Waiting for other foremen'], whatWork: ['干什么活？', 'What work?'], callTime: ['从几点开始？', 'From what time?']
  };
  let lang = localStorage.getItem('mts_lang') || 'zh';
  const t = k => (DICT[k] || [k, k])[lang === 'zh' ? 0 : 1];
  const setLang = l => { lang = l; localStorage.setItem('mts_lang', l); };
  const L2 = o => o ? (lang === 'zh' ? o.zh : o.en) : '';
  const T = (zh, en) => lang === 'zh' ? zh : (en ?? zh);
  /* 明暗模式：记住选择；没选过就跟随系统 */
  const theme = () => document.documentElement.dataset.theme || 'light';
  const setTheme = v => { document.documentElement.dataset.theme = v; try { localStorage.setItem('mts_theme', v); } catch (e) {} };

  const $ = s => document.querySelector(s);
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pad = n => String(n).padStart(2, '0');
  const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const today = () => ymd(new Date());
  const shift = (s, n) => { const [y, m, d] = s.split('-').map(Number); return ymd(new Date(y, m - 1, d + n)); };
  const dow = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d).getDay(); };
  const isRest = s => (L.restDays || []).includes(dow(s)) || (L.holidays || []).includes(s);
  const mgroup = m => (L.mgroups.find(g => g.re.test((m && m.type) || '')) || L.mgroups[L.mgroups.length - 1]).id;
  const fmtDate = s => { if (!s) return ''; const [y, m, d] = s.split('-').map(Number); const w = lang === 'zh' ? '日一二三四五六'[dow(s)] : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][dow(s)]; return lang === 'zh' ? `${m}月${d}日 周${w}` : `${w} ${d}/${m}/${y}`; };
  const nowHM = () => { const d = new Date(); const m = Math.floor(d.getMinutes() / 5) * 5; return pad(d.getHours()) + ':' + pad(m); };
  const mins = hm => { if (!hm) return null; const [h, m] = hm.split(':').map(Number); return h * 60 + m; };
  const span = (a, b) => { const x = mins(a), y = mins(b); if (x == null || y == null) return 0; let d = y - x; if (d < 0) d += 1440; return d / 60; };
  const r2 = n => Math.round(n * 100) / 100;
  const fh = n => { n = r2(n || 0); return Number.isInteger(n) ? String(n) : String(n); };
  const uid = p => p + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

  /* 计算：一张工时单的总时长 */
  const gross = ts => ts ? ['am', 'pm', 'nt'].reduce((s, k) => s + span(ts[k]?.[0], ts[k]?.[1]), 0) : 0;
  /* 故障与工作时间段的重叠小时数（只扣上班时间内的部分） */
  function bdOverlap(bd, ts) {
    const a = mins(bd.start), b = bd.end ? mins(bd.end) : null;
    if (a == null || b == null) return 0;
    let total = 0;
    const blocks = ts ? ['am', 'pm', 'nt'].map(k => ts[k]).filter(x => x && x[0] && x[1]) : [];
    if (!blocks.length) return r2(span(bd.start, bd.end));
    for (const [s, e] of blocks) { let x = mins(s), y = mins(e); if (y < x) y += 1440; let bb = b < a ? b + 1440 : b; total += Math.max(0, Math.min(y, bb) - Math.max(x, a)); }
    return r2(total / 60);
  }
  const bdHours = (bds, mid, date) => bds.filter(b => b.machine_id === mid && b.date === date && b.status === 'confirmed').reduce((s, b) => s + (+b.hours || 0), 0);
  const bdPending = (bds, mid, date) => bds.filter(b => b.machine_id === mid && b.date === date && (b.status === 'open' || b.status === 'pending')).length;

  /* 工作类别：第一步（给什么干的）+ 第二步（干的什么活）；返回合在一起的名称和成本代码 */
  const catOf = id => { for (const g of L.work || []) { const it = g.items.find(x => x.id === id); if (it) return { id, code: it.code, g, it, zh: g.id === 'OTHER' ? g.zh : `${g.zh} · ${it.zh}`, en: g.id === 'OTHER' ? g.en : `${g.en} · ${it.en}` }; } return null; };
  const catLabel = (sg, en) => { if (!sg || !sg.cat) return ''; const c = catOf(sg.cat); if (sg.cat === 'OTHER') return (en ? 'Other: ' : T('其他：', 'Other: ')) + (sg.catNote || ''); return c ? (en ? c.en : L2(c)) : ''; };
  const zoneOf = id => L.zones.find(z => z.id === id);
  const zoneName = id => (zoneOf(id) || {}).name || id || '';
  const roadsOf = id => { const z = zoneOf(id); if (!z) return []; return z.roads === 'GREEN' ? L.greenRoads : (z.roads || []); };
  /* 一段的说明：Zone · 道路 · 工作类别 · 细节 */
  const segLabel = (sg, en) => sg ? [zoneName(sg.zone), sg.road ? sg.road + (sg.part ? ' ' + sg.part : '') : '', catLabel(sg, en), sg.detail].filter(Boolean).join(' · ') : '—';

  /* 每段的工时：段的时间区间 ∩ 上班时间段（午休自动不算）− 落在这段里的已确认故障。
     水车（按趟）：当天计费工时按趟数比例分。返回与 ts.segs 同顺序的 [{g, bd, h}]。 */
  const ovl = (a, b, c, d) => Math.max(0, Math.min(b, d) - Math.max(a, c));
  function blocksOf(ts) { return ['am', 'pm', 'nt'].map(k => ts && ts[k]).filter(x => x && x[0] && x[1]).map(([s, e]) => { const x = mins(s); let y = mins(e); if (y < x) y += 1440; return [x, y]; }); }
  function segCalc(ts, byTrip, bdsConfirmed) {
    const segs = (ts && ts.segs) || [], B = blocksOf(ts);
    const G = B.reduce((s, [x, y]) => s + (y - x), 0) / 60, BD = bdsConfirmed.reduce((s, b) => s + (+b.hours || 0), 0);
    if (byTrip) {
      const n = segs.reduce((s, x) => s + (+x.n || 0), 0), net = Math.max(0, G - BD);
      return segs.map(x => ({ g: n ? G * (+x.n || 0) / n : 0, bd: n ? BD * (+x.n || 0) / n : 0, h: r2(n ? net * (+x.n || 0) / n : 0) }));
    }
    const order = segs.map((x, i) => ({ i, t: mins(x.from) ?? 0 })).sort((a, b) => a.t - b.t);
    const iv = {}; order.forEach((o, k) => { iv[o.i] = [k === 0 ? 0 : o.t, k + 1 < order.length ? order[k + 1].t : 2880]; });
    const bdi = bdsConfirmed.map(b => { const x = mins(b.start); let y = mins(b.end); if (x == null || y == null) return null; if (y < x) y += 1440; const O = B.reduce((s, [p, q]) => s + ovl(x, y, p, q), 0); return { x, y, O, h: +b.hours || 0 }; }).filter(Boolean);
    return segs.map((_, i) => {
      const [a, b] = iv[i]; let g = 0, bd = 0;
      for (const [p, q] of B) { const s0 = Math.max(a, p), e0 = Math.min(b, q); if (e0 <= s0) continue; g += e0 - s0; for (const d of bdi) if (d.O > 0) bd += d.h * ovl(s0, e0, d.x, d.y) / d.O; }
      g /= 60; return { g: r2(g), bd: r2(bd), h: r2(Math.max(0, g - bd)) };
    });
  }

  /* ---------- 弹窗 ---------- */
  function sheet(html, onClick, onClose) {
    const ov = $('#ovl');
    ov.innerHTML = `<div class="ov"><div class="sheet" role="dialog">${html}</div></div>`;
    const close = () => { ov.innerHTML = ''; ov.onclick = null; onClose && onClose(); };
    ov.onclick = e => {
      if (e.target.classList.contains('ov')) return close();
      const b = e.target.closest('[data-k]');
      if (b && !b.disabled) onClick(b.dataset.k, b, close);
    };
    return close;
  }
  function toast(msg, bad) {
    const e = document.createElement('div'); e.className = 'toast' + (bad ? ' bad' : ''); e.textContent = msg;
    document.body.appendChild(e); setTimeout(() => e.remove(), 2600);
  }

  /* 时间选择：先点小时，再点分钟 */
  function pickTime(title, val, cb) {
    let h = val ? +val.split(':')[0] : null, m = val ? val.split(':')[1] : '00';
    const draw = () => sheet(`<h3>${esc(title)}</h3><div class="pd">${h == null ? '--' : pad(h)}:${m}</div>
      <div class="hgrid">${Array.from({ length: 24 }, (_, i) => `<button data-k="h${i}" class="${h === i ? 'on' : ''} ${i >= 6 && i <= 18 ? 'day' : ''}">${pad(i)}</button>`).join('')}</div>
      <div class="mrow">${['00', '15', '30', '45'].map(x => `<button data-k="m${x}" class="${m === x ? 'on' : ''}">:${x}</button>`).join('')}</div>
      <div class="brow"><button class="btn" data-k="clear">${t('clear')}</button><button class="btn go" data-k="ok" ${h == null ? 'disabled' : ''}>${t('ok')}</button></div>`,
      (k, b, close) => {
        if (k[0] === 'h') { h = +k.slice(1); draw(); }
        else if (k[0] === 'm') { m = k.slice(1); draw(); }
        else if (k === 'clear') { close(); cb(''); }
        else if (k === 'ok') { close(); cb(pad(h) + ':' + m); }
      });
    draw();
  }
  /* 数字键盘 */
  function pickNum(title, val, cb, unit) {
    let s = val == null || val === '' ? '' : String(val);
    const draw = () => sheet(`<h3>${esc(title)}</h3><div class="pd">${esc(s || '0')}<small>${esc(unit || '')}</small></div>
      <div class="keys">${['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', '⌫'].map(x => `<button data-k="${x}">${x}</button>`).join('')}</div>
      <div class="brow"><button class="btn" data-k="clear">${t('clear')}</button><button class="btn go" data-k="ok">${t('ok')}</button></div>`,
      (k, b, close) => {
        if (k === 'ok') { close(); cb(s === '' ? '' : parseFloat(s)); return; }
        if (k === 'clear') s = ''; else if (k === '⌫') s = s.slice(0, -1);
        else if (k === '.') { if (!s.includes('.')) s = (s || '0') + '.'; } else if (s.length < 9) s = (s === '0' ? '' : s) + k;
        draw();
      });
    draw();
  }
  /* 单选列表 */
  function pickOne(title, opts, cur, cb) {
    sheet(`<h3>${esc(title)}</h3><div class="grid">${opts.map((o, i) => `<button class="tile ${o.v === cur ? 'on' : ''}" data-k="${i}">${esc(o.l)}${o.s ? `<small>${esc(o.s)}</small>` : ''}</button>`).join('')}</div>
      <div class="brow"><button class="btn" data-k="x">${t('cancel')}</button></div>`,
      (k, b, close) => { close(); if (k !== 'x') cb(opts[+k].v); });
  }
  /* 文字输入（只在必要时用） */
  function pickText(title, val, cb, ph) {
    sheet(`<h3>${esc(title)}</h3><input class="inp" id="tx" maxlength="80" value="${esc(val || '')}" placeholder="${esc(ph || '')}">
      <div class="brow"><button class="btn" data-k="x">${t('cancel')}</button><button class="btn go" data-k="ok">${t('ok')}</button></div>`,
      (k, b, close) => { const v = $('#tx').value.trim(); close(); if (k === 'ok') cb(v); });
    setTimeout(() => $('#tx') && $('#tx').focus(), 60);
  }
  /* 压缩照片 */
  function shrink(file, max = 1280) {
    return new Promise((res, rej) => {
      const im = new Image();
      im.onload = () => { const k = Math.min(1, max / Math.max(im.width, im.height)); const c = document.createElement('canvas'); c.width = im.width * k; c.height = im.height * k; c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); c.toBlob(b => b ? res(b) : rej(), 'image/jpeg', .7); };
      im.onerror = rej; im.src = URL.createObjectURL(file);
    });
  }
  function download(name, blob) {
    const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  /* ---------- LPO：期限、提醒、按日期取单价 ---------- */
  const addMonths = (d, n) => { const [y, m, dd] = d.split('-').map(Number); const x = new Date(y, m - 1 + n, dd); if (x.getDate() !== dd) x.setDate(0); return ymd(x); };
  /* 默认到期日：月租 = 一个月后前一天；周租 = 6 天后；日租 = 当天 */
  const lpoEnd = (from, hire, n = 1) => { n = Math.max(1, Math.round(+n || 1)); return !from ? '' : hire === 'Weekly' ? shift(from, 7 * n - 1) : hire === 'Daily' ? shift(from, n - 1) : (e => e.slice(8) !== from.slice(8) ? e : shift(e, -1))(addMonths(from, n)); };  /* 1 月 31 日租一个月 → 2 月最后一天 */
  /* 从开始日和到期日倒推租了几个月 / 几周 / 几天（旧数据没存时长时用） */
  const lpoN = m => { if (+m.lpo_n > 0) return +m.lpo_n; const a = m.lpo_from || m.on_date, b = m.lpo_to; if (!a || !b) return 1;
    const days = daysBetween(a, b) + 1; return Math.max(1, m.hire === 'Weekly' ? Math.round(days / 7) : m.hire === 'Daily' ? days : Math.round(days / 30.4)); };
  const LPO_WARN = { Monthly: 7, Weekly: 2, Daily: 1 };
  const daysBetween = (a, b) => Math.round((new Date(b + 'T00:00:00') - new Date(a + 'T00:00:00')) / 864e5);
  /* 返回 { k: 'none'|'ok'|'soon'|'over', days } —— days = 到期日 - 今天；退场的不提醒 */
  function lpoState(m, d = today()) {
    if (m.active === false || (m.off_date && m.off_date <= d) || !m.lpo_to) return { k: 'none', days: null };
    const days = daysBetween(d, m.lpo_to);
    if (m.off_date && m.off_date <= m.lpo_to) return { k: 'ok', days };
    return { k: days < 0 ? 'over' : days <= (LPO_WARN[m.hire] || 7) ? 'soon' : 'ok', days };
  }
  /* 某天适用的 LPO（历史 LPO 覆盖这一天就用历史的单价） */
  const lpoOn = (m, date) => {
    const all = [...(m.lpo_hist || []).filter(h => h.from), { ...m, from: m.lpo_from || '' }].sort((a, b) => a.from.localeCompare(b.from));
    let pick = all[0]; for (const x of all) if (x.from <= date) pick = x;   /* 那天已经开始的最新一张 LPO；更早的日期用最早那张 */
    return pick === all[all.length - 1] ? m : pick;
  };
  const rateOn = (m, date) => { const x = lpoOn(m, date); return (+x.rate || 0) / ((LISTS.hoursPer || {})[x.hire] || 260); };
  return { addMonths, lpoEnd, lpoN, lpoState, lpoOn, rateOn, daysBetween, T, theme, setTheme, isRest, mgroup, t, setLang, lang: () => lang, L2, $, esc, pad, ymd, today, shift, dow, fmtDate, nowHM, mins, span, r2, fh, uid, gross, bdOverlap, bdHours, bdPending, catOf, catLabel, zoneOf, zoneName, roadsOf, segLabel, segCalc,
    sheet, toast, pickTime, pickNum, pickOne, pickText, shrink, download };
})();
