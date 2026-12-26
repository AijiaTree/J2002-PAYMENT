/* 月度导出：CID-EP-F-03 月度工时卡（加 B/D 栏）、结算汇总、分析数据、二维码 */
window.EXPORT = (() => {
  const { t, esc, pad, r2, fh, gross, bdHours, segLabel, segCalc, zoneName, toast, download } = U;
  const L = LISTS;
  const E = { month: '', ts: [], bds: [], off: new Set(), focus: '', unapproved: false, loaded: '' };
  const zh = () => U.lang() === 'zh';
  const curMonth = () => { const d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1); };
  const days = m => { const [y, mo] = m.split('-').map(Number); return new Date(y, mo, 0).getDate(); };
  const monthName = m => { const [y, mo] = m.split('-').map(Number); return ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][mo - 1] + '-' + String(y).slice(2); };
  const rateH = m => (+m.rate || 0) / (L.hoursPer[m.hire] || 260);

  async function load(S) {
    E.month = E.month || curMonth();
    if (E.loaded === E.month) return;
    E.loaded = E.month;
    const from = E.month + '-01', to = E.month + '-' + pad(days(E.month));
    try { [E.ts, E.bds] = await Promise.all([DB.list('timesheets', { from, to }), DB.list('breakdowns', { from, to })]); }
    catch (e) { console.error(e); toast(t('failed'), true); }
    if (window.APP && APP.tab === 'export' && window.RENDER) RENDER();
  }
  const use = ts => ts && (ts.status === 'approved' || (E.unapproved && !['none', 'idle'].includes(ts.status || 'none')));
  /* 本月要出表的机械：在场的，加上本月有记录的（月中退场的也要出） */
  const machinesOf = S => S.machines.filter(m => (m.active !== false && !(m.on_date && m.on_date > E.month + '-31')) || E.ts.some(x => x.machine_id === m.id && !['none', 'idle'].includes(x.status || 'none')));
  const picked = S => machinesOf(S).filter(m => !E.off.has(m.id));

  /* 每台机械一个月的数据 */
  function card(S, m) {
    const pname = id => (S.people.find(p => p.id === id) || {}).name || '';
    const rows = [];
    let wd = 0, tot = 0, tbd = 0, skipped = 0;
    for (let d = 1; d <= days(E.month); d++) {
      const date = E.month + '-' + pad(d), ts = E.ts.find(x => x.machine_id === m.id && x.date === date);
      const sunday = U.isRest(date);
      if (ts && !use(ts) && !['none', 'idle'].includes(ts.status || 'none')) skipped++;
      if (!use(ts)) { rows.push({ d, sunday }); continue; }
      const g = gross(ts), bd = bdHours(E.bds, m.id, date), wh = Math.max(0, r2(g - bd));
      if (wh > 0) wd++; tot += wh; tbd += bd;
      const segs = segsOf(ts, m), hrs = segCalc(ts, m.by_trip, E.bds.filter(b => b.machine_id === m.id && b.date === date && b.status === 'confirmed'));
      const lines = segs.map(({ sg, i }) => segLabel(sg, true) + (m.by_trip ? ` (${sg.n} trip)` : (segs.length > 1 ? ` (${fh(hrs[i].h)}h)` : ''))).join('; ');
      const sups = [...new Set(segs.map(({ sg }) => pname(sg.foreman || m.foreman)).filter(Boolean))].join(', ');
      rows.push({ d, sunday, am: ts.am, pm: ts.pm, nt: ts.nt, wh, bd, sup: sups, op: (ts.operator_name || opN(m)), work: lines + (ts.ot ? ` [OT: ${t2en(ts.ot)}]` : ''), status: ts.status });
    }
    return { m, rows, wd, tot: r2(tot), tbd: r2(tbd), skipped, amount: r2(tot * rateH(m)), operator: opN(m) };
  }
  const opN = m => m.operator_name || ((window.APP && APP.people.find(p => p.id === m.operator)) || {}).name || '';
  const segsOf = (ts, m) => { const a = (ts.segs || []).map((sg, i) => ({ sg, i })); return m.by_trip ? a.filter(x => x.sg.n > 0) : a.sort((x, y) => U.mins(x.sg.from || '00:00') - U.mins(y.sg.from || '00:00')); };
  const t2en = k => ({ ot1: 'No lunch break', ot2: 'Urgent work', ot3: 'Night work', ot4: 'Other' }[k] || k);
  const T = U.T, money = n => Math.round(n).toLocaleString('en');
  const hireName = h => ({ Monthly: T('月租', 'Monthly'), Weekly: T('周租', 'Weekly'), Daily: T('日租', 'Daily') }[h] || h || '');

  function view(S, page) {
    if (!E.month) { E.month = curMonth(); load(S); }
    const ms = machinesOf(S), cards = ms.map(m => card(S, m)), sel = cards.filter(c => !E.off.has(c.m.id));
    if (!ms.find(m => m.id === E.focus)) E.focus = ms[0] ? ms[0].id : '';
    const pending = E.ts.filter(x => !['approved', 'none', 'idle'].includes(x.status || 'none')).length;
    const locked = (L.locked || []).includes(E.month), admin = S.me.role === 'admin';
    const sum = k => sel.reduce((s, c) => s + c[k], 0);
    let h = `<div class="toolbar"><div class="dnav"><button data-x="mon" data-v="-1" aria-label="${T('上个月', 'Previous month')}">‹</button><span class="d mono">${esc(E.month)}</span><button data-x="mon" data-v="1" aria-label="${T('下个月', 'Next month')}">›</button></div>
      <div class="seg"><button data-x="ua" data-v="0" class="${!E.unapproved ? 'on' : ''}">${T('只含已审核', 'Approved only')}</button><button data-x="ua" data-v="1" class="${E.unapproved ? 'on' : ''}">${T('含未审核', 'Include unapproved')}</button></div>
      ${locked ? `<span class="chip st-checked">🔒 ${T('本月已锁定', 'Month locked')}</span>` : ''}<span class="sp"></span>
      <button class="btn go" data-x="print" ${sel.length ? '' : 'disabled'}>${T('打印月度表', 'Print time cards')}</button><button class="btn" data-x="xlsx" ${sel.length ? '' : 'disabled'}>${T('月度表 Excel', 'Time cards Excel')}</button><button class="btn" data-x="data">${T('导出分析数据', 'Analysis data')}</button>
      ${admin ? (locked ? `<button class="btn" data-x="unlock">${T('解锁本月', 'Unlock month')}</button>` : `<button class="btn" data-x="lock">${T('锁定本月', 'Lock month')}</button>`) : ''}</div>`;
    if (pending && !E.unapproved) h += `<div class="warn" style="margin-bottom:14px">${T(`本月还有 ${pending} 张工时单未审核，未计入下表`, `${pending} timesheets this month are not approved yet and are left out`)}</div>`;
    h += `<div class="kpis"><div><b>${sel.length}</b>${T('台机械', 'machines')}</div><div><b>${fh(r2(sum('tot')))}</b>${T('计费工时', 'billable hours')}</div><div class="kc-red"><b class="red">${fh(r2(sum('tbd')))}</b>${T('故障小时（已扣）', 'B/D hours (deducted)')}</div><div><b>${money(sum('amount'))}</b>${T('金额 AED', 'amount AED')}</div></div>`;
    h += `<div class="tblw"><table class="sum tbl"><thead><tr><th></th><th>${t('machine')}</th><th class="sup">${T('供应商 · LPO', 'Supplier · LPO')}</th><th>${T('租赁', 'Hire')}</th><th class="n">AED/h</th><th class="n">${T('天数', 'Days')}</th><th class="n">${T('工时', 'Hours')}</th><th class="n">B/D</th><th class="n">${T('金额 AED', 'Amount AED')}</th></tr></thead><tbody>
      ${cards.map(c => { const m = c.m, on = !E.off.has(m.id); return `<tr class="rowb ${E.focus === m.id ? 'sel' : ''} ${on ? '' : 'dim'}" data-x="focus" data-v="${esc(m.id)}"><td><button class="ck ${on ? 'on' : ''}" data-x="sel" data-v="${esc(m.id)}" aria-label="${T('选择', 'Select')}" aria-pressed="${on}">✓</button></td>
        <td><b class="r">${esc(m.reg)}</b><small>${esc(m.type)}${m.active === false ? ' · ' + T('已退场', 'off hire') : ''}</small></td><td class="sup" style="max-width:280px"><span style="font-size:12px">${esc(m.supplier || '')}</span><small class="mono">${esc(m.lpo || '')}</small></td><td class="nw">${hireName(m.hire)}</td>
        <td class="n">${rateH(m).toFixed(2)}</td><td class="n">${c.wd}</td><td class="n">${fh(c.tot)}</td><td class="n red">${c.tbd ? fh(c.tbd) : ''}</td><td class="n"><b>${money(c.amount)}</b></td></tr>`; }).join('')}
      </tbody><tfoot><tr><td></td><td colspan="2">${T('合计（已选）', 'Total (selected)')} ${sel.length}</td><td></td><td></td><td></td><td class="n">${fh(r2(sum('tot')))}</td><td class="n red">${fh(r2(sum('tbd')))}</td><td class="n">${money(sum('amount'))}</td></tr></tfoot></table></div>
      <p class="hint">${T('小时单价 = 租金 ÷ 折算小时（月租 260、周租 60、日租 10）。金额 = 计费工时 × 小时单价，B/D 已扣除。休息日 / 假期开工照常计费。', 'Hourly rate = rent ÷ hours (monthly 260, weekly 60, daily 10). Amount = billable hours × rate; B/D deducted. Rest days are billed at the same rate.')}</p>`;
    const c = cards.find(x => x.m.id === E.focus);
    return page(h, c ? preview(c) : '');
  }
  function preview(c) {
    const m = c.m, tm = x => x && x[0] ? `<td>${esc(x[0])}</td><td>${esc(x[1])}</td>` : '<td></td><td></td>';
    return `<div class="pane-h"><span>${T('月度表预览', 'Preview')} · CID-EP-F-03</span><span>${T('打印后供应商签字', 'Signed after printing')}</span></div>
      <div class="dtop"><div><div class="big">${esc(m.reg)}</div><div class="sub">${esc(m.type)} ${esc(m.capacity || '')}</div></div><span class="hint" style="margin:0;text-align:right">${c.wd} ${T('天', 'days')} · ${fh(c.tot)} h<br>B/D ${fh(c.tbd)} h</span></div>
      <div class="mini"><table><colgroup><col class="d"><col class="t"><col class="t"><col class="t"><col class="t"><col class="h"><col class="h"><col></colgroup><tr><td colspan="8" style="text-align:left"><b>CSCEC</b> · <b>TIME CARD (FOR RENTAL MACHINERY)</b> · ${monthName(E.month)}</td></tr><tr><td colspan="8" style="text-align:left">OPERATOR: ${esc(c.operator)} · Reg.No: ${esc(m.reg)}</td></tr>
        <tr><th>D</th><th>AM IN</th><th>OUT</th><th>PM IN</th><th>OUT</th><th>HR</th><th>B/D</th><th>WORK &amp; LOCATION</th></tr>
        ${c.rows.map(r => `<tr class="${r.sunday && !r.wh ? 'sun' : ''}"><td>${r.d}</td>${tm(r.am)}${tm(r.pm)}<td>${r.wh != null ? fh(r.wh) : ''}</td><td class="bdv">${r.bd ? fh(r.bd) : ''}</td><td class="w" title="${esc(r.work || '')}">${esc(r.work || '')}</td></tr>`).join('')}</table></div>
      ${c.skipped ? `<p class="hint" style="margin:0">${T(`还有 ${c.skipped} 天未审核，没有算进来`, `${c.skipped} days not approved yet, not included`)}</p>` : ''}
      <div class="kv"><span>${T('供应商', 'Supplier')}</span><span>${esc(m.supplier || '—')}</span><span>LPO</span><span class="mono">${esc(m.lpo || '—')}</span><span>${T('结算', 'Settlement')}</span><span>${fh(c.tot)} h × ${rateH(m).toFixed(2)} = <b>${money(c.amount)} AED</b></span></div>
      <div class="acts"><button class="btn go" data-x="print1">${T('打印这一台', 'Print this one')}</button><button class="btn" data-x="xlsx1">${T('下载 Excel', 'Download Excel')}</button></div>`;
  }

  /* ---------- 打印 ---------- */
  function cardHTML(c) {
    const m = c.m, tm = x => x && x[0] ? `<td>${esc(x[0])}</td><td>${esc(x[1])}</td>` : '<td></td><td></td>';
    return `<section class="tc"><table class="tch"><colgroup><col style="width:10%"><col style="width:13%"><col style="width:12%"><col style="width:14%"><col style="width:11%"><col style="width:12%"><col style="width:10%"><col style="width:9%"><col style="width:9%"></colgroup><tr><td rowspan="3" class="logo">CSCEC</td><td class="c" colspan="6"><b>CHINA STATE CONSTRUCTION ENGRG.CORP. MIDDLE EAST L.L.C</b></td><td>Doc.#</td><td>CID-EP-F-03</td></tr>
      <tr><td class="c" colspan="6">CIVIL AND INFRASTRUCTURE DIVISION</td><td>Rev.</td><td>A</td></tr>
      <tr><td class="c" colspan="6"><b>TIME CARD (FOR RENTAL MACHINERY)</b></td><td>Date</td><td>Aug-22</td></tr>
      <tr><td><b>OPERATOR</b></td><td colspan="2">${esc(c.operator)}</td><td><b>Machinery</b></td><td colspan="2">${esc(m.type)} ${esc(m.capacity || '')}</td><td><b>Month</b></td><td colspan="2">${monthName(E.month)}</td></tr>
      <tr><td><b>PROJECT</b></td><td colspan="2">${esc(L.project)}</td><td><b>Machinery Reg.No</b></td><td colspan="2">${esc(m.reg)}</td><td><b>Supplier/vendor</b></td><td colspan="2">${esc(m.supplier || '')}</td></tr></table>
      <table class="tcb"><colgroup><col style="width:5%"><col style="width:5.6%"><col style="width:5.6%"><col style="width:5.6%"><col style="width:5.6%"><col style="width:5.6%"><col style="width:5.6%"><col style="width:6%"><col style="width:6%"><col style="width:11%"><col style="width:12%"><col></colgroup><thead><tr><th rowspan="2">DATE</th><th colspan="2">MORNING</th><th colspan="2">AFTERNOON</th><th colspan="2">NIGHT</th><th rowspan="2">WORK HOUR</th><th rowspan="2">B/D HOUR</th><th rowspan="2">SUPERVISOR SIGNATURE</th><th rowspan="2">NAME/ ID-NO</th><th rowspan="2">Work &amp; Location of machine used</th></tr>
      <tr><th>IN</th><th>OUT</th><th>IN</th><th>OUT</th><th>IN</th><th>OUT</th></tr></thead><tbody>
      ${c.rows.map(r => `<tr class="${r.sunday && !r.wh ? 'sun' : ''}"><td>${r.d}</td>${tm(r.am)}${tm(r.pm)}${tm(r.nt)}<td>${r.wh != null ? fh(r.wh) : ''}</td><td>${r.bd ? fh(r.bd) : ''}</td><td>${esc(r.sup || '')}</td><td>${esc(r.op || '')}</td><td class="w">${esc(r.work || '')}</td></tr>`).join('')}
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
    sum.columns = [{ header: 'Reg No.', width: 12 }, { header: 'Machinery', width: 26 }, { header: 'Supplier', width: 38 }, { header: 'LPO', width: 24 }, { header: 'Hire', width: 10 }, { header: 'Rent (AED)', width: 12 }, { header: 'Rate / h', width: 10 }, { header: 'Working days', width: 13 }, { header: 'Hours', width: 10 }, { header: 'B/D hours', width: 11 }, { header: 'Amount (AED)', width: 14 }];
    cards.forEach(c => sum.addRow([c.m.reg, `${c.m.type} ${c.m.capacity || ''}`.trim(), c.m.supplier || '', c.m.lpo || '', c.m.hire, +c.m.rate || 0, r2(rateH(c.m)), c.wd, c.tot, c.tbd, c.amount]));
    sum.getRow(1).font = { bold: true }; sum.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFC20E' } };
    sum.eachRow(r => r.eachCell(c => { c.border = B; }));
    sum.addRow([]); sum.addRow([`Month: ${monthName(E.month)}`, E.unapproved ? 'Includes unapproved timesheets' : 'Approved timesheets only']);
    for (const c of cards) {
      const ws = wb.addWorksheet(String(c.m.reg).replace(/[\\/?*[\]:]/g, '-').slice(0, 31), { pageSetup: { paperSize: 9, orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 1 } });
      ws.columns = [6, 7, 7, 7, 7, 7, 7, 8, 8, 16, 16, 40].map(w => ({ width: w }));
      const put = (r, c1, c2, v, o = {}) => { if (c2 > c1) ws.mergeCells(r, c1, r, c2); const cell = ws.getCell(r, c1); cell.value = v; cell.alignment = { vertical: 'middle', horizontal: o.left ? 'left' : 'center', wrapText: true }; if (o.bold) cell.font = { bold: true }; for (let i = c1; i <= c2; i++) ws.getCell(r, i).border = B; };
      put(1, 1, 2, 'CSCEC', { bold: true }); ws.mergeCells(1, 1, 3, 2);
      put(1, 3, 10, 'CHINA STATE CONSTRUCTION ENGRG.CORP. MIDDLE EAST L.L.C', { bold: true }); put(1, 11, 11, 'Doc.#'); put(1, 12, 12, 'CID-EP-F-03');
      put(2, 3, 10, 'CIVIL AND INFRASTRUCTURE DIVISION'); put(2, 11, 11, 'Rev.'); put(2, 12, 12, 'A');
      put(3, 3, 10, 'TIME CARD (FOR RENTAL MACHINERY)', { bold: true }); put(3, 11, 11, 'Date'); put(3, 12, 12, 'Aug-22');
      put(4, 1, 2, 'OPERATOR', { bold: true }); put(4, 3, 5, c.operator); put(4, 6, 7, 'Machinery', { bold: true }); put(4, 8, 10, `${c.m.type} ${c.m.capacity || ''}`.trim()); put(4, 11, 11, 'Month', { bold: true }); put(4, 12, 12, monthName(E.month));
      put(5, 1, 2, 'PROJECT', { bold: true }); put(5, 3, 5, L.project); put(5, 6, 7, 'Machinery Reg.No', { bold: true }); put(5, 8, 10, c.m.reg); put(5, 11, 11, 'Supplier/vendor', { bold: true }); put(5, 12, 12, c.m.supplier || '');
      put(6, 1, 1, 'DATE', { bold: true }); ws.mergeCells(6, 1, 7, 1);
      put(6, 2, 3, 'MORNING', { bold: true }); put(6, 4, 5, 'AFTERNOON', { bold: true }); put(6, 6, 7, 'NIGHT', { bold: true });
      ['WORK HOUR', 'B/D HOUR', 'SUPERVISOR SIGNATURE', 'NAME/ ID-NO', 'Work & Location of machine used'].forEach((v, i) => { put(6, 8 + i, 8 + i, v, { bold: true }); ws.mergeCells(6, 8 + i, 7, 8 + i); });
      ['IN', 'OUT', 'IN', 'OUT', 'IN', 'OUT'].forEach((v, i) => put(7, 2 + i, 2 + i, v, { bold: true }));
      c.rows.forEach((r, i) => {
        const row = 8 + i, v = [r.d, r.am?.[0], r.am?.[1], r.pm?.[0], r.pm?.[1], r.nt?.[0], r.nt?.[1], r.wh != null ? r.wh : '', r.bd || '', r.sup || '', r.op || '', r.work || ''];
        v.forEach((x, j) => { const cell = ws.getCell(row, j + 1); cell.value = x || (x === 0 ? 0 : ''); cell.border = B; cell.alignment = { vertical: 'middle', horizontal: j === 11 ? 'left' : 'center', wrapText: j === 11 }; if (r.sunday && !r.wh) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD9D9D9' } }; });
      });
      const f = 8 + c.rows.length;
      put(f, 1, 3, 'TOTAL WORKING DAYS', { bold: true }); put(f, 4, 4, c.wd); put(f, 5, 6, 'Total Hour', { bold: true }); put(f, 7, 8, c.tot); put(f, 9, 9, 'Total B/D', { bold: true }); put(f, 10, 10, c.tbd); put(f, 11, 11, "CORDINATOR'S SIGN", { bold: true }); put(f, 12, 12, '');
      put(f + 1, 1, 5, "ENGINEER'S SIGN", { bold: true }); put(f + 1, 6, 10, "CONSTRUCTION MANAGER SIGN", { bold: true }); put(f + 1, 11, 12, "DEPARTEMENT'S MANAGER SIGN", { bold: true });
      put(f + 2, 1, 5, ''); put(f + 2, 6, 10, ''); put(f + 2, 11, 12, ''); ws.getRow(f + 2).height = 48;
    }
    const buf = await wb.xlsx.writeBuffer();
    download(`Machinery-TimeCard-J2002-${E.month}${only ? '-' + only[0].reg : ''}.xlsx`, new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  }

  /* ---------- 分析数据：一行 = 一台机械一天一个工作面 ---------- */
  function analysisRows(S) {
    const pname = id => (S.people.find(p => p.id === id) || {}).name || '';
    const out = [];
    for (const ts of E.ts.filter(use).sort((a, b) => (a.date + a.machine_id).localeCompare(b.date + b.machine_id))) {
      const m = S.machines.find(x => x.id === ts.machine_id) || { reg: ts.machine_id };
      const g = gross(ts), bd = bdHours(E.bds, ts.machine_id, ts.date), n = Math.max(0, r2(g - bd));
      const segs = segsOf(ts, m), hrs = segCalc(ts, m.by_trip, E.bds.filter(b => b.machine_id === ts.machine_id && b.date === ts.date && b.status === 'confirmed'));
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
  async function data(S) {
    const rows = analysisRows(S);
    if (!rows.length) return toast(t('empty'));
    if (window.ExcelJS) {
      const wb = new ExcelJS.Workbook(), ws = wb.addWorksheet('Machinery ' + E.month);
      ws.addRow(HEAD); rows.forEach(r => ws.addRow(r));
      ws.getRow(1).font = { bold: true }; ws.views = [{ state: 'frozen', ySplit: 1 }];
      ws.columns.forEach((c, i) => { c.width = [11, 10, 18, 10, 30, 9, 22, 22, 7, 10, 16, 10, 9, 18, 12, 20, 16, 11, 13, 16, 7, 10, 10, 10, 10, 10, 14, 14, 16, 10][i] || 12; });
      const buf = await wb.xlsx.writeBuffer();
      return download(`Machinery-Data-J2002-${E.month}.xlsx`, new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
    }
    const csv = [HEAD, ...rows].map(r => r.map(v => { const s = String(v ?? ''); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(',')).join('\r\n');
    download(`Machinery-Data-J2002-${E.month}.csv`, new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' }));
  }

  /* ---------- 二维码 ---------- */
  function qr(S, only) {
    const base = location.origin + location.pathname;
    const box = document.getElementById('print');
    box.innerHTML = `<div class="qrs">${(only || S.machines.filter(m => m.active !== false)).map(m => `<div class="qr"><div class="qri" data-u="${esc(base + '?m=' + encodeURIComponent(m.reg))}"></div><b>${esc(m.reg)}</b><span>${esc(m.type)}</span><small>${U.T('扫码填写今日工时', "Scan for today's timesheet")}</small></div>`).join('')}</div>`;
    box.querySelectorAll('.qri').forEach(el => { if (window.QRCode) new QRCode(el, { text: el.dataset.u, width: 150, height: 150, correctLevel: QRCode.CorrectLevel.M }); else el.textContent = el.dataset.u; });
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
    if (k === 'ua') E.unapproved = v === '1';
    if (k === 'sel') { E.off.has(v) ? E.off.delete(v) : E.off.add(v); }
    if (k === 'focus') { E.focus = v; S.paneOpen = true; }
    if (k === 'print') return print(S);
    if (k === 'print1') return print(S, S.machines.filter(m => m.id === E.focus));
    if (k === 'xlsx') return xlsx(S);
    if (k === 'xlsx1') return xlsx(S, S.machines.filter(m => m.id === E.focus));
    if (k === 'data') return data(S);
    if (k === 'lock') { if (!confirm(T(`锁定 ${E.month}？锁定后操作手、工长和 SE 都不能再改这个月的记录。`, `Lock ${E.month}? Nobody but the admin can change it afterwards.`))) return; await setLock(true); }
    if (k === 'unlock') await setLock(false);
    window.RENDER && RENDER();
  });

  return { view, load, qr, _card: card, _rows: analysisRows, _E: E };
})();
