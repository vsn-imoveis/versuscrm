import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

export const runtime = 'nodejs'

const url = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || 'https://xmwkakimyifmspzoziji.supabase.co'
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY
const serviceKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY
const PLATFORM_ADMIN_ID = 'edbf2e0b-83f3-409e-864d-4f9e5d4a8fba'

async function removeTree(admin: any, bucket: string, prefix: string): Promise<void> {
  const { data, error } = await admin.storage.from(bucket).list(prefix, { limit: 1000 })
  if (error) throw new Error('Falha ao listar Storage ' + bucket + '/' + prefix + ': ' + error.message)
  const files: string[] = []
  for (const item of data || []) {
    const path = prefix ? prefix + '/' + item.name : item.name
    if (item.id === null) await removeTree(admin, bucket, path)
    else files.push(path)
  }
  if (files.length) {
    const { error: removeError } = await admin.storage.from(bucket).remove(files)
    if (removeError) throw new Error('Falha ao remover arquivos de ' + bucket + ': ' + removeError.message)
  }
}

export async function POST(request: NextRequest) {
  if (!serviceKey || !anonKey) return NextResponse.json({ error: 'Configuração administrativa incompleta.' }, { status: 500 })
  const token = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '')
  if (!token) return NextResponse.json({ error: 'Sessão administrativa ausente.' }, { status: 401 })
  const auth = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } })
  const { data: authData, error: authError } = await auth.auth.getUser(token)
  if (authError || authData.user?.id !== PLATFORM_ADMIN_ID) return NextResponse.json({ error: 'Ação restrita ao administrador da plataforma.' }, { status: 403 })
  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })
  const { data: profile, error: profileError } = await admin.from('profiles').select('role').eq('id', PLATFORM_ADMIN_ID).maybeSingle()
  if (profileError || profile?.role !== 'admin') return NextResponse.json({ error: 'Perfil administrativo não validado.' }, { status: 403 })
  let body: { companyId?: string; confirmName?: string }
  try { body = await request.json() } catch { return NextResponse.json({ error: 'JSON inválido.' }, { status: 400 }) }
  const companyId = String(body.companyId || '').trim()
  if (!companyId || !String(body.confirmName || '').trim()) return NextResponse.json({ error: 'Informe o cliente e a confirmação nominal.' }, { status: 400 })
  const { data: company, error: companyError } = await admin.from('crm_companies').select('id,name,slug').eq('id', companyId).maybeSingle()
  if (companyError || !company) return NextResponse.json({ error: 'Cliente não encontrado.' }, { status: 404 })
  if (String(body.confirmName).trim() !== company.name) return NextResponse.json({ error: 'O nome digitado não corresponde exatamente ao cliente.' }, { status: 400 })
  const { data: memberships, error: membersError } = await admin.from('crm_memberships').select('user_id').eq('company_id', companyId)
  if (membersError) return NextResponse.json({ error: 'Não foi possível levantar os membros.' }, { status: 500 })
  const userIds = [...new Set((memberships || []).map((m:any)=>m.user_id).filter(Boolean))]
  try {
    const { data: buckets, error: bucketError } = await admin.storage.listBuckets()
    if (bucketError) throw bucketError
    for (const bucket of buckets || []) {
      for (const prefix of [company.slug, companyId]) await removeTree(admin, bucket.name, prefix)
    }
  } catch (e:any) {
    return NextResponse.json({ error: 'Exclusão interrompida antes de apagar o cadastro: limpeza do Storage falhou. ' + (e?.message || '') }, { status: 500 })
  }
  const { error: deleteError } = await admin.from('crm_companies').delete().eq('id', companyId)
  if (deleteError) return NextResponse.json({ error: 'Storage limpo, mas o banco recusou a exclusão; revisar dependências: ' + deleteError.message }, { status: 500 })
  const removedAuthUsers: string[] = []
  const retainedAuthUsers: string[] = []
  for (const userId of userIds) {
    const { data: remaining, error: remainingError } = await admin.from('crm_memberships').select('company_id').eq('user_id', userId)
    if (remainingError || (remaining || []).length) { retainedAuthUsers.push(userId); continue }
    if (userId === PLATFORM_ADMIN_ID) { retainedAuthUsers.push(userId); continue }
    const { error: authDeleteError } = await admin.auth.admin.deleteUser(userId)
    if (!authDeleteError) removedAuthUsers.push(userId)
    else retainedAuthUsers.push(userId)
  }
  return NextResponse.json({ ok: true, deletedCompany: company.name, removedAuthUsers, retainedAuthUsers, message: 'Empresa e registros vinculados removidos. Usuários compartilhados ou cuja remoção falhou foram preservados.' })
}
