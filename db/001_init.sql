-- 열거형
create type public.task_status as enum ('todo', 'done', 'dropped');
create type public.task_event_type as enum ('rollover', 'backlog', 'drop', 'edit', 'done', 'reopen');

-- 장기 목표
create table public.goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null,
  status text not null default 'active' check (status in ('active', 'archived')),
  created_at timestamptz not null default now()
);

-- 단기 계획
create table public.projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  goal_id uuid references public.goals(id) on delete set null,
  title text not null,
  status text not null default 'active' check (status in ('active', 'archived')),
  created_at timestamptz not null default now()
);

-- 할 일 (날짜 3종 중 최대 1개만 값 보유, 모두 null이면 백로그)
-- target_week = 해당 주 월요일 날짜, target_month = 해당 월 1일 날짜
create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  project_id uuid references public.projects(id) on delete set null,
  title text not null,
  status public.task_status not null default 'todo',
  scheduled_date date,
  target_week date,
  target_month date,
  rollover_count integer not null default 0,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint tasks_single_time_bucket check (num_nonnulls(scheduled_date, target_week, target_month) <= 1)
);

-- 이월/보류/포기/수정 이력 (회고 통계용)
create table public.task_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  task_id uuid not null references public.tasks(id) on delete cascade,
  type public.task_event_type not null,
  reason text,
  event_date date not null,
  created_at timestamptz not null default now()
);

-- 출석 기록 (스트릭은 이 테이블에서 계산)
create table public.checkins (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  date date not null,
  kind text not null check (kind in ('cleanup', 'confirm_empty')),
  created_at timestamptz not null default now(),
  primary key (user_id, date)
);

-- 사용자 설정 (하루 시작 시각 기본 02시)
create table public.user_settings (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  day_start_hour integer not null default 2 check (day_start_hour between 0 and 23)
);

-- 인덱스
create index tasks_user_scheduled_idx on public.tasks (user_id, scheduled_date);
create index tasks_user_status_idx on public.tasks (user_id, status);
create index tasks_project_idx on public.tasks (project_id);
create index task_events_task_idx on public.task_events (task_id);
create index task_events_user_date_idx on public.task_events (user_id, event_date);

-- updated_at 자동 갱신
create function public.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end $$;

create trigger tasks_set_updated_at before update on public.tasks
for each row execute function public.set_updated_at();

-- 가입 시 user_settings 자동 생성
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.user_settings (user_id) values (new.id);
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
for each row execute function public.handle_new_user();

-- RLS: 본인 데이터만 접근
alter table public.goals enable row level security;
alter table public.projects enable row level security;
alter table public.tasks enable row level security;
alter table public.task_events enable row level security;
alter table public.checkins enable row level security;
alter table public.user_settings enable row level security;

create policy "own rows" on public.goals for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own rows" on public.projects for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own rows" on public.tasks for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own rows" on public.task_events for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own rows" on public.checkins for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own rows" on public.user_settings for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- 실시간 동기화 대상
alter publication supabase_realtime add table public.tasks, public.checkins, public.goals, public.projects;
