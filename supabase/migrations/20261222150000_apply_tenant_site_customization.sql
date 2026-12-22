-- Public website personalization: public read via the existing tenant lookup,
-- write only through a role-checked RPC (never direct table UPDATE).

drop function if exists public.get_public_tenant_by_slug(text);
create function public.get_public_tenant_by_slug(p_slug text)
returns table (
  id uuid, slug text, name text, status text, logo_url text, primary_color text,
  contact_name text, contact_email text, contact_phone text, whatsapp text, creci text,
  instagram_url text, facebook_url text, youtube_url text, public_address text,
  about_text text, site_photo_url text, site_cover_url text, site_share_image_url text,
  site_customization jsonb
)
language sql stable security definer set search_path = ''
as $$
  select c.id,c.slug,c.name,c.status,c.logo_url,c.primary_color,
    c.contact_name,c.contact_email,c.contact_phone,c.whatsapp,c.creci,
    c.instagram_url,c.facebook_url,c.youtube_url,c.public_address,c.about_text,
    c.site_photo_url,c.site_cover_url,c.site_share_image_url,c.site_customization
  from public.crm_companies c
  where c.slug = lower(trim(p_slug)) and c.status = 'active'
  limit 1;
$$;
revoke all on function public.get_public_tenant_by_slug(text) from public;
grant execute on function public.get_public_tenant_by_slug(text) to anon, authenticated;

create or replace function public.save_tenant_site_customization(
  p_company_id uuid,
  p_customization jsonb
)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'Authentication required' using errcode='42501'; end if;
  if not exists (
    select 1 from public.crm_memberships m
    where m.company_id=p_company_id and m.user_id=auth.uid()
      and m.role in ('owner','admin')
  ) then raise exception 'Only tenant owners and admins can customize the site' using errcode='42501'; end if;
  if jsonb_typeof(p_customization) <> 'object' then raise exception 'Invalid customization payload' using errcode='22023'; end if;
  if coalesce(p_customization->>'layout','classic') not in ('classic','editorial','premium','modern') then raise exception 'Invalid layout' using errcode='22023'; end if;
  if coalesce(p_customization->>'palette','navy-gold') not in ('navy-gold','black-gold','sand','blue') then raise exception 'Invalid palette' using errcode='22023'; end if;
  if coalesce(p_customization->>'font','modern') not in ('modern','editorial','classic') then raise exception 'Invalid font' using errcode='22023'; end if;
  update public.crm_companies set site_customization=p_customization, updated_at=now() where id=p_company_id;
  if not found then raise exception 'Company not found' using errcode='P0002'; end if;
end;
$$;
revoke all on function public.save_tenant_site_customization(uuid,jsonb) from public, anon;
grant execute on function public.save_tenant_site_customization(uuid,jsonb) to authenticated;
