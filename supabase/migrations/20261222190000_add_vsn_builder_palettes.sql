-- Permite no Versus as mesmas referências de construtoras disponíveis no configurador VSN.
create or replace function public.save_tenant_site_customization(
  p_company_id uuid,
  p_customization jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode='42501';
  end if;

  if not exists (
    select 1
    from public.crm_memberships m
    where m.company_id = p_company_id
      and m.user_id = auth.uid()
      and m.role in ('owner', 'admin')
  ) then
    raise exception 'Only tenant owners and admins can customize the site' using errcode='42501';
  end if;

  if jsonb_typeof(p_customization) <> 'object' then
    raise exception 'Invalid customization payload' using errcode='22023';
  end if;

  if coalesce(p_customization->>'palette', 'navy-gold') not in (
    'navy-gold',
    'cyrela',
    'eztec',
    'tegra',
    'even',
    'lavvi',
    'lindenberg',
    'mitre',
    'helbor'
  ) then
    raise exception 'Invalid palette' using errcode='22023';
  end if;

  if coalesce(p_customization->>'font', 'modern') not in (
    'modern',
    'classic',
    'editorial',
    'minimal'
  ) then
    raise exception 'Invalid font' using errcode='22023';
  end if;

  update public.crm_companies
  set site_customization = jsonb_build_object(
    'palette', coalesce(p_customization->>'palette', 'navy-gold'),
    'font', coalesce(p_customization->>'font', 'modern')
  ),
  updated_at = now()
  where id = p_company_id;

  if not found then
    raise exception 'Company not found' using errcode='P0002';
  end if;
end;
$$;

revoke all on function public.save_tenant_site_customization(uuid, jsonb) from public, anon;
grant execute on function public.save_tenant_site_customization(uuid, jsonb) to authenticated;
