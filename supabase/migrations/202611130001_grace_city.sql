begin;
create schema if not exists grace_private;
revoke all on schema grace_private from public, anon, authenticated;

create table grace_private.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade
);
create table public.submissions (
  id uuid primary key,
  registration_type text not null check (registration_type in ('individual','household')),
  consent_at timestamptz not null default now(),
  guardian_consent boolean not null,
  created_at timestamptz not null default now(),
  dedupe_key text not null check (length(dedupe_key) = 64)
);
create index submissions_dedupe on public.submissions(dedupe_key, created_at);
create index submissions_retention on public.submissions(created_at);
create table public.households (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null unique references public.submissions(id) on delete cascade,
  household_name text not null check (length(household_name) <= 100),
  created_at timestamptz not null default now()
);
create table public.mailing_addresses (
  submission_id uuid primary key references public.submissions(id) on delete cascade,
  address_line1 text not null check (length(address_line1) <= 160),
  address_line2 text not null check (length(address_line2) <= 160),
  city text not null check (length(city) <= 80),
  state text not null check (length(state) <= 40),
  postal_code text not null check (length(postal_code) <= 20)
);
create table public.members (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.submissions(id) on delete cascade,
  household_id uuid references public.households(id) on delete cascade,
  position integer not null check (position between 0 and 19),
  first_name text not null check (length(first_name) between 1 and 80),
  last_name text not null check (length(last_name) between 1 and 80),
  email text not null check (length(email) <= 254),
  phone text not null check (length(phone) <= 30),
  contact_preference text not null check (contact_preference in ('','email','phone')),
  adult_or_minor text not null check (adult_or_minor in ('adult','minor')),
  relationship text not null check (length(relationship) <= 40),
  created_at timestamptz not null default now(),
  unique (submission_id, position),
  check (adult_or_minor = 'adult' or (email = '' and phone = '' and contact_preference = ''))
);
create index members_household on public.members(household_id);
create table public.interest_categories (
  id smallint generated always as identity primary key,
  slug text not null unique,
  display_name text not null,
  sort_order smallint not null,
  is_active boolean not null default true
);
insert into public.interest_categories(slug, display_name, sort_order) values
 ('worship','Worship',1), ('hospitality','Hospitality',2), ('outreach','Outreach',3), ('teaching','Teaching',4),
 ('media-tech','Media / Tech',5), ('service-events','Service / Events',6), ('kids-youth','Kids / Youth',7), ('other','Other',8);
create table public.member_interests (
  member_id uuid references public.members(id) on delete cascade,
  interest_category_id smallint references public.interest_categories(id),
  optional_other_text text not null check (length(optional_other_text) <= 120),
  primary key (member_id, interest_category_id)
);
create table public.household_interests (
  household_id uuid references public.households(id) on delete cascade,
  interest_category_id smallint references public.interest_categories(id),
  optional_other_text text not null check (length(optional_other_text) <= 120),
  primary key (household_id, interest_category_id)
);
create table grace_private.rate_buckets (
  bucket timestamptz primary key,
  requests integer not null
);
alter table grace_private.admin_users enable row level security;
alter table grace_private.rate_buckets enable row level security;
do $$
declare relation text;
begin
  foreach relation in array array['submissions','households','mailing_addresses','members','interest_categories','member_interests','household_interests'] loop
    execute format('alter table public.%I enable row level security',relation);
    execute format('revoke all on public.%I from public, anon, authenticated, service_role',relation);
  end loop;
end;
$$;

create function public.admin_is_listed() returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from grace_private.admin_users where user_id = auth.uid()); $$;

create function grace_private.require_admin() returns void
language plpgsql stable set search_path = ''
as $$
begin
  if (auth.jwt()->>'aal') is distinct from 'aal2' or not public.admin_is_listed() then
    raise exception 'Administrator access denied' using errcode = '42501';
  end if;
end;
$$;

-- The global window avoids storing IP addresses and works across Edge Function instances.
create function public.consume_registration_budget() returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  window_start timestamptz := date_bin('1 minute', statement_timestamp(), '2000-01-01 UTC'::timestamptz);
  accepted integer;
begin
  insert into grace_private.rate_buckets(bucket,requests) values(window_start,1)
    on conflict(bucket) do update set requests = grace_private.rate_buckets.requests + 1
    where grace_private.rate_buckets.requests < 30 returning requests into accepted;
  delete from grace_private.rate_buckets where bucket < window_start - interval '10 minutes';
  return accepted is not null;
end;
$$;

create function public.store_registration(p_id uuid, p_data jsonb, p_dedupe text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  house uuid;
  member uuid;
  person jsonb;
  item jsonb;
  category smallint;
  member_position integer := 0;
  address jsonb := p_data->'address';
begin
  perform pg_advisory_xact_lock(hashtextextended(p_dedupe, 0));
  if exists (select 1 from public.submissions where dedupe_key = p_dedupe and created_at > now() - interval '24 hours') then return; end if;
  insert into public.submissions(id, registration_type, guardian_consent,dedupe_key)
    values(p_id, p_data->>'type', (p_data->>'guardian')::boolean, p_dedupe)
    on conflict(id) do nothing;
  if not found then return; end if;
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
    insert into public.members(submission_id,household_id,position,first_name,last_name,email,phone,contact_preference,adult_or_minor,relationship)
      values(p_id,house,member_position,person->>'first',person->>'last',person->>'email',person->>'phone',person->>'preference',person->>'age',person->>'relationship')
      returning id into member;
    for item in select value from jsonb_array_elements(person->'interests') loop
      select id into strict category from public.interest_categories where slug = item->>'slug' and is_active;
      insert into public.member_interests values(member,category,item->>'text');
    end loop;
    member_position := member_position + 1;
  end loop;
end;
$$;

create function public.admin_registrations() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare result jsonb;
begin
  perform grace_private.require_admin();
  with people as (
    select m.submission_id,m.position,jsonb_build_object(
      'first',m.first_name,'last',m.last_name,'email',m.email,'phone',m.phone,
      'preference',m.contact_preference,'age',m.adult_or_minor,'relationship',m.relationship,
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
    left join public.mailing_addresses a on a.submission_id=s.id;
  return result;
end;
$$;

create function public.admin_delete_registration(p_id uuid) returns boolean
language plpgsql security definer set search_path = ''
as $$
begin
  perform grace_private.require_admin();
  delete from public.submissions where id=p_id;
  return found;
end;
$$;

revoke all on function grace_private.require_admin() from public,anon,authenticated,service_role;
revoke all on function public.consume_registration_budget(),public.store_registration(uuid,jsonb,text),
  public.admin_is_listed(),public.admin_registrations(),public.admin_delete_registration(uuid)
  from public,anon,authenticated,service_role;
grant execute on function public.consume_registration_budget(),public.store_registration(uuid,jsonb,text) to service_role;
grant execute on function public.admin_is_listed(),public.admin_registrations(),public.admin_delete_registration(uuid) to authenticated;
commit;
