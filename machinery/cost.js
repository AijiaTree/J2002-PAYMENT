/* 成本分析：工长工效、机械闲置、成本代码报告（只给管理员） */
window.COST = (() => {
  const { esc, pad, r2, fh, gross, bdHours, mins, T, toast } = U;
  const L = LISTS, X = EXPORT;
  const DAY_H = 10;   /* 标准一天 10 小时（06:30–11:30、13:00–18:00） */
  const curMonth = () => { const d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1); };
  const C = { mode: 'month', month: '', from: '', to: '', ts: [], bds: [], unapproved: false, loaded: '', view: 'code', fmSel: '', mSel: '', kD: 20 };
  const money = n => Math.round(n).toLocaleString('en'), f1 = n => (Math.round(n * 10) / 10).toLocaleString('en');
  const pct = (a, b) => b ? Math.round(a / b * 1000) / 10 + '%' : '—';
  const bar = (v, max, cls = '') => `<span class="cbar ${cls}"><i style="width:${max ? Math.max(2, Math.min(100, v / max * 100)) : 0}%"></i></span>`;
  const isRange = () => C.mode === 'range' && C.from && C.to;

  async function load(S) {
    C.month = C.month || curMonth();
    const key = X.periodKey(C);
    if (C.loaded === key) return;
    C.loaded = key;
    try { await X.loadX(C); } catch (e) { console.error(e); toast(U.t('failed'), true); }
    if (window.APP && APP.tab === 'cost' && window.RENDER) RENDER();
  }

  /* ---------- 一、工长用机统计（费用分摊，不是效率排名）：每个工长这段时间叫了哪些机械、干了哪些活、多长时间、多少钱 ---------- */
  function foremen(S) {
    const A = X.analyse(S, X.machinesOf(S, C), C), lines = A.flatMap(a => a.lines).filter(l => !l.fee && l.h > 0);
    const by = {};
    for (const l of lines) {
      const k = l.fid || '?', o = by[k] = by[k] || { id: k, name: l.fm || T('未写工长', 'No foreman'), h: 0, cost: 0, days: new Set(), md: new Set(), ms: new Set(), tbd: 0, lines: [] };
      o.h += l.h; o.cost += l.cost; o.days.add(l.date); o.md.add(l.date + l.mid); o.ms.add(l.mid); if (l.code === 'TBD') o.tbd += l.h; o.lines.push(l);
    }
    return { list: Object.values(by).sort((a, b) => b.cost - a.cost), lines, A };
  }
  function vForemen(S) {
    const { list, lines } = foremen(S);
    const totH = lines.reduce((s, l) => s + l.h, 0), totC = lines.reduce((s, l) => s + l.cost, 0), tbd = lines.filter(l => l.code === 'TBD').reduce((s, l) => s + l.h, 0);
    if (!list.find(f => f.id === C.fmSel)) C.fmSel = list[0] ? list[0].id : '';
    const max = Math.max(0, ...list.map(f => f.cost));
    let h = `<div class="kpis"><div><b>${list.length}</b>${T('位工长叫过机械', 'foremen used machines')}</div><div><b>${f1(totH)}</b>${T('机械小时', 'machine hours')}</div><div><b>${money(totC)}</b>${T('金额 AED', 'cost AED')}</div><div class="${tbd ? 'kc-amb' : ''}"><b>${pct(tbd, totH)}</b>${T('待定代码的小时', 'hours with code TBD')}</div></div>`;
    h += `<div class="tblw"><table class="tbl"><thead><tr><th>${T('工长', 'Foreman')}</th><th class="n">${T('天数', 'Days')}</th><th class="n">${T('机械台次', 'Machine-days')}</th><th class="n">${T('小时', 'Hours')}</th><th class="n">${T('金额 AED', 'Cost AED')}</th><th class="n">${T('占比', 'Share')}</th><th style="width:22%"></th><th>${T('花得最多的活', 'Top work')}</th></tr></thead><tbody>
      ${list.length ? list.map(f => { const top = X.groupBy(f.lines, l => l.work)[0];
        return `<tr class="rowb ${C.fmSel === f.id ? 'sel' : ''}" data-c="fm" data-v="${esc(f.id)}"><td><b>${esc(f.name)}</b>${f.tbd ? `<small class="ambc">${T(`${f1(f.tbd)} h 待定代码`, `${f1(f.tbd)} h code TBD`)}</small>` : ''}</td><td class="n">${f.days.size}</td><td class="n">${f.md.size}</td><td class="n">${f1(f.h)}</td><td class="n"><b>${money(f.cost)}</b></td><td class="n">${pct(f.cost, totC)}</td><td>${bar(f.cost, max)}</td><td class="sm">${top ? esc(top.k) : ''}</td></tr>`; }).join('')
        : `<tr><td colspan="8" class="empty">${T('这段时间没有记录', 'No records in this period')}</td></tr>`}</tbody>
      ${list.length ? `<tfoot><tr><td>${T('合计', 'Total')}</td><td></td><td class="n">${list.reduce((s, f) => s + f.md.size, 0)}</td><td class="n">${f1(totH)}</td><td class="n">${money(totC)}</td><td class="n">100%</td><td></td><td></td></tr></tfoot>` : ''}</table></div>
      <p class="hint">${T('这是费用分摊，不代表效率高低：活多的工长自然用得多。按工长扫码时选的工作内容算：一天分几段的，每段的小时和金额算给叫这一段的工长；金额 = 小时 × 当天 LPO 的小时单价，故障已扣。进出场费不算给工长。', 'Each segment goes to the foreman who called it; cost = hours × that day\'s LPO rate, breakdowns deducted. Mob/demob fees are not assigned to foremen.')}</p>`;
    const f = list.find(x => x.id === C.fmSel);
    return [h, f ? fmPane(S, f, totC) : ''];
  }
  function fmPane(S, f, totC) {
    const work = X.groupBy(f.lines, l => l.work + '|' + l.code), ms = X.groupBy(f.lines, l => l.mid);
    const wmax = Math.max(0, ...work.map(w => w.cost));
    return `<div class="pane-h"><span>${T('工长用机统计', 'Use by foreman')}</span><span>${esc(X.periodZh(C))}</span></div>
      <div class="dtop"><div><div class="big" style="font-family:inherit">${esc(f.name)}</div><div class="sub">${f.days.size} ${T('天', 'days')} · ${f.ms.size} ${T('台机械', 'machines')} · ${f.md.size} ${T('台次', 'machine-days')}</div></div></div>
      <div class="kpis" style="grid-template-columns:repeat(3,1fr)"><div><b>${f1(f.h)}</b>${T('小时', 'hours')}</div><div><b>${money(f.cost)}</b>AED</div><div><b>${pct(f.cost, totC)}</b>${T('占全部', 'of total')}</div></div>
      <div class="lbl">${T('干了哪些活', 'Work done')}</div>
      <table class="ctbl"><thead><tr><th>${T('工作内容', 'Work')}</th><th class="n">${T('小时', 'Hours')}</th><th class="n">AED</th></tr></thead><tbody>
        ${work.map(w => { const [wk, code] = w.k.split('|'); const regs = [...new Set(f.lines.filter(l => l.work + '|' + l.code === w.k).map(l => l.reg))];
          return `<tr class="${code === 'TBD' ? 'tbd' : ''}"><td>${esc(wk)}<small><span class="mono">${esc(code)}</span> · ${regs.map(esc).join('、')}</small>${bar(w.cost, wmax)}</td><td class="n">${f1(w.h)}</td><td class="n">${money(w.cost)}</td></tr>`; }).join('')}</tbody></table>
      <div class="lbl">${T('用了哪些机械', 'Machines used')}</div>
      <table class="ctbl"><thead><tr><th>${T('机械', 'Machine')}</th><th class="n">${T('天', 'Days')}</th><th class="n">${T('小时', 'Hours')}</th><th class="n">AED</th></tr></thead><tbody>
        ${ms.map(x => { const m = S.machines.find(y => y.id === x.k) || { reg: x.k, type: '' }; return `<tr><td><b class="mono">${esc(m.reg)}</b> <span class="mut">${esc(m.type)}</span></td><td class="n">${x.days.size}</td><td class="n">${f1(x.h)}</td><td class="n">${money(x.cost)}</td></tr>`; }).join('')}</tbody></table>
      <details class="cdet"><summary>${T('每日明细', 'Daily detail')} (${f.lines.length})</summary><table class="ctbl"><tbody>
        ${f.lines.slice().sort((a, b) => a.date.localeCompare(b.date)).map(l => `<tr class="${l.code === 'TBD' ? 'tbd' : ''}"><td class="mono nw">${esc(l.date.slice(5))}</td><td><b class="mono">${esc(l.reg)}</b> ${esc(l.zone)}<small>${esc(l.work)} · <span class="mono">${esc(l.code)}</span></small></td><td class="n">${f1(l.h)}</td><td class="n">${money(l.cost)}</td></tr>`).join('')}</tbody></table></details>`;
  }

  /* ---------- 二、机械闲置：在场但没用上的时间 ---------- */
  function blocks(ts) { return ['am', 'pm', 'nt'].map(k => ts && ts[k]).filter(x => x && x[0] && x[1]).map(([s, e]) => { const a = mins(s); let b = mins(e); if (b < a) b += 1440; return [a, b]; }); }
  /* 实际在用的小时：每一段从开始到结束（没写结束就到下一段开始或下班），落在上班时间里的部分 */
  function usedHours(ts, m) {
    const B = blocks(ts), segs = (ts.segs || []).slice().sort((a, b) => (mins(a.from) ?? 0) - (mins(b.from) ?? 0));
    let u = 0;
    segs.forEach((sg, k) => { const a = mins(sg.from) ?? (B[0] ? B[0][0] : 0), nx = segs[k + 1], b = sg.to ? mins(sg.to) : nx && nx.from ? mins(nx.from) : 2880;
      for (const [p, q] of B) u += Math.max(0, Math.min(b, q) - Math.max(a, p)); });
    return u / 60;
  }
  /* 计费规则：操作手到场就计费，待命也算钱；只有确认是供应商的操作手没来（缺报里点「操作手没来」）才不计费。
     所以工作日分四种：有活 / 整天待命（计费）/ 操作手没来（不计费）/ 还没补报（按规则大概率要计费） */
  function idle(S) {
    const dates = X.datesOf(C), td = U.today();
    return X.machinesOf(S, C).map(m => {
      const days = [];
      let wd = 0, started = 0, sbDays = 0, noOp = 0, pend = 0, pendCost = 0, bill = 0, used = 0, bdh = 0, idleCost = 0, cap = 0, amt = 0, onDays = 0;
      for (const d of dates) {
        const on = !(m.on_date && d < m.on_date) && !(m.off_date && d > m.off_date);
        if (!on) { days.push({ d, k: 'off' }); continue; }
        const ts = C.ts.find(x => x.machine_id === m.id && x.date === d), rest = U.isRest(d), rh = X.rateH(U.lpoOn(m, d));
        const has = ts && !['none', 'idle'].includes(ts.status || 'none') && gross(ts) > 0;
        if (d >= td && !has) { days.push({ d, k: 'future' }); continue; }
        onDays++;
        if (!rest) wd++;
        if (!has) {
          if (rest) { days.push({ d, k: 'rest' }); continue; }
          if (ts && ts.status === 'idle') { noOp++; days.push({ d, k: 'noop' }); continue; }
          pend++; pendCost += DAY_H * rh; cap += DAY_H; days.push({ d, k: 'pend' }); continue;
        }
        started++;
        const bd = bdHours(C.bds, m.id, d), b = Math.max(0, gross(ts) - bd), u = m.by_trip ? b : Math.min(b, Math.max(0, usedHours(ts, m) - bd)), sb = Math.max(0, b - u);
        const whole = !m.by_trip && !(ts.segs || []).length;
        if (whole) sbDays++;
        bill += b; used += u; bdh += bd; idleCost += sb * rh; cap += Math.max(DAY_H, b); amt += b * rh;
        days.push({ d, k: whole ? 'sbday' : bd > 0 ? 'bd' : sb >= 1 ? 'sb' : 'work', b, u, sb, bd });
      }
      const sb = Math.max(0, bill - used);
      const bdN = C.bds.filter(b => b.machine_id === m.id && b.status !== 'rejected').length;
      return { m, days, cap, wd, onDays, amt: r2(amt), bdN, started, sbDays, noOp, pend, pendCost: r2(pendCost), bill: r2(bill), used: r2(used), sb: r2(sb), bdh: r2(bdh), util: cap ? used / cap : 0, idleCost: r2(idleCost) };
    }).filter(x => x.wd || x.started);
  }
  /* 合同按实际小时结算：操作手到场就计费，待命也算钱 → 待命才是「付了钱没在干」；没开工的日子不计费 */
  const HIRE = { Monthly: T('月租', 'Monthly'), Weekly: T('周租', 'Weekly'), Daily: T('日租', 'Daily') };
  function advice(x) {
    const m = x.m, r = +m.rate || 0;
    if (x.wd && x.sbDays / x.wd >= 0.2) return { k: 'red', t: T(`${x.sbDays} 天整天待命也在计费，可考虑退场或按需叫`, `${x.sbDays} full standby days billed: off-hire?`) };
    if (x.bill && x.sb / x.bill >= 0.25) return { k: 'red', t: T('待命多：问工长是不是叫早了、能否和别人共用', 'Lots of standby: called too early or could be shared?') };
    if (m.hire !== 'Monthly' && x.bill > 0 && r) {   /* 日租 / 周租天天在用：改月租的小时单价更低 */
      const M = m.hire === 'Daily' ? r * (+C.kD || 20) : r * 3.5, cur = x.bill * r / (L.hoursPer[m.hire] || 10), alt = x.bill * M / 260;
      if (x.wd && x.started / x.wd >= 0.8 && cur - alt > 200) return { k: 'ok', t: T(`天天在用，改月租约省 ${money(cur - alt)}`, `Used daily: monthly saves ~${money(cur - alt)}`) };
    }
    if (x.pend) return { k: 'amb', t: T(`${x.pend} 天还没补报，先去「缺报」处理`, `${x.pend} days not reported: check Missing`) };
    if (x.wd && x.noOp / x.wd >= 0.2) return { k: 'amb', t: T(`操作手 ${x.noOp} 天没来，找供应商`, `Operator absent ${x.noOp} days: raise with supplier`) };
    return null;
  }
  function vIdle(S) {
    const list = idle(S).sort((a, b) => b.idleCost - a.idleCost || b.pend - a.pend);
    if (!list.find(x => x.m.id === C.mSel)) C.mSel = list[0] ? list[0].m.id : '';
    const bill = list.reduce((s, x) => s + x.bill, 0), sb = list.reduce((s, x) => s + x.sb, 0), cost = list.reduce((s, x) => s + x.idleCost, 0), sd = list.reduce((s, x) => s + x.sbDays, 0), pd = list.reduce((s, x) => s + x.pend, 0), pc = list.reduce((s, x) => s + x.pendCost, 0), no = list.reduce((s, x) => s + x.noOp, 0);
    const max = Math.max(0, ...list.map(x => x.bill ? x.sb / x.bill : 0));
    const sc = r => r >= 0.25 ? 'red' : r >= 0.12 ? 'amb' : 'ok';
    let h = `<div class="kpis"><div class="kc-red"><b class="red">${money(cost)}</b>${T('待命费用 AED（付了钱没在干）', 'standby cost AED (paid, not working)')}</div><div><b>${f1(sb)}</b>${T(`待命小时 · 占计费 ${pct(sb, bill)} · 其中整天待命 ${sd} 台天`, `standby h · ${pct(sb, bill)} of billed · ${sd} full days`)}</div><div class="${pd ? 'kc-amb' : ''}"><b class="${pd ? 'ambc' : ''}">${pd}</b>${T(`台天还没补报（如计费约 ${money(pc)} AED）`, `machine-days not reported (~${money(pc)} AED if billed)`)}</div><div><b>${no}</b>${T('台天操作手没来（不计费）', 'machine-days operator absent (not billed)')}</div></div>`;
    h += `<div class="tblw"><table class="tbl"><thead><tr><th>${T('机械', 'Machine')}</th><th class="n">${T('计费 h', 'Billed h')}</th><th class="n">${T('在干 h', 'Working h')}</th><th class="n">${T('待命 h', 'Standby h')}</th><th>${T('待命占比', 'Standby share')}</th><th class="n">${T('待命费用', 'Standby AED')}</th><th class="n">${T('整天待命', 'Full standby')}</th><th class="n">${T('待补报', 'Not reported')}</th><th class="n">${T('操作手没来', 'Op. absent')}</th><th>${T('建议', 'Suggestion')}</th></tr></thead><tbody>
      ${list.length ? list.map(x => { const r = x.bill ? x.sb / x.bill : 0, a = advice(x);
        return `<tr class="rowb ${C.mSel === x.m.id ? 'sel' : ''}" data-c="mi" data-v="${esc(x.m.id)}"><td><b class="r">${esc(x.m.reg)}</b><small>${esc(x.m.type)} · ${HIRE[x.m.hire] || ''}</small></td><td class="n">${f1(x.bill)}</td><td class="n">${f1(x.used)}</td><td class="n">${x.sb ? f1(x.sb) : ''}</td>
        <td class="nw"><span class="util ${sc(r)}">${Math.round(r * 100)}%</span>${bar(r, Math.max(max, 0.3), sc(r))}</td><td class="n"><b>${x.idleCost ? money(x.idleCost) : ''}</b></td><td class="n">${x.sbDays || ''}</td><td class="n ambc">${x.pend || ''}</td><td class="n">${x.noOp || ''}</td><td>${a ? `<span class="vd ${a.k}">${esc(a.t)}</span>` : ''}</td></tr>`; }).join('')
        : `<tr><td colspan="10" class="empty">${T('这段时间没有在场的机械', 'No machines on site in this period')}</td></tr>`}</tbody></table></div>
      <p class="hint">${T('操作手到场就开始计费，在现场待命也要付钱；只有确认是供应商的操作手没来才不计费。待命 = 到场后第一段活开始前、一段活干完到下一段开始或下班之间、以及整天没人用的时间；待命费用 = 待命小时 × 小时单价，是付了钱但机械没在干的部分。「待补报」是整天没人扫码、调度员也还没处理的日子，按规则大概率要计费，处理后才算得准。工长干完活忘了点「结束」会让待命算少，扫码不及时会让待命算多。', 'Billed from operator arrival, standby included; only an absent operator (supplier side) is not billed. Not reported days are likely billable once processed in Missing.')}</p>`;
    const x = list.find(y => y.m.id === C.mSel);
    return [h, x ? idlePane(x, sc, advice(x)) : ''];
  }
  function idlePane(x, sc, a) {
    const m = x.m, wk = '一二三四五六日', r = x.bill ? x.sb / x.bill : 0;
    const first = x.days[0] ? (U.dow(x.days[0].d) + 6) % 7 : 0;
    const K = { work: T('有活', 'Worked'), sb: T('部分待命', 'Some standby'), sbday: T('整天待命', 'Full standby'), bd: T('有故障', 'Breakdown'), pend: T('待补报', 'Not reported'), noop: T('操作手没来', 'Op. absent'), rest: T('休息日', 'Rest day'), off: T('不在场', 'Off site'), future: '' };
    const sbDays = x.days.filter(d => d.sb >= 1).sort((a, b) => b.sb - a.sb).slice(0, 8), pendDays = x.days.filter(d => d.k === 'pend'), noDays = x.days.filter(d => d.k === 'noop');
    return `<div class="pane-h"><span>${T('机械闲置', 'Idle')}</span><span>${esc(X.periodZh(C))}</span></div>
      <div class="dtop"><div><div class="big">${esc(m.reg)}</div><div class="sub">${esc(m.type)} ${esc(m.capacity || '')} · ${esc(m.supplier || '')} · ${HIRE[m.hire] || ''}</div></div><span class="util ${sc(r)}" style="font-size:20px">${Math.round(r * 100)}%</span></div>
      ${a ? `<p class="vd ${a.k}" style="display:inline-block;margin:0 0 10px;white-space:normal">${esc(a.t)}</p>` : ''}
      <div class="cal">${wk.split('').map(w => `<b>${w}</b>`).join('')}${'<i></i>'.repeat(first)}${x.days.map(d => `<span class="c-${d.k}" title="${esc(d.d)} · ${K[d.k]}${d.b != null ? ` · ${T('在干', 'working')} ${f1(d.u)} / ${T('计费', 'billed')} ${f1(d.b)} h` : ''}">${+d.d.slice(8)}</span>`).join('')}</div>
      <div class="legend" style="margin:6px 0 12px">${['work', 'sb', 'sbday', 'bd', 'pend', 'noop', 'rest'].map(k => `<span><i class="c-${k}"></i>${K[k]}</span>`).join('')}</div>
      <div class="kv"><span>${T('计费', 'Billed')}</span><span>${f1(x.bill)} h · ${money(x.amt)} AED</span><span>${T('在干', 'Working')}</span><span>${f1(x.used)} h</span><span>${T('待命', 'Standby')}</span><span>${f1(x.sb)} h ≈ <b>${money(x.idleCost)} AED</b></span><span>${T('计费天 / 工作日', 'Billed / days')}</span><span>${x.started} / ${x.wd} ${T('天', 'days')}${x.sbDays ? ` · ${T('整天待命', 'full standby')} ${x.sbDays}` : ''}</span></div>
      ${sbDays.length ? `<div class="lbl">${T('待命最多的日子', 'Most standby')}</div><table class="ctbl"><tbody>${sbDays.map(d => `<tr><td class="mono">${esc(d.d.slice(5))}</td><td class="n">${T('在干', 'working')} ${f1(d.u)} h</td><td class="n ambc">${T('待命', 'standby')} ${f1(d.sb)} h</td></tr>`).join('')}</tbody></table>` : ''}
      ${pendDays.length ? `<div class="lbl">${T('还没补报的日子', 'Not reported yet')} (${pendDays.length})</div><p class="cdays">${pendDays.map(d => `<span class="mono">${+d.d.slice(5, 7)}.${+d.d.slice(8)}</span>`).join('')}</p><p class="hint" style="margin-top:0">${T('到「缺报」里处理：操作手在就补录或标「在场待命」，确认没来才标「操作手没来」。', 'Process in Missing.')}</p>` : ''}
      ${noDays.length ? `<div class="lbl">${T('操作手没来（不计费）', 'Operator absent (not billed)')} (${noDays.length})</div><p class="cdays nd">${noDays.map(d => `<span class="mono">${+d.d.slice(5, 7)}.${+d.d.slice(8)}</span>`).join('')}</p>` : ''}`;
  }

  /* ---------- 三、成本代码报告（原来的成本分析报告） ---------- */
  function vCodes(S) {
    const ms = X.machinesOf(S, C);
    if (!ms.length) return [`<p class="empty">${T('这段时间没有记录', 'No records in this period')}</p>`, ''];
    return [`<div class="toolbar"><span class="hint" style="margin:0">${T('按成本代码、代码大类、机械汇总，最后是每台机械的每日明细', 'By cost code, code group and machine, then each machine day by day')}</span><span class="sp"></span><button class="btn go" data-c="print">${T('打印 / 保存 PDF', 'Print / save PDF')}</button><button class="btn" data-c="xlsx">${T('明细数据 Excel', 'Detail data Excel')}</button></div>
      <div class="rinline">${X._report(S, ms, C)}</div>`, ''];
  }

  function view(S, page) {
    if (!C.month) { C.month = curMonth(); load(S); }
    const rg = isRange(), [pa, pb] = X.per(C);
    let h = `<div class="toolbar"><div class="seg">${[['code', T('成本代码报告', 'Cost codes')], ['idle', T('机械闲置', 'Idle machines')], ['fm', T('工长用机统计', 'Use by foreman')]].map(([v, l]) => `<button data-c="view" data-v="${v}" class="${C.view === v ? 'on' : ''}">${l}</button>`).join('')}</div><span class="sp"></span>
      <div class="seg"><button data-c="mode" data-v="month" class="${!rg ? 'on' : ''}">${T('整月', 'Month')}</button><button data-c="mode" data-v="range" class="${rg ? 'on' : ''}">${T('自选日期', 'Custom')}</button></div>
      ${rg ? `<span class="drng"><input type="date" id="cofrom" value="${esc(pa)}" aria-label="${T('从', 'From')}"><span>–</span><input type="date" id="coto" value="${esc(pb)}" aria-label="${T('到', 'To')}"></span>`
        : `<div class="dnav"><button data-c="mon" data-v="-1" aria-label="${T('上个月', 'Previous month')}">‹</button><span class="d mono">${esc(C.month)}</span><button data-c="mon" data-v="1" aria-label="${T('下个月', 'Next month')}">›</button></div>`}
      ${['fm', 'code'].includes(C.view) ? `<div class="seg"><button data-c="ua" data-v="0" class="${!C.unapproved ? 'on' : ''}">${T('只含已审核', 'Approved only')}</button><button data-c="ua" data-v="1" class="${C.unapproved ? 'on' : ''}">${T('含未审核', 'Include unapproved')}</button></div>` : ''}</div>`;
    const pending = C.ts.filter(x => !['approved', 'none', 'idle'].includes(x.status || 'none')).length;
    if (['fm', 'code'].includes(C.view) && pending && !C.unapproved) h += `<div class="warn" style="margin-bottom:14px">${T(`这段时间还有 ${pending} 张工时单未审核，没算进来；想先看个大概可以点「含未审核」`, `${pending} timesheets not approved yet and left out`)}</div>`;
    const V = { fm: vForemen, idle: vIdle, code: vCodes };
    const [main, pane] = (V[C.view] || vForemen)(S);
    return page(h + main, pane, C.view === 'code');
  }

  document.addEventListener('click', async e => {
    const b = e.target.closest('[data-c]'); if (!b || !window.APP || APP.tab !== 'cost' || b.closest('#ovl')) return;
    const S = APP, k = b.dataset.c, v = b.dataset.v;
    if (k === 'view') C.view = v;
    if (k === 'fm') { C.fmSel = v; S.paneOpen = true; }
    if (k === 'mi') { C.mSel = v; S.paneOpen = true; }
    if (k === 'ua') C.unapproved = v === '1';
    if (k === 'mode') { C.mode = v; if (v === 'range' && !C.from) { const [a, z] = X.per({ month: C.month }); C.from = a; C.to = z; } C.loaded = ''; await load(S); }
    if (k === 'mon') { const [y, m] = C.month.split('-').map(Number); const d = new Date(y, m - 1 + +v, 1); C.month = d.getFullYear() + '-' + pad(d.getMonth() + 1); C.loaded = ''; await load(S); }
    if (k === 'xlsx') return X.data(S, X.machinesOf(S, C), C);
    if (k === 'print') { const box = document.getElementById('print'); box.innerHTML = document.querySelector('.rinline').innerHTML; document.body.classList.add('printing'); setTimeout(() => window.print(), 150); return; }
    window.RENDER && RENDER();
  });
  document.addEventListener('change', async e => { if (!['cofrom', 'coto'].includes(e.target.id) || !e.target.value) return;
    C[e.target.id === 'cofrom' ? 'from' : 'to'] = e.target.value; C.loaded = ''; await load(window.APP); setTimeout(() => window.RENDER && RENDER()); });

  return { view, load, _C: C, idle, foremen };
})();
