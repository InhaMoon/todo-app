-- 한 주의 시작을 월요일에서 일요일로 변경. target_week = 해당 주 일요일 날짜
-- 월요일로 저장된 값만 바꾸므로 여러 번 실행해도 결과가 같다
update public.tasks
set target_week = target_week - 1
where extract(isodow from target_week) = 1;
