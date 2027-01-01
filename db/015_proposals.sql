-- 반복 생성 보호, 직접 고친 반복 항목 유지, 지운 할 일 기록(바뀐 것만 받기용). 여러 번 실행해도 결과가 같다
-- 되돌리기: db/015_rollback.sql
begin;

-- 1) 시간대: 알 수 없는 값은 저장하지 않고 쓰던 값을 유지한다
create or replace function public.keep_valid_tz() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.tz is null then raise exception 'tz'; end if;
  perform now() at time zone new.tz;
  return new;
exception when others then
  begin
    new.tz := 'Asia/Seoul';
    if tg_op = 'UPDATE' then
      perform now() at time zone old.tz;
      new.tz := coalesce(old.tz, 'Asia/Seoul');
    end if;
  exception when others then
    new.tz := 'Asia/Seoul';
  end;
  return new;
end $$;
revoke execute on function public.keep_valid_tz() from public, anon, authenticated;

drop trigger if exists settings_valid_tz on public.user_settings;
create trigger settings_valid_tz before insert or update of tz on public.user_settings
for each row execute function public.keep_valid_tz();

do $$
declare
  s record;
begin
  for s in select user_id, tz from public.user_settings loop
    begin
      perform now() at time zone s.tz;
    exception when others then
      update public.user_settings set tz = 'Asia/Seoul' where user_id = s.user_id;
    end;
  end loop;
end $$;

-- 2) 사용자가 지웠거나 다른 날로 옮긴 반복 날짜. 규칙을 고쳐도 그 날짜에 다시 만들지 않는다. task_id = 옮긴 항목
create table if not exists public.repeat_skips (
  repeat_id uuid not null references public.repeats(id) on delete cascade,
  date date not null,
  task_id uuid,
  primary key (repeat_id, date)
);
create index if not exists repeat_skips_task_idx on public.repeat_skips (task_id) where task_id is not null;
create index if not exists repeat_skips_date_idx on public.repeat_skips (date);
alter table public.repeat_skips enable row level security;
revoke all on public.repeat_skips from anon, authenticated;
grant select on public.repeat_skips to authenticated;
drop policy if exists "own rows" on public.repeat_skips;
create policy "own rows" on public.repeat_skips for select to authenticated
  using (exists (select 1 from public.repeats r where r.id = repeat_id and r.user_id = (select auth.uid())));

create or replace function public.note_repeat_skip() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.repeat_id is null then return null; end if;
  if tg_op = 'UPDATE' then
    if new.scheduled_date is not distinct from old.scheduled_date then return null; end if;
    -- 원래 날짜로 돌아왔다
    delete from public.repeat_skips
    where repeat_id = old.repeat_id and date = new.scheduled_date and task_id = old.id;
    if found then return null; end if;
  elsif old.deleted_at is null then
    -- 규칙을 고치거나 멈추면서 정리한 항목
    return null;
  end if;
  -- 이미 옮긴 항목은 처음 날짜만 기억한다. 계정을 지우는 중이면 규칙이 먼저 사라졌을 수 있다
  insert into public.repeat_skips (repeat_id, date, task_id)
  select r.id, old.scheduled_date, case when tg_op = 'UPDATE' then old.id end
  from public.repeats r
  where r.id = old.repeat_id
    and old.scheduled_date >= (now() at time zone 'utc')::date - 1
    and not exists (select 1 from public.repeat_skips s where s.repeat_id = r.id and s.task_id = old.id)
    and not exists (
      select 1 from public.tasks t where t.repeat_id = r.id and t.scheduled_date = old.scheduled_date and t.id <> old.id
    )
  on conflict (repeat_id, date) do update set task_id = excluded.task_id;
  return null;
exception when others then
  -- 기억하지 못해도 할 일 저장은 되어야 한다
  raise warning 'repeat skip: %', sqlerrm;
  return null;
end $$;
revoke execute on function public.note_repeat_skip() from public, anon, authenticated;

drop trigger if exists tasks_repeat_skip on public.tasks;
create trigger tasks_repeat_skip after delete or update of scheduled_date on public.tasks
for each row execute function public.note_repeat_skip();

-- 3) 지운 할 일. 다른 기기가 바뀐 것만 받을 때 사라진 항목을 알려 준다. 30일 동안 남는다
create table if not exists public.task_deletions (
  task_id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  deleted_at timestamptz not null default now()
);
create index if not exists task_deletions_user_idx on public.task_deletions (user_id, deleted_at);
create index if not exists task_deletions_old_idx on public.task_deletions (deleted_at);
alter table public.task_deletions enable row level security;
revoke all on public.task_deletions from anon, authenticated;
grant select on public.task_deletions to authenticated;
drop policy if exists "own rows" on public.task_deletions;
create policy "own rows" on public.task_deletions for select to authenticated
  using (user_id = (select auth.uid()));

create or replace function public.note_deletion() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- 계정을 지우는 중이면 사용자가 이미 없으므로 남기지 않는다
  insert into public.task_deletions (task_id, user_id)
  select old.id, u.id from auth.users u where u.id = old.user_id
  on conflict (task_id) do update set deleted_at = now(), user_id = excluded.user_id;
  return null;
end $$;
revoke execute on function public.note_deletion() from public, anon, authenticated;

drop trigger if exists tasks_note_deletion on public.tasks;
create trigger tasks_note_deletion after delete on public.tasks
for each row execute function public.note_deletion();

create index if not exists tasks_after_idx on public.tasks (after_id);
create index if not exists tasks_user_updated_idx on public.tasks (user_id, updated_at);

-- 4) 반복 채우기: 건너뛴 날짜는 만들지 않는다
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
    and not exists (select 1 from public.tasks t where t.repeat_id = r.id and t.scheduled_date = x.d)
    and not exists (select 1 from public.repeat_skips s where s.repeat_id = r.id and s.date = x.d);
  update public.repeats set made_until = last where id = r.id;
end $$;

-- 매시간 모든 사용자의 새 날짜를 채운다. 한 규칙이 잘못돼도 나머지는 계속한다
create or replace function public.fill_repeats() returns void
language plpgsql set search_path = '' as $$
declare
  k record;
  utc date := (now() at time zone 'utc')::date;
begin
  -- 어느 시간대든 오늘은 UTC 날짜보다 하루 넘게 앞서지 않는다
  for k in select r.id, r.user_id, r.made_until from public.repeats r where r.made_until < utc + 7
  loop
    begin
      if k.made_until < public.user_day(k.user_id) + 6 then perform public.fill_repeat(k.id); end if;
    exception when others then
      raise warning 'repeat %: %', k.id, sqlerrm;
    end;
  end loop;
  -- 오래된 기록 정리
  begin
    delete from public.task_deletions where deleted_at < now() - interval '30 days';
    delete from public.repeat_skips where date < utc - 30;
  exception when others then
    raise warning 'cleanup: %', sqlerrm;
  end;
end $$;

-- 아직 손대지 않은 앞날의 항목만 지운다. 이름을 바꿨거나 별을 붙였거나 옮긴 항목, 이월했거나 하위가 있는 항목은 남는다
create or replace function public.clear_repeat(p_id uuid, p_keep uuid) returns void
language sql set search_path = '' as $$
  delete from public.tasks t
  using public.repeats r
  where r.id = p_id and t.repeat_id = r.id
    and t.status = 'todo' and t.rollover_count = 0 and t.id is distinct from p_keep
    and t.title = r.title and t.star_on is distinct from t.scheduled_date
    and t.scheduled_date > public.user_day(t.user_id)
    and not exists (select 1 from public.repeat_skips s where s.repeat_id = r.id and s.task_id = t.id)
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
  was text;
begin
  select title into was from public.repeats where id = p_id;
  if found then
    perform public.clear_repeat(p_id, p_task);
    -- 별을 붙였거나 옮겨서 남은 항목도 이름을 따로 바꾸지 않았으면 새 이름을 따른다
    update public.tasks set title = p_title
    where repeat_id = p_id and title = was and was <> p_title and status = 'todo'
      and scheduled_date > today and id is distinct from p_task;
    update public.repeats set title = p_title, days = p_days, month_day = p_month_day, made_until = today
    where id = p_id;
  else
    insert into public.repeats (id, title, days, month_day, made_until)
    values (p_id, p_title, p_days, p_month_day, greatest(today - 1, at));
    update public.tasks set repeat_id = p_id where id = p_task;
  end if;
  perform public.fill_repeat(p_id);
end $$;

revoke execute on function public.fill_repeat(uuid), public.fill_repeats(), public.clear_repeat(uuid, uuid),
  public.save_repeat(uuid, text, smallint[], smallint, uuid) from public, anon;
grant execute on function public.fill_repeat(uuid), public.clear_repeat(uuid, uuid),
  public.save_repeat(uuid, text, smallint[], smallint, uuid) to authenticated;
revoke execute on function public.fill_repeats() from authenticated;

commit;
