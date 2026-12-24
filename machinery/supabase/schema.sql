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
-- settings   基础设置        id = main（区域、工作类别、上班时间、休息日、锁定月份）
do $$
declare t text;
begin
  foreach t in array array['machines','workfaces','dispatch','timesheets','breakdowns','settings'] loop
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
  using (app_role() in ('admin','se')) with check (app_role() in ('admin','se'));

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

-- ========== 故障照片 ==========
insert into storage.buckets (id, name, public) values ('photos', 'photos', true)
  on conflict (id) do nothing;
drop policy if exists "photos upload" on storage.objects;
create policy "photos upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'photos');
