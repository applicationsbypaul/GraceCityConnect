begin;

do $$
begin
  if exists (
    select 1 from grace_private.registration_owners group by user_id having count(*) > 1
  ) then
    raise exception 'Some accounts own multiple registrations. Review existing owner links before applying this migration; no records have been changed.';
  end if;
end;
$$;

create unique index registration_owners_one_per_user on grace_private.registration_owners(user_id);

create function public.create_member_registration(p_id uuid, p_user uuid, p_data jsonb, p_dedupe text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  verified_email text;
  existing_id uuid;
begin
  -- Serialize creation and receipt claims for the same verified account.
  select lower(trim(email)) into verified_email from auth.users
    where id=p_user and email_confirmed_at is not null for update;
  if verified_email is null or lower(trim(p_data#>>'{primary,email}')) is distinct from verified_email then
    raise exception 'Verified primary email required' using errcode='42501';
  end if;
  select submission_id into existing_id from grace_private.registration_owners where user_id=p_user;
  if existing_id is not null then
    if existing_id=p_id and exists(select 1 from public.submissions where id=p_id and dedupe_key=p_dedupe) then
      return 'saved';
    end if;
    return 'account_exists';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_dedupe, 0));
  if exists(select 1 from public.submissions where dedupe_key=p_dedupe and created_at>now()-interval '24 hours') then
    return 'not_created';
  end if;
  insert into public.submissions(id,registration_type,guardian_consent,dedupe_key)
    values(p_id,p_data->>'type',(p_data->>'guardian')::boolean,p_dedupe)
    on conflict(id) do nothing;
  if not found then return 'not_created'; end if;
  perform grace_private.write_registration(p_id,p_data);
  insert into grace_private.registration_owners(submission_id,user_id) values(p_id,p_user);
  return 'saved';
end;
$$;

create or replace function public.claim_registration(p_id uuid, p_token text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  verified_email text;
  current_owner uuid;
begin
  select lower(trim(email)) into verified_email from auth.users
    where id=auth.uid() and email_confirmed_at is not null for update;
  if verified_email is null or p_token is null or length(p_token)<>64 then
    raise exception 'Registration link denied' using errcode='42501';
  end if;
  perform 1 from public.submissions where id=p_id for update;
  select user_id into current_owner from grace_private.registration_owners where submission_id=p_id;
  if current_owner=auth.uid() then return; end if;
  if current_owner is not null or not exists (
    select 1 from grace_private.registration_claims c join public.members m on m.submission_id=c.submission_id and m.position=0
    where c.submission_id=p_id and c.expires_at>now()
      and c.token_hash=encode(sha256(convert_to(p_token,'UTF8')),'hex')
      and lower(trim(m.email))=verified_email
  ) then raise exception 'Registration link denied' using errcode='42501'; end if;
  if exists(select 1 from grace_private.registration_owners where user_id=auth.uid()) then
    raise exception 'Account already has a registration' using errcode='23505';
  end if;
  insert into grace_private.registration_owners(submission_id,user_id) values(p_id,auth.uid());
  delete from grace_private.registration_claims where submission_id=p_id;
end;
$$;

create or replace function public.update_member_registration(p_id uuid, p_user uuid, p_data jsonb, p_dedupe text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  original_type text;
  verified_email text;
begin
  select registration_type into original_type from public.submissions where id=p_id for update;
  if not exists(select 1 from grace_private.registration_owners where submission_id=p_id and user_id=p_user) then
    return false;
  end if;
  select lower(trim(email)) into verified_email from auth.users where id=p_user and email_confirmed_at is not null;
  if verified_email is null or lower(trim(p_data#>>'{primary,email}')) is distinct from verified_email then
    return false;
  end if;
  if original_type is distinct from p_data->>'type'
    and not (original_type='individual' and p_data->>'type'='household') then
    return false;
  end if;
  perform grace_private.write_registration(p_id,p_data);
  update public.submissions set registration_type=p_data->>'type',guardian_consent=(p_data->>'guardian')::boolean,
    consent_at=now(),updated_at=now(),dedupe_key=p_dedupe where id=p_id;
  return true;
end;
$$;

revoke all on function public.create_member_registration(uuid,uuid,jsonb,text) from public,anon,authenticated,service_role;
grant execute on function public.create_member_registration(uuid,uuid,jsonb,text) to service_role;
commit;
