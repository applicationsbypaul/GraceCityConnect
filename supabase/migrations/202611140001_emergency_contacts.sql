begin;

alter table public.members add column emergency_contact jsonb;
alter table public.members add constraint valid_emergency_contact check (
  emergency_contact is null or (
    jsonb_typeof(emergency_contact) = 'object'
    and coalesce(length(btrim(emergency_contact->>'name')) between 1 and 160, false)
    and coalesce(length(btrim(emergency_contact->>'phone')) between 7 and 30, false)
    and coalesce(length(emergency_contact->>'email') <= 254, true)
  )
);

create or replace function public.store_registration(p_id uuid, p_data jsonb, p_dedupe text) returns void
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

create or replace function public.admin_registrations() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare result jsonb;
begin
  perform grace_private.require_admin();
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
    left join public.mailing_addresses a on a.submission_id=s.id;
  return result;
end;
$$;

-- Keep these routines limited to the roles used by the existing intake and admin flows.
revoke all on function public.store_registration(uuid,jsonb,text), public.admin_registrations()
  from public, anon, authenticated, service_role;
grant execute on function public.store_registration(uuid,jsonb,text) to service_role;
grant execute on function public.admin_registrations() to authenticated;
commit;
