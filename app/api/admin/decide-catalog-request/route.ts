import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

export const runtime = 'nodejs'

const url = 'https://xmwkakimyifmspzoziji.supabase.co'
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'sb_publishable_Ulvr8RljdGaSS1dqlBijkg_vIC4wT4C'
const serviceKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY

const fields: Record<string, string[]> = {
  developer: ['name','legal_name','document','phone','website','partnership_manager_name','partnership_manager_phone','description','logo_url','active'],
  condominium: ['normalized_name','name','cnpj','address','number','complement','neighborhood','city','state','cep','features','construction_year','delivery_year','units','towers','floors','builder','source_urls','evidence','confidence','last_enriched_at','legal_name','trade_name','cnae','cnae_description','status','opened_at','phone','email','legal_nature','capital_social','unit_area_min','unit_area_max','unit_bedrooms_min','unit_bedrooms_max','unit_bathrooms_min','unit_bathrooms_max','unit_parking_min','unit_parking_max','unit_specs_evidence','unit_specs_source_url','unit_specs_extracted_at','unit_specs_confidence','fonte_unica','cover_image_url','page_published','page_slug','updated_at'],
}

export async function POST(request: NextRequest) {
  if (!serviceKey) return NextResponse.json({ error: 'Configuração do servidor incompleta: cadastre SUPABASE_SECRET_KEY na Vercel com a chave secreta sb_secret_ do projeto Versus CRM.' }, { status: 500 })
  const token = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '')
  if (!token) return NextResponse.json({ error: 'Sessão administrativa ausente.' }, { status: 401 })
  const auth = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } })
  const { data: authData, error: authError } = await auth.auth.getUser(token)
  if (authError || !authData.user) return NextResponse.json({ error: 'Sessão inválida.' }, { status: 401 })
  const db = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })
  const { data: profile, error: profileError } = await db.from('profiles').select('role').eq('id', authData.user.id).maybeSingle()
  if (profileError) return NextResponse.json({ error: 'Não foi possível validar o perfil administrador no banco do Versus CRM: ' + profileError.message }, { status: 500 })
  if (profile?.role !== 'admin') return NextResponse.json({ error: 'O usuário autenticado não possui role=admin no banco do Versus CRM.', authenticated_user_id: authData.user.id, detected_role: profile?.role ?? null }, { status: 403 })

  let body: { requestId?: string; decision?: string; note?: string }
  try { body = await request.json() } catch { return NextResponse.json({ error: 'Requisição inválida.' }, { status: 400 }) }
  const id = String(body.requestId || '')
  const decision = String(body.decision || '')
  if (!id || !['approved','rejected'].includes(decision)) return NextResponse.json({ error: 'Solicitação e decisão válidas são obrigatórias.' }, { status: 400 })

  const { data: item, error: readError } = await db.from('crm_catalog_change_requests').select('*').eq('id', id).eq('status','pending').maybeSingle()
  if (readError || !item) return NextResponse.json({ error: 'Solicitação não encontrada ou já analisada.' }, { status: 409 })

  if (item.entity_type === 'condominium' && item.action === 'delete') return NextResponse.json({ error: 'A exclusão de condomínios não é permitida.' }, { status: 403 })

  if (decision === 'approved') {
    const allowed = fields[item.entity_type]
    if (!allowed) return NextResponse.json({ error: 'Tipo de cadastro não reconhecido.' }, { status: 400 })
    const values = Object.fromEntries(Object.entries(item.proposed_data || {}).filter(([key]) => allowed.includes(key)))

    if (item.action === 'create') {
      if (!values.name) return NextResponse.json({ error: 'O cadastro não possui nome.' }, { status: 400 })
      if (item.entity_type === 'developer') {
        const { error } = await db.from('crm_developers').insert({ ...values, company_id: item.company_id, created_by: item.requested_by })
        if (error) return NextResponse.json({ error: 'Não foi possível criar o cadastro: ' + error.message }, { status: 400 })
      } else if (item.entity_type === 'condominium') {
        const { error } = await db.from('condominiums').insert(values)
        if (error) return NextResponse.json({ error: 'Não foi possível criar o cadastro: ' + error.message }, { status: 400 })
      } else return NextResponse.json({ error: 'Tipo de cadastro não reconhecido.' }, { status: 400 })
    } else if (item.action === 'update') {
      if (!item.record_id) return NextResponse.json({ error: 'Registro de destino não informado.' }, { status: 400 })
      if (item.entity_type === 'developer') {
        const { data: existing, error: lookupError } = await db.from('crm_developers').select('id,company_id').eq('id',item.record_id).maybeSingle()
        if (lookupError || !existing || existing.company_id !== item.company_id) return NextResponse.json({ error: 'Registro não encontrado para esta imobiliária.' }, { status: 404 })
        const { error } = await db.from('crm_developers').update(values).eq('id',item.record_id).eq('company_id',item.company_id)
        if (error) return NextResponse.json({ error: 'Não foi possível aplicar as alterações: ' + error.message }, { status: 400 })
      } else if (item.entity_type === 'condominium') {
        const { data: existing, error: lookupError } = await db.from('condominiums').select('id').eq('id',item.record_id).maybeSingle()
        if (lookupError || !existing) return NextResponse.json({ error: 'Condomínio não encontrado no catálogo compartilhado.' }, { status: 404 })
        const { error } = await db.from('condominiums').update(values).eq('id',item.record_id)
        if (error) return NextResponse.json({ error: 'Não foi possível aplicar as alterações: ' + error.message }, { status: 400 })
      } else return NextResponse.json({ error: 'Tipo de cadastro não reconhecido.' }, { status: 400 })
    } else if (item.action === 'delete') {
      if (item.entity_type === 'condominium') return NextResponse.json({ error: 'A exclusão de condomínios não é permitida.' }, { status: 403 })
      if (item.entity_type !== 'developer' || !item.record_id) return NextResponse.json({ error: 'Ação ou registro não reconhecido.' }, { status: 400 })
      const { error } = await db.from('crm_developers').delete().eq('id',item.record_id).eq('company_id',item.company_id)
      if (error) return NextResponse.json({ error: 'Não foi possível excluir o cadastro: ' + error.message }, { status: 400 })
    } else return NextResponse.json({ error: 'Ação não reconhecida.' }, { status: 400 })
  }

  const { error: decisionError } = await db.from('crm_catalog_change_requests').update({
    status: decision, decision_by: authData.user.id, decision_at: new Date().toISOString(),
    decision_note: String(body.note || '').trim() || null, updated_at: new Date().toISOString(),
  }).eq('id',id).eq('status','pending')
  if (decisionError) return NextResponse.json({ error: 'A decisão foi executada, mas não foi possível registrar o resultado: ' + decisionError.message }, { status: 500 })
  return NextResponse.json({ ok: true, status: decision })
}
