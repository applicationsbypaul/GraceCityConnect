-- Run as postgres on disposable staging after all migrations. Fixtures roll back.
begin;
insert into auth.users(id,email,email_confirmed_at) values
 ('00000000-0000-4000-8000-000000000101','casey@example.invalid',now()),
 ('00000000-0000-4000-8000-000000000102','other@example.invalid',now()),
 ('00000000-0000-4000-8000-000000000103','unverified@example.invalid',null);
select set_config('test.registration', $json${
 "type":"household","label":"Example Household","consent":true,"guardian":true,
 "address":{"line1":"","line2":"","city":"","state":"","zip":""},"interests":[{"slug":"hospitality","text":""}],
 "primary":{"first":"Casey","last":"Example","email":"casey@example.invalid","phone":"","preference":"email","age":"adult","relationship":"Primary","interests":[],"emergencyContact":{"name":"Sam Example","phone":"5155550100","email":""}},
 "members":[{"first":"Riley","last":"Example","email":"","phone":"","preference":"","age":"minor","relationship":"Child","interests":[{"slug":"kids-youth","text":""}]}]
}$json$,true);
set local role service_role;
select public.store_registration('00000000-0000-4000-8000-000000000110',current_setting('test.registration')::jsonb,repeat('c',64));
do $$ begin
  if not public.issue_registration_claim('00000000-0000-4000-8000-000000000110',repeat('c',64),encode(sha256(convert_to(repeat('b',64),'UTF8')),'hex')) then raise exception 'Receipt not issued'; end if;
  if public.issue_registration_claim('00000000-0000-4000-8000-000000000111',repeat('c',64),repeat('e',64)) then raise exception 'Wrong ID got receipt'; end if;
  if public.update_member_registration('00000000-0000-4000-8000-000000000110','00000000-0000-4000-8000-000000000102',current_setting('test.registration')::jsonb,repeat('d',64)) then raise exception 'Unowned update accepted'; end if;
end $$;

set local role anon;
do $$ begin
  begin perform public.member_registrations(); raise exception 'Anonymous read accepted'; exception when insufficient_privilege then null; end;
  begin perform public.claim_registration('00000000-0000-4000-8000-000000000110',repeat('b',64)); raise exception 'Anonymous claim accepted'; exception when insufficient_privilege then null; end;
end $$;

-- Match the unverified mailbox so this assertion specifically checks confirmation.
reset role;
update public.members set email='unverified@example.invalid'
where submission_id='00000000-0000-4000-8000-000000000110' and position=0;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000103","aal":"aal1"}',true);
do $$ begin
  begin perform public.claim_registration('00000000-0000-4000-8000-000000000110',repeat('b',64)); raise exception 'Unverified email accepted'; exception when insufficient_privilege then null; end;
end $$;
reset role;
update public.members set email='casey@example.invalid'
where submission_id='00000000-0000-4000-8000-000000000110' and position=0;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000102","aal":"aal1"}',true);
do $$ begin
  if public.member_registrations()<>'[]'::jsonb then raise exception 'Other member can read'; end if;
  begin perform public.claim_registration('00000000-0000-4000-8000-000000000110',repeat('b',64)); raise exception 'Wrong email accepted'; exception when insufficient_privilege then null; end;
  begin perform public.update_member_registration('00000000-0000-4000-8000-000000000110','00000000-0000-4000-8000-000000000101',current_setting('test.registration')::jsonb,repeat('d',64)); raise exception 'Member can impersonate owner via service RPC'; exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000101","aal":"aal1"}',true);
do $$ begin
  begin perform public.claim_registration('00000000-0000-4000-8000-000000000110',repeat('x',64)); raise exception 'Wrong receipt accepted'; exception when insufficient_privilege then null; end;
end $$;
reset role;
update grace_private.registration_claims set expires_at=now()-interval '1 second' where submission_id='00000000-0000-4000-8000-000000000110';
set local role authenticated;
do $$ begin
  begin perform public.claim_registration('00000000-0000-4000-8000-000000000110',repeat('b',64)); raise exception 'Expired receipt accepted'; exception when insufficient_privilege then null; end;
end $$;
reset role;
update grace_private.registration_claims set expires_at=now()+interval '1 hour' where submission_id='00000000-0000-4000-8000-000000000110';
set local role authenticated;
select public.claim_registration('00000000-0000-4000-8000-000000000110',repeat('b',64));
do $$ declare result jsonb := public.member_registrations(); begin
  if jsonb_array_length(result)<>1 or result#>>'{0,registration,primary,emergencyContact,name}' is distinct from 'Sam Example'
    or result#>>'{0,registration,members,0,interests,0,slug}' is distinct from 'kids-youth' then raise exception 'Owner data incomplete'; end if;
  begin perform public.admin_registrations(); raise exception 'Member gained admin access'; exception when insufficient_privilege then null; end;
  begin perform * from public.members; raise exception 'Member has direct table access'; exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000102","aal":"aal1"}',true);
do $$ begin
  if public.member_registrations()<>'[]'::jsonb then raise exception 'Other member can read owner data'; end if;
  begin perform public.claim_registration('00000000-0000-4000-8000-000000000110',repeat('b',64)); raise exception 'Ownership stolen'; exception when insufficient_privilege then null; end;
end $$;
set local role service_role;
do $$ begin
  if not public.update_member_registration('00000000-0000-4000-8000-000000000110','00000000-0000-4000-8000-000000000101',jsonb_set(current_setting('test.registration')::jsonb,'{label}','"Updated Household"'),repeat('d',64)) then raise exception 'Owner update failed'; end if;
end $$;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000101","aal":"aal1"}',true);
do $$ begin
  if public.member_registrations()#>>'{0,registration,label}' is distinct from 'Updated Household' then raise exception 'Updated data not returned'; end if;
end $$;
reset role;
delete from public.submissions where id='00000000-0000-4000-8000-000000000110';
do $$ begin
  if exists(select 1 from grace_private.registration_owners where submission_id='00000000-0000-4000-8000-000000000110') then raise exception 'Owner not deleted'; end if;
end $$;
rollback;
