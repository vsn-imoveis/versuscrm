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
