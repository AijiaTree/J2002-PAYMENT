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
  const sv = (t, v) => { try { localStorage.setItem(K + t, JSON.stringify(v)); } catch (e) { throw { message: '本机存储空间已满 / Storage full' }; } };
  function table(t) {
    let v = ld(t);
    if (!v) {
      v = {};
      if (t === 'machines') SEED.machines.forEach(m => v[m.id] = m);
      if (t === 'profiles') SEED.people.forEach(p => v[p.id] = p);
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
  async function put(t, o) {
    o = JSON.parse(JSON.stringify(o));
    if (!live) { const v = table(t); v[o.id] = o; sv(t, v); return o; }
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

  /* ---------- 照片 ---------- */
  async function photo(blob) {
    if (!live) return await new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(blob); });
    const path = new Date().toISOString().slice(0, 7) + '/' + Date.now() + '_' + Math.random().toString(36).slice(2, 8) + '.jpg';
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

  function resetDemo() { ['machines', 'profiles', 'workfaces', 'dispatch', 'timesheets', 'breakdowns', 'settings', 'me'].forEach(t => localStorage.removeItem(K + t)); }

  return { live, broken, list, put, del, restore, login, logout, createUser, resetPin, needsBootstrap, bootstrap, photo, resetDemo, me: () => me };
})();
