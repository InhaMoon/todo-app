-- 위젯 즉시 갱신: 데이터가 바뀌면 그 사용자의 휴대폰에 "다시 받아라" 신호를 보낸다 (할 일 내용은 싣지 않는다)
create extension if not exists pg_net;

create table if not exists public.push_tokens (
  token text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  updated_at timestamptz not null default now()
);
create index if not exists push_tokens_user_idx on public.push_tokens (user_id);

-- 곧 보낼 신호. 사용자마다 하나라서 연달아 바뀌어도 한 번으로 묶인다. id는 함수 호출이 진짜인지 확인하는 값
create table if not exists public.push_pending (
  user_id uuid primary key,
  id uuid not null default gen_random_uuid(),
  at timestamptz not null default now()
);

-- 두 표는 아래 함수로만 다룬다
alter table public.push_tokens enable row level security;
alter table public.push_pending enable row level security;
revoke all on public.push_tokens, public.push_pending from anon, authenticated;

create or replace function public.register_push(p_token text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or length(p_token) not between 20 and 4096 then
    raise exception 'invalid';
  end if;
  insert into public.push_tokens (token, user_id) values (p_token, auth.uid())
  on conflict (token) do update set user_id = excluded.user_id, updated_at = now();
end $$;

create or replace function public.unregister_push(p_token text) returns void
language sql security definer set search_path = '' as $$
  delete from public.push_tokens where token = p_token and user_id = auth.uid();
$$;

-- 서버 함수가 쓴다: 신호를 꺼내고 보낼 기기 목록을 받는다
create or replace function public.take_push(p_id uuid) returns setof text
language sql security definer set search_path = '' as $$
  with taken as (delete from public.push_pending where id = p_id returning user_id)
  select t.token from public.push_tokens t join taken using (user_id);
$$;

create or replace function public.forget_push(p_token text) returns void
language sql security definer set search_path = '' as $$
  delete from public.push_tokens where token = p_token;
$$;

revoke execute on function public.register_push(text), public.unregister_push(text), public.take_push(uuid),
  public.forget_push(text) from public, anon, authenticated;
grant execute on function public.register_push(text), public.unregister_push(text) to authenticated;
grant execute on function public.take_push(uuid), public.forget_push(text) to service_role;

create or replace function public.notify_push() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := case when tg_op = 'DELETE' then old.user_id else new.user_id end;
  pid uuid;
begin
  if exists (select 1 from public.push_tokens where user_id = uid) then
    insert into public.push_pending as p (user_id) values (uid)
    on conflict (user_id) do update set id = gen_random_uuid(), at = now()
      where p.at < now() - interval '30 seconds'
    returning id into pid;
    if pid is not null then
      perform net.http_post(
        url := 'https://jdivppbtfycutqoxucio.supabase.co/functions/v1/push',
        body := jsonb_build_object('id', pid)
      );
    end if;
  end if;
  return null;
exception when others then
  -- 신호를 못 보내도 저장은 되어야 한다. 위젯은 30분마다 스스로 받는다
  raise warning 'push: %', sqlerrm;
  return null;
end $$;
revoke execute on function public.notify_push() from public, anon, authenticated;

drop trigger if exists tasks_push on public.tasks;
create trigger tasks_push after insert or update or delete on public.tasks
for each row execute function public.notify_push();
drop trigger if exists checkins_push on public.checkins;
create trigger checkins_push after insert or delete on public.checkins
for each row execute function public.notify_push();
drop trigger if exists settings_push on public.user_settings;
create trigger settings_push after update on public.user_settings
for each row execute function public.notify_push();
