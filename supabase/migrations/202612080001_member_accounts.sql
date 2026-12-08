begin;

create table grace_private.registration_owners (
  submission_id uuid primary key references public.submissions(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  linked_at timestamptz not null default now()
);
create index registration_owners_user on grace_private.registration_owners(user_id);
create table grace_private.registration_claims (
  submission_id uuid primary key references public.submissions(id) on delete cascade,
  token_hash text not null check (length(token_hash)=64),
  expires_at timestamptz not null default now() + interval '24 hours'
);
alter table grace_private.registration_owners enable row level security;
alter table grace_private.registration_claims enable row level security;
revoke all on grace_private.registration_owners, grace_private.registration_claims from public, anon, authenticated, service_role;
alter table public.submissions add column updated_at timestamptz not null default now();

-- Used only by service-role routines after server-side registration validation.
create function grace_private.write_registration(p_id uuid, p_data jsonb) returns void
language plpgsql set search_path = '' as $$
declare
  house uuid;
  member uuid;
  person jsonb;
  item jsonb;
  category smallint;
  member_position integer := 0;
  address jsonb := p_data->'address';
begin
  delete from public.members where submission_id=p_id;
  delete from public.households where submission_id=p_id;
  delete from public.mailing_addresses where submission_id=p_id;
  if address <> '{"line1":"","line2":"","city":"","state":"","zip":""}'::jsonb then
    insert into public.mailing_addresses values (p_id,address->>'line1',address->>'line2',address->>'city',address->>'state',address->>'zip');
  end if;
  if p_data->>'type' = 'household' then
    insert into public.households(submission_id, household_name) values(p_id,p_data->>'label') returning id into house;
    for item in select value from jsonb_array_elements(p_data->'interests') loop
      select id into strict category from public.interest_categories where slug = item->>'slug' and is_active;
      insert into public.household_interests values(house,category,item->>'text');
    end loop;
  end if;
  for person in select value from jsonb_array_elements(jsonb_build_array(p_data->'primary') || (p_data->'members')) loop
    insert into public.members(submission_id,household_id,position,first_name,last_name,email,phone,contact_preference,adult_or_minor,relationship,emergency_contact)
      values(p_id,house,member_position,person->>'first',person->>'last',person->>'email',person->>'phone',person->>'preference',person->>'age',person->>'relationship',nullif(person->'emergencyContact','null'::jsonb))
      returning id into member;
    for item in select value from jsonb_array_elements(person->'interests') loop
      select id into strict category from public.interest_categories where slug = item->>'slug' and is_active;
      insert into public.member_interests values(member,category,item->>'text');
    end loop;
    member_position := member_position + 1;
  end loop;
end;
$$;

create function grace_private.read_registrations(p_id uuid default null) returns jsonb
language plpgsql stable set search_path = '' as $$
declare result jsonb;
begin
  with people as (
    select m.submission_id,m.position,jsonb_build_object(
      'first',m.first_name,'last',m.last_name,'email',m.email,'phone',m.phone,
      'emergencyContact',m.emergency_contact,'preference',m.contact_preference,'age',m.adult_or_minor,'relationship',m.relationship,
      'interests',coalesce((select jsonb_agg(jsonb_build_object('slug',c.slug,'text',i.optional_other_text) order by c.sort_order)
        from public.member_interests i join public.interest_categories c on c.id=i.interest_category_id where i.member_id=m.id),'[]'::jsonb)
    ) as person from public.members m
  )
  select coalesce(jsonb_agg(jsonb_build_object('id',s.id,'created_at',s.created_at,'registration',jsonb_build_object(
    'type',s.registration_type,'label',coalesce(h.household_name,''),'consent',true,'guardian',s.guardian_consent,
    'address',jsonb_build_object('line1',coalesce(a.address_line1,''),'line2',coalesce(a.address_line2,''),'city',coalesce(a.city,''),'state',coalesce(a.state,''),'zip',coalesce(a.postal_code,'')),
    'primary',(select person from people where submission_id=s.id and position=0),
    'members',coalesce((select jsonb_agg(person order by position) from people where submission_id=s.id and position>0),'[]'::jsonb),
    'interests',coalesce((select jsonb_agg(jsonb_build_object('slug',c.slug,'text',i.optional_other_text) order by c.sort_order)
      from public.household_interests i join public.interest_categories c on c.id=i.interest_category_id where i.household_id=h.id),'[]'::jsonb)
  )) order by s.created_at desc),'[]'::jsonb) into result
  from public.submissions s left join public.households h on h.submission_id=s.id
    left join public.mailing_addresses a on a.submission_id=s.id
  where p_id is null or s.id=p_id;
  return result;
end;
$$;

create or replace function public.admin_registrations() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform grace_private.require_admin();
  return grace_private.read_registrations();
end;
$$;

create function public.issue_registration_claim(p_id uuid, p_dedupe text, p_hash text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  -- A duplicate suppressed under a different request ID cannot claim an existing record.
  perform 1 from public.submissions s join public.members m on m.submission_id=s.id and m.position=0
    where s.id=p_id and s.dedupe_key=p_dedupe and s.created_at > now()-interval '24 hours'
    and m.email<>'' and not exists(select 1 from grace_private.registration_owners where submission_id=p_id)
    for update of s;
  if not found then return false; end if;
  insert into grace_private.registration_claims(submission_id,token_hash) values(p_id,p_hash)
    on conflict(submission_id) do nothing;
  return exists(select 1 from grace_private.registration_claims where submission_id=p_id and token_hash=p_hash and expires_at>now());
end;
$$;

create function public.claim_registration(p_id uuid, p_token text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  verified_email text;
  current_owner uuid;
begin
  select lower(email) into verified_email from auth.users where id=auth.uid() and email_confirmed_at is not null;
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
    and lower(m.email)=verified_email
  ) then raise exception 'Registration link denied' using errcode='42501'; end if;
  insert into grace_private.registration_owners(submission_id,user_id) values(p_id,auth.uid());
  delete from grace_private.registration_claims where submission_id=p_id;
end;
$$;

create function public.member_registrations() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare result jsonb;
begin
  if auth.uid() is null then raise exception 'Sign in required' using errcode='42501'; end if;
  select coalesce(jsonb_agg(record),'[]'::jsonb) into result
    from grace_private.registration_owners o
    cross join lateral jsonb_array_elements(grace_private.read_registrations(o.submission_id)) record
    where o.user_id=auth.uid();
  return result;
end;
$$;

create function public.update_member_registration(p_id uuid, p_user uuid, p_data jsonb, p_dedupe text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.submissions where id=p_id for update;
  if not exists(select 1 from grace_private.registration_owners where submission_id=p_id and user_id=p_user) then
    return false;
  end if;
  if (select registration_type from public.submissions where id=p_id) is distinct from p_data->>'type' then
    return false;
  end if;
  perform grace_private.write_registration(p_id,p_data);
  update public.submissions set guardian_consent=(p_data->>'guardian')::boolean,
    consent_at=now(), updated_at=now(), dedupe_key=p_dedupe where id=p_id;
  return true;
end;
$$;

revoke all on function grace_private.write_registration(uuid,jsonb), grace_private.read_registrations(uuid),
  public.issue_registration_claim(uuid,text,text), public.claim_registration(uuid,text),
  public.member_registrations(), public.update_member_registration(uuid,uuid,jsonb,text)
  from public,anon,authenticated,service_role;
grant execute on function public.issue_registration_claim(uuid,text,text), public.update_member_registration(uuid,uuid,jsonb,text) to service_role;
grant execute on function public.claim_registration(uuid,text), public.member_registrations() to authenticated;
commit;
