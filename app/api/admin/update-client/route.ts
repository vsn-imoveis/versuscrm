import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

export const runtime = 'nodejs'

const url = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || 'https://xmwkakimyifmspzoziji.supabase.co'
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY || 'sb_publishable_bDiXCzTT1gXO_xbVGhnAXg_Muy4lx03'
const serviceKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY
const asaasKey = process.env.API_KEY_ASAAS || process.env.ASAAS_API_KEY
const asaasBase = (process.env.ASAAS_API_URL || 'https://api.asaas.com').replace(/\/$/, '')

export async function POST(request: NextRequest) {
  if (!serviceKey) return NextResponse.json({ error: 'Configuração administrativa do servidor incompleta.' }, { status: 500 })
  const authorization = request.headers.get('authorization') || ''
  const token = authorization.startsWith('Bearer ') ? authorization.slice(7) : ''
  if (!token) return NextResponse.json({ error: 'Sessão administrativa ausente.' }, { status: 401 })

  const authClient = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } })
  const { data: authData, error: authError } = await authClient.auth.getUser(token)
  if (authError || !authData.user) return NextResponse.json({ error: 'Sessão inválida.' }, { status: 401 })

  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })
  const { data: profile, error: profileError } = await admin.from('profiles').select('role').eq('id', authData.user.id).maybeSingle()
  if (profileError || profile?.role !== 'admin') return NextResponse.json({ error: 'Somente o administrador do VersusCRM pode editar clientes.' }, { status: 403 })

  let body: { companyId?: string; name?: string; slug?: string; contactName?: string; email?: string; phone?: string | null; accountStatus?: string; subscriptionStatus?: string; monthlyPrice?: number; propertyLimit?: number; photoLimit?: number; planName?: string; userLimit?: number; asaasSyncEnabled?: boolean }
  try { body = await request.json() } catch { return NextResponse.json({ error: 'Requisição inválida.' }, { status: 400 }) }

  const companyId = String(body.companyId || '').trim()
  const name = String(body.name || '').trim()
  const slug = String(body.slug || '').trim().toLowerCase()
  const contactName = String(body.contactName || '').trim()
  const email = String(body.email || '').trim().toLowerCase()
  const phone = String(body.phone || '').trim() || null
  const planName = String(body.planName || '').trim()
  const [planResult, currentSubscriptionResult] = await Promise.all([
    admin.from('crm_plans').select('code,name,monthly_price,property_limit,photo_limit,user_limit,active').eq('name', planName).eq('active', true).maybeSingle(),
    admin.from('crm_subscriptions').select('plan_code,plan_name,monthly_price,property_limit,photo_limit,user_limit').eq('company_id', companyId).maybeSingle(),
  ])
  if (currentSubscriptionResult.error) return NextResponse.json({ error: 'Não foi possível consultar a assinatura atual: ' + currentSubscriptionResult.error.message }, { status: 500 })
  const currentSubscription = currentSubscriptionResult.data
  const selectedPlan = planResult.data || (currentSubscription?.plan_name === planName ? {
    code: currentSubscription.plan_code,
    name: currentSubscription.plan_name,
    monthly_price: currentSubscription.monthly_price,
    property_limit: currentSubscription.property_limit,
    photo_limit: currentSubscription.photo_limit,
    user_limit: currentSubscription.user_limit,
  } : null)
  if (!selectedPlan) return NextResponse.json({ error: planResult.error?.message || 'Plano não encontrado ou inativo. Escolha um plano ativo ou mantenha o plano legado atual.' }, { status: 400 })
  const monthlyPrice = Number(selectedPlan.monthly_price)
  const propertyLimit = Number(selectedPlan.property_limit)
  const photoLimit = Number(selectedPlan.photo_limit)
  const userLimit = Number(selectedPlan.user_limit)
  const planCode = selectedPlan.code
  const accountStatuses = ['pending', 'active', 'suspended', 'cancelled'] as const
  const subscriptionStatuses = ['trial', 'active', 'pending', 'past_due', 'cancelled'] as const
  const accountStatus = body.accountStatus
  const subscriptionStatus = body.subscriptionStatus
  if (!accountStatuses.includes(accountStatus as typeof accountStatuses[number])) {
    return NextResponse.json({ error: 'Selecione uma situação válida para a conta.' }, { status: 400 })
  }
  if (!subscriptionStatuses.includes(subscriptionStatus as typeof subscriptionStatuses[number])) {
    return NextResponse.json({ error: 'Selecione uma situação válida para a assinatura.' }, { status: 400 })
  }
  if (!companyId || !name || !slug || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || !contactName || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || ![monthlyPrice, propertyLimit, photoLimit].every(Number.isFinite) || monthlyPrice < 0 || propertyLimit < 1 || photoLimit < 1 || !Number.isInteger(userLimit) || userLimit < 1) {
    return NextResponse.json({ error: 'Confira os dados, e-mail, mensalidade e limites informados.' }, { status: 400 })
  }

  const { data: company, error: lookupError } = await admin.from('crm_companies').select('id,slug,asaas_customer_id,asaas_sync_enabled').eq('id', companyId).maybeSingle()
  if (lookupError || !company) return NextResponse.json({ error: 'Cliente não encontrado.' }, { status: 404 })
  let asaasCustomerId: string | null = company.asaas_customer_id || null
  if (body.asaasSyncEnabled === true) {
    if (!asaasKey) return NextResponse.json({ error: 'ASAAS_API_KEY não configurada no servidor.' }, { status: 500 })
    const callAsaas = async (path: string, method: 'GET' | 'POST' | 'PUT', payload?: unknown) => {
      const response = await fetch(asaasBase + path, { method, cache: 'no-store', headers: { 'Content-Type': 'application/json', access_token: asaasKey }, ...(payload ? { body: JSON.stringify(payload) } : {}) })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(String(data?.errors?.[0]?.description || data?.message || 'Erro retornado pelo Asaas'))
      return data
    }
    try {
      // Customer IDs are environment-specific. If a legacy Sandbox ID is not present in Production,
      // recover by exact email match in the live account, then create only if absent.
      let existingInProduction = false
      if (asaasCustomerId) {
        try {
          await callAsaas('/v3/customers/' + encodeURIComponent(asaasCustomerId), 'GET')
          existingInProduction = true
        } catch {
          asaasCustomerId = null
        }
      }
      if (!existingInProduction) {
        const found = await callAsaas('/v3/customers?email=' + encodeURIComponent(email) + '&limit=100', 'GET')
        const matches = (found.data || []).filter((item: any) => String(item.email || '').trim().toLowerCase() === email)
        if (matches.length > 1) return NextResponse.json({ error: 'Há mais de um cliente no Asaas com este e-mail. Resolva a duplicidade antes de ativar SincAsaas.' }, { status: 409 })
        if (matches.length === 1) asaasCustomerId = String(matches[0].id)
        else {
          const normalizedPhone = String(phone || '').replace(/\D/g, '')
          const created = await callAsaas('/v3/customers', 'POST', { name: contactName || name, email, mobilePhone: normalizedPhone || undefined, externalReference: companyId, notificationDisabled: true })
          if (!created?.id) throw new Error('Asaas não retornou o ID do cliente criado.')
          asaasCustomerId = String(created.id)
        }
      }
      // Synchronize contact details on the resolved live customer, including existing matches.
      const normalizedPhone = String(phone || '').replace(/\D/g, '')
      await callAsaas('/v3/customers/' + encodeURIComponent(String(asaasCustomerId)), 'PUT', { name: contactName || name, email, mobilePhone: normalizedPhone || undefined, externalReference: companyId })
    } catch (e) {
      return NextResponse.json({ error: 'Não foi possível sincronizar com o Asaas: ' + (e instanceof Error ? e.message : 'erro desconhecido') }, { status: 502 })
    }
  }
  const { data: duplicateSlug, error: duplicateSlugError } = await admin.from('crm_companies').select('id').eq('slug', slug).neq('id', companyId).maybeSingle()
  if (duplicateSlugError) return NextResponse.json({ error: 'Não foi possível validar o endereço do site: ' + duplicateSlugError.message }, { status: 500 })
  if (duplicateSlug) return NextResponse.json({ error: 'Este endereço de site já está em uso. Escolha outro.' }, { status: 409 })
  const { data: aliasConflict, error: aliasLookupError } = await admin.from('crm_company_slug_aliases').select('alias_slug,company_id').eq('alias_slug', slug).maybeSingle()
  if (aliasLookupError) return NextResponse.json({ error: 'Não foi possível validar o endereço antigo: ' + aliasLookupError.message }, { status: 500 })
  if (aliasConflict && aliasConflict.company_id !== companyId) return NextResponse.json({ error: 'Este endereço já foi utilizado por outro site. Escolha outro.' }, { status: 409 })
  const { data: duplicate, error: duplicateError } = await admin.from('crm_companies').select('id').ilike('name', name).neq('id', companyId).maybeSingle()
  if (duplicateError) return NextResponse.json({ error: 'Não foi possível validar o nome: ' + duplicateError.message }, { status: 500 })
  if (duplicate) return NextResponse.json({ error: 'Já existe outro cliente com esse nome.' }, { status: 409 })

  if (slug !== company.slug) {
    const { error: aliasInsertError } = await admin.from('crm_company_slug_aliases').insert({ alias_slug: company.slug, company_id: companyId, target_slug: slug })
    if (aliasInsertError) return NextResponse.json({ error: 'Não foi possível preservar o endereço antigo: ' + aliasInsertError.message }, { status: 400 })
  }

  const { error: companyError } = await admin.from('crm_companies').update({
    name, slug, contact_name: contactName, contact_email: email, contact_phone: phone,
    status: accountStatus, max_properties: propertyLimit, max_photos_per_property: photoLimit, asaas_sync_enabled: body.asaasSyncEnabled === true, ...(body.asaasSyncEnabled === true && asaasCustomerId ? { asaas_customer_id: asaasCustomerId } : {}),
  }).eq('id', companyId)
  if (companyError) {
    if (slug !== company.slug) await admin.from('crm_company_slug_aliases').delete().eq('alias_slug', company.slug)
    return NextResponse.json({ error: 'Não foi possível atualizar os dados do cliente: ' + companyError.message }, { status: 400 })
  }

  if (slug !== company.slug) await admin.from('crm_company_slug_aliases').update({ target_slug: slug }).eq('company_id', companyId)

  const { data: subscription, error: subscriptionLookupError } = await admin.from('crm_subscriptions').select('id').eq('company_id', companyId).maybeSingle()
  if (subscriptionLookupError) return NextResponse.json({ error: 'Dados do cliente atualizados, mas não foi possível consultar a assinatura: ' + subscriptionLookupError.message }, { status: 500 })
  const subscriptionValues = { plan_code: planCode, plan_name: selectedPlan.name, monthly_price: monthlyPrice, property_limit: propertyLimit, photo_limit: photoLimit, user_limit: userLimit, status: subscriptionStatus }
  const subscriptionResult = subscription
    ? await admin.from('crm_subscriptions').update(subscriptionValues).eq('company_id', companyId)
    : await admin.from('crm_subscriptions').insert({ company_id: companyId, ...subscriptionValues })
  if (subscriptionResult.error) return NextResponse.json({ error: 'Dados do cliente atualizados, mas houve erro na assinatura: ' + subscriptionResult.error.message }, { status: 400 })

  return NextResponse.json({ ok: true, companyId, slug, previousSlug: company.slug, redirected: slug !== company.slug })
}
