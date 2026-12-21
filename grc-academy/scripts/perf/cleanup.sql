-- Remove the performance test organization and its accounts (LOCAL ONLY).
\set ON_ERROR_STOP on
begin;
delete from public.organizations where id = 'e0000000-0000-4000-a000-000000000000';
delete from auth.users where email like '%@perf.example.test';
commit;
