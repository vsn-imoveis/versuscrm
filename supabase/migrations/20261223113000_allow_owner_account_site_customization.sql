create or replace function public.save_tenant_site_customization(
  p_company_id uuid,
  p_customization jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_colors jsonb;
  v_color record;
  v_authorized boolean;
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  select (
    exists (
      select 1 from public.crm_memberships m
      where m.company_id = p_company_id
        and m.user_id = auth.uid()
        and m.role in ('owner', 'admin')
    )
    or exists (
      select 1 from public.crm_owner_accounts oa
      where oa.company_id = p_company_id
        and oa.user_id = auth.uid()
        and oa.status = 'active'
    )
  ) into v_authorized;

  if not v_authorized then
    raise exception 'Only active tenant owners and admins can customize the site' using errcode = '42501';
  end if;

  if jsonb_typeof(p_customization) is distinct from 'object' then
    raise exception 'Invalid customization payload' using errcode = '22023';
  end if;

  if coalesce(p_customization->>'layout', 'classic') not in ('classic', 'editorial', 'premium', 'modern') then
    raise exception 'Invalid layout' using errcode = '22023';
  end if;

  if coalesce(p_customization->>'palette', 'navy-gold') not in (
    'navy-gold', 'green-bronze', 'graphite-copper', 'slate-terracotta',
    'burgundy-gold', 'cyrela', 'eztec', 'tegra', 'even', 'lavvi',
    'lindenberg', 'mitre', 'helbor'
  ) then
    raise exception 'Invalid palette' using errcode = '22023';
  end if;

  if coalesce(p_customization->>'font', 'modern') not in ('modern', 'classic', 'editorial', 'minimal') then
    raise exception 'Invalid font' using errcode = '22023';
  end if;

  v_colors := coalesce(p_customization->'colors', '{}'::jsonb);
  if jsonb_typeof(v_colors) is distinct from 'object' then
    raise exception 'Invalid customization colors' using errcode = '22023';
  end if;

  for v_color in select key, value from jsonb_each(v_colors)
  loop
    if v_color.key not in ('primary', 'secondary', 'accent', 'background', 'surface', 'text')
       or jsonb_typeof(v_color.value) is distinct from 'string'
       or v_color.value #>> '{}' !~ '^#[0-9A-Fa-f]{6}$' then
      raise exception 'Invalid customization color: %', v_color.key using errcode = '22023';
    end if;
  end loop;

  if p_customization ? 'site_texts'
     and jsonb_typeof(p_customization->'site_texts') is distinct from 'object' then
    raise exception 'Invalid customization texts' using errcode = '22023';
  end if;

  update public.crm_companies
  set site_customization =
    coalesce(site_customization, '{}'::jsonb) ||
    p_customization ||
    jsonb_build_object(
      'layout', coalesce(p_customization->>'layout', 'classic'),
      'palette', coalesce(p_customization->>'palette', 'navy-gold'),
      'font', coalesce(p_customization->>'font', 'modern'),
      'colors', v_colors,
      'site_texts', coalesce(p_customization->'site_texts', '{}'::jsonb)
    ),
    updated_at = now()
  where id = p_company_id;

  if not found then
    raise exception 'Company not found' using errcode = 'P0002';
  end if;
end;
$$;

revoke all on function public.save_tenant_site_customization(uuid, jsonb) from public, anon;
grant execute on function public.save_tenant_site_customization(uuid, jsonb) to authenticated;