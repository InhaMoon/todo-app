-- 이월 흔적(출발 칸에 남는 행)의 순서 저장용
alter table public.task_events
  add column if not exists from_sort double precision;
