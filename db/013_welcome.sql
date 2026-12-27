-- 처음 가입한 사람에게 사용법과 연습용 할 일을 한 번만 보여 주기 위한 표시. 이미 쓰던 사람은 본 것으로 둔다
alter table public.user_settings add column if not exists welcomed_at timestamptz;
update public.user_settings set welcomed_at = now() where welcomed_at is null;
