-- 오늘의 3: 이 날짜의 가장 중요한 할 일로 골랐는지. scheduled_date 와 같을 때만 유효해서 다른 날로 옮기면 저절로 풀린다
alter table public.tasks add column if not exists star_on date;
