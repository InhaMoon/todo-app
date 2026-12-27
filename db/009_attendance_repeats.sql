-- 1) 출석 기준: 지난 할 일을 모두 정리했고, 오늘 할 일을 하나 이상 완료한 날. 위젯에서 완료해도 되도록 서버가 기록한다
alter table public.checkins drop constraint if exists checkins_kind_check;
alter table public.checkins add constraint checkins_kind_check check (kind in ('cleanup', 'confirm_empty', 'done'));

alter table public.user_settings add column if not exists tz text not null default 'Asia/Seoul';

-- 사용자의 시간대와 하루 시작 시각으로 본 오늘
create or replace function public.user_day(p_user uuid) returns date
language sql stable set search_path = '' as $$
  select ((now() at time zone tz) - make_interval(hours => day_start_hour))::date
  from public.user_settings where user_id = p_user;
$$;

create or replace function public.attend() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  d date;
begin
  if new.scale <> 'day' or new.status = 'todo' and tg_op = 'INSERT' then return null; end if;
  d := public.user_day(new.user_id);
  if exists (select 1 from public.tasks where user_id = new.user_id and scheduled_date = d and status = 'done')
    and not exists (select 1 from public.tasks where user_id = new.user_id and scheduled_date < d and status = 'todo')
  then
    insert into public.checkins (user_id, date, kind) values (new.user_id, d, 'done') on conflict do nothing;
  end if;
  return null;
exception when others then
  -- 출석을 못 적어도 할 일 저장은 되어야 한다
  raise warning 'attend: %', sqlerrm;
  return null;
end $$;
revoke execute on function public.attend() from public, anon, authenticated;

drop trigger if exists tasks_attend on public.tasks;
create trigger tasks_attend after insert or update of status, scheduled_date on public.tasks
for each row execute function public.attend();

-- 2) 반복 할 일. 규칙마다 앞으로 7일 치(오늘 포함)를 미리 만들어 둔다
create table if not exists public.repeats (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null,
  days smallint[],           -- 매주 반복하는 요일 (0 = 일요일)
  month_day smallint,        -- 매월 반복하는 날짜. 그 달에 없으면 말일
  made_until date not null,  -- 이 날짜까지는 이미 만들었다
  created_at timestamptz not null default now(),
  constraint repeats_rule check (
    num_nonnulls(days, month_day) = 1
    and (days is null or (cardinality(days) between 1 and 7 and days <@ '{0,1,2,3,4,5,6}'::smallint[]))
    and (month_day is null or month_day between 1 and 31)
  )
);
create index if not exists repeats_user_idx on public.repeats (user_id);
create index if not exists repeats_made_idx on public.repeats (made_until);
alter table public.repeats enable row level security;
drop policy if exists "own rows" on public.repeats;
create policy "own rows" on public.repeats for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

alter table public.tasks add column if not exists repeat_id uuid references public.repeats(id) on delete set null;
create index if not exists tasks_repeat_idx on public.tasks (repeat_id) where repeat_id is not null;

create or replace function public.fill_repeat(p_id uuid) returns void
language plpgsql set search_path = '' as $$
declare
  r public.repeats;
  first date;
  last date;
begin
  select * into r from public.repeats where id = p_id for update;
  if not found then return; end if;
  first := greatest(r.made_until + 1, public.user_day(r.user_id));
  last := public.user_day(r.user_id) + 6;
  if first is null or first > last then return; end if;
  insert into public.tasks (user_id, title, scheduled_date, repeat_id, sort_order)
  select r.user_id, r.title, x.d, r.id, floor(extract(epoch from r.created_at) * 1000)
  from (select first + i as d from generate_series(0, last - first) i) x
  where (extract(dow from x.d)::smallint = any (r.days)
      or r.month_day is not null and extract(day from x.d) = least(r.month_day, extract(day from date_trunc('month', x.d) + interval '1 month - 1 day')))
    and not exists (select 1 from public.tasks t where t.repeat_id = r.id and t.scheduled_date = x.d);
  update public.repeats set made_until = last where id = r.id;
end $$;

-- 매시간 모든 사용자의 새 날짜를 채운다
create or replace function public.fill_repeats() returns void
language plpgsql set search_path = '' as $$
declare
  k uuid;
begin
  for k in
    select r.id from public.repeats r where r.made_until < public.user_day(r.user_id) + 6
  loop
    begin
      perform public.fill_repeat(k);
    exception when others then
      raise warning 'repeat %: %', k, sqlerrm;
    end;
  end loop;
end $$;

-- 아직 손대지 않은 앞날의 항목만 지운다. 지금까지의 기록과 이월했거나 하위가 있는 항목은 남는다
create or replace function public.clear_repeat(p_id uuid, p_keep uuid) returns void
language sql set search_path = '' as $$
  delete from public.tasks t
  where t.repeat_id = p_id and t.status = 'todo' and t.rollover_count = 0 and t.id is distinct from p_keep
    and t.scheduled_date > public.user_day(t.user_id)
    and not exists (select 1 from public.tasks c where c.parent_id = t.id);
$$;

-- 규칙을 만들거나 고친다. p_task = 화면에서 열어 둔 항목 (그대로 둔다)
create or replace function public.save_repeat(
  p_id uuid, p_title text, p_days smallint[], p_month_day smallint, p_task uuid default null
) returns void
language plpgsql set search_path = '' as $$
declare
  today date := public.user_day(auth.uid());
  at date := (select scheduled_date from public.tasks where id = p_task and user_id = auth.uid());
begin
  if exists (select 1 from public.repeats where id = p_id) then
    perform public.clear_repeat(p_id, p_task);
    update public.repeats set title = p_title, days = p_days, month_day = p_month_day, made_until = today
    where id = p_id;
  else
    insert into public.repeats (id, title, days, month_day, made_until)
    values (p_id, p_title, p_days, p_month_day, greatest(today - 1, at));
    update public.tasks set repeat_id = p_id where id = p_task;
  end if;
  perform public.fill_repeat(p_id);
end $$;

create or replace function public.stop_repeat(p_id uuid, p_keep uuid default null) returns void
language plpgsql set search_path = '' as $$
begin
  perform public.clear_repeat(p_id, p_keep);
  delete from public.repeats where id = p_id;
end $$;

revoke execute on function public.user_day(uuid), public.fill_repeat(uuid), public.fill_repeats(),
  public.clear_repeat(uuid, uuid), public.save_repeat(uuid, text, smallint[], smallint, uuid),
  public.stop_repeat(uuid, uuid) from public, anon;
grant execute on function public.user_day(uuid), public.fill_repeat(uuid), public.clear_repeat(uuid, uuid),
  public.save_repeat(uuid, text, smallint[], smallint, uuid), public.stop_repeat(uuid, uuid) to authenticated;
revoke execute on function public.fill_repeats() from authenticated;

create extension if not exists pg_cron;
select cron.schedule('fill-repeats', '7 * * * *', 'select public.fill_repeats()');
