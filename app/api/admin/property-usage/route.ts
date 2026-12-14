import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

export const runtime = 'nodejs'

const url = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || 'https://xmwkakimyifmspzoziji.supabase.co'
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY || 'sb_publishable_bDiXCzTT1gXO_xbVGhnAXg_Muy4lx03'
const serviceKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY

export async function GET(request: NextRequest) {
  if (!serviceKey) return NextResponse.json({ error: 'Configuração administrativa do servidor incompleta.' }, { status: 500 })
  const authorization = request.headers.get('authorization') || ''
  const token = authorization.startsWith('Bearer ') ? authorization.slice(7) : ''
  if (!token) return NextResponse.json({ error: 'Sessão administrativa ausente.' }, { status: 401 })

  const authClient = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } })
  const { data: authData, error: authError } = await authClient.auth.getUser(token)
  if (authError || !authData.user) return NextResponse.json({ error: 'Sessão inválida.' }, { status: 401 })

  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })
  const { data: profile, error: profileError } = await admin.from('profiles').select('role').eq('id', authData.user.id).maybeSingle()
  if (profileError || profile?.role !== 'admin') return NextResponse.json({ error: 'Somente o administrador do VersusCRM pode consultar o uso de imóveis.' }, { status: 403 })

  const [{ data: companies, error: companiesError }, { data: subscriptions, error: subscriptionsError }] = await Promise.all([
    admin.from('crm_companies').select('id,max_properties'),
    admin.from('crm_subscriptions').select('company_id,property_limit'),
  ])
  if (companiesError || subscriptionsError) return NextResponse.json({ error: 'Não foi possível carregar os limites contratados.' }, { status: 500 })

  const subscriptionLimits = new Map((subscriptions || []).map(item => [item.company_id, Number(item.property_limit)]))
  const results = await Promise.all((companies || []).map(async company => {
    const { count, error } = await admin.from('properties').select('id', { count: 'exact', head: true }).eq('company_id', company.id)
    if (error) throw new Error(error.message)
    return {
      company_id: company.id,
      used: count || 0,
      limit: subscriptionLimits.get(company.id) || Number(company.max_properties || 0),
    }
  }).map(promise => promise.catch(error => ({ error: error instanceof Error ? error : new Error(String(error)) }))))

  const failed = results.find((item): item is { error: Error } => 'error' in item)
  if (failed) return NextResponse.json({ error: 'Não foi possível contar todos os imóveis: ' + failed.error.message }, { status: 500 })
  const usage = results.filter((item): item is { company_id: string; used: number; limit: number } => 'company_id' in item)
  return NextResponse.json({ usage })
}

