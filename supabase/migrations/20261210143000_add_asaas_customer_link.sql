alter table public.crm_companies
  add column if not exists asaas_customer_id text;

create unique index if not exists crm_companies_asaas_customer_id_unique
  on public.crm_companies (asaas_customer_id)
  where asaas_customer_id is not null;
