import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

export const runtime = 'nodejs'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || 'https://xmwkakimyifmspzoziji.supabase.co'
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY || 'sb_publishable_bDiXCzTT1gXO_xbVGhnAXg_Muy4lx03'
const serviceRoleKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY

export async function POST(request: NextRequest) {
  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    return NextResponse.json({ error: 'Configuração do servidor incompleta: confira SUPABASE_SERVICE_ROLE_KEY no ambiente de produção.' }, { status: 500 })
  }

  const authorization = request.headers.get('authorization') || ''
  const token = authorization.startsWith('Bearer ') ? authorization.slice(7) : ''
  if (!token) return NextResponse.json({ error: 'Sessão administrativa ausente.' }, { status: 401 })

  const publicClient = createClient(supabaseUrl, anonKey, { auth: { persistSession: false, autoRefreshToken: false } })
  const { data: userData, error: userError } = await publicClient.auth.getUser(token)
  if (userError || !userData.user) return NextResponse.json({ error: 'Sessão inválida.' }, { status: 401 })

  // Validate the role using the caller's own JWT. The profiles_read_self_or_admin
  // RLS policy explicitly permits a user to read their own profile. This avoids
  // a false "not admin" result if the server-side service-role key is stale or
  // misconfigured, while still requiring the authenticated user's real DB role.
  const sessionClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { data: profile, error: profileError } = await sessionClient
    .from('profiles').select('role').eq('id', userData.user.id).maybeSingle()
  if (profileError) {
    console.error('[provision-client] could not read admin profile', {
      userId: userData.user.id,
      error: profileError.message,
    })
    return NextResponse.json({ error: 'Não foi possível validar as permissões administrativas. Tente novamente.' }, { status: 500 })
  }
  if (!profile || profile.role !== 'admin') {
    console.warn('[provision-client] provisioning denied: user is not a platform admin', {
      userId: userData.user.id,
      profileFound: Boolean(profile),
      role: profile?.role ?? null,
    })
    return NextResponse.json({ error: 'Somente o administrador do VersusCRM pode provisionar clientes.' }, { status: 403 })
  }

  // Use service role only for privileged Auth and cross-company provisioning actions.
  const admin = createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } })

  let body: {
    name?: string; slug?: string; contactName?: string; email?: string; phone?: string; leadId?: string; paymentRequired?: boolean; planCode?: string;
    accountStatus?: string; subscriptionStatus?: string;
    monthlyPrice?: number; propertyLimit?: number; photoLimit?: number; planName?: string; userLimit?: number;
  }
  try { body = await request.json() } catch { return NextResponse.json({ error: 'Corpo da requisição inválido.' }, { status: 400 }) }

  const name = String(body.name || '').trim()
  const slugBase = String(body.slug || '').trim().toLowerCase()
  const contactName = String(body.contactName || '').trim()
  const email = String(body.email || '').trim().toLowerCase()
  const phone = String(body.phone || '').trim() || null
  const paymentRequired = body.paymentRequired === true
  const leadId = String(body.leadId || '').trim()
  const accountStatuses = ['pending', 'active', 'suspended', 'cancelled'] as const
  const subscriptionStatuses = ['trial', 'active', 'pending', 'past_due', 'cancelled'] as const
  const accountStatus = paymentRequired ? 'pending' : (body.accountStatus || 'active')
  const subscriptionStatus = paymentRequired ? 'pending' : (body.subscriptionStatus || 'active')
  const monthlyPrice = Number(body.monthlyPrice)
  const propertyLimit = Number(body.propertyLimit)
  const photoLimit = Number(body.photoLimit)
  const userLimit = Number(body.userLimit ?? 2)
  const planName = String(body.planName || 'Essencial').trim()
  const planCode = String(body.planCode || planName.normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''))


  if (!name || !slugBase || !contactName || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slugBase) ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      ![monthlyPrice, propertyLimit, photoLimit].every(Number.isFinite) ||
      monthlyPrice < 0 || propertyLimit < 1 || photoLimit < 1 || !Number.isInteger(userLimit) || userLimit < 1 ||
      !accountStatuses.includes(accountStatus as typeof accountStatuses[number]) ||
      !subscriptionStatuses.includes(subscriptionStatus as typeof subscriptionStatuses[number]) ||
      (paymentRequired && !leadId)) {
    return NextResponse.json({ error: 'Confira nome, endereço, contato, e-mail, mensalidade e limites.' }, { status: 400 })
  }

  if (paymentRequired) {
    const { data: lead, error: leadError } = await admin.from('leads_site').select('id,nome,email,status,converted_company_id').eq('id', leadId).maybeSingle()
    if (leadError || !lead) return NextResponse.json({ error: 'Lead de origem não encontrado.' }, { status: 404 })
    if (lead.converted_company_id) return NextResponse.json({ error: 'Este lead já está vinculado a um cliente.', companyId: lead.converted_company_id }, { status: 409 })
    if (String(lead.email).trim().toLowerCase() !== email) return NextResponse.json({ error: 'O e-mail do cadastro não corresponde ao lead de origem.' }, { status: 409 })
  }

  // Enforce one company/client per normalized contact email.
  const { data: existingCompanyByEmail, error: emailLookupError } = await admin
    .from('crm_companies').select('id,name,slug,contact_email')
    .ilike('contact_email', email).maybeSingle()
  if (emailLookupError) return NextResponse.json({ error: 'Não foi possível verificar se o e-mail já está cadastrado: ' + emailLookupError.message }, { status: 500 })
  if (existingCompanyByEmail) {
    return NextResponse.json({
      error: `O e-mail "${email}" já está cadastrado no cliente "${existingCompanyByEmail.name}". Cada cliente deve utilizar um e-mail exclusivo.`,
      code: 'CLIENT_EMAIL_EXISTS',
      company: existingCompanyByEmail,
    }, { status: 409 })
  }

  // Check both unique constraints before inserting. The name index is based
  // on lower(trim(name)), so use a case-insensitive lookup and return a useful
  // conflict response instead of exposing a raw Postgres duplicate-key error.
  const { data: existingCompanyByName, error: nameLookupError } = await admin
    .from('crm_companies').select('id,name,slug').ilike('name', name).maybeSingle()
  if (nameLookupError) return NextResponse.json({ error: 'Não foi possível verificar se o cliente já existe: ' + nameLookupError.message }, { status: 500 })
  if (existingCompanyByName) {
    return NextResponse.json({
      error: `Já existe um cliente cadastrado com o nome "${existingCompanyByName.name}". Abra o cadastro existente para editar os dados.`,
      code: 'COMPANY_NAME_EXISTS',
      company: existingCompanyByName,
    }, { status: 409 })
  }

  // The platform administrator creates the company FIRST. Only after the
  // database returns its persisted ID do we create the subscription and login.
  const { data: existingCompany, error: slugLookupError } = await admin
    .from('crm_companies').select('id').eq('slug', slugBase).maybeSingle()
  if (slugLookupError) return NextResponse.json({ error: 'Não foi possível validar o endereço do site: ' + slugLookupError.message }, { status: 500 })
  if (existingCompany) return NextResponse.json({ error: 'Este endereço de site já está em uso. Altere o nome para gerar outro endereço.' }, { status: 409 })

  const { data: company, error: companyError } = await admin
    .from('crm_companies')
    .insert({
      name, slug: slugBase, contact_name: contactName, contact_email: email,
      contact_phone: phone, status: accountStatus,
      max_properties: propertyLimit, max_photos_per_property: photoLimit,
      // Banner padrão aplicado somente na criação de novos clientes.
      site_cover_url: '/hero-v12.jpg',
    })
    .select('id,codigo,name,slug,contact_name,contact_email')
    .single()

  if (companyError || !company) {
    console.error('[provision-client] company creation failed', { error: companyError?.message, code: companyError?.code })
    return NextResponse.json({ error: 'Não foi possível criar a empresa: ' + (companyError?.message || 'registro não retornado') }, { status: 400 })
  }

  const companyId = company.id
  const rollbackCompany = async () => {
    await admin.from('crm_subscriptions').delete().eq('company_id', companyId)
    await admin.from('crm_companies').delete().eq('id', companyId)
  }

  const { error: subscriptionError } = await admin.from('crm_subscriptions').insert({
    company_id: companyId, plan_code: planCode, plan_name: planName,
    monthly_price: monthlyPrice, property_limit: propertyLimit,
    photo_limit: photoLimit, user_limit: userLimit, status: subscriptionStatus,
  })
  if (subscriptionError) {
    await rollbackCompany()
    return NextResponse.json({ error: 'A empresa foi criada, mas não foi possível criar a assinatura. O cadastro foi revertido: ' + subscriptionError.message }, { status: 400 })
  }


  if (paymentRequired) {
    const { data: linkedLead, error: leadUpdateError } = await admin.from('leads_site')
      .update({ status: 'convertido', converted_company_id: companyId, updated_at: new Date().toISOString() })
      .eq('id', leadId).is('converted_company_id', null).select('id').maybeSingle()
    if (leadUpdateError || !linkedLead) {
      await rollbackCompany()
      return NextResponse.json({ error: leadUpdateError?.message || 'Este lead foi convertido por outra operação. Atualize a lista e tente novamente.' }, { status: 409 })
    }
    return NextResponse.json({
      ok: true, paymentRequired: true, companyId, companyCode: company.codigo,
      slug: company.slug, companyName: company.name, email,
      accountStatus: 'pending', subscriptionStatus: 'pending',
    })
  }



  const { data: existingAuthUsers, error: authLookupError } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 })
  if (authLookupError) {
    await rollbackCompany()
    return NextResponse.json({ error: 'Empresa e assinatura criadas, mas não foi possível verificar o e-mail de acesso: ' + authLookupError.message }, { status: 500 })
  }
  const existingUser = existingAuthUsers.users.find(u => String(u.email || '').trim().toLowerCase() === email)
  let userId = existingUser?.id
  let createdUser = false
  // A senha inicial usa o primeiro nome do contato responsável, não o slug do site.
  // Remove acentos e caracteres especiais para manter uma senha simples de digitar.
  const firstName = contactName.trim().split(/\\s+/)[0]
    .normalize('NFD')
    .replace(/[\\u0300-\\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
  if (!firstName) {
    await rollbackCompany()
    return NextResponse.json({ error: 'Não foi possível gerar a senha inicial: informe o nome do responsável.' }, { status: 400 })
  }
  const initialPassword = `${firstName}admin`

  if (existingUser) {
    const { data: memberships, error: membershipError } = await admin.from('crm_memberships').select('company_id').eq('user_id', existingUser.id)
    if (membershipError || (memberships || []).length > 0) {
      await rollbackCompany()
      return NextResponse.json({ error: membershipError?.message || 'Este e-mail já está vinculado a outra empresa. O novo cadastro foi revertido.' }, { status: 409 })
    }
    const { error: updateError } = await admin.auth.admin.updateUserById(existingUser.id, {
      password: initialPassword, email_confirm: true,
      user_metadata: { company_id: companyId, company_name: company.name },
    })
    if (updateError) {
      await rollbackCompany()
      return NextResponse.json({ error: 'Não foi possível preparar o acesso do cliente: ' + updateError.message }, { status: 400 })
    }
  } else {
    const { data: created, error: createError } = await admin.auth.admin.createUser({
      email, password: initialPassword, email_confirm: true,
      user_metadata: { company_id: companyId, company_name: company.name },
    })
    if (createError || !created.user) {
      await rollbackCompany()
      return NextResponse.json({ error: 'Empresa e assinatura criadas, mas não foi possível criar o acesso. Cadastro revertido: ' + (createError?.message || 'erro inesperado') }, { status: 400 })
    }
    userId = created.user.id
    createdUser = true
  }

  const { error: profileUpsertError } = await admin.from('profiles').upsert({
    id: userId, full_name: company.contact_name || company.name, role: 'owner',
  }, { onConflict: 'id' })
  if (profileUpsertError) {
    if (createdUser && userId) await admin.auth.admin.deleteUser(userId)
    await rollbackCompany()
    return NextResponse.json({ error: 'Não foi possível criar o perfil do cliente. Cadastro revertido: ' + profileUpsertError.message }, { status: 500 })
  }

  const { error: membershipError } = await admin.from('crm_memberships').insert({
    company_id: companyId, user_id: userId, role: 'owner',
  })
  if (membershipError) {
    if (createdUser && userId) await admin.auth.admin.deleteUser(userId)
    await rollbackCompany()
    return NextResponse.json({ error: 'Não foi possível vincular o acesso à empresa. Cadastro revertido: ' + membershipError.message }, { status: 500 })
  }

  // Every newly provisioned company owner starts with every application
  // permission enabled. Keep this explicit per-user so the tenant is ready
  // immediately, independently of the role defaults used by the team UI.
  const { data: permissionCatalog, error: permissionCatalogError } = await admin
    .from('permissions').select('key')
  if (permissionCatalogError || !permissionCatalog?.length) {
    await admin.from('crm_memberships').delete().eq('company_id', companyId).eq('user_id', userId)
    if (createdUser && userId) await admin.auth.admin.deleteUser(userId)
    await rollbackCompany()
    return NextResponse.json({ error: 'Não foi possível carregar as permissões dos módulos. O cadastro foi revertido: ' + (permissionCatalogError?.message || 'nenhuma permissão cadastrada') }, { status: 500 })
  }

  const permissionKeys = [...new Set(permissionCatalog.map(item => item.key).filter((key): key is string => Boolean(key)))]
  const { data: existingUserPermissions, error: existingPermissionsError } = await admin
    .from('user_permissions').select('permission_key').eq('user_id', String(userId))
  if (existingPermissionsError) {
    await admin.from('crm_memberships').delete().eq('company_id', companyId).eq('user_id', userId)
    if (createdUser && userId) await admin.auth.admin.deleteUser(userId)
    await rollbackCompany()
    return NextResponse.json({ error: 'Não foi possível preparar as permissões do proprietário. O cadastro foi revertido: ' + existingPermissionsError.message }, { status: 500 })
  }

  const existingPermissionKeys = new Set((existingUserPermissions || []).map(item => item.permission_key))
  const permissionsToInsert = permissionKeys
    .filter(permissionKey => !existingPermissionKeys.has(permissionKey))
    .map(permission_key => ({ user_id: String(userId), permission_key, allowed: true }))

  const { error: enableExistingPermissionsError } = await admin
    .from('user_permissions').update({ allowed: true })
    .eq('user_id', String(userId)).in('permission_key', permissionKeys)
  if (enableExistingPermissionsError) {
    await admin.from('crm_memberships').delete().eq('company_id', companyId).eq('user_id', userId)
    if (createdUser && userId) await admin.auth.admin.deleteUser(userId)
    await rollbackCompany()
    return NextResponse.json({ error: 'Não foi possível habilitar as permissões do proprietário. O cadastro foi revertido: ' + enableExistingPermissionsError.message }, { status: 500 })
  }

  if (permissionsToInsert.length) {
    const { error: insertPermissionsError } = await admin.from('user_permissions').insert(permissionsToInsert)
    if (insertPermissionsError) {
      await admin.from('crm_memberships').delete().eq('company_id', companyId).eq('user_id', userId)
      if (createdUser && userId) await admin.auth.admin.deleteUser(userId)
      await rollbackCompany()
      return NextResponse.json({ error: 'Não foi possível concluir as permissões do proprietário. O cadastro foi revertido: ' + insertPermissionsError.message }, { status: 500 })
    }
  }

  return NextResponse.json({ ok: true, companyId, companyCode: company.codigo, slug: company.slug, companyName: company.name, email, role: 'owner', permissionsEnabled: permissionKeys.length, profileCreated: true, accessCreated: true, initialPassword })
}
