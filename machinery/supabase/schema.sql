-- J2002 机械 Timesheet 系统 — Supabase 数据库结构
-- 用法：Supabase 控制台 → SQL Editor → New query → 粘贴全部内容 → Run。只需运行一次。
-- 之后再运行 seed.sql 导入机械清单。

-- ========== 人员 ==========
create table if not exists profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique not null,
  name text not null,
  role text not null check (role in ('admin','se','foreman','operator','mechanic')),
  lang text default 'en',
  phone text default '',
  zones jsonb default '[]'::jsonb,
  active boolean default true,
  created_at timestamptz default now()
);

-- 当前登录人的角色（供权限规则使用）
create or replace function app_role() returns text
language sql stable security definer set search_path = public as
$$ select role from profiles where id = auth.uid() and active $$;

-- ========== 业务数据：统一结构（id + 日期 + 机械 + 内容） ==========
-- machines   机械            id = 车牌号/编号
-- workfaces  工作面          id = 随机
-- dispatch   派工            id = 日期_机械
-- timesheets 每日工时单      id = 日期_机械
-- breakdowns 故障            id = 随机
-- bookings   预约            id = 随机（date = 预约日期，machine_id = 机械）
-- settings   基础设置        id = main（区域、工作类别、上班时间、休息日、锁定月份）
do $$
declare t text;
begin
  foreach t in array array['machines','workfaces','dispatch','timesheets','breakdowns','bookings','settings'] loop
    execute format('create table if not exists %I (
      id text primary key,
      date text,
      machine_id text,
      data jsonb not null default ''{}'',
      updated_at timestamptz default now(),
      updated_by uuid default auth.uid()
    )', t);
    execute format('create index if not exists %I on %I (date)', t || '_date_idx', t);
    execute format('create index if not exists %I on %I (machine_id)', t || '_machine_idx', t);
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists "read" on %I', t);
    execute format('create policy "read" on %I for select to authenticated using (app_role() is not null)', t);
  end loop;
end $$;

-- 谁可以写哪张表
drop policy if exists "write" on machines;
create policy "write" on machines for all to authenticated
  using (app_role() in ('admin','se','mechanic')) with check (app_role() in ('admin','se','mechanic'));

drop policy if exists "write" on workfaces;
create policy "write" on workfaces for all to authenticated
  using (app_role() in ('admin','se','foreman')) with check (app_role() in ('admin','se','foreman'));

drop policy if exists "write" on dispatch;
create policy "write" on dispatch for all to authenticated
  using (app_role() in ('admin','se')) with check (app_role() in ('admin','se'));

drop policy if exists "write" on timesheets;
create policy "write" on timesheets for all to authenticated
  using (app_role() in ('admin','se','foreman','operator','mechanic')) with check (app_role() in ('admin','se','foreman','operator','mechanic'));

drop policy if exists "write" on settings;
create policy "write" on settings for all to authenticated
  using (app_role() = 'admin') with check (app_role() = 'admin');

-- 预约：工长 / SE 自己约，机械调度员 / 管理员协调时可以改任何一条
drop policy if exists "write" on bookings;
create policy "write" on bookings for all to authenticated
  using (app_role() in ('admin','mechanic') or (app_role() in ('foreman','se') and data->>'by' = auth.uid()::text))
  with check (app_role() in ('admin','mechanic') or (app_role() in ('foreman','se') and data->>'by' = auth.uid()::text));

drop policy if exists "write" on breakdowns;
create policy "write" on breakdowns for all to authenticated
  using (app_role() is not null) with check (app_role() is not null);

-- 人员表：所有人可读，只有管理员可增改
alter table profiles enable row level security;
drop policy if exists "read" on profiles;
create policy "read" on profiles for select to authenticated using (true);
drop policy if exists "write" on profiles;
create policy "write" on profiles for all to authenticated
  using (app_role() = 'admin') with check (app_role() = 'admin');

-- 第一个管理员：允许“还没有任何人员”时，自己把自己登记为管理员
drop policy if exists "bootstrap" on profiles;
create policy "bootstrap" on profiles for insert to authenticated
  with check (id = auth.uid() and role = 'admin' and not exists (select 1 from profiles));

-- ========== 重置 PIN：管理员和机械调度员可以给别人设新 PIN（调度员不能改管理员的） ==========
create extension if not exists pgcrypto with schema extensions;
create or replace function reset_pin(target uuid, pin text) returns void
language plpgsql security definer set search_path = public, extensions, auth as
$$
begin
  if coalesce(app_role(), '') not in ('admin','mechanic') then raise exception 'not allowed'; end if;
  if pin !~ '^[0-9]{6}$' then raise exception 'PIN must be 6 digits'; end if;
  if app_role() <> 'admin' and exists (select 1 from profiles where id = target and role = 'admin') then raise exception 'not allowed'; end if;
  update auth.users set encrypted_password = extensions.crypt(pin, extensions.gen_salt('bf')), updated_at = now() where id = target;
end
$$;
revoke all on function reset_pin(uuid, text) from public;
grant execute on function reset_pin(uuid, text) to authenticated;

-- ========== 扫码填写：操作手不需要账号，扫机械二维码 + 这台机械的 4 位 PIN ==========
create table if not exists machine_pins (
  machine_id text primary key,
  pin text not null check (pin ~ '^[0-9]{4}$'),
  updated_at timestamptz default now()
);
alter table machine_pins enable row level security;
drop policy if exists "manage" on machine_pins;
create policy "manage" on machine_pins for all to authenticated
  using (app_role() in ('admin','se','mechanic')) with check (app_role() in ('admin','se','mechanic'));

-- 输错 PIN 的记录：同一台机械 15 分钟内错 8 次就暂停
create table if not exists machine_pin_fails (machine_id text, at timestamptz default now());
alter table machine_pin_fails enable row level security;

create or replace function op_check(reg text, pin text) returns text
language plpgsql security definer set search_path = public as
$$
declare p text;
begin
  if (select count(*) from machine_pin_fails f where f.machine_id = reg and f.at > now() - interval '15 minutes') >= 8 then return 'tries'; end if;
  if not exists (select 1 from machines m where m.id = reg and coalesce(m.data->>'active','true') <> 'false') then return 'nomachine'; end if;
  select mp.pin into p from machine_pins mp where mp.machine_id = reg;
  if p is null then return 'nopin'; end if;
  if p <> coalesce(pin, '') then insert into machine_pin_fails (machine_id) values (reg); return 'pin'; end if;
  return null;
end
$$;
revoke all on function op_check(text, text) from public;

-- 打开页面：这台机械 + 工长名单 + 设置 + 最近 60 天的工时单和故障
create or replace function op_load(reg text, pin text) returns jsonb
language plpgsql security definer set search_path = public as
$$
declare err text; d0 text := ((now() at time zone 'Asia/Dubai')::date - 60)::text;
begin
  err := op_check(reg, pin);
  if err is not null then return jsonb_build_object('error', err); end if;
  return jsonb_build_object(
    'machine', (select data || jsonb_build_object('id', id) from machines where id = reg),
    'foremen', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'role', role)), '[]'::jsonb) from profiles where role in ('foreman','se') and active),
    'settings', (select data from settings where id = 'main'),
    'ts', (select coalesce(jsonb_agg(data || jsonb_build_object('id', id)), '[]'::jsonb) from timesheets where machine_id = reg and date >= d0),
    'bds', (select coalesce(jsonb_agg(data || jsonb_build_object('id', id)), '[]'::jsonb) from breakdowns where machine_id = reg and date >= d0));
end
$$;

-- 保存工时单：只能写这台机械；只能写今天的，或被退回的；已核对 / 已审核 / 锁定月份不能改
create or replace function op_save_ts(reg text, pin text, obj jsonb) returns jsonb
language plpgsql security definer set search_path = public as
$$
declare err text; old text; d text := obj->>'date'; today text := (now() at time zone 'Asia/Dubai')::date::text;
begin
  err := op_check(reg, pin);
  if err is not null then return jsonb_build_object('error', err); end if;
  if obj->>'machine_id' is distinct from reg or obj->>'id' is distinct from (d || '_' || reg) then return jsonb_build_object('error', 'machine'); end if;
  select data->>'status' into old from timesheets where id = obj->>'id';
  if d <> today and coalesce(old, '') <> 'returned' then return jsonb_build_object('error', 'date'); end if;
  if coalesce(old, '') in ('checked', 'approved', 'idle') then return jsonb_build_object('error', 'locked'); end if;
  if coalesce(obj->>'status', '') not in ('open', 'submitted') then return jsonb_build_object('error', 'status'); end if;
  if exists (select 1 from settings s where s.id = 'main' and s.data->'locked' ? left(d, 7)) then return jsonb_build_object('error', 'locked'); end if;
  insert into timesheets (id, date, machine_id, data, updated_at, updated_by) values (obj->>'id', d, reg, obj, now(), null)
    on conflict (id) do update set data = excluded.data, updated_at = now(), updated_by = null;
  return jsonb_build_object('ok', true);
end
$$;

-- 保存故障：只能是这台机械的；已确认 / 不扣除的不能改
create or replace function op_save_bd(reg text, pin text, obj jsonb) returns jsonb
language plpgsql security definer set search_path = public as
$$
declare err text; old text; d text := obj->>'date';
begin
  err := op_check(reg, pin);
  if err is not null then return jsonb_build_object('error', err); end if;
  if obj->>'machine_id' is distinct from reg or coalesce(obj->>'id', '') = '' then return jsonb_build_object('error', 'machine'); end if;
  if d < ((now() at time zone 'Asia/Dubai')::date - 31)::text then return jsonb_build_object('error', 'date'); end if;
  select data->>'status' into old from breakdowns where id = obj->>'id';
  if coalesce(old, '') in ('confirmed', 'rejected') then return jsonb_build_object('error', 'locked'); end if;
  if coalesce(obj->>'status', '') not in ('open', 'pending') then return jsonb_build_object('error', 'status'); end if;
  insert into breakdowns (id, date, machine_id, data, updated_at, updated_by) values (obj->>'id', d, reg, obj, now(), null)
    on conflict (id) do update set data = excluded.data, updated_at = now(), updated_by = null;
  return jsonb_build_object('ok', true);
end
$$;
revoke all on function op_load(text, text) from public;
revoke all on function op_save_ts(text, text, jsonb) from public;
revoke all on function op_save_bd(text, text, jsonb) from public;
grant execute on function op_load(text, text) to anon, authenticated;
grant execute on function op_save_ts(text, text, jsonb) to anon, authenticated;
grant execute on function op_save_bd(text, text, jsonb) to anon, authenticated;

-- ========== 故障照片 ==========
insert into storage.buckets (id, name, public) values ('photos', 'photos', true)
  on conflict (id) do nothing;
drop policy if exists "photos upload" on storage.objects;
create policy "photos upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'photos');
-- 扫码填写的操作手（没登录）只能往 op/ 文件夹上传故障照片
drop policy if exists "photos upload op" on storage.objects;
create policy "photos upload op" on storage.objects for insert to anon
  with check (bucket_id = 'photos' and name like 'op/%');
