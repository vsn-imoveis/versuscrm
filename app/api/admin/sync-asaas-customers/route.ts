import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

export const runtime = 'nodejs'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || 'https://xmwkakimyifmspzoziji.supabase.co'
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY || ''
const serviceKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY
const asaasKey = process.env.ASAAS_API_KEY
const asaasBase = (process.env.ASAAS_API_URL || 'https://api.asaas.com').replace(/\/$/, '')
type Company = { id:string; name:string; contact_name:string|null; contact_email:string|null; contact_phone:string|null; asaas_customer_id:string|null }

async function asaas(path:string, method:'GET'|'POST', body?:unknown) {
  const response = await fetch(asaasBase + path, {
    method, cache:'no-store',
    headers:{ 'Content-Type':'application/json', 'access_token':String(asaasKey) },
    ...(body ? { body:JSON.stringify(body) } : {}),
  })
  const data = await response.json().catch(()=>({}))
  if (!response.ok) throw new Error(String(data?.errors?.[0]?.description || data?.message || 'Erro retornado pelo Asaas'))
  return data
}

export async function POST(request:NextRequest) {
  if (!serviceKey || !anonKey || !asaasKey) return NextResponse.json({error:'Configure SUPABASE_SERVICE_ROLE_KEY e ASAAS_API_KEY no ambiente do servidor.'},{status:500})
  const token=(request.headers.get('authorization')||'').replace(/^Bearer\s+/,'')
  if(!token) return NextResponse.json({error:'Sessão administrativa ausente.'},{status:401})
  const auth=createClient(supabaseUrl,anonKey,{auth:{persistSession:false,autoRefreshToken:false}})
  const {data:userData,error:userError}=await auth.auth.getUser(token)
  if(userError||!userData.user) return NextResponse.json({error:'Sessão inválida.'},{status:401})
  const admin=createClient(supabaseUrl,serviceKey,{auth:{persistSession:false,autoRefreshToken:false}})
  const {data:profile}=await admin.from('profiles').select('role').eq('id',userData.user.id).maybeSingle()
  if(profile?.role!=='admin') return NextResponse.json({error:'Somente administrador pode sincronizar clientes.'},{status:403})
  let body:{mode?:'preview'|'sync';companyIds?:string[]}
  try{body=await request.json()}catch{return NextResponse.json({error:'JSON inválido.'},{status:400})}
  const mode=body.mode==='sync'?'sync':'preview'
  let query=admin.from('crm_companies').select('id,name,contact_name,contact_email,contact_phone,asaas_customer_id').order('created_at',{ascending:true})
  if(body.companyIds?.length) query=query.in('id',body.companyIds)
  const {data:companies,error}=await query
  if(error||!companies) return NextResponse.json({error:'Falha ao carregar clientes do CRM.'},{status:500})
  const report=[]
  for(const company of companies as Company[]){
    const email=String(company.contact_email||'').trim().toLowerCase()
    if(!email){report.push({companyId:company.id,name:company.name,email:null,status:'error',message:'Sem e-mail; não é possível localizar/criar com segurança.'});continue}
    try{
      if(company.asaas_customer_id){
        if(mode==='preview'){report.push({companyId:company.id,name:company.name,email,status:'already_linked',asaasCustomerId:company.asaas_customer_id});continue}
        // Verify the stored reference is still a customer record before treating it as linked.
        const existing=await asaas('/v3/customers/'+encodeURIComponent(company.asaas_customer_id),'GET')
        report.push({companyId:company.id,name:company.name,email,status:'already_linked',asaasCustomerId:existing.id});continue
      }
      const lookup=await asaas('/v3/customers?email='+encodeURIComponent(email)+'&limit=100','GET')
      const matches=(lookup.data||[]).filter((c:any)=>String(c.email||'').trim().toLowerCase()===email)
      if(matches.length>1){report.push({companyId:company.id,name:company.name,email,status:'ambiguous',message:'Mais de um cliente Asaas com o mesmo e-mail; requer revisão manual.'});continue}
      if(matches.length===1){
        if(mode==='sync'){
          const {error:saveError}=await admin.from('crm_companies').update({asaas_customer_id:matches[0].id}).eq('id',company.id)
          if(saveError) throw new Error('Encontrado no Asaas, mas falhou gravar vínculo: '+saveError.message)
        }
        report.push({companyId:company.id,name:company.name,email,status:mode==='sync'?'linked':'found',asaasCustomerId:matches[0].id});continue
      }
      if(mode==='preview'){report.push({companyId:company.id,name:company.name,email,status:'will_create'});continue}
      const created=await asaas('/v3/customers','POST',{name:String(company.contact_name||company.name).trim(),email,phone:company.contact_phone||undefined,externalReference:company.id,notificationDisabled:true})
      if(!created?.id) throw new Error('Asaas não retornou customer ID.')
      const {error:saveError}=await admin.from('crm_companies').update({asaas_customer_id:created.id}).eq('id',company.id)
      if(saveError) throw new Error('Cliente criado no Asaas, mas falhou gravar vínculo: '+saveError.message+'; Asaas ID '+created.id)
      report.push({companyId:company.id,name:company.name,email,status:'created',asaasCustomerId:created.id})
    }catch(e){report.push({companyId:company.id,name:company.name,email,status:'error',message:e instanceof Error?e.message:'Erro desconhecido'})}
  }
  return NextResponse.json({mode,total:report.length,summary:{created:report.filter(x=>x.status==='created').length,linked:report.filter(x=>x.status==='linked').length,alreadyLinked:report.filter(x=>x.status==='already_linked').length,toCreate:report.filter(x=>x.status==='will_create').length,found:report.filter(x=>x.status==='found').length,ambiguous:report.filter(x=>x.status==='ambiguous').length,errors:report.filter(x=>x.status==='error').length},report})
}
