-- 출석 기준에 "오늘의 3 고르기"를 더한다. 할 일이 3개보다 적은 날은 전부 고르면 된다.
-- 한 번 적힌 출석은 나중에 별을 빼도 지우지 않는다.

-- 고른 상위의 같은 날 하위는 상위와 한 묶음이라 따로 세지 않는다 (src/lib/star.ts 와 같은 기준)
create or replace function public.stars_decided(p_user uuid, p_day date) returns boolean
language sql stable set search_path = '' as $$
  with recursive t as (
    select id, parent_id, coalesce(star_on = p_day, false) as star
    from public.tasks where user_id = p_user and scheduled_date = p_day and status <> 'dropped'
  ), under(id) as (
    select c.id from t c join t p on c.parent_id = p.id where p.star
    union
    select c.id from t c join under u on c.parent_id = u.id
  )
  select count(*) > 0 and (
    count(*) filter (where star and id not in (select id from under)) >= 3
    or bool_and(star or id in (select id from under))
  ) from t;
$$;
revoke execute on function public.stars_decided(uuid, date) from public, anon, authenticated;

create or replace function public.attend() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  d date;
begin
  if new.scale <> 'day' or new.status = 'todo' and tg_op = 'INSERT' then return null; end if;
  d := public.user_day(new.user_id);
  if exists (select 1 from public.checkins where user_id = new.user_id and date = d) then return null; end if;
  if exists (select 1 from public.tasks where user_id = new.user_id and scheduled_date = d and status = 'done')
    and not exists (select 1 from public.tasks where user_id = new.user_id and scheduled_date < d and status = 'todo')
    and public.stars_decided(new.user_id, d)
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
create trigger tasks_attend after insert or update of status, scheduled_date, star_on, parent_id on public.tasks
for each row execute function public.attend();
