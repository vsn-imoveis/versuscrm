alter table public.crm_companies
  add column if not exists asaas_sync_enabled boolean not null default false;
