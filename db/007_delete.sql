-- 삭제한 할 일: 10초 동안 되돌릴 수 있게 표시만 하고, 그 뒤 앱이 완전히 지운다
alter table public.tasks add column if not exists deleted_at timestamptz;
