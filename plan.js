/* 月度资金计划导出：按公司《CIB-J2002 项目资金计划模版》（项目资金计划模版 工作表）生成，字体 Calibri。 */
{
const P = window.PAYDASH, $ = id => document.getElementById(id);
const esc = P.esc, fmt = P.fmt, dstr = P.dstr, r2 = P.r2;
const now = new Date(), today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
const ym = d => dstr(d).slice(0, 7);
const U = d => d ? new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())) : null; // Excel 日期按 UTC 写入，避免差一天
const addM = (m, k) => { const [y, mo] = m.split('-').map(Number); return ym(new Date(y, mo - 1 + k, 1)); };
const GROUPS = [
  {k: 'nsc', zh: '甲指专业分包', en: 'Nominated SC.', e: '甲指专业分包'},
  {k: 'ssc', zh: '非甲指专业分包（分包）', en: 'Specialty SC.', e: '非甲指专业分包'},
  {k: 'mat', zh: '直接材料', en: 'Material', e: '项目直接材料'},
  {k: 'mp', zh: '劳务分包', en: 'Manpower', e: '劳务分包'},
  {k: 'int', zh: '内部结算', en: 'Internal Settlement', e: '内部结算'},
  {k: 'odc', zh: '其他直接费用（除行政、分包类所有费用）', en: 'Other Direct Cost', e: '项目其他直接费用'},
  {k: 'idc', zh: '项目间接费用（行政类）', en: 'Other Indirect Cost', e: '项目间接费用'},
];
const DEF = {'材料': 'odc', '机械': 'odc', '行政': 'idc'};
const SEL = {'材料': 'pgm', '机械': 'pgj', '行政': 'pga'};
const LS = 'payDash.planGroups.v1';
let G = {...DEF}; try { Object.assign(G, JSON.parse(localStorage.getItem(LS) || '{}')); } catch (e) {}
for (const [c, id] of Object.entries(SEL)) { $(id).innerHTML = GROUPS.map(g => `<option value="${g.k}">${g.zh}</option>`).join(''); $(id).value = G[c]; }

const pcNo = v => { const m = String(v ?? '').match(/\d+/); return m ? +m[0] : 0; };
function rows() {
  const m = $('pm').value, prev = $('pprev').checked, nof = $('pnof').checked;
  if (!m) return [];
  return P.R.filter(r => r.unpaid && ($('pprep').checked || r.st !== 's-') && (r.fund === m || (prev && r.fund && r.fund < m) || (nof && !r.fund)));
}
// 同一合同的历史：截至上期已审批结算（不含本期）、截至上期已付（已出支票）
function hist(r) {
  const same = P.R.filter(x => x.lpo === r.lpo && x.name === r.name && x !== r);
  const before = same.filter(x => pcNo(x.ipc) < pcNo(r.ipc) || (pcNo(x.ipc) === pcNo(r.ipc) && x.i < r.i));
  return {
    I: r2(before.filter(x => x.jsdst === 'APPROVED').reduce((s, x) => s + x.jsd * 1.05, 0)),
    N: r2(same.filter(x => x.issued).reduce((s, x) => s + x.jfk, 0)),
  };
}
function draw() {
  const ms = new Set(P.R.map(r => r.fund).filter(Boolean)); const cm = ym(today); [cm, addM(cm, 1)].forEach(x => ms.add(x));
  const M = [...ms].sort(), cur = $('pm').value || addM(cm, 1);
  $('pm').innerHTML = M.map(x => `<option${x === cur ? ' selected' : ''}>${x}</option>`).join('');
  const A = rows(), by = {};
  for (const r of A) { const g = G[r.cat] || 'odc'; (by[g] ??= []).push(r); }
  const tot = A.reduce((s, r) => s + r.jfk, 0);
  $('plsum').innerHTML = `<span><b>${A.length}</b> 笔</span><span>结算净额合计 <b>${fmt(tot)}</b></span><span>涉及 <b>${new Set(A.map(r => r.lpo)).size}</b> 份合同、<b>${new Set(A.map(r => r.name)).size}</b> 家供应商</span><span class="${A.some(r => r.over) ? 'red' : ''}">其中逾期 <b>${fmt(A.filter(r => r.over).reduce((s, r) => s + r.jfk, 0))}</b></span>`;
  $('pltbl').innerHTML = `<thead><tr><th>分组</th><th>合同（LPO）</th><th>供应商</th><th>类别</th><th class="n">期数</th><th>计划月</th><th>需付款日</th><th class="n">本期结算（含税）</th><th class="n">结算净额</th></tr></thead><tbody>` +
    (GROUPS.filter(g => by[g.k]).map(g => by[g.k].map(r => `<tr><td>${esc(g.zh)}</td><td><a class="sp" data-lpo="${esc(r.lpo)}">${esc(r.lpo)}</a></td><td>${esc(r.name)}</td><td>${esc(r.cat)}</td><td class="n">${esc(r.ipc)}</td><td>${esc(r.fund || '未填')}${r.st === 's-' ? ' <span class="tag">准备中</span>' : ''}</td><td style="white-space:nowrap" class="${r.over ? 'red' : ''}">${dstr(r.due)}</td><td class="n">${fmt(r.jsd * 1.05)}</td><td class="n">${fmt(r.jfk)}</td></tr>`).join('') +
      `<tr class="subr"><td colspan="8"><b>小计 ${esc(g.zh)}</b></td><td class="n"><b>${fmt(by[g.k].reduce((s, r) => s + r.jfk, 0))}</b></td></tr>`).join('') || '<tr><td colspan="9" class="empty">这个月份没有未出支票的付款</td></tr>') + '</tbody>';
}

async function exportPlan() {
  const msg = $('plmsg');
  if (!window.ExcelJS) { msg.textContent = '表格样式库没有加载成功，请检查网络后刷新。'; return; }
  const m = $('pm').value, A = rows();
  const wb = new ExcelJS.Workbook(); wb.creator = 'J2002 付款看板';
  const ws = wb.addWorksheet('项目资金计划模版', {views: [{state: 'frozen', xSplit: 4, ySplit: 3, zoomScale: 80}], pageSetup: {orientation: 'landscape', paperSize: 8, fitToPage: true, fitToWidth: 1, fitToHeight: 0}});
  const W = [14, 34, 14, 40, 18, 9, 16, 14, 18, 18, 16, 16, 16, 18, 16, 16, 16, 16, 14, 14, 16, 9, 12, 12, 22, 13, 13, 12, 18, 22, 36];
  ws.columns = W.map(w => ({width: w}));
  const F = (o = {}) => ({name: 'Calibri', size: 11, ...o});
  const thin = {style: 'thin', color: {argb: 'FFBFBFBF'}}, B = {top: thin, left: thin, bottom: thin, right: thin};
  const fill = c => ({type: 'pattern', pattern: 'solid', fgColor: {argb: c}});
  const NUM = '#,##0.00;-#,##0.00;"-"';
  const H1 = {A: '合同编号\nContract No', B: '合同名称\nContract Name', C: '供应商编码\nSupplier Code', D: '供应商名称\nSupplier Name', E: '支出类型\nPayment Type', F: '合同币种\nCurrency', G: '合同金额(含税)\nContract Value (Incl. VAT)', H: '合同付款比例(%)\n（不含预付款抵扣）\nPayment Percentage', I: '预计结算金额 {(产值-其他扣款)×1.05}\nPayment Settlement Amount (Work Done - Other Deduction) × 1.05', L: '已收发票金额\nReceived Invoice Amount', M: '预计应付金额\nTotal Payable Amount', N: '累计已付\nCumulative Paid Amount', Q: '本期计划支付预付款金额\nPlanned Advance Payment for Current Month', R: '预计合同应付余额\nTotal Payable Balance', S: '预结算占合同额比例\n(不可超100%)\n% of Settlement Amount', T: '预支付占合同应付比例\n(不可超100%)\n% of Payable Amount', U: '当月付款计划 Monthly Payment Plan', AE: '备注\nRemark'};
  const H2 = {I: '截至上期累计-SAP结算已审批完成\nCumulative till Last Payment - approved in SAP', J: '当月预计(结算待批或结算在手)\nCurrent Month Settlement Pending Approval', K: '预计累计\nEstimated Cumulative Settlement', N: '截止上期累计已付金额(含预付款)\nCumulative Paid till Last Payment', O: '其中：截止上期预付款余额\nAdvance Payment Balance', P: '本次抵减预付款金额\nRecovered Advance Payment', U: '分供商结算净额\nNet Payable', V: '付款单期数\nPC No', W: '付款类型\nType of Work', X: '支付方式\nPayment Method', Y: '付款对应工作区间\nWork Period', Z: '合同约定付款到期日\nPayment Due Date', AA: '项目建议支票日期\nProposed Cheque Date', AB: '付款紧急程度\nPayment Priority', AC: '是否已提交合同约定保函\nGuarantee Submitted', AD: '是否涉及应付账款转让\nNotice of Assignment'};
  const H3 = {G: '1', H: '2', I: '3', J: '4', K: '5=3+4', L: '6', M: '7=5×2', N: '8', O: '9', P: '10', Q: '11', R: '12=7+9-8-10+11', S: '13=5/1', T: '14=15/12', U: '15', V: '16'};
  for (const [c, v] of Object.entries(H1)) ws.getCell(c + '1').value = v;
  for (const [c, v] of Object.entries(H2)) ws.getCell(c + '2').value = v;
  for (const [c, v] of Object.entries(H3)) ws.getCell(c + '3').value = v;
  for (const r of ['A1:A3', 'B1:B3', 'C1:C3', 'D1:D3', 'E1:E3', 'F1:F3', 'G1:G2', 'H1:H2', 'I1:K1', 'L1:L2', 'M1:M2', 'N1:P1', 'Q1:Q2', 'R1:R2', 'S1:S2', 'T1:T2', 'U1:AD1', 'W2:W3', 'X2:X3', 'Y2:Y3', 'Z2:Z3', 'AA2:AA3', 'AB2:AB3', 'AC2:AC3', 'AD2:AD3', 'AE1:AE3']) ws.mergeCells(r);
  ws.getRow(1).height = 48; ws.getRow(2).height = 96; ws.getRow(3).height = 22;
  for (let r = 1; r <= 3; r++) for (let c = 1; c <= 31; c++) { const x = ws.getCell(r, c); x.font = F({bold: true, size: r === 3 ? 9 : 10, color: {argb: 'FF262626'}}); x.alignment = {horizontal: 'center', vertical: 'middle', wrapText: true}; x.fill = fill(r === 3 ? 'FFF2F2F2' : 'FFDDEBF7'); x.border = B; }

  let row = 4; const subs = [];
  const by = {}; for (const r of A) (by[G[r.cat] || 'odc'] ??= []).push(r);
  for (const g of GROUPS) {
    const list = (by[g.k] || []).sort((a, b) => a.name.localeCompare(b.name) || a.lpo.localeCompare(b.lpo) || pcNo(a.ipc) - pcNo(b.ipc));
    const first = row;
    for (const r of list) {
      const h = hist(r), x = ws.getRow(row), due = r.due, mStart = new Date(+m.slice(0, 4), +m.slice(5, 7) - 1, 1);
      const prop = due && due >= mStart ? due : mStart;
      const v = {A: r.htd || '', B: r.lpo, C: '', D: r.name, E: g.e, F: 'AED', G: r.lpoamt ? r2(r.lpoamt * 1.05) : null, H: 1, I: h.I, J: r2(r.jsd * 1.05), L: null, N: h.N, O: 0, P: 0, Q: null, U: r2(r.jfk), V: r.ipc === '' ? '' : String(r.ipc).padStart(2, '0'), W: 'Supplier', X: r.tt || r.ptype === 'TT' ? 'TT' : 'Cheque', Y: r.period ? ym(r.period) : '', Z: U(due), AA: U(prop), AB: r.over ? 'Urgent 紧急' : 'Normal 正常', AC: 'N/A', AD: '否 No', AE: r.st === 's-' ? '结算准备中（线下审批签字中，JSD 未上传）' : ''};
      for (const [c, val] of Object.entries(v)) x.getCell(c).value = val;
      x.getCell('K').value = {formula: `I${row}+J${row}`}; x.getCell('L').value = {formula: `K${row}`}; x.getCell('M').value = {formula: `K${row}*H${row}`};
      x.getCell('R').value = {formula: `M${row}+O${row}-N${row}-P${row}+Q${row}`};
      x.getCell('S').value = {formula: `IFERROR(K${row}/G${row},"")`}; x.getCell('T').value = {formula: `IFERROR(U${row}/R${row},"")`};
      row++;
    }
    if (!list.length) row++; // 空分组保留一行
    const last = row - 1;
    const s = ws.getRow(row); s.getCell('A').value = '小计\nSub-Total'; s.getCell('B').value = `${g.zh}\n${g.en}`;
    for (const c of ['G', 'I', 'J', 'K', 'L', 'M', 'N', 'R', 'U']) s.getCell(c).value = {formula: `SUM(${c}${first}:${c}${last})`};
    subs.push(row); row++;
  }
  const t = ws.getRow(row); t.getCell('A').value = '合计\nTotal';
  for (const c of ['G', 'I', 'J', 'K', 'L', 'M', 'N', 'R', 'U']) t.getCell(c).value = {formula: subs.map(r => c + r).join('+')};
  const lastRow = row;
  for (let r = 4; r <= lastRow; r++) {
    const isSub = subs.includes(r), isTot = r === lastRow, x = ws.getRow(r);
    x.height = isSub || isTot ? 32 : 20;
    for (let c = 1; c <= 31; c++) {
      const cell = x.getCell(c); cell.border = B; cell.font = F({bold: isSub || isTot});
      cell.alignment = {vertical: 'middle', wrapText: c <= 5 || isSub || isTot, horizontal: c >= 7 && c <= 21 ? 'right' : (c === 1 || (c >= 22 && c <= 30) ? 'center' : 'left')};
      if (c >= 7 && c <= 21) cell.numFmt = (c === 8 || c === 19 || c === 20) ? '0.0%' : NUM;
      if (c === 26 || c === 27) cell.numFmt = 'yyyy-mm-dd';
      if (isSub) cell.fill = fill('FFFFF2CC'); if (isTot) cell.fill = fill('FFFCE4D6');
    }
    if (isSub) ws.mergeCells(`B${r}:F${r}`);
  }
  // 签字栏
  row = lastRow + 2;
  const sign = [['B', '项目商务/合约部：\nProject Commercial/Contract Dept.'], ['H', '项目第一责任人：\nProject Person In Charge'], ['M', '项目会计审批：\nProject Accountant'], ['S', '分支机构商务部审批：\nCommercial Dept. of CID'], ['Y', '财务部资金板块：\nFunds Person In Charge']];
  for (const [c, v] of sign) { const x = ws.getCell(c + row); x.value = v; x.font = F({bold: true}); x.alignment = {vertical: 'top', wrapText: true}; }
  ws.getRow(row).height = 60;
  row += 2;
  const notes = ['填报说明：',
    '1. 项目部会计于每月25日结账后提供项目净现金流数据，各分支机构项目部根据资金结余测算情况进行线上一体化系统资金计划编制，并于每月底前完成线下月度资金计划的纸质版提交，逾期未提交视为当月无付款计划。The accountant will provide the available funds after 25th of each month, and the payment plan needs to be submitted by the end of each month by Project. Failure to submit will be considered as no payment plan for the current month.',
    '2. 此前已上报当月预计回款的金额及月份，如未按计划收回，本月不可重复上报，资金额度已批复并占用。The funds receivable of current month exclude previously reported funds to be received.',
    '3. 一体化系统月度财务计划编制过程中，当月预计结算金额及本次抵减预付款金额为必填项；当月分供商预计结算额为结算成本(产值-其他扣款)+税金，非结算净额。The current month settlement amount (work done - other deduction + tax) and recovered advance payment amount for current month are required fields in SAP.',
    '4. 项目月度资金使用计划中当月付款计划填报数据为结算净额，项目部须确保当月付款信息填报的准确性。The Monthly Payment Plan is Net Payment; the Project shall ensure the accuracy of the payment information.',
    '5. 分供商预付款、分包第一笔进度款(如涉及)均须在合同约定保函提交后再申请付款；项目建议支票日期不可早于合同约定付款到期日。Payment can only be applied after submission of the guarantees agreed in the contract; the proposed cheque date shall not be earlier than the contractual due date.',
    '6. 当月上报付款计划范围不含已开支票付款，以及已通过 SCF、LC 支付的分供商付款。Issued cheques and payments made through SCF/LC are not included in the Payment Plan.',
    `本表由付款看板按付款台账生成：计划月份 ${m}${$('pprev').checked ? '（含此前月份仍未付）' : ''}${$('pnof').checked ? '（含未填计划月份）' : ''}；生成日期 ${dstr(today)}。`];
  for (const n of notes) { ws.mergeCells(`A${row}:AD${row}`); const x = ws.getCell('A' + row); x.value = n; x.font = F({bold: n === notes[0], size: 10, color: {argb: n === notes[notes.length - 1] ? 'FF7F7F7F' : 'FF262626'}}); x.alignment = {wrapText: true, vertical: 'top'}; ws.getRow(row).height = n.length > 120 ? 32 : 18; row++; }
  const buf = await wb.xlsx.writeBuffer();
  const url = URL.createObjectURL(new Blob([buf], {type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
  const a = document.createElement('a'); a.href = url; a.download = `CIB-J2002项目资金计划-${m}.xlsx`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
  msg.textContent = `已导出 ${A.length} 笔。`;
  return wb;
}
window.PLAN = {exportPlan, rows};
for (const [c, id] of Object.entries(SEL)) $(id).addEventListener('input', () => { G[c] = $(id).value; try { localStorage.setItem(LS, JSON.stringify(G)); } catch (e) {} draw(); });
['pm', 'pprev', 'pnof', 'pprep'].forEach(id => $(id).addEventListener('input', draw));
$('pexp').addEventListener('click', () => exportPlan().catch(e => { $('plmsg').textContent = '导出失败：' + e.message; }));
window.addEventListener('ledger', draw);
if (P.R.length) draw();
}
