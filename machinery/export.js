/* 月度导出：CID-EP-F-03 月度工时卡（加 B/D 栏）、结算汇总、分析数据、二维码 */
window.EXPORT = (() => {
  const { t, esc, pad, r2, fh, gross, bdHours, segLabel, segCalc, zoneName, toast, download } = U;
  const L = LISTS;
  const E = { month: '', mode: 'month', from: '', to: '', ts: [], bds: [], off: new Set(), focus: '', unapproved: false, loaded: '', q: '' };
  const zh = () => U.lang() === 'zh';
  const curMonth = () => { const d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1); };
  const days = m => { const [y, mo] = m.split('-').map(Number); return new Date(y, mo, 0).getDate(); };
  const monthName = m => { const [y, mo] = m.split('-').map(Number); return ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][mo - 1] + '-' + String(y).slice(2); };
  const rateH = m => (+m.rate || 0) / (L.hoursPer[m.hire] || 260);
  /* 时间段：整月，或自选起止日期（例如 1.15–2.10） */
  const per = X => X.mode === 'range' && X.from && X.to ? [X.from <= X.to ? X.from : X.to, X.from <= X.to ? X.to : X.from] : [X.month + '-01', X.month + '-' + pad(days(X.month))];
  const datesOf = X => { const [a, b] = per(X), out = []; for (let d = a; d <= b; d = U.shift(d, 1)) out.push(d); return out; };
  const isRange = X => X.mode === 'range' && X.from && X.to;
  const dmy = d => { const [y, m, dd] = d.split('-'); return `${dd}-${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][+m - 1]}-${y.slice(2)}`; };
  const periodName = X => isRange(X) ? per(X).map(dmy).join(' ~ ') : monthName(X.month);
  const periodKey = X => isRange(X) ? per(X).join('_') : X.month;
  const periodZh = X => isRange(X) ? per(X).map(d => +d.slice(5, 7) + '.' + +d.slice(8)).join(' – ') : X.month;
  async function loadX(X) {
    const [from, to] = per(X);
    [X.ts, X.bds] = await Promise.all([DB.list('timesheets', { from, to }), DB.list('breakdowns', { from, to })]);
  }

  async function load(S) {
    E.month = E.month || curMonth();
    if (E.loaded === periodKey(E)) return;
    E.loaded = periodKey(E);
    try { await loadX(E); }
    catch (e) { console.error(e); toast(t('failed'), true); }
    if (window.APP && APP.tab === 'export' && window.RENDER) RENDER();
  }
  const use = (ts, X = E) => ts && (ts.status === 'approved' || (X.unapproved && !['none', 'idle'].includes(ts.status || 'none')));
  /* 本月要出表的机械：在场的，加上本月有记录的（月中退场的也要出） */
  const machinesOf = (S, X = E) => S.machines.filter(m => (m.active !== false && !(m.on_date && m.on_date > per(X)[1]) && !(m.off_date && m.off_date < per(X)[0])) || X.ts.some(x => x.machine_id === m.id && !['none', 'idle'].includes(x.status || 'none')));
  const picked = (S, X = E) => machinesOf(S, X).filter(m => !E.off.has(m.id));

  /* 每台机械一个月的数据 */
  function card(S, m, X = E) {
    const pname = id => (S.people.find(p => p.id === id) || {}).name || '';
    const rows = [];
    let wd = 0, tot = 0, tbd = 0, skipped = 0, hamt = 0; const lpos = new Map();
    const multiMonth = isRange(X) && per(X)[0].slice(0, 7) !== per(X)[1].slice(0, 7);
    for (const date of datesOf(X)) {
      const d = multiMonth ? +date.slice(8) + '/' + +date.slice(5, 7) : +date.slice(8), ts = X.ts.find(x => x.machine_id === m.id && x.date === date);
      const sunday = U.isRest(date);
      if (ts && !use(ts, X) && !['none', 'idle'].includes(ts.status || 'none')) skipped++;
      if (!use(ts, X)) { rows.push({ d, sunday }); continue; }
      const g = gross(ts), bd = bdHours(X.bds, m.id, date), wh = Math.max(0, r2(g - bd));
      if (wh > 0) wd++; tot += wh; tbd += bd; hamt += wh * U.rateOn(m, date); if (wh > 0) { const x = U.lpoOn(m, date); lpos.set(`${x.lpo}|${x.from}|${x.rate}`, x); }
      const segs = segsOf(ts, m), hrs = segCalc(ts, m.by_trip, X.bds.filter(b => b.machine_id === m.id && b.date === date && b.status === 'confirmed'));
      const lines = segs.map(({ sg, i }) => segLabel(sg, true) + (m.by_trip ? ` (${sg.n} trip)` : (segs.length > 1 ? ` (${fh(hrs[i].h)}h)` : ''))).join('; ') || (wh > 0 ? 'Standby - operator on site, not used' : '');
      const sups = [...new Set(segs.map(({ sg }) => pname(sg.foreman || m.foreman)).filter(Boolean))];
      rows.push({ d, sunday, am: ts.am, pm: ts.pm, nt: ts.nt, wh, bd, sup: sups, op: (ts.operator_name || opN(m)), work: lines + (ts.ot ? ` [OT: ${t2en(ts.ot)}]` : ''), status: ts.status });
    }
    const [pa, pb] = per(X), inM = d => d && d >= pa && d <= pb, mob = inM(m.on_date) ? +m.mob_fee || 0 : 0, demob = inM(m.off_date) ? +m.demob_fee || 0 : 0;
    const lp = [...lpos.values()]; if (!lp.length) lp.push(U.lpoOn(m, pa));
    return { m, multiMonth, rows, wd, tot: r2(tot), tbd: r2(tbd), skipped, hamt: r2(hamt), mob, demob, lpos: lp, amount: r2(hamt + mob + demob), operator: opN(m) };
  }
  const opN = m => m.operator_name || ((window.APP && APP.people.find(p => p.id === m.operator)) || {}).name || '';
  const segsOf = (ts, m) => { const a = (ts.segs || []).map((sg, i) => ({ sg, i })); return m.by_trip ? a.filter(x => x.sg.n > 0) : a.sort((x, y) => U.mins(x.sg.from || '00:00') - U.mins(y.sg.from || '00:00')); };
  const printDate = () => { const d = new Date(); return `${pad(d.getDate())}-${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getMonth()]}-${d.getFullYear()}`; };
  const t2en = k => ({ ot1: 'No lunch break', ot2: 'Urgent work', ot3: 'Night work', ot4: 'Other' }[k] || k);
  const T = U.T, money = n => Math.round(n).toLocaleString('en');
  const ICONS = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>';
  const hireName = h => ({ Monthly: T('月租', 'Monthly'), Weekly: T('周租', 'Weekly'), Daily: T('日租', 'Daily') }[h] || h || '');

  function view(S, page) {
    if (!E.month) { E.month = curMonth(); load(S); }
    const ms = machinesOf(S), cards = ms.map(m => card(S, m)), sel = cards.filter(c => !E.off.has(c.m.id));
    if (!ms.find(m => m.id === E.focus)) E.focus = ms[0] ? ms[0].id : '';
    const pending = E.ts.filter(x => !['approved', 'none', 'idle'].includes(x.status || 'none')).length;
    const locked = (L.locked || []).includes(E.month), admin = S.me.role === 'admin';
    const sum = k => sel.reduce((s, c) => s + c[k], 0);
    const rg = isRange(E), [pa, pb] = per(E);
    let h = `<div class="toolbar"><div class="seg"><button data-x="mode" data-v="month" class="${!rg ? 'on' : ''}">${T('整月', 'Whole month')}</button><button data-x="mode" data-v="range" class="${rg ? 'on' : ''}">${T('自选日期', 'Custom dates')}</button></div>
      ${rg ? `<span class="drng"><input type="date" id="exfrom" value="${esc(pa)}" aria-label="${T('从', 'From')}"><span>–</span><input type="date" id="exto" value="${esc(pb)}" aria-label="${T('到', 'To')}"></span><span class="hint" style="margin:0">${datesOf(E).length} ${T('天', 'days')}</span>`
        : `<div class="dnav"><button data-x="mon" data-v="-1" aria-label="${T('上个月', 'Previous month')}">‹</button><span class="d mono">${esc(E.month)}</span><button data-x="mon" data-v="1" aria-label="${T('下个月', 'Next month')}">›</button></div>`}
      <div class="seg"><button data-x="ua" data-v="0" class="${!E.unapproved ? 'on' : ''}">${T('只含已审核', 'Approved only')}</button><button data-x="ua" data-v="1" class="${E.unapproved ? 'on' : ''}">${T('含未审核', 'Include unapproved')}</button></div>
      ${locked && !rg ? `<span class="chip st-checked">🔒 ${T('本月已锁定', 'Month locked')}</span>` : ''}<span class="sp"></span>
      <button class="btn go" data-x="print" ${sel.length ? '' : 'disabled'}>${rg ? T('打印工时表', 'Print time cards') : T('打印月度表', 'Print time cards')}</button><button class="btn" data-x="xlsx" ${sel.length ? '' : 'disabled'}>${rg ? T('工时表 Excel', 'Time cards Excel') : T('月度表 Excel', 'Time cards Excel')}</button>
      ${admin && !rg ? (locked ? `<button class="btn" data-x="unlock">${T('解锁本月', 'Unlock month')}</button>` : `<button class="btn" data-x="lock">${T('锁定本月', 'Lock month')}</button>`) : ''}</div>`;
    if (pending && !E.unapproved) h += `<div class="warn" style="margin-bottom:14px">${T(`${rg ? '这段时间' : '本月'}还有 ${pending} 张工时单未审核，未计入下表`, `${pending} timesheets in this period are not approved yet and are left out`)}</div>`;
    h += `<div class="kpis"><div><b>${sel.length}</b>${T('台机械', 'machines')}</div><div><b>${fh(r2(sum('tot')))}</b>${T('计费工时', 'billable hours')}</div><div class="kc-red"><b class="red">${fh(r2(sum('tbd')))}</b>${T('故障小时（已扣）', 'B/D hours (deducted)')}</div><div><b>${money(sum('amount'))}</b>${T('金额 AED', 'amount AED')}</div></div>`;
    const q = E.q.trim().toLowerCase(), shown = cards.filter(c => !q || `${c.m.reg} ${c.m.type} ${c.m.capacity || ''} ${c.m.supplier || ''} ${c.m.lpo || ''} ${c.operator}`.toLowerCase().includes(q));
    const allOn = shown.length && shown.every(c => !E.off.has(c.m.id));
    h += `<div class="toolbar" style="margin-bottom:10px"><label class="search">${ICONS}<input id="exq" value="${esc(E.q)}" placeholder="${esc(T('查找车牌、机型、供应商、LPO、操作手', 'Find reg, machine, supplier, LPO, operator'))}" autocomplete="off"></label>
      <button class="btn" data-x="selAll">${q ? T('全选找到的', 'Select found') : T('全选', 'Select all')}</button><button class="btn" data-x="selNone">${q ? T('取消找到的', 'Clear found') : T('全部取消', 'Clear all')}</button>
      <span class="hint" style="margin:0">${T(`已选 ${sel.length} / ${cards.length} 台`, `${sel.length} of ${cards.length} selected`)}${q ? T(` · 找到 ${shown.length} 台`, ` · ${shown.length} found`) : ''}</span></div>`;
    h += `<div class="tblw"><table class="sum tbl"><thead><tr><th><button class="ck ${allOn ? 'on' : ''}" data-x="${allOn ? 'selNone' : 'selAll'}" aria-label="${T('全选', 'Select all')}" aria-pressed="${!!allOn}">✓</button></th><th>${t('machine')}</th><th class="sup">${T('供应商 · LPO', 'Supplier · LPO')}</th><th>${T('租赁', 'Hire')}</th><th class="n">AED/h</th><th class="n">${T('天数', 'Days')}</th><th class="n">${T('工时', 'Hours')}</th><th class="n">B/D</th><th class="n">${T('进出场费', 'Mob/demob')}</th><th class="n">${T('金额 AED', 'Amount AED')}</th></tr></thead><tbody>
      ${shown.length ? '' : `<tr><td colspan="10" class="empty">${T('没有找到', 'Nothing found')}</td></tr>`}${shown.map(c => { const m = c.m, on = !E.off.has(m.id); return `<tr class="rowb ${E.focus === m.id ? 'sel' : ''} ${on ? '' : 'dim'}" data-x="focus" data-v="${esc(m.id)}"><td><button class="ck ${on ? 'on' : ''}" data-x="sel" data-v="${esc(m.id)}" aria-label="${T('选择', 'Select')}" aria-pressed="${on}">✓</button></td>
        <td><b class="r">${esc(m.reg)}</b><small>${esc(m.type)}${m.active === false ? ' · ' + T('已退场', 'off hire') : ''}</small></td><td class="sup" style="max-width:280px"><span style="font-size:12px">${esc(m.supplier || '')}</span><small class="mono">${esc(m.lpo || '')}</small></td><td class="nw">${hireName(m.hire)}</td>
        <td class="n">${c.lpos.map(x => rateH(x).toFixed(2)).join(' / ')}</td><td class="n">${c.wd}</td><td class="n">${fh(c.tot)}</td><td class="n red">${c.tbd ? fh(c.tbd) : ''}</td><td class="n">${c.mob + c.demob ? money(c.mob + c.demob) : ''}</td><td class="n"><b>${money(c.amount)}</b></td></tr>`; }).join('')}
      </tbody><tfoot><tr><td></td><td colspan="2">${T('合计（已选）', 'Total (selected)')} ${sel.length}</td><td></td><td></td><td></td><td class="n">${fh(r2(sum('tot')))}</td><td class="n red">${fh(r2(sum('tbd')))}</td><td class="n">${money(sum('mob') + sum('demob'))}</td><td class="n">${money(sum('amount'))}</td></tr></tfoot></table></div>
      <p class="hint">${T('小时单价 = 租金 ÷ 折算小时（月租 260、周租 60、日租 10）。金额 = 计费工时 × 当天所属 LPO 的小时单价（续签后新旧单价分开算），B/D 已扣除；进场费算在进场当月，退场费算在退场当月。休息日 / 假期开工照常计费。', 'Hourly rate = rent ÷ hours (monthly 260, weekly 60, daily 10). Amount = billable hours × the rate of the LPO valid that day (old and new LPO rates kept apart), B/D deducted; mobilisation is billed in the on-hire month, demobilisation in the off-hire month. Rest days are billed at the same rate.')}</p>`;
    const c = cards.find(x => x.m.id === E.focus);
    return page(h, c ? preview(c) : '');
  }
  function preview(c) {
    const m = c.m, tm = x => x && x[0] ? `<td>${esc(x[0])}</td><td>${esc(x[1])}</td>` : '<td></td><td></td>';
    return `<div class="pane-h"><span>${T('月度表预览', 'Preview')} · CID-EP-F-03</span><span>${T('打印后供应商签字', 'Signed after printing')}</span></div>
      <div class="dtop"><div><div class="big">${esc(m.reg)}</div><div class="sub">${esc(m.type)} ${esc(m.capacity || '')}</div></div><span class="hint" style="margin:0;text-align:right">${c.wd} ${T('天', 'days')} · ${fh(c.tot)} h<br>B/D ${fh(c.tbd)} h</span></div>
      <div class="mini ${c.multiMonth ? 'mm' : ''}"><table><colgroup><col class="d"><col class="t"><col class="t"><col class="t"><col class="t"><col class="h"><col class="h"><col></colgroup><tr><td colspan="8" style="text-align:left"><b>CSCEC</b> · <b>TIME CARD (FOR RENTAL MACHINERY)</b> · ${periodName(E)}</td></tr><tr><td colspan="8" style="text-align:left">OPERATOR: ${esc(c.operator)} · Reg.No: ${esc(m.reg)}</td></tr>
        <tr><th>D</th><th>AM IN</th><th>OUT</th><th>PM IN</th><th>OUT</th><th>HR</th><th>B/D</th><th>WORK &amp; LOCATION</th></tr>
        ${c.rows.map(r => `<tr class="${r.sunday && !r.wh ? 'sun' : ''}"><td>${r.d}</td>${tm(r.am)}${tm(r.pm)}<td>${r.wh != null ? fh(r.wh) : ''}</td><td class="bdv">${r.bd ? fh(r.bd) : ''}</td><td class="w" title="${esc(r.work || '')}">${esc(r.work || '')}</td></tr>`).join('')}</table></div>
      ${c.skipped ? `<p class="hint" style="margin:0">${T(`还有 ${c.skipped} 天未审核，没有算进来`, `${c.skipped} days not approved yet, not included`)}</p>` : ''}
      <div class="kv"><span>${T('供应商', 'Supplier')}</span><span>${esc(m.supplier || '—')}</span><span>LPO</span><span class="mono">${esc(m.lpo || '—')}</span><span>${T('工时金额', 'Hours')}</span><span>${c.lpos.length > 1 ? T('按 LPO 分段：', 'by LPO: ') + c.lpos.map(x => `${esc(x.lpo || '—')} ${rateH(x).toFixed(2)}/h`).join('；') + ' = ' : `${fh(c.tot)} h × ${rateH(c.lpos[0]).toFixed(2)} = `}${money(c.hamt)} AED</span>${c.mob ? `<span>${T('进场费', 'Mobilisation')}</span><span>${money(c.mob)} AED</span>` : ''}${c.demob ? `<span>${T('退场费', 'Demobilisation')}</span><span>${money(c.demob)} AED</span>` : ''}<span>${T('结算', 'Settlement')}</span><span><b>${money(c.amount)} AED</b></span></div>
      <div class="acts"><button class="btn go" data-x="print1">${T('打印这一台', 'Print this one')}</button><button class="btn" data-x="xlsx1">${T('下载 Excel', 'Download Excel')}</button></div>`;
  }

  /* ---------- 打印 ---------- */
  function cardHTML(c) {
    const m = c.m, tm = x => x && x[0] ? `<td>${esc(x[0])}</td><td>${esc(x[1])}</td>` : '<td></td><td></td>';
    return `<section class="tc"><table class="tch"><colgroup><col style="width:10%"><col style="width:13%"><col style="width:12%"><col style="width:14%"><col style="width:11%"><col style="width:12%"><col style="width:10%"><col style="width:9%"><col style="width:9%"></colgroup><tr><td rowspan="3" class="logo">CSCEC</td><td class="c" colspan="6"><b>CHINA STATE CONSTRUCTION ENGRG.CORP. MIDDLE EAST L.L.C</b></td><td>Doc.#</td><td>CID-EP-F-03</td></tr>
      <tr><td class="c" colspan="6">CIVIL AND INFRASTRUCTURE DIVISION</td><td>Rev.</td><td>A</td></tr>
      <tr><td class="c" colspan="6"><b>TIME CARD (FOR RENTAL MACHINERY)</b></td><td>Date</td><td>${printDate()}</td></tr>
      <tr><td><b>OPERATOR</b></td><td colspan="2">${esc(c.operator)}</td><td><b>Machinery</b></td><td colspan="2">${esc(m.type)} ${esc(m.capacity || '')}</td><td><b>Month</b></td><td colspan="2">${periodName(E)}</td></tr>
      <tr><td><b>PROJECT</b></td><td colspan="2">${esc(L.project)}</td><td><b>Machinery Reg.No</b></td><td colspan="2">${esc(m.reg)}</td><td><b>Supplier</b></td><td colspan="2">${esc(m.supplier || '')}</td></tr></table>
      <table class="tcb"><colgroup><col style="width:5%"><col style="width:5.6%"><col style="width:5.6%"><col style="width:5.6%"><col style="width:5.6%"><col style="width:5.6%"><col style="width:5.6%"><col style="width:6%"><col style="width:6%"><col style="width:11%"><col style="width:12%"><col></colgroup><thead><tr><th rowspan="2">DATE</th><th colspan="2">MORNING</th><th colspan="2">AFTERNOON</th><th colspan="2">NIGHT</th><th rowspan="2">WORK HOUR</th><th rowspan="2">B/D HOUR</th><th rowspan="2">SUPERVISOR SIGNATURE</th><th rowspan="2">NAME/ ID-NO</th><th rowspan="2">Work &amp; Location of machine used</th></tr>
      <tr><th>IN</th><th>OUT</th><th>IN</th><th>OUT</th><th>IN</th><th>OUT</th></tr></thead><tbody>
      ${c.rows.map(r => `<tr class="${r.sunday && !r.wh ? 'sun' : ''}"><td>${r.d}</td>${tm(r.am)}${tm(r.pm)}${tm(r.nt)}<td>${r.wh != null ? fh(r.wh) : ''}</td><td>${r.bd ? fh(r.bd) : ''}</td><td>${(r.sup || []).map(esc).join('<br>')}</td><td>${esc(r.op || '')}</td><td class="w">${esc(r.work || '')}</td></tr>`).join('')}
      </tbody></table>
      <table class="tcf"><tr><td><b>TOTAL WORKING DAYS</b></td><td>${c.wd}</td><td><b>Total Hour</b></td><td>${fh(c.tot)}</td><td><b>Total B/D Hour</b></td><td>${fh(c.tbd)}</td><td><b>CORDINATOR'S SIGN</b></td><td class="sg"></td></tr>
      <tr><td colspan="3" class="c"><b>ENGINEER'S SIGN</b></td><td colspan="3" class="c"><b>CONSTRUCTION MANAGER SIGN</b></td><td colspan="2" class="c"><b>DEPARTEMENT'S MANAGER SIGN</b></td></tr>
      <tr class="tsign"><td colspan="3"></td><td colspan="3"></td><td colspan="2"></td></tr></table></section>`;
  }
  function print(S, only) {
    const cards = (only || picked(S)).map(m => card(S, m));
    const box = document.getElementById('print');
    box.innerHTML = cards.map(cardHTML).join('');
    document.body.classList.add('printing');
    setTimeout(() => { window.print(); }, 50);
  }
  window.addEventListener('afterprint', () => { document.body.classList.remove('printing'); const b = document.getElementById('print'); if (b) b.innerHTML = ''; });

  /* ---------- Excel：月度表 ---------- */
  async function xlsx(S, only) {
    if (!window.ExcelJS) return toast(zh() ? '表格库没有加载成功，请检查网络后刷新' : 'Excel library not loaded. Check the network and reload.', true);
    const cards = (only || picked(S)).map(m => card(S, m));
    const wb = new ExcelJS.Workbook(); wb.creator = 'J2002 Machinery Timesheet';
    const thin = { style: 'thin' }, B = { top: thin, left: thin, bottom: thin, right: thin };
    const sum = wb.addWorksheet('Summary');
    sum.columns = [{ header: 'Reg No.', width: 12 }, { header: 'Machinery', width: 26 }, { header: 'Supplier', width: 38 }, { header: 'LPO', width: 24 }, { header: 'Hire', width: 10 }, { header: 'Rent (AED)', width: 12 }, { header: 'Rate / h', width: 10 }, { header: 'Working days', width: 13 }, { header: 'Hours', width: 10 }, { header: 'B/D hours', width: 11 }, { header: 'Hours amount (AED)', width: 16 }, { header: 'Mobilisation (AED)', width: 16 }, { header: 'Demobilisation (AED)', width: 18 }, { header: 'Amount (AED)', width: 14 }];
    cards.forEach(c => sum.addRow([c.m.reg, `${c.m.type} ${c.m.capacity || ''}`.trim(), c.m.supplier || '', c.lpos.map(x => x.lpo || '').join(' / '), c.m.hire, c.lpos.map(x => +x.rate || 0).join(' / '), c.lpos.map(x => r2(rateH(x))).join(' / '), c.wd, c.tot, c.tbd, c.hamt, c.mob, c.demob, c.amount]));
    sum.getRow(1).font = { bold: true }; sum.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFC20E' } };
    sum.eachRow(r => r.eachCell(c => { c.border = B; }));
    sum.addRow([]); sum.addRow([`${isRange(E) ? 'Period' : 'Month'}: ${periodName(E)}`, E.unapproved ? 'Includes unapproved timesheets' : 'Approved timesheets only']);
    for (const c of cards) {
      const ws = wb.addWorksheet(String(c.m.reg).replace(/[\\/?*[\]:]/g, '-').slice(0, 31), { pageSetup: { paperSize: 9, orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 1 } });
      ws.columns = [6, 7, 7, 7, 7, 7, 7, 8, 8, 16, 16, 40].map(w => ({ width: w }));
      const put = (r, c1, c2, v, o = {}) => { if (c2 > c1) ws.mergeCells(r, c1, r, c2); const cell = ws.getCell(r, c1); cell.value = v; cell.alignment = { vertical: 'middle', horizontal: o.left ? 'left' : 'center', wrapText: true }; if (o.bold) cell.font = { bold: true }; for (let i = c1; i <= c2; i++) ws.getCell(r, i).border = B; };
      put(1, 1, 2, 'CSCEC', { bold: true }); ws.mergeCells(1, 1, 3, 2);
      put(1, 3, 10, 'CHINA STATE CONSTRUCTION ENGRG.CORP. MIDDLE EAST L.L.C', { bold: true }); put(1, 11, 11, 'Doc.#'); put(1, 12, 12, 'CID-EP-F-03');
      put(2, 3, 10, 'CIVIL AND INFRASTRUCTURE DIVISION'); put(2, 11, 11, 'Rev.'); put(2, 12, 12, 'A');
      put(3, 3, 10, 'TIME CARD (FOR RENTAL MACHINERY)', { bold: true }); put(3, 11, 11, 'Date'); put(3, 12, 12, printDate());
      put(4, 1, 2, 'OPERATOR', { bold: true }); put(4, 3, 5, c.operator); put(4, 6, 7, 'Machinery', { bold: true }); put(4, 8, 10, `${c.m.type} ${c.m.capacity || ''}`.trim()); put(4, 11, 11, 'Month', { bold: true }); put(4, 12, 12, periodName(E));
      put(5, 1, 2, 'PROJECT', { bold: true }); put(5, 3, 5, L.project); put(5, 6, 7, 'Machinery Reg.No', { bold: true }); put(5, 8, 10, c.m.reg); put(5, 11, 11, 'Supplier', { bold: true }); put(5, 12, 12, c.m.supplier || '');
      put(6, 1, 1, 'DATE', { bold: true }); ws.mergeCells(6, 1, 7, 1);
      put(6, 2, 3, 'MORNING', { bold: true }); put(6, 4, 5, 'AFTERNOON', { bold: true }); put(6, 6, 7, 'NIGHT', { bold: true });
      ['WORK HOUR', 'B/D HOUR', 'SUPERVISOR SIGNATURE', 'NAME/ ID-NO', 'Work & Location of machine used'].forEach((v, i) => { put(6, 8 + i, 8 + i, v, { bold: true }); ws.mergeCells(6, 8 + i, 7, 8 + i); });
      ['IN', 'OUT', 'IN', 'OUT', 'IN', 'OUT'].forEach((v, i) => put(7, 2 + i, 2 + i, v, { bold: true }));
      c.rows.forEach((r, i) => {
        const row = 8 + i, v = [r.d, r.am?.[0], r.am?.[1], r.pm?.[0], r.pm?.[1], r.nt?.[0], r.nt?.[1], r.wh != null ? r.wh : '', r.bd || '', (r.sup || []).join('\n'), r.op || '', r.work || ''];
        v.forEach((x, j) => { const cell = ws.getCell(row, j + 1); cell.value = x || (x === 0 ? 0 : ''); cell.border = B; cell.alignment = { vertical: 'middle', horizontal: j === 11 ? 'left' : 'center', wrapText: j === 11 || j === 9 }; if (r.sunday && !r.wh) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD9D9D9' } }; });
      });
      const f = 8 + c.rows.length;
      put(f, 1, 3, 'TOTAL WORKING DAYS', { bold: true }); put(f, 4, 4, c.wd); put(f, 5, 6, 'Total Hour', { bold: true }); put(f, 7, 8, c.tot); put(f, 9, 9, 'Total B/D', { bold: true }); put(f, 10, 10, c.tbd); put(f, 11, 11, "CORDINATOR'S SIGN", { bold: true }); put(f, 12, 12, '');
      put(f + 1, 1, 5, "ENGINEER'S SIGN", { bold: true }); put(f + 1, 6, 10, "CONSTRUCTION MANAGER SIGN", { bold: true }); put(f + 1, 11, 12, "DEPARTEMENT'S MANAGER SIGN", { bold: true });
      put(f + 2, 1, 5, ''); put(f + 2, 6, 10, ''); put(f + 2, 11, 12, ''); ws.getRow(f + 2).height = 48;
    }
    const buf = await wb.xlsx.writeBuffer();
    download(`Machinery-TimeCard-J2002-${periodKey(E)}${only ? '-' + only[0].reg : ''}.xlsx`, new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  }

  /* ---------- 分析数据：一行 = 一台机械一天一个工作面 ---------- */
  function analysisRows(S, X = E) {
    const pname = id => (S.people.find(p => p.id === id) || {}).name || '';
    const out = [];
    for (const ts of X.ts.filter(x => use(x, X)).sort((a, b) => (a.date + a.machine_id).localeCompare(b.date + b.machine_id))) {
      const m = S.machines.find(x => x.id === ts.machine_id) || { reg: ts.machine_id };
      const g = gross(ts), bd = bdHours(X.bds, ts.machine_id, ts.date), n = Math.max(0, r2(g - bd));
      const segs = segsOf(ts, m), hrs = segCalc(ts, m.by_trip, X.bds.filter(b => b.machine_id === ts.machine_id && b.date === ts.date && b.status === 'confirmed'));
      for (const { sg, i } of segs) {
        const c = U.catOf(sg.cat) || {}, code = c.code || '', c2 = !code ? '' : code.startsWith('3014') ? '3014' : code.startsWith('1998') ? '1998L' : code.split('-').slice(0, 2).join('-');
        const other = sg.cat === 'OTHER';
        out.push([ts.date, m.reg, m.type, m.capacity || '', m.supplier || '', m.hire || '', m.lpo || '', (ts.operator_name || opN(m)),
          m.by_trip ? '' : sg.from || '', zoneName(sg.zone), pname(sg.foreman || m.foreman), sg.road || '', sg.part || '', c.g ? c.g.en : '', c.g ? c.g.zh : '', other ? (sg.catNote || '') : c.it ? c.it.en : (sg.cat || ''), other ? (sg.catNote || '') : c.it ? c.it.zh : '', other ? 'TBD' : c2, other ? 'TBD' : code, sg.detail || '',
          m.by_trip ? (+sg.n || 0) : '', hrs[i].h, r2(hrs[i].bd), r2(g), r2(bd), r2(n), pname(sg.ok_by), pname(ts.se_id), ts.ot ? t2en(ts.ot) : '', ts.status]);
      }
    }
    return out;
  }
  const HEAD = ['Date', 'Reg No.', 'Machine', 'Capacity', 'Supplier', 'Hire', 'LPO', 'Operator', 'From', 'Zone', 'Called by (foreman)', 'Road', 'Part', 'Work for (step 1)', '第一步：给什么干的', 'Work (step 2)', '第二步：干的什么活', 'Cost code II', 'Cost code III', 'Detail', 'Trips', 'Segment hours', 'Segment B/D', 'Day gross hours', 'Day B/D hours', 'Day billable hours', 'Checked by', 'Approved by (SE)', 'Overtime reason', 'Status'];
  async function data(S, ms, X = E) {
    const ids = ms ? new Set(ms.map(m => m.id)) : null, rows = analysisRows(S, X).filter(r => !ids || ms.some(m => m.reg === r[1]));
    if (!rows.length) return toast(t('empty'));
    if (window.ExcelJS) {
      const wb = new ExcelJS.Workbook(), ws = wb.addWorksheet(('Machinery ' + periodKey(X)).slice(0, 31));
      ws.addRow(HEAD); rows.forEach(r => ws.addRow(r));
      ws.getRow(1).font = { bold: true }; ws.views = [{ state: 'frozen', ySplit: 1 }];
      ws.columns.forEach((c, i) => { c.width = [11, 10, 18, 10, 30, 9, 22, 22, 7, 10, 16, 10, 9, 18, 12, 20, 16, 11, 13, 16, 7, 10, 10, 10, 10, 10, 14, 14, 16, 10][i] || 12; });
      const buf = await wb.xlsx.writeBuffer();
      return download(`Machinery-Data-J2002-${periodKey(X)}.xlsx`, new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
    }
    const csv = [HEAD, ...rows].map(r => r.map(v => { const s = String(v ?? ''); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(',')).join('\r\n');
    download(`Machinery-Data-J2002-${periodKey(X)}.csv`, new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' }));
  }

  /* ---------- 成本分析报告：按成本代码汇总小时和金额 ---------- */
  const codeOf = sg => { const c = U.catOf(sg.cat); if (!sg.cat) return { code: 'TBD', g: T('未选工作类别', 'No work type'), it: '' };
    if (sg.cat === 'OTHER') return { code: 'TBD', g: T('其他（待定代码）', 'Other (code TBD)'), it: sg.catNote || '' };
    return c ? { code: c.code || 'TBD', g: U.L2(c.g), it: U.L2(c.it), gid: c.g.id } : { code: 'TBD', g: sg.cat, it: '' }; };
  const code2 = code => code === 'TBD' ? 'TBD' : code.startsWith('3014') ? '3014' : code.split('-').slice(0, 2).join('-');
  function analyse(S, ms, X = E) {
    const pname = id => (S.people.find(p => p.id === id) || {}).name || '';
    return ms.map(m => {
      const c = card(S, m, X), rate = rateH(c.lpos[c.lpos.length - 1]), lines = [];
      for (const ts of X.ts.filter(x => x.machine_id === m.id && use(x, X)).sort((a, b) => a.date.localeCompare(b.date))) {
        const bdl = X.bds.filter(b => b.machine_id === m.id && b.date === ts.date && b.status === 'confirmed');
        const day = Math.max(0, r2(gross(ts) - bdHours(X.bds, m.id, ts.date))), segs = segsOf(ts, m), hrs = segCalc(ts, m.by_trip, bdl);
        const nSum = segs.reduce((a, { sg }) => a + (+sg.n || 0), 0);
        if (!segs.length && day > 0) lines.push({ date: ts.date, reg: m.reg, mid: m.id, fid: '', zone: '', fm: '', work: T('整天待命（操作手在场，没人用）', 'Full-day standby'), code: 'STANDBY', c2: T('待命', 'Standby'), n: 0, h: day, cost: day * U.rateOn(m, ts.date) });
        for (const { sg, i } of segs) {
          const h = m.by_trip ? (nSum ? day * (+sg.n || 0) / nSum : 0) : hrs[i].h, k = codeOf(sg);
          lines.push({ date: ts.date, reg: m.reg, mid: m.id, fid: sg.foreman || m.foreman || '', zone: zoneName(sg.zone), fm: pname(sg.foreman || m.foreman), work: k.it ? `${k.g} · ${k.it}` : k.g, code: k.code, c2: code2(k.code), n: m.by_trip ? (+sg.n || 0) : 0, h, cost: h * U.rateOn(m, ts.date) });
        }
      }
      const fee = (date, label, v) => v && lines.push({ date, reg: m.reg, mid: m.id, fid: '', fee: true, zone: '', fm: '', work: label, code: T('进出场费', 'Mob/demob'), c2: T('进出场费', 'Mob/demob'), n: 0, h: 0, cost: v });
      fee(m.on_date, T('进场费', 'Mobilisation'), c.mob); fee(m.off_date, T('退场费', 'Demobilisation'), c.demob);
      return { m, c, rate, lines };
    });
  }
  const groupBy = (lines, key, label) => { const o = {}; for (const l of lines) { const k = key(l); (o[k] = o[k] || { k, label: new Set(), h: 0, n: 0, cost: 0, days: new Set() }); o[k].h += l.h; o[k].n += l.n; o[k].cost += l.cost; o[k].days.add(l.date); if (label) o[k].label.add(label(l)); }
    return Object.values(o).sort((a, b) => (a.k === 'TBD') - (b.k === 'TBD') || b.cost - a.cost || b.h - a.h); };
  function reportHTML(S, ms, X = E) {
    const A = analyse(S, ms, X), all = A.flatMap(a => a.lines), multi = A.length > 1;
    const totH = A.reduce((s, a) => s + a.c.tot, 0), totBd = A.reduce((s, a) => s + a.c.tbd, 0), totC = A.reduce((s, a) => s + a.c.amount, 0);
    const tbdH = all.filter(l => l.code === 'TBD').reduce((s, l) => s + l.h, 0);
    const f1 = n => (Math.round(n * 10) / 10).toLocaleString('en'), pct = (a, b) => b ? Math.round(a / b * 1000) / 10 + '%' : '—';
    const bar = (v, max) => `<span class="rb"><i style="width:${max ? Math.max(2, v / max * 100) : 0}%"></i></span>`;
    const codeTable = (lines, cost, trips) => { const g = groupBy(lines, l => l.code, l => l.work), max = Math.max(...g.map(x => x.cost), 0);
      return `<table class="rt"><thead><tr><th>${T('成本代码', 'Cost code')}</th><th>${T('工作内容', 'Work')}</th>${trips ? `<th class="n">${T('趟数', 'Trips')}</th>` : ''}<th class="n">${T('小时', 'Hours')}</th><th class="n">${T('金额 AED', 'Cost AED')}</th><th class="n">${T('占比', 'Share')}</th><th style="width:22%"></th></tr></thead><tbody>
        ${g.map(x => `<tr class="${x.k === 'TBD' ? 'tbd' : ''}"><td class="mono">${esc(x.k)}</td><td>${[...x.label].map(esc).join('<br>')}</td>${trips ? `<td class="n">${x.n}</td>` : ''}<td class="n">${f1(x.h)}</td><td class="n">${money(x.cost)}</td><td class="n">${pct(x.cost, cost)}</td><td>${bar(x.cost, max)}</td></tr>`).join('')}
        </tbody><tfoot><tr><td colspan="2">${T('合计', 'Total')}</td>${trips ? `<td class="n">${g.reduce((s, x) => s + x.n, 0)}</td>` : ''}<td class="n">${f1(g.reduce((s, x) => s + x.h, 0))}</td><td class="n">${money(g.reduce((s, x) => s + x.cost, 0))}</td><td class="n">100%</td><td></td></tr></tfoot></table>`; };
    const now = new Date(), stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`;
    let h = `<div class="rpt"><header class="rh"><div><div class="rk">J2002 · ${T('机械成本分析报告', 'Machinery cost analysis')}</div><h1>${esc(periodZh(X))}${multi ? '' : ' · ' + esc(A[0].m.reg)}</h1>
      <p>${multi ? T(`${A.length} 台机械`, `${A.length} machines`) : esc(A[0].m.type + ' ' + (A[0].m.capacity || '')) + ' · ' + esc(A[0].m.supplier || '')} · ${X.unapproved ? T('含未审核记录', 'includes unapproved records') : T('只含 SE 已审核记录', 'SE-approved records only')}</p></div>
      <div class="rmeta">${T('生成时间', 'Generated')} ${stamp}<br>${esc(S.me.name || '')}</div></header>
      <div class="rkpi"><div><b>${f1(totH)}</b><span>${T('计费小时', 'Billable hours')}</span></div><div><b>${money(totC)}</b><span>${T('金额 AED', 'Cost AED')}</span></div><div><b>${f1(totBd)}</b><span>${T('故障小时（已扣）', 'B/D hours (deducted)')}</span></div><div class="${tbdH ? 'warnk' : ''}"><b>${pct(tbdH, totH)}</b><span>${T('待定代码的小时', 'Hours with code TBD')}</span></div></div>`;
    if (multi) {
      const g2 = groupBy(all, l => l.c2, l => l.work.split(' · ')[0]), max2 = Math.max(...g2.map(x => x.cost), 0);
      h += `<h2>${T('一、按成本代码汇总（全部机械）', '1. By cost code (all machines)')}</h2>${codeTable(all, totC, false)}
        <h2>${T('二、按代码大类汇总', '2. By cost code group')}</h2><table class="rt"><thead><tr><th>${T('代码大类', 'Code group')}</th><th>${T('给什么干的', 'Work for')}</th><th class="n">${T('小时', 'Hours')}</th><th class="n">${T('金额 AED', 'Cost AED')}</th><th class="n">${T('占比', 'Share')}</th><th style="width:22%"></th></tr></thead><tbody>
        ${g2.map(x => `<tr class="${x.k === 'TBD' ? 'tbd' : ''}"><td class="mono">${esc(x.k)}</td><td>${[...x.label].map(esc).join('、')}</td><td class="n">${f1(x.h)}</td><td class="n">${money(x.cost)}</td><td class="n">${pct(x.cost, totC)}</td><td>${bar(x.cost, max2)}</td></tr>`).join('')}</tbody></table>
        <h2>${T('三、按机械汇总', '3. By machine')}</h2><table class="rt"><thead><tr><th>${T('机械', 'Machine')}</th><th>${T('供应商', 'Supplier')}</th><th class="n">AED/h</th><th class="n">${T('天数', 'Days')}</th><th class="n">${T('小时', 'Hours')}</th><th class="n">B/D</th><th class="n">${T('金额 AED', 'Cost AED')}</th><th>${T('主要代码', 'Main code')}</th></tr></thead><tbody>
        ${A.map(a => { const top = groupBy(a.lines, l => l.code)[0]; return `<tr><td><b class="mono">${esc(a.m.reg)}</b> ${esc(a.m.type)}</td><td class="sm">${esc(a.m.supplier || '')}</td><td class="n">${a.rate.toFixed(2)}</td><td class="n">${a.c.wd}</td><td class="n">${f1(a.c.tot)}</td><td class="n">${a.c.tbd ? f1(a.c.tbd) : ''}</td><td class="n">${money(a.c.amount)}</td><td class="mono sm">${top ? esc(top.k) + ' · ' + pct(top.cost, a.c.amount) : '—'}</td></tr>`; }).join('')}</tbody>
        <tfoot><tr><td colspan="3">${T('合计', 'Total')}</td><td class="n">${A.reduce((s, a) => s + a.c.wd, 0)}</td><td class="n">${f1(totH)}</td><td class="n">${f1(totBd)}</td><td class="n">${money(totC)}</td><td></td></tr></tfoot></table>`;
    }
    A.forEach((a, k) => {
      const m = a.m;
      h += `<section class="rm ${multi ? 'pb' : ''}">${multi && k === 0 ? `<h2>${T('四、每台机械明细', '4. Each machine')}</h2>` : ''}<h2 class="${multi ? 'mh' : ''}">${multi ? `<span class="mono">${esc(m.reg)}</span> ${esc(m.type)} ${esc(m.capacity || '')}` : T('一、成本代码汇总', '1. By cost code')}</h2>
        <div class="rinfo"><span>${T('供应商', 'Supplier')}</span><b>${esc(m.supplier || '—')}</b><span>${T('租赁 / LPO', 'Hire / LPO')}</span><b>${a.c.lpos.map(x => `${esc(x.lpo || '—')}: ${esc(hireName(x.hire))} ${money(+x.rate || 0)} AED · ${rateH(x).toFixed(2)} AED/h`).join('<br>')}</b><span>${T('操作手', 'Operator')}</span><b>${esc(a.c.operator || '—')}</b>
        <span>${T('这段时间', 'Period')}</span><b>${a.c.wd} ${T('天', 'days')} · ${f1(a.c.tot)} h · B/D ${f1(a.c.tbd)} h · <u>${money(a.c.amount)} AED</u></b></div>
        ${a.lines.length ? codeTable(a.lines, a.c.amount, m.by_trip) : `<p class="sm">${T('这段时间没有记录', 'No records in this period')}</p>`}
        ${a.lines.length ? `<h3>${multi ? '' : T('二、', '2. ')}${T('每日明细', 'Daily detail')}</h3><table class="rt dt"><thead><tr><th>${T('日期', 'Date')}</th><th>${T('地点', 'Place')}</th><th>${T('工长', 'Foreman')}</th><th>${T('工作内容', 'Work')}</th><th>${T('代码', 'Code')}</th>${m.by_trip ? `<th class="n">${T('趟', 'Trips')}</th>` : ''}<th class="n">${T('小时', 'Hours')}</th><th class="n">AED</th></tr></thead><tbody>
          ${a.lines.map(l => `<tr class="${l.code === 'TBD' ? 'tbd' : ''}"><td class="mono">${esc(l.date.slice(5))}</td><td>${esc(l.zone)}</td><td>${esc(l.fm)}</td><td>${esc(l.work)}</td><td class="mono">${esc(l.code)}</td>${m.by_trip ? `<td class="n">${l.n}</td>` : ''}<td class="n">${f1(l.h)}</td><td class="n">${money(l.cost)}</td></tr>`).join('')}</tbody></table>` : ''}</section>`;
    });
    h += `<footer class="rf">${T('计算方法：金额 = 计费小时 × 小时单价（租金 ÷ 折算小时：月租 260、周租 60、日租 10），故障小时已扣除。一天分几段的，按每段小时分到各自代码；水车按当天各处的趟数比例分摊小时和金额。TBD = 工长选了“其他”或没选工作类别，需要补代码。', 'Method: cost = billable hours × hourly rate (rent ÷ 260 monthly / 60 weekly / 10 daily), B/D deducted. Split days are allocated to each segment’s code; water tankers are split by the share of trips. TBD = “Other” or no work type, needs a code.')}</footer></div>`;
    return h;
  }
  function report(S) {
    const ms = picked(S); if (!ms.length) return toast(t('empty'));
    let ov = document.getElementById('rptov'); if (!ov) { ov = document.createElement('div'); ov.id = 'rptov'; document.body.appendChild(ov); }
    ov.innerHTML = `<div class="rbar"><b>${T('成本分析报告', 'Cost analysis report')} · ${esc(E.month)} · ${T(`${ms.length} 台`, `${ms.length} machines`)}</b><span class="sp"></span><button class="btn go" data-r="print">${T('打印 / 保存 PDF', 'Print / save PDF')}</button><button class="btn" data-r="xlsx">${T('明细数据 Excel', 'Detail data Excel')}</button><button class="btn" data-r="close">${T('关闭', 'Close')}</button></div><div class="rscroll">${reportHTML(S, ms)}</div>`;
    ov.hidden = false; document.body.style.overflow = 'hidden';
    ov.onclick = async e => { const b = e.target.closest('[data-r]'); if (!b) return; const k = b.dataset.r;
      if (k === 'close') { ov.hidden = true; document.body.style.overflow = ''; }
      if (k === 'xlsx') data(S, ms);
      if (k === 'print') { const box = document.getElementById('print'); box.innerHTML = ov.querySelector('.rscroll').innerHTML; document.body.classList.add('printing'); setTimeout(() => window.print(), 150); } };
  }

  /* ---------- 二维码 ---------- */
  function qr(S, only) {
    const base = location.origin + location.pathname;
    const box = document.getElementById('print');
    box.innerHTML = `<div class="qrs">${(only || S.machines.filter(m => m.active !== false)).map(m => `<div class="qr"><div class="qri" data-u="${esc(base + '?m=' + encodeURIComponent(m.reg))}"></div><b>${esc(m.reg)}</b><span>${esc(m.type)}</span><small>${U.T('扫码填写今日工时', "Scan for today's timesheet")}</small></div>`).join('')}</div>`;
    box.querySelectorAll('.qri').forEach(el => { if (window.QRCode) new QRCode(el, { text: el.dataset.u, width: 600, height: 600, correctLevel: QRCode.CorrectLevel.M }); else el.textContent = el.dataset.u; });
    document.body.classList.add('printing');
    setTimeout(() => window.print(), 200);
  }

  async function setLock(on) {
    const set = new Set(L.locked || []); on ? set.add(E.month) : set.delete(E.month); L.locked = [...set].sort();
    const o = { id: 'main' }; for (const k of window.SETTING_KEYS) o[k] = L[k];
    try { await DB.put('settings', o); toast(on ? T('已锁定，非管理员不能再改这个月', 'Locked') : T('已解锁', 'Unlocked')); } catch (e) { console.error(e); toast(t('failed'), true); }
  }
  document.addEventListener('click', async e => {
    const b = e.target.closest('[data-x]'); if (!b || !window.APP || b.closest('#ovl')) return;
    const S = APP, k = b.dataset.x, v = b.dataset.v;
    if (k === 'sel') e.stopPropagation();
    if (k === 'mon') { const [y, m] = E.month.split('-').map(Number); const d = new Date(y, m - 1 + +v, 1); E.month = d.getFullYear() + '-' + pad(d.getMonth() + 1); E.loaded = ''; await load(S); }
    if (k === 'mode') { E.mode = v; if (v === 'range' && !E.from) { E.from = E.month + '-01'; E.to = E.month + '-' + pad(days(E.month)); } E.loaded = ''; await load(S); }
    if (k === 'ua') E.unapproved = v === '1';
    if (k === 'sel') { E.off.has(v) ? E.off.delete(v) : E.off.add(v); }
    if (k === 'focus') { E.focus = v; S.paneOpen = true; }
    if (k === 'print') return print(S);
    if (k === 'print1') return print(S, S.machines.filter(m => m.id === E.focus));
    if (k === 'xlsx') return xlsx(S);
    if (k === 'xlsx1') return xlsx(S, S.machines.filter(m => m.id === E.focus));
    if (k === 'data') return S.me.role === 'admin' ? data(S) : undefined;
    if (k === 'selAll' || k === 'selNone') { e.stopPropagation(); const q = E.q.trim().toLowerCase(); machinesOf(S).filter(m => !q || `${m.reg} ${m.type} ${m.capacity || ''} ${m.supplier || ''} ${m.lpo || ''} ${opN(m)}`.toLowerCase().includes(q)).forEach(m => k === 'selAll' ? E.off.delete(m.id) : E.off.add(m.id)); }
    if (k === 'lock') { if (!confirm(T(`锁定 ${E.month}？锁定后操作手、工长和 SE 都不能再改这个月的记录。`, `Lock ${E.month}? Nobody but the admin can change it afterwards.`))) return; await setLock(true); }
    if (k === 'unlock') await setLock(false);
    window.RENDER && RENDER();
  });

  document.addEventListener('change', async e => { if (!['exfrom', 'exto'].includes(e.target.id) || !e.target.value) return;
    E[e.target.id === 'exfrom' ? 'from' : 'to'] = e.target.value; E.loaded = ''; await load(window.APP); setTimeout(() => window.RENDER && RENDER()); });
  document.addEventListener('input', e => { if (e.target.id !== 'exq') return; E.q = e.target.value; const pos = e.target.selectionStart; window.RENDER && RENDER(); const i = document.getElementById('exq'); if (i) { i.focus(); try { i.setSelectionRange(pos, pos); } catch (x) {} } });
  return { view, load, qr, _report: reportHTML, _card: card, _rows: analysisRows, _E: E, per, datesOf, periodZh, periodKey, loadX, analyse, groupBy, machinesOf, use, data, segsOf, rateH, monthName };
})();
