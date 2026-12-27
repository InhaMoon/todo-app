-- 별이 붙은 할 일을 상위든 하위든 하나씩 센다. 전에는 상위와 함께 고른 하위를 상위 하나로 셌다 (src/lib/star.ts 와 같은 기준)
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
    count(*) filter (where star) >= 3
    or bool_and(star or id in (select id from under))
  ) from t;
$$;
