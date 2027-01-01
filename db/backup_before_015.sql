-- db/015 적용 전 백업. 같은 DB 안의 잠긴 스키마에 public 의 모든 표와 정의를 복사한다. 이미 있으면 덮어쓰지 않고 멈춘다
begin isolation level repeatable read;
create schema backup_20270101;
revoke all on schema backup_20270101 from public, anon, authenticated;

create table backup_20270101._counts (name text primary key, source bigint, copy bigint);
do $$
declare
  t text;
  a bigint;
  b bigint;
begin
  for t in
    select c.relname from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p') order by 1
  loop
    execute format('create table backup_20270101.%I as table public.%I', t, t);
    execute format('select count(*) from public.%I', t) into a;
    execute format('select count(*) from backup_20270101.%I', t) into b;
    insert into backup_20270101._counts values (t, a, b);
  end loop;
end $$;

create table backup_20270101._functions as
  select p.oid::regprocedure::text as name, pg_get_functiondef(p.oid) as def, p.proacl::text as acl
  from pg_proc p
  where p.pronamespace = 'public'::regnamespace and p.prokind in ('f', 'p')
    and not exists (select 1 from pg_depend d where d.classid = 'pg_proc'::regclass and d.objid = p.oid and d.deptype = 'e');
create table backup_20270101._triggers as
  select t.tgrelid::regclass::text as on_table, t.tgname::text as name, pg_get_triggerdef(t.oid) as def
  from pg_trigger t join pg_class c on c.oid = t.tgrelid
  where not t.tgisinternal and (c.relnamespace = 'public'::regnamespace
    or t.tgfoid in (select oid from pg_proc where pronamespace = 'public'::regnamespace));
create table backup_20270101._policies as select * from pg_policies where schemaname = 'public';
create table backup_20270101._indexes as select * from pg_indexes where schemaname = 'public';
create table backup_20270101._constraints as
  select conrelid::regclass::text as on_table, conname::text as name, pg_get_constraintdef(oid) as def
  from pg_constraint where connamespace = 'public'::regnamespace and conrelid <> 0;
create table backup_20270101._columns as
  select c.relname::text as on_table, a.attnum, a.attname::text as name, format_type(a.atttypid, a.atttypmod) as type,
    a.attnotnull as not_null, pg_get_expr(d.adbin, d.adrelid) as default_value, c.relacl::text as acl, c.relrowsecurity as rls
  from pg_class c join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
  left join pg_attrdef d on d.adrelid = c.oid and d.adnum = a.attnum
  where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p');

revoke all on all tables in schema backup_20270101 from public, anon, authenticated;
commit;

select name, source, copy, source = copy as ok from backup_20270101._counts
union all select '함수', null, count(*), true from backup_20270101._functions
union all select '트리거', null, count(*), true from backup_20270101._triggers
order by 1;
