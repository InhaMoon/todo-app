-- 1) 이월 이력에 이동 전/후 날짜 기록 (어제 칸에 "오늘로 이월됨" 표시용)
alter table public.task_events
  add column if not exists from_date date,
  add column if not exists to_date date;

-- 2) 계획 위계/기간 확장: 일·주·월·년·인생 단위, 상위-하위, 선행 계획
alter table public.tasks
  add column if not exists parent_id uuid references public.tasks(id) on delete set null,
  add column if not exists scale text not null default 'day',
  add column if not exists target_year date,
  add column if not exists life_stage text,
  add column if not exists after_id uuid references public.tasks(id) on delete set null,
  add column if not exists sort_order double precision not null default 0;

alter table public.tasks drop constraint if exists tasks_scale_check;
alter table public.tasks add constraint tasks_scale_check
  check (scale in ('day', 'week', 'month', 'year', 'life'));

alter table public.tasks drop constraint if exists tasks_single_time_bucket;
alter table public.tasks add constraint tasks_single_time_bucket
  check (num_nonnulls(scheduled_date, target_week, target_month, target_year) <= 1);

create index if not exists tasks_parent_idx on public.tasks (parent_id);
create index if not exists tasks_scale_idx on public.tasks (user_id, scale);
