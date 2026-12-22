/* 月度导出：CID-EP-F-03 月度工时卡（加 B/D 栏）、结算汇总、分析数据、二维码 */
window.EXPORT = (() => {
  const { t, esc, pad, r2, fh, gross, bdHours, segLabel, segCalc, zoneName, toast, download } = U;
  const L = LISTS;
  const E = { month: '', ts: [], bds: [], sel: null, unapproved: false, loaded: '' };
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
    window.APP && document.querySelector('#app') && APP.tab === 'export' && (document.querySelector('#app').innerHTML = view(APP));
  }
  const use = ts => ts && (ts.status === 'approved' || (E.unapproved && ts.status !== 'none'));

  /* 每台机械一个月的数据 */
  function card(S, m) {
    const pname = id => (S.people.find(p => p.id === id) || {}).name || '';
    const rows = [];
    let wd = 0, tot = 0, tbd = 0, skipped = 0;
    for (let d = 1; d <= days(E.month); d++) {
      const date = E.month + '-' + pad(d), ts = E.ts.find(x => x.machine_id === m.id && x.date === date);
      const sunday = new Date(+E.month.slice(0, 4), +E.month.slice(5) - 1, d).getDay() === 0;
      if (ts && !use(ts)) skipped++;
      if (!use(ts)) { rows.push({ d, sunday }); continue; }
      const g = gross(ts), bd = bdHours(E.bds, m.id, date), wh = Math.max(0, r2(g - bd));
      if (wh > 0) wd++; tot += wh; tbd += bd;
      const segs = segsOf(ts, m), hrs = segCalc(ts, m.by_trip, E.bds.filter(b => b.machine_id === m.id && b.date === date && b.status === 'confirmed'));
      const lines = segs.map(({ sg, i }) => segLabel(sg, true) + (m.by_trip ? ` (${sg.n} trip)` : (segs.length > 1 ? ` (${fh(hrs[i].h)}h)` : ''))).join('; ');
      const sups = [...new Set(segs.map(({ sg }) => pname(sg.foreman || m.foreman)).filter(Boolean))].join(', ');
      rows.push({ d, sunday, am: ts.am, pm: ts.pm, nt: ts.nt, wh, bd, sup: sups, op: pname(ts.operator_id || m.operator), work: lines + (ts.ot ? ` [OT: ${t2en(ts.ot)}]` : ''), status: ts.status });
    }
    return { m, rows, wd, tot: r2(tot), tbd: r2(tbd), skipped, amount: r2(tot * rateH(m)), operator: pname(m.operator) };
  }
  /* 有效的段：普通机械按开始时间排序；水车只取趟数 > 0 的 */
  const segsOf = (ts, m) => { const a = (ts.segs || []).map((sg, i) => ({ sg, i })); return m.by_trip ? a.filter(x => x.sg.n > 0) : a.sort((x, y) => U.mins(x.sg.from || '00:00') - U.mins(y.sg.from || '00:00')); };
  const t2en = k => ({ ot1: 'No lunch break', ot2: 'Urgent work', ot3: 'Night work', ot4: 'Other' }[k] || k);

  function view(S) {
    if (!E.month) { E.month = curMonth(); load(S); }
    const ms = S.machines.filter(m => m.active !== false);
    if (!E.sel) E.sel = new Set(ms.map(m => m.id));
    const cards = ms.filter(m => E.sel.has(m.id)).map(m => card(S, m));
    const pending = E.ts.filter(x => x.status !== 'approved').length;
    let h = `<div class="dnav"><button data-x="mon" data-v="-1">‹</button><span class="d">${esc(E.month)}</span><button data-x="mon" data-v="1">›</button></div>
      <div class="seg"><button data-x="ua" data-v="0" class="${!E.unapproved ? 'on' : ''}">${zh() ? '只含已审核' : 'Approved only'}</button><button data-x="ua" data-v="1" class="${E.unapproved ? 'on' : ''}">${zh() ? '含未审核' : 'Include unapproved'}</button></div>
      ${pending && !E.unapproved ? `<p class="hint">${zh() ? `本月还有 ${pending} 张工时单未审核，未计入。` : `${pending} timesheets this month are not approved yet and are left out.`}</p>` : ''}
      <div class="brow"><button class="btn go" data-x="print">${zh() ? '打印月度表' : 'Print time cards'}</button><button class="btn" data-x="xlsx">${zh() ? '月度表 Excel' : 'Time cards Excel'}</button></div>
      <button class="add" data-x="data">${zh() ? '导出分析数据（给后端判成本代码）' : 'Export analysis data (for cost-code back end)'}</button>
      <div class="scroll"><table class="sum"><thead><tr><th></th><th>${t('machine')}</th><th class="sup">Supplier</th><th class="n">${zh() ? '天数' : 'Days'}</th><th class="n">${zh() ? '工时' : 'Hours'}</th><th class="n">B/D</th><th class="n">AED/h</th><th class="n">${zh() ? '金额' : 'Amount'}</th></tr></thead><tbody>
      ${ms.map(m => { const c = card(S, m); return `<tr class="${E.sel.has(m.id) ? '' : 'dim'}"><td><button class="ck ${E.sel.has(m.id) ? 'on' : ''}" data-x="sel" data-v="${esc(m.id)}" aria-label="select">✓</button></td><td><b>${esc(m.reg)}</b><br><small>${esc(m.type)}</small></td><td class="sup"><small>${esc(m.supplier || '')}</small></td><td class="n">${c.wd}</td><td class="n">${fh(c.tot)}</td><td class="n">${fh(c.tbd)}</td><td class="n">${rateH(m).toFixed(2)}</td><td class="n">${c.amount.toLocaleString('en', { maximumFractionDigits: 2 })}</td></tr>`; }).join('')}
      </tbody><tfoot><tr><td></td><td colspan="2">${zh() ? '合计（已选）' : 'Total (selected)'}</td><td class="sup"></td><td class="n">${fh(cards.reduce((s, c) => s + c.tot, 0))}</td><td class="n">${fh(cards.reduce((s, c) => s + c.tbd, 0))}</td><td></td><td class="n">${r2(cards.reduce((s, c) => s + c.amount, 0)).toLocaleString('en')}</td></tr></tfoot></table></div>
      <p class="hint">${zh() ? '小时单价 = 租金 ÷ 折算小时（月租 260、周租 60、日租 10）。金额 = 计费工时 × 小时单价，B/D 已扣除。' : 'Hourly rate = rent ÷ hours (monthly 260, weekly 60, daily 10). Amount = billable hours × rate; B/D already deducted.'}</p>`;
    return h;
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
      <tr class="sgr"><td colspan="3"></td><td colspan="3"></td><td colspan="2"></td></tr></table></section>`;
  }
  function print(S) {
    const cards = S.machines.filter(m => m.active !== false && E.sel.has(m.id)).map(m => card(S, m));
    const box = document.getElementById('print');
    box.innerHTML = cards.map(cardHTML).join('');
    document.body.classList.add('printing');
    setTimeout(() => { window.print(); }, 50);
  }
  window.addEventListener('afterprint', () => { document.body.classList.remove('printing'); const b = document.getElementById('print'); if (b) b.innerHTML = ''; });

  /* ---------- Excel：月度表 ---------- */
  async function xlsx(S) {
    if (!window.ExcelJS) return toast(zh() ? '表格库没有加载成功，请检查网络后刷新' : 'Excel library not loaded. Check the network and reload.', true);
    const cards = S.machines.filter(m => m.active !== false && E.sel.has(m.id)).map(m => card(S, m));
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
    download(`Machinery-TimeCard-J2002-${E.month}.xlsx`, new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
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
        const c = L.cats.find(x => x.id === sg.cat) || {};
        out.push([ts.date, m.reg, m.type, m.capacity || '', m.supplier || '', m.hire || '', m.lpo || '', pname(ts.operator_id || m.operator),
          m.by_trip ? '' : sg.from || '', zoneName(sg.zone), pname(sg.foreman || m.foreman), sg.road || '', sg.part || '', c.en || sg.cat || '', c.zh || '', sg.detail || '',
          m.by_trip ? (+sg.n || 0) : '', hrs[i].h, r2(hrs[i].bd), r2(g), r2(bd), r2(n), pname(sg.ok_by), pname(ts.se_id), ts.ot ? t2en(ts.ot) : '', ts.status]);
      }
    }
    return out;
  }
  const HEAD = ['Date', 'Reg No.', 'Machine', 'Capacity', 'Supplier', 'Hire', 'LPO', 'Operator', 'From', 'Zone', 'Called by (foreman)', 'Road', 'Part', 'Work type', '工作类别', 'Detail', 'Trips', 'Segment hours', 'Segment B/D', 'Day gross hours', 'Day B/D hours', 'Day billable hours', 'Checked by', 'Approved by (SE)', 'Overtime reason', 'Status'];
  async function data(S) {
    const rows = analysisRows(S);
    if (!rows.length) return toast(t('empty'));
    if (window.ExcelJS) {
      const wb = new ExcelJS.Workbook(), ws = wb.addWorksheet('Machinery ' + E.month);
      ws.addRow(HEAD); rows.forEach(r => ws.addRow(r));
      ws.getRow(1).font = { bold: true }; ws.views = [{ state: 'frozen', ySplit: 1 }];
      ws.columns.forEach((c, i) => { c.width = [11, 10, 18, 10, 30, 9, 22, 22, 7, 10, 16, 10, 9, 24, 12, 16, 7, 10, 10, 10, 10, 10, 14, 14, 16, 10][i] || 12; });
      const buf = await wb.xlsx.writeBuffer();
      return download(`Machinery-Data-J2002-${E.month}.xlsx`, new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
    }
    const csv = [HEAD, ...rows].map(r => r.map(v => { const s = String(v ?? ''); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(',')).join('\r\n');
    download(`Machinery-Data-J2002-${E.month}.csv`, new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' }));
  }

  /* ---------- 二维码 ---------- */
  function qr(S) {
    const base = location.origin + location.pathname;
    const box = document.getElementById('print');
    box.innerHTML = `<div class="qrs">${S.machines.filter(m => m.active !== false).map(m => `<div class="qr"><div class="qri" data-u="${esc(base + '?m=' + encodeURIComponent(m.reg))}"></div><b>${esc(m.reg)}</b><span>${esc(m.type)}</span><small>Scan → Timesheet</small></div>`).join('')}</div>`;
    box.querySelectorAll('.qri').forEach(el => { if (window.QRCode) new QRCode(el, { text: el.dataset.u, width: 150, height: 150, correctLevel: QRCode.CorrectLevel.M }); else el.textContent = el.dataset.u; });
    document.body.classList.add('printing');
    setTimeout(() => window.print(), 200);
  }

  document.addEventListener('click', async e => {
    const b = e.target.closest('[data-x]'); if (!b || !window.APP) return;
    const S = APP, k = b.dataset.x, v = b.dataset.v;
    if (k === 'mon') { const [y, m] = E.month.split('-').map(Number); const d = new Date(y, m - 1 + +v, 1); E.month = d.getFullYear() + '-' + pad(d.getMonth() + 1); E.loaded = ''; await load(S); }
    if (k === 'ua') E.unapproved = v === '1';
    if (k === 'sel') { E.sel.has(v) ? E.sel.delete(v) : E.sel.add(v); }
    if (k === 'print') return print(S);
    if (k === 'xlsx') return xlsx(S);
    if (k === 'data') return data(S);
    document.querySelector('#app').innerHTML = view(S);
  });

  return { view, load, qr, _card: card, _rows: analysisRows, _E: E };
})();
