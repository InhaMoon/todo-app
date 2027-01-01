-- db/015_proposals.sql 을 되돌린다. task_deletions 를 읽는 웹은 먼저 이전 버전으로 돌려놓는다
begin;
drop trigger if exists settings_valid_tz on public.user_settings;
drop trigger if exists tasks_repeat_skip on public.tasks;
drop trigger if exists tasks_note_deletion on public.tasks;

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

drop function if exists public.keep_valid_tz(), public.note_repeat_skip(), public.note_deletion();
drop table if exists public.repeat_skips, public.task_deletions;
drop index if exists public.tasks_after_idx, public.tasks_user_updated_idx;
commit;
