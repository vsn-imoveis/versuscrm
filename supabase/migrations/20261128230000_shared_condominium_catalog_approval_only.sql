-- Shared condominium catalog: tenants can read and request changes, but only the platform can write.
alter table public.crm_catalog_change_requests
  drop constraint if exists crm_catalog_change_requests_condominium_no_delete_check;
alter table public.crm_catalog_change_requests
  add constraint crm_catalog_change_requests_condominium_no_delete_check
  check (entity_type <> 'condominium' or action in ('create','update'));

revoke insert, update, delete, truncate, references, trigger
  on table public.condominiums from anon, authenticated;
grant select on table public.condominiums to anon, authenticated;

-- Catalog decisions must go through the platform-admin API.
revoke all on function public.decide_catalog_change_request(uuid, boolean, text)
  from public, anon, authenticated;
