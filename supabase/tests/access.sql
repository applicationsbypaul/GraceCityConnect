-- Run as postgres on a disposable database. All fixtures are rolled back.
begin;
insert into auth.users(id,email) values
 ('00000000-0000-4000-8000-000000000001','approved@example.invalid'),
 ('00000000-0000-4000-8000-000000000002','unapproved@example.invalid');
insert into grace_private.admin_users values ('00000000-0000-4000-8000-000000000001');

set local role service_role;
select public.store_registration(
 '00000000-0000-4000-8000-000000000010',
 '{"type":"household","label":"Example Household","guardian":true,"address":{"line1":"123 Example Rd","line2":"","city":"","state":"","zip":""},
 "interests":[{"slug":"hospitality","text":""}],
 "primary":{"first":"Casey","last":"Example","emergencyContact":{"name":"Sam Example","phone":"5155550100","email":""},"email":"casey@example.invalid","phone":"","preference":"email","age":"adult","relationship":"Primary","interests":[{"slug":"outreach","text":""}]},
 "members":[{"first":"Riley","last":"Example","emergencyContact":{"name":"Sam Example","phone":"5155550100","email":""},"email":"","phone":"","preference":"","age":"minor","relationship":"Child","interests":[{"slug":"kids-youth","text":""}]},
 {"first":"Kelly","last":"Example","email":"","phone":"","preference":"","age":"adult","relationship":"Sibling","interests":[{"slug":"worship","text":""}]},
 {"first":"Jamie","last":"Example","email":"","phone":"","preference":"","age":"adult","relationship":"Parent","interests":[{"slug":"teaching","text":""}]}]}'::jsonb,
 repeat('a',64));
select public.store_registration('00000000-0000-4000-8000-000000000011','{}'::jsonb,repeat('a',64));
do $$
begin
  for i in 1..30 loop
    if not public.consume_registration_budget() then raise exception 'Budget exhausted early'; end if;
  end loop;
  if public.consume_registration_budget() then raise exception 'Budget failed to throttle'; end if;
end;
$$;

set local role anon;
do $$
declare table_name text;
begin
  foreach table_name in array array['submissions','households','mailing_addresses','members','interest_categories','member_interests','household_interests'] loop
    if has_table_privilege('public.'||table_name,'SELECT,INSERT,UPDATE,DELETE') then raise exception 'Anonymous table grant'; end if;
    begin execute format('select * from public.%I',table_name); raise exception 'Anonymous read succeeded'; exception when insufficient_privilege then null; end;
  end loop;
  begin perform public.admin_registrations(); raise exception 'Anonymous list succeeded'; exception when insufficient_privilege then null; end;
  begin perform public.admin_delete_registration('00000000-0000-4000-8000-000000000010'); raise exception 'Anonymous delete succeeded'; exception when insufficient_privilege then null; end;
  begin perform public.store_registration('00000000-0000-4000-8000-000000000010','{}',repeat('a',64)); raise exception 'Anonymous write succeeded'; exception when insufficient_privilege then null; end;
end;
$$;

set local role authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000002","aal":"aal2"}',true);
do $$
begin
  if public.admin_is_listed() then raise exception 'Unapproved account listed'; end if;
  begin perform public.admin_registrations(); raise exception 'Unapproved list succeeded'; exception when insufficient_privilege then null; end;
  begin perform public.admin_delete_registration('00000000-0000-4000-8000-000000000010'); raise exception 'Unapproved delete succeeded'; exception when insufficient_privilege then null; end;
  begin perform public.store_registration('00000000-0000-4000-8000-000000000010','{}',repeat('a',64)); raise exception 'Authenticated public write succeeded'; exception when insufficient_privilege then null; end;
end;
$$;

select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000001","aal":"aal1"}',true);
do $$
begin
  if not public.admin_is_listed() then raise exception 'Approved account missing'; end if;
  begin perform public.admin_registrations(); raise exception 'Password-only list succeeded'; exception when insufficient_privilege then null; end;
  begin perform public.admin_delete_registration('00000000-0000-4000-8000-000000000010'); raise exception 'Password-only delete succeeded'; exception when insufficient_privilege then null; end;
end;
$$;

select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000001","aal":"aal2"}',true);
do $$
declare data jsonb := public.admin_registrations();
begin
  if jsonb_array_length(data) <> 1
    or data #>> '{0,registration,interests,0,slug}' is distinct from 'hospitality'
    or data #>> '{0,registration,primary,emergencyContact,name}' is distinct from 'Sam Example'
    or data #>> '{0,registration,members,0,emergencyContact,phone}' is distinct from '5155550100'
    or data #>> '{0,registration,members,1,emergencyContact,name}' is not null
    or data #>> '{0,registration,primary,interests,0,slug}' is distinct from 'outreach'
    or data #>> '{0,registration,members,0,interests,0,slug}' is distinct from 'kids-youth'
    or data #>> '{0,registration,members,1,interests,0,slug}' is distinct from 'worship'
    or data #>> '{0,registration,members,2,interests,0,slug}' is distinct from 'teaching'
  then raise exception 'Stored registration or interest mapping differs'; end if;
  if not public.admin_delete_registration('00000000-0000-4000-8000-000000000010') then raise exception 'Approved delete failed'; end if;
  begin perform * from public.members; raise exception 'Admin has direct table grants'; exception when insufficient_privilege then null; end;
end;
$$;
reset role;
do $$
begin
  if exists(select from public.members) or exists(select from public.mailing_addresses) or exists(select from public.member_interests)
    or exists(select from public.household_interests) or exists(select from public.households) or exists(select from public.submissions)
  then raise exception 'Dependent records remain'; end if;
end;
$$;
rollback;
