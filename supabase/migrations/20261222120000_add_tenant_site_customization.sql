-- Tenant-isolated visual customization for each public client website.
alter table public.crm_companies
  add column if not exists site_customization jsonb not null
  default jsonb_build_object(
    'layout', 'classic',
    'palette', 'navy-gold',
    'font', 'modern',
    'texts', '{}'::jsonb,
    'colors', '{}'::jsonb
  );

comment on column public.crm_companies.site_customization is
  'Tenant-owned public website appearance settings. Never shared across companies.';

-- The existing crm_companies UPDATE RLS policy continues to enforce
-- company membership/role. Grant only the new column to authenticated users;
-- RLS remains the authorization boundary for the tenant row.
revoke update (site_customization) on table public.crm_companies from authenticated;
