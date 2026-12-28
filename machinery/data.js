/* 数据层：填了 config.js 就连 Supabase；没填就是“演示模式”，数据只存在本机浏览器。 */
window.DB = (() => {
  const cfg = window.CONFIG || {};
  const configured = !!(cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY);
  const live = configured && !!(window.supabase && window.supabase.createClient);
  const broken = configured && !live;
  const EMAIL = u => String(u).trim().toLowerCase().replace(/[^a-z0-9._-]/g, '') + '@j2002.site';
  let sb = null, me = null;
  if (live) sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);

  /* ---------- 演示模式存储 ---------- */
  const K = 'mts_demo_';
  const ld = t => { try { return JSON.parse(localStorage.getItem(K + t)) || null; } catch (e) { return null; } };
  const sv = (t, v) => { try { localStorage.setItem(K + t, JSON.stringify(v)); } catch (e) { throw { message: (localStorage.getItem('mts_lang') === 'en') ? 'Storage full on this device' : '本机存储空间已满' }; } };

  /* ---------- 演示机械的商务信息：进场日期、LPO 链（含续签历史）、租赁时长、进出场费 ----------
     全部按"今天"推算，保证任何时候打开都有：已超期、快到期、上月进场、上月退场、本月进场、本月计划退场、续签涨价 */
  function demoMachines() {
    const td = U.today(), [y, mo] = td.split('-').map(Number);
    const P1 = U.ymd(new Date(y, mo - 2, 1)), C1 = U.ymd(new Date(y, mo - 1, 1));
    const heavy = /excavator|grader|crane|roller|loader|hiab|telehandler|back hoe/i, tank = /tanker/i;
    const ABBR = ['HIB', 'TLH', 'WTK', 'BHL', 'DTK', 'GEN', 'GEN', 'HIB', 'MCR', 'RRL', 'VIB', 'GRD', 'BBM', 'EXC', 'EXC', 'WLD', 'PMP', 'PMP', 'PMP'];
    return SEED.machines.map((m0, k) => {
      const m = JSON.parse(JSON.stringify(m0));
      if (k === 4) { m.hire = 'Weekly'; m.rate = 2800; }          /* 演示周租 */
      m.lpo = m.lpo || `CSC/CIB/J2002/${ABBR[k] || 'GEN'}/${String(60 + k).padStart(3, '0')}`;
      m.lpo_n = m.hire === 'Weekly' ? 2 : m.hire === 'Daily' ? 10 : (k % 3 === 0 ? 3 : 1);
      m.mob_fee = m.demob_fee = heavy.test(m.type) ? 2500 : tank.test(m.type) ? 1000 : 500;
      m.on_date = U.shift(P1, -(60 + k * 9));
      if (k === 5) m.on_date = U.shift(P1, 9);                     /* 上个月 10 号进场：进场费算在上个月 */
      if (k === 9) m.on_date = U.shift(C1, 2);                     /* 这个月 3 号进场：进场费算在这个月 */
      if (k === 10) { m.off_date = U.shift(P1, 19); m.active = false; }   /* 上个月 20 号退场：退场费算在上个月 */
      if (k === 16) m.off_date = U.shift(td, 4);                   /* 这个月计划退场 */
      /* 从进场日起按租赁时长一张张续签，直到覆盖今天（已退场的到退场日为止） */
      const until = m.off_date && m.off_date < td ? m.off_date : td, chain = [];
      for (let from = m.on_date, i = 0; i < 80; i++) { const to = U.lpoEnd(from, m.hire, m.lpo_n); chain.push({ from, to }); if (to >= until) break; from = U.shift(to, 1); }
      if ([0, 7, 13].includes(k) && chain.length > 1) chain.pop();  /* 没续签：已超期 */
      const cur = chain.pop(), raise = k % 4 === 0;
      m.lpo_hist = chain.map((c, i) => ({ lpo: `${m.lpo}-${String.fromCharCode(65 + i)}`, hire: m.hire, rate: raise ? Math.round(m.rate * 0.95) : m.rate, from: c.from, to: c.to }));
      m.lpo_from = cur.from; m.lpo_to = cur.to;
      /* 快到期：把当前这张 LPO 挪到 N 天后到期，开始日按租赁时长倒推，上一张的到期日跟着接上 */
      const soon = { 1: 3, 11: 1 }[k];
      if (soon != null) { m.lpo_to = U.shift(td, soon); m.lpo_from = U.shift(U.addMonths(U.shift(m.lpo_to, 1), -m.lpo_n), 0);
        const h = m.lpo_hist[m.lpo_hist.length - 1]; if (h) { h.to = U.shift(m.lpo_from, -1); if (h.to < h.from) h.from = U.shift(h.to, -20); } }
      return m;
    });
  }
  function table(t) {
    let v = ld(t);
    if (!v) {
      v = {};
      if (t === 'machines') demoMachines().forEach(x => v[x.id] = x);
      if (t === 'profiles') SEED.people.forEach(p => v[p.id] = p);
      /* 演示：每台机械的 PIN = 车牌里的数字取后 4 位 */
      if (t === 'pins') SEED.machines.forEach(m => v[m.id] = (String(m.reg).replace(/\D/g, '').padStart(4, '0')).slice(-4));
      sv(t, v);
    }
    return v;
  }
  const match = (o, f) => (!f.date || o.date === f.date) && (!f.from || o.date >= f.from) && (!f.to || o.date <= f.to) && (!f.machine_id || o.machine_id === f.machine_id);

  async function list(t, f = {}) {
    if (!live) return Object.values(table(t)).filter(o => match(o, f));
    const out = [];
    for (let i = 0; ; i += 1000) {
      let q = t === 'profiles' ? sb.from('profiles').select('*') : sb.from(t).select('id,data');
      if (t !== 'profiles') {
        if (f.date) q = q.eq('date', f.date);
        if (f.from) q = q.gte('date', f.from);
        if (f.to) q = q.lte('date', f.to);
        if (f.machine_id) q = q.eq('machine_id', f.machine_id);
      }
      const { data, error } = await q.order('id').range(i, i + 999);
      if (error) throw error;
      out.push(...(t === 'profiles' ? data : data.map(r => ({ ...r.data, id: r.id }))));
      if (data.length < 1000) break;
    }
    return out;
  }
  async function putMany(t, arr) {
    if (live) { for (const o of arr) await put(t, o); return; }
    const v = table(t); arr.forEach(o => { v[o.id] = JSON.parse(JSON.stringify(o)); }); sv(t, v);
  }
  async function put(t, o) {
    o = JSON.parse(JSON.stringify(o));
    if (!live) { const v = table(t); v[o.id] = o; sv(t, v); return o; }
    if (op) {
      /* 扫码填写（没有登录）：通过数据库函数写入，函数里会再核对 PIN 和日期 */
      const fn = t === 'timesheets' ? 'op_save_ts' : t === 'breakdowns' ? 'op_save_bd' : null;
      if (!fn) throw { message: 'not allowed' };
      const { data, error } = await sb.rpc(fn, { reg: op.reg, pin: op.pin, obj: o });
      if (error) throw error;
      if (data && data.error) throw { code: data.error, message: data.error };
      return o;
    }
    if (t === 'profiles') { const { error } = await sb.from('profiles').upsert(o); if (error) throw error; return o; }
    const { error } = await sb.from(t).upsert({ id: o.id, date: o.date || null, machine_id: o.machine_id || null, data: o, updated_at: new Date().toISOString() });
    if (error) throw error;
    return o;
  }
  async function del(t, id) {
    if (!live) { const v = table(t); delete v[id]; sv(t, v); return; }
    const { error } = await sb.from(t).delete().eq('id', id);
    if (error) throw error;
  }

  /* ---------- 登录 ---------- */
  async function restore() {
    if (!live) { const id = localStorage.getItem(K + 'me'); me = id ? table('profiles')[id] || null : null; return me; }
    const { data } = await sb.auth.getSession();
    if (!data.session) return null;
    const { data: p } = await sb.from('profiles').select('*').eq('id', data.session.user.id).maybeSingle();
    me = p && p.active !== false ? p : null;
    if (!me) await sb.auth.signOut();
    return me;
  }
  async function login(username, pin) {
    if (!live) { me = table('profiles')[username] || null; if (me) localStorage.setItem(K + 'me', me.id); return me; }
    const { error } = await sb.auth.signInWithPassword({ email: EMAIL(username), password: String(pin) });
    if (error) throw { code: 'auth' };
    const r = await restore();
    if (!r) throw { code: 'noprofile' };
    return r;
  }
  async function logout() {
    me = null;
    if (!live) { localStorage.removeItem(K + 'me'); return; }
    await sb.auth.signOut();
  }
  /* 管理员新建账号：用一个不保存登录状态的临时连接注册，不影响管理员自己的登录 */
  async function createUser(p, pin) {
    if (!live) { const id = p.username; const v = table('profiles'); if (v[id]) throw { code: 'exists' }; v[id] = { ...p, id }; sv('profiles', v); return v[id]; }
    const tmp = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false, storageKey: 'mts_tmp' } });
    const { data, error } = await tmp.auth.signUp({ email: EMAIL(p.username), password: String(pin) });
    if (error) throw { code: /registered|exists/i.test(error.message) ? 'exists' : 'auth', message: error.message };
    const row = { ...p, id: data.user.id };
    await put('profiles', row);
    return row;
  }
  /* 第一次使用：还没有任何人员时，注册第一个管理员 */
  async function needsBootstrap() {
    if (!live) return false;
    const { count, error } = await sb.from('profiles').select('id', { count: 'exact', head: true });
    return !error && count === 0;
  }
  async function bootstrap(username, name, pin) {
    const { data, error } = await sb.auth.signUp({ email: EMAIL(username), password: String(pin) });
    if (error) throw error;
    if (!data.session) { const r = await sb.auth.signInWithPassword({ email: EMAIL(username), password: String(pin) }); if (r.error) throw r.error; }
    const row = { id: data.user.id, username, name, role: 'admin', lang: 'zh', active: true };
    const { error: e2 } = await sb.from('profiles').insert(row);
    if (e2) throw e2;
    me = row; return row;
  }

  /* ---------- 扫码填写：机械二维码 + 4 位 PIN，不需要账号 ---------- */
  let op = null;
  const pinOf = reg => { const v = table('pins'); return v[reg]; };
  async function opLoad(reg, pin) {
    if (!live) {
      const m = table('machines')[reg];
      if (!m || m.active === false) throw { code: 'nomachine' };
      const p = pinOf(reg); if (!p) throw { code: 'nopin' }; if (String(p) !== String(pin)) throw { code: 'pin' };
      const from = new Date(Date.now() - 60 * 864e5).toISOString().slice(0, 10);
      const ps = Object.values(table('profiles')).filter(x => ['foreman', 'se'].includes(x.role) && x.active !== false).map(({ id, name, role }) => ({ id, name, role }));
      op = { reg, pin };
      return { machine: m, foremen: ps, settings: table('settings').main || null,
        ts: Object.values(table('timesheets')).filter(x => x.machine_id === reg && x.date >= from), bds: Object.values(table('breakdowns')).filter(x => x.machine_id === reg && x.date >= from) };
    }
    const { data, error } = await sb.rpc('op_load', { reg, pin: String(pin) });
    if (error) throw error;
    if (!data || data.error) throw { code: (data && data.error) || 'nomachine' };
    op = { reg, pin: String(pin) };
    return data;
  }
  /* 机械 PIN（管理员 / SE / 机械调度员可看、可改） */
  async function pins() {
    if (!live) return { ...table('pins') };
    const { data, error } = await sb.from('machine_pins').select('machine_id,pin');
    if (error) throw error;
    return Object.fromEntries(data.map(r => [r.machine_id, r.pin]));
  }
  async function setPin(mid, pin) {
    if (!live) { const v = table('pins'); if (pin) v[mid] = pin; else delete v[mid]; sv('pins', v); return; }
    const { error } = await sb.from('machine_pins').upsert({ machine_id: mid, pin });
    if (error) throw error;
  }

  /* ---------- 照片 ---------- */
  async function photo(blob) {
    if (!live) return await new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(blob); });
    const path = (op ? 'op/' : '') + new Date().toISOString().slice(0, 7) + '/' + Date.now() + '_' + Math.random().toString(36).slice(2, 8) + '.jpg';
    const { error } = await sb.storage.from('photos').upload(path, blob, { contentType: 'image/jpeg' });
    if (error) throw error;
    return sb.storage.from('photos').getPublicUrl(path).data.publicUrl;
  }

  /* 管理员 / 机械调度员重置别人的 PIN（数据库里的 reset_pin 函数会检查权限） */
  async function resetPin(id, pin) {
    if (!live) return true;
    const { error } = await sb.rpc('reset_pin', { target: id, pin: String(pin) });
    if (error) throw error;
    return true;
  }

  function resetDemo() { ['machines', 'profiles', 'workfaces', 'dispatch', 'timesheets', 'breakdowns', 'bookings', 'settings', 'pins', 'me'].forEach(t => localStorage.removeItem(K + t)); localStorage.removeItem('mts_demo_day'); }

  return { live, broken, list, put, putMany, del, restore, login, logout, createUser, resetPin, opLoad, pins, setPin, isOp: () => !!op, needsBootstrap, bootstrap, photo, resetDemo, me: () => me };
})();
