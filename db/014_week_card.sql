-- 일요일에 뜨는 지난주 카드를 어느 기기에서 열든 한 주에 한 번만 보여 주기 위한 표시
alter table public.user_settings add column if not exists week_seen date;
