-- Attribute each new launch to the authenticated CRM member who registered it.
alter table public.crm_launches
  add column if not exists created_by uuid references auth.users(id) on delete set null;

alter table public.crm_launches
  alter column created_by set default auth.uid();

create index if not exists crm_launches_created_by_idx
  on public.crm_launches (created_by)
  where created_by is not null;

-- Expose only the WhatsApp number needed for the contact CTA of a published launch.
-- The creator's profile phone is preferred; the company WhatsApp remains the fallback
-- for older launches that predate creator tracking or profiles without a phone.
create or replace function public.get_public_launch_contact_phone(
  p_slug text,
  p_launch_id uuid
)
returns text
language sql
stable
security definer
set search_path = ''
as $function$
  select coalesce(
    nullif(regexp_replace(coalesce(p.phone, ''), '[^0-9]', '', 'g'), ''),
    nullif(regexp_replace(coalesce(c.whatsapp, c.contact_phone, ''), '[^0-9]', '', 'g'), '')
  )
  from public.crm_launches l
  join public.crm_companies c on c.id = l.company_id
  left join public.profiles p on p.id = l.created_by
  where l.id = p_launch_id
    and c.slug = lower(trim(p_slug))
    and c.status = 'active'
    and l.published = true
  limit 1;
$function$;

revoke all on function public.get_public_launch_contact_phone(text, uuid) from public;
grant execute on function public.get_public_launch_contact_phone(text, uuid) to anon, authenticated;
