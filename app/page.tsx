'use client'

import { FormEvent, useEffect, useMemo, useState } from 'react'
import { createClient } from '@supabase/supabase-js'
import { Building2, Bell, Check, CreditCard, ClipboardList, ExternalLink, Globe2, LayoutDashboard, MessageCircle, Pencil, Plus, RefreshCw, Search, Trash2, UserRound, X, XCircle, Menu, ChevronLeft, Calculator } from 'lucide-react'

const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://xmwkakimyifmspzoziji.supabase.co', process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'sb_publishable_Ulvr8RljdGaSS1dqlBijkg_vIC4wT4C')
type Company = { id: string; name: string; slug: string; contact_name: string; contact_email: string; contact_phone: string | null; status: string; max_properties: number; max_photos_per_property: number; asaas_sync_enabled?: boolean; created_at: string }
type Subscription = { company_id: string; plan_name: string; monthly_price: number; property_limit: number; photo_limit: number; user_limit: number; status: string }
type PropertyUsage = { company_id: string; used: number; limit: number }
type PublicLead = { id: string; nome: string; telefone: string; email: string; interesse: string; mensagem: string; status: string; origem_url: string | null; campanha: string | null; converted_company_id: string | null; created_at: string }
type LeadAlert = { id: string; title: string; message: string; status: string; created_at: string; lead_request_id: string | null; company_id: string | null; request_id?: string | null; entity_type?: string | null; action?: string | null }
type BrokerRequest = { id: string; company_id: string; contact_name: string; email: string | null; phone: string | null; request_type: string; subject: string; message: string | null; status: string; source: string | null; created_at: string; assigned_to: string | null; created_by?: string | null; company_name?: string | null; admin_response?: string | null; responded_at?: string | null }
type CatalogRequest = { id: string; entity_type: 'developer' | 'condominium'; action: 'create' | 'update' | 'delete'; company_id: string; requested_by: string; requester_name?: string | null; requester_email?: string | null; company_name?: string | null; record_id: string | null; current_data: Record<string, unknown> | null; proposed_data: Record<string, unknown>; created_at: string; status: string }
type Plan = { id:string; plan_number:number; code:string; name:string; description:string|null; monthly_price:number; user_limit:number; property_limit:number; photo_limit:number; active:boolean; display_order:number }
type PlanForm = { name:string; description:string; monthly_price:string; user_limit:string; property_limit:string; photo_limit:string; active:boolean }
const emptyPlanForm:PlanForm = {name:'',description:'',monthly_price:'0,00',user_limit:'1',property_limit:'5',photo_limit:'35',active:true}
type FormState = { plan_name: string; name: string; slug: string; contact_name: string; contact_email: string; contact_phone: string; account_status: string; subscription_status: string; monthly_price: string; property_limit: string; photo_limit: string; user_limit: string; asaas_sync_enabled: string }
const statusLabel: Record<string, string> = { pending: 'Pendente', active: 'Ativa', suspended: 'Suspensa', cancelled: 'Cancelada', trial: 'Teste', past_due: 'Inadimplente' }
const formatCurrencyInput = (value: string | number) => {
  const digits = String(value).replace(/\D/g, '')
  const amount = Number(digits || '0') / 100
  return amount.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}
const formatPlanPrice = (value: number) => Number.isFinite(Number(value)) ? Number(value).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : ''
const parseCurrencyInput = (value: string) => Number(value.replace(/\./g, '').replace(',', '.'))
const money = (value: number | undefined) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(value || 0))
const slugify = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60)
const emptyForm: FormState = { plan_name: 'Essencial', name: '', slug: '', contact_name: '', contact_email: '', contact_phone: '', account_status: 'pending', subscription_status: 'trial', monthly_price: '100', property_limit: '100', photo_limit: '35', user_limit: '2', asaas_sync_enabled: 'Não' }

export default function Page() {
  const [session, setSession] = useState(false), [loading, setLoading] = useState(true), [email, setEmail] = useState(''), [password, setPassword] = useState(''), [error, setError] = useState('')
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false), [profileName, setProfileName] = useState('V'), [requests, setRequests] = useState<CatalogRequest[]>([]), [requestHistoryPage, setRequestHistoryPage] = useState(1), [notificationsOpen, setNotificationsOpen] = useState(false), [decisionNote, setDecisionNote] = useState(''), [view, setView] = useState('overview'), [companies, setCompanies] = useState<Company[]>([]), [propertyUsage, setPropertyUsage] = useState<PropertyUsage[] | null>(null), [propertyUsageError, setPropertyUsageError] = useState(''), [subscriptions, setSubscriptions] = useState<Subscription[]>([]), [brokerRequests, setBrokerRequests] = useState<BrokerRequest[]>([]), [search, setSearch] = useState(''), [modal, setModal] = useState(false), [editingCompany, setEditingCompany] = useState<Company | null>(null), [saving, setSaving] = useState(false), [notice, setNotice] = useState(''), [form, setForm] = useState<FormState>(emptyForm), [alertRows, setAlertRows] = useState<LeadAlert[]>([]), [alertOpen, setAlertOpen] = useState(false), [adminUserId, setAdminUserId] = useState(''), [publicLeads, setPublicLeads] = useState<PublicLead[]>([]), [leadStatusDraft, setLeadStatusDraft] = useState<Record<string,string>>({}), [brokerReplyDraft, setBrokerReplyDraft] = useState<Record<string,string>>({}), [replySavingId, setReplySavingId] = useState(''), [plans,setPlans] = useState<Plan[]>([]), [planModal,setPlanModal] = useState(false), [editingPlan,setEditingPlan] = useState<Plan|null>(null), [planForm,setPlanForm] = useState<PlanForm>(emptyPlanForm), [planSaving,setPlanSaving] = useState(false), [asaasSync,setAsaasSync] = useState<any>(null), [asaasSyncBusy,setAsaasSyncBusy] = useState(false)
  async function loadPropertyUsage() {
    setPropertyUsageError('')
    const { data: { session: current } } = await supabase.auth.getSession()
    if (!current?.access_token) { setPropertyUsage(null); setPropertyUsageError('Sessão administrativa expirada. Entre novamente.'); return }
    try {
      const response = await fetch('/api/admin/property-usage', { headers: { Authorization: `Bearer ${current.access_token}` }, cache: 'no-store' })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(result.error || 'Não foi possível consultar o uso de imóveis.')
      setPropertyUsage(result.usage || [])
    } catch (error) {
      setPropertyUsage(null)
      setPropertyUsageError(error instanceof Error ? error.message : 'Não foi possível consultar o uso de imóveis.')
    }
  }  async function loadData() { setNotice('Atualizando dados...'); const [c, s, q, br, pl] = await Promise.all([supabase.from('crm_companies').select('*').order('created_at', { ascending: false }), supabase.from('crm_subscriptions').select('*').order('created_at', { ascending: false }), supabase.from('crm_catalog_change_requests').select('*').order('created_at',{ascending:false}).limit(200), supabase.from('crm_requests').select('*').order('created_at',{ascending:false}), supabase.from('crm_plans').select('*').order('display_order')]); if (c.error || s.error) { setNotice('Não foi possível carregar os dados.'); return } setCompanies(c.data || []); setSubscriptions(s.data || []); if (!pl.error) setPlans((pl.data || []) as Plan[]); if (!br.error) { const companyNames = new Map((c.data || []).map((company: Company) => [company.id, company.name])); setBrokerRequests(((br.data || []) as BrokerRequest[]).map(item => ({...item, company_name: companyNames.get(item.company_id) || 'Imobiliária'}))) }
    const catalogRequests = (q.data || []) as CatalogRequest[]
    const requesterIds = [...new Set(catalogRequests.map(item => item.requested_by).filter(Boolean))]
    const [profilesResult, companiesResult] = await Promise.all([
      requesterIds.length ? supabase.from('profiles').select('id,full_name').in('id', requesterIds) : Promise.resolve({ data: [] as {id:string;full_name:string|null}[] }),
      supabase.from('crm_companies').select('id,name,contact_name,contact_email')
    ])
    const profiles = new Map((profilesResult.data || []).map((profile: {id:string;full_name:string|null}) => [profile.id, profile.full_name]))
    const companyMap = new Map((companiesResult.data || []).map((company: {id:string;name:string;contact_name:string|null;contact_email:string|null}) => [company.id, company]))
    setRequests(catalogRequests.map(item => {
      const company = companyMap.get(item.company_id)
      return { ...item, requester_name: profiles.get(item.requested_by) || company?.contact_name || null, requester_email: company?.contact_email || null, company_name: company?.name || null }
    }))
    await loadPropertyUsage(); setNotice('Dados atualizados agora.') }
  useEffect(() => { (async () => { const { data: { session: current } } = await supabase.auth.getSession(); if (!current) { setLoading(false); return } const { data: profile } = await supabase.from('profiles').select('full_name,role').eq('id', current.user.id).maybeSingle(); if (profile?.role !== 'admin') { await supabase.auth.signOut(); setError('Esta conta não possui permissão de administrador.'); setLoading(false); return } setProfileName((profile.full_name || current.user.email || 'V').charAt(0).toUpperCase()); setAdminUserId(current.user.id); setSession(true); await loadData(); await loadLeadAlerts(current.user.id); setLoading(false) })() }, [])
  const subs = useMemo(() => new Map(subscriptions.map(s => [s.company_id, s])), [subscriptions])
  const filtered = companies.filter(c => [c.name, c.slug, c.contact_name, c.contact_email].some(v => String(v || '').toLowerCase().includes(search.toLowerCase()))).filter(c => view !== 'subscriptions' || subs.has(c.id))
  const totals = { active: subscriptions.filter(s => s.status === 'active').length, mrr: subscriptions.filter(s => s.status === 'active').reduce((sum, s) => sum + Number(s.monthly_price || 0), 0) }
  const title = { leads: ['Leads', 'Interessados em contratar o Versus CRM pelo site institucional.'], overview: ['Visão geral', 'Clientes, planos e estrutura da plataforma.'], clients: ['Clientes', 'Cadastre e acompanhe as empresas que usam o Versus CRM.'], subscriptions: ['Assinaturas', 'Consulte plano, preço, limites e situação das assinaturas.'], plans: ['Planos', 'Cadastre, consulte e edite os planos comerciais do Versus CRM.'], domains: ['Sites e domínios', 'Prepare os endereços de cada cliente.'], catalog: ['Solicitações', 'Revise pedidos de cadastro e alteração de condomínios e construtoras enviados pelas imobiliárias.'], calculator: ['Calculadora de preços', 'Simule o valor mensal de imóveis e usuários adicionais com base nos planos atuais.'] }[view as 'overview' | 'clients' | 'subscriptions' | 'domains' | 'leads' | 'calculator'] || ['Leads','Consulte os interessados vindos do site institucional.']
  async function loadPublicLeads() { setNotice('Consultando interessados do site...'); const { data, error } = await supabase.from('leads_site').select('id,nome,telefone,email,interesse,mensagem,status,origem_url,campanha,converted_company_id,created_at').order('created_at',{ascending:false}); if(error){setNotice('Não foi possível consultar leads_site: '+error.message);return} setPublicLeads((data||[]) as PublicLead[]); setNotice(`${(data||[]).filter((lead: PublicLead) => lead.status !== 'convertido').length} interessados encontrados.`) }
  async function updateLeadStatus(lead: PublicLead, status: string) { const { error } = await supabase.from('leads_site').update({status,updated_at:new Date().toISOString()}).eq('id',lead.id); if(error){setNotice('Não foi possível atualizar o status: '+error.message);return} setPublicLeads(prev=>prev.map(row=>row.id===lead.id?{...row,status}:row));setNotice('Status atualizado.') }
  async function convertLeadToClient(lead: PublicLead) {
    if (!lead.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(lead.email)) { setNotice('Este lead não possui e-mail válido para iniciar a contratação.'); return }
    if (lead.converted_company_id) { setNotice('Este lead já está vinculado a um cliente.'); return }
    const selectedPlan = plans.find(p => p.name.toLowerCase() === String(lead.interesse || '').replace(/^plano\s*/i, '').trim().toLowerCase() && p.active)
    if (!selectedPlan) { setNotice('Não identifiquei um plano ativo no interesse deste lead. Confira o interesse antes de converter.'); return }
    if (!window.confirm(`Preparar ${lead.nome} para contratar o plano ${selectedPlan.name} (${money(selectedPlan.monthly_price)}/mês)? Será criado um cadastro pendente, sem liberar acesso antes da confirmação do pagamento.`)) return
    setNotice('Preparando cadastro e checkout...')
    const { data: { session: current } } = await supabase.auth.getSession()
    if (!current?.access_token) { setNotice('Sessão administrativa expirou. Entre novamente.'); return }
    const name = lead.nome.trim()
    const slugBase = slugify(name)
    if (!slugBase) { setNotice('Não foi possível gerar o endereço do site a partir do nome do lead.'); return }
    const { data: existing, error: lookupError } = await supabase.from('crm_companies').select('slug')
    if (lookupError) { setNotice('Não foi possível verificar os sites existentes.'); return }
    const used = new Set((existing || []).map((row: {slug:string}) => row.slug))
    let slug = slugBase, suffix = 2
    while (used.has(slug)) slug = `${slugBase}-${suffix++}`
    const response = await fetch('/api/admin/provision-client', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${current.access_token}` },
      body: JSON.stringify({
        leadId: lead.id, name, slug, contactName: name, email: lead.email.trim().toLowerCase(),
        phone: lead.telefone, accountStatus: 'pending', subscriptionStatus: 'pending',
        planName: selectedPlan.name, planCode: selectedPlan.code,
        monthlyPrice: selectedPlan.monthly_price, propertyLimit: selectedPlan.property_limit,
        photoLimit: selectedPlan.photo_limit, userLimit: selectedPlan.user_limit,
        paymentRequired: true,
      }),
    })
    const provision = await response.json().catch(()=>({}))
    if (!response.ok) { setNotice('Não foi possível preparar o cadastro: ' + (provision.error || 'erro no provisionamento')); return }
    setPublicLeads(prev=>prev.map(row=>row.id===lead.id?{...row,status:'convertido',converted_company_id:provision.companyId}:row))
    setLeadStatusDraft(prev=>({...prev,[lead.id]:'convertido'}))
    const checkoutLink = `https://versuscrm.com.br/contratar?plano=${encodeURIComponent(selectedPlan.code)}&empresa=${encodeURIComponent(provision.companyId)}`
    setNotice(`Cadastro pendente criado para ${provision.companyName}. Envie este link ao cliente para concluir o pagamento: ${checkoutLink}`)
    await loadData()
  }
  async function deleteLead(lead: PublicLead) { if (!window.confirm(`Excluir definitivamente o lead de ${lead.nome}?`)) return; const { error } = await supabase.from('leads_site').delete().eq('id', lead.id); if (error) { setNotice('Não foi possível excluir o lead.'); return } setPublicLeads(prev => prev.filter(row => row.id !== lead.id)); setNotice('Lead excluído com sucesso.') }
  async function loadLeadAlerts(userId: string) { if (!userId) return; const [{ data, error }, { data: pendingCatalog }] = await Promise.all([supabase.from('crm_user_notifications').select('id,title,message,status,created_at,lead_request_id,company_id,request_id,entity_type,action').eq('user_id',userId).order('created_at',{ascending:false}).limit(30), supabase.from('crm_catalog_change_requests').select('id,entity_type,action,created_at,company_id,proposed_data').eq('status','pending').order('created_at',{ascending:false}).limit(30)]); if (error) return; const catalogAlerts: LeadAlert[] = (pendingCatalog || []).map((item: any) => ({ id:'catalog-'+item.id, title: item.action === 'create' ? 'Novo cadastro aguardando aprovação' : 'Alteração de condomínio aguardando aprovação', message: `${item.entity_type === 'developer' ? 'Construtora' : 'Condomínio'}: ${item.proposed_data?.name || 'Cadastro'} · ${companies.find(company=>company.id===item.company_id)?.name || 'Imobiliária'}`, status:'unread', created_at:item.created_at, lead_request_id:null, company_id:item.company_id, request_id:item.id, entity_type:'catalog_request', action:'review_catalog_request' })); setAlertRows([...((data || []) as LeadAlert[]), ...catalogAlerts].sort((a,b)=>new Date(b.created_at).getTime()-new Date(a.created_at).getTime()).slice(0,30)) }
  async function markAlertRead(alert: LeadAlert) { if (alert.status !== 'read' && !alert.id.startsWith('catalog-')) { await supabase.from('crm_user_notifications').update({status:'read',read_at:new Date().toISOString()}).eq('id',alert.id).eq('user_id',adminUserId); setAlertRows(prev=>prev.map(row=>row.id===alert.id?{...row,status:'read'}:row)) } setAlertOpen(false); const catalogId=alert.request_id || alert.action?.match(/(?:view_request|view_catalog_request):([0-9a-f-]{8,})/i)?.[1]; if (alert.entity_type === 'catalog_request' || alert.action === 'review_catalog_request' || alert.action?.startsWith('view_catalog_request:') || (catalogId && !alert.lead_request_id && alert.entity_type !== 'request' && alert.entity_type !== 'crm_request')) { setView('catalog'); await loadData(); if(catalogId) window.setTimeout(() => (document.getElementById('catalog-request-' + catalogId) || document.getElementById('req_' + catalogId))?.scrollIntoView({behavior:'smooth',block:'center'}), 350) } else { setView('leads'); await Promise.all([loadData(), loadPublicLeads()]); const leadId=alert.lead_request_id || (alert.action?.match(/(?:view_lead|open_lead):([0-9a-f-]{8,})/i)||[])[1] || alert.request_id; if(leadId) window.setTimeout(() => (document.getElementById('broker-request-' + leadId) || document.getElementById('public-lead-' + leadId))?.scrollIntoView({behavior:'smooth',block:'center'}), 350) } }
  async function decideCatalogRequest(item: CatalogRequest, decision: 'approved' | 'rejected') {
    const note = decision === 'rejected' ? window.prompt('Informe o motivo da rejeição (opcional):') : ''
    if (note === null) return
    const actionLabel = decision === 'approved' ? 'aprovar' : 'rejeitar'
    if (!window.confirm(`Confirma ${actionLabel} esta solicitação?`)) return
    const { data: { session: current } } = await supabase.auth.getSession()
    if (!current?.access_token) { setNotice('Sessão administrativa expirada. Entre novamente.'); return }
    setNotice('Processando decisão...')
    try {
      const response = await fetch('/api/admin/decide-catalog-request', { method:'POST', headers:{'Content-Type':'application/json',Authorization:`Bearer ${current.access_token}`}, body:JSON.stringify({requestId:item.id,decision,note}) })
      const result = await response.json().catch(()=>({}))
      if (!response.ok) {
        setNotice(`Falha ao ${actionLabel} (HTTP ${response.status}): ${result.error || result.message || 'O servidor não informou o motivo.'}`)
        return
      }
      setNotice(decision === 'approved' ? 'Solicitação aprovada e cadastro atualizado.' : 'Solicitação rejeitada.')
      await loadData()
      await loadLeadAlerts(adminUserId)
    } catch (error) {
      console.error('[Versus CRM] Erro ao decidir solicitação:', error)
      setNotice('Não foi possível comunicar com o servidor. A solicitação continua pendente; tente novamente.')
    }
  }
  async function sendBrokerReply(item: BrokerRequest) {
    const message = (brokerReplyDraft[item.id] || '').trim()
    if (!message) { setNotice('Escreva a resposta antes de enviar.'); return }
    if (!window.confirm('Enviar resposta ao corretor?')) return
    setReplySavingId(item.id)
    const { data: { session: current } } = await supabase.auth.getSession()
    if (!current?.user?.id) { setNotice('Sessão administrativa expirada. Entre novamente.'); setReplySavingId(''); return }
    const { error: updateError } = await supabase.from('crm_requests').update({admin_response: message, responded_at: new Date().toISOString(), responded_by: current.user.id, status: 'resolved'}).eq('id', item.id)
    if (updateError) { setNotice('Não foi possível enviar a resposta: ' + updateError.message); setReplySavingId(''); return }
    setBrokerReplyDraft(prev => ({...prev,[item.id]:''}))
    setNotice('Resposta registrada. O corretor poderá visualizá-la na área de solicitações.')
    setReplySavingId('')
    await loadData()
  }
  async function login(e: FormEvent) { e.preventDefault(); setError(''); const cleanEmail = email.trim().toLowerCase(); const { error: loginError } = await supabase.auth.signInWithPassword({ email: cleanEmail, password }); if (loginError) { console.error('[Versus CRM auth]', loginError.message, loginError.status); const message = loginError.message.toLowerCase(); setError(message.includes('invalid login credentials') ? 'E-mail ou senha inválidos. Confira os dados e tente novamente.' : message.includes('email not confirmed') ? 'Este e-mail ainda não foi confirmado no Supabase.' : 'Falha na autenticação: ' + loginError.message); return } const { data: { session: current } } = await supabase.auth.getSession(); if (!current?.user?.id) { setError('A autenticação foi concluída, mas a sessão não foi criada. Atualize a página e tente novamente.'); return } const { data: profile, error: profileError } = await supabase.from('profiles').select('full_name,role').eq('id', current.user.id).maybeSingle(); if (profileError) { setError('Login realizado, mas não foi possível consultar seu perfil: ' + profileError.message); await supabase.auth.signOut(); return } if (profile?.role !== 'admin') { await supabase.auth.signOut(); setError('Esta conta não possui permissão de administrador.'); return } setProfileName((profile.full_name || cleanEmail).charAt(0).toUpperCase()); setAdminUserId(current.user.id); setSession(true); await loadData(); await loadLeadAlerts(current.user.id) }
  function updateForm<K extends keyof FormState>(key: K, value: FormState[K]) { setForm(prev => ({ ...prev, [key]: value })) }
  async function deleteClient(company: Company) {
    const typed = window.prompt('EXCLUSÃO DEFINITIVA\\nCliente: ' + company.name + '\\nSlug: ' + company.slug + '\\nRemoverá imóveis, cadastros, assinatura, membros e arquivos associados.\\n\\nDigite exatamente o nome para confirmar:')
    if (typed === null) return
    if (typed.trim() !== company.name) { setNotice('Nome não confere. Exclusão cancelada.'); return }
    const { data: { session: current } } = await supabase.auth.getSession()
    if (!current?.access_token) { setNotice('Sessão administrativa expirada. Entre novamente.'); return }
    setSaving(true); setNotice('Excluindo cliente e relacionamentos...')
    try {
      const response = await fetch('/api/admin/delete-client', { method:'POST', headers:{'Content-Type':'application/json',Authorization:'Bearer ' + current.access_token}, body:JSON.stringify({companyId:company.id,confirmName:typed.trim()}) })
      const result = await response.json().catch(()=>({}))
      if (!response.ok) { setNotice(result.error || 'Falha ao excluir cliente.'); setSaving(false); return }
      setModal(false); setEditingCompany(null); setForm(emptyForm)
      setNotice('Cliente ' + result.deletedCompany + ' excluído; ' + (result.removedAuthUsers?.length || 0) + ' usuário(s) Auth removido(s).')
      await loadData()
    } catch { setNotice('Falha de comunicação. Não foi recebida confirmação da exclusão.') }
    setSaving(false)
  }
  async function saveClient(e: FormEvent) {
    e.preventDefault()
    const name = form.name.trim(), contact = form.contact_name.trim(), contactEmail = form.contact_email.trim()
    let slug = slugify(form.slug || name)
    if (!name || !contact || !contactEmail || !slug || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) { setNotice('Preencha os campos obrigatórios.'); return }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail)) { setNotice('Informe um e-mail válido.'); return }
    const selectedPlan = plans.find(p => p.name === form.plan_name && p.active)
    if (!selectedPlan) { setNotice('Selecione um plano ativo cadastrado na seção Planos.'); return }
    const properties = selectedPlan.property_limit, photos = selectedPlan.photo_limit, price = selectedPlan.monthly_price

    // Prevent duplicate company names before attempting the insert. If the
    // company already exists, load its persisted data into the edit form.
    const duplicateCompany = !editingCompany
      ? companies.find(company => company.name.trim().toLocaleLowerCase('pt-BR') === name.toLocaleLowerCase('pt-BR'))
      : null
    if (duplicateCompany) {
      const existingSubscription = subs.get(duplicateCompany.id)
      setEditingCompany(duplicateCompany)
      setForm({
        name: duplicateCompany.name,
        slug: duplicateCompany.slug,
        contact_name: duplicateCompany.contact_name || '',
        contact_email: duplicateCompany.contact_email || '',
        contact_phone: duplicateCompany.contact_phone || '',
        account_status: duplicateCompany.status || 'active',
        subscription_status: existingSubscription?.status || 'trial',
        monthly_price: String(existingSubscription?.monthly_price ?? 100),
        property_limit: String(existingSubscription?.property_limit ?? duplicateCompany.max_properties ?? 100),
        photo_limit: String(existingSubscription?.photo_limit ?? duplicateCompany.max_photos_per_property ?? 35),
        plan_name: existingSubscription?.plan_name || 'Essencial',
        user_limit: String(existingSubscription?.user_limit ?? 2),
        asaas_sync_enabled: duplicateCompany.asaas_sync_enabled ? 'Sim' : 'Não',
      })
      setNotice(`Já existe um cliente com o nome "${duplicateCompany.name}". Carregamos o cadastro existente para você editar, sem criar uma duplicidade.`)
      return
    }

    setSaving(true)
    if (editingCompany) {
      setNotice('Salvando alterações do cliente...')
      let { data: { session: currentSession } } = await supabase.auth.getSession()
      if (!currentSession?.access_token) {
        const { data: refreshed, error: refreshError } = await supabase.auth.refreshSession()
        currentSession = refreshed.session
        if (refreshError || !currentSession?.access_token) {
          setNotice('Sua sessão administrativa não está mais válida. Faça login novamente e tente salvar o cliente.')
          setSaving(false)
          return
        }
      }
      const response = await fetch('/api/admin/update-client', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${currentSession.access_token}` },
        body: JSON.stringify({
          companyId: editingCompany.id, name, slug, contactName: contact, email: contactEmail,
          phone: form.contact_phone.trim() || null, accountStatus: form.account_status,
          subscriptionStatus: form.subscription_status, planName: form.plan_name, asaasSyncEnabled: form.asaas_sync_enabled === 'Sim',
        }),
      })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) {
        setNotice('Não foi possível atualizar o cliente: ' + (result.error || 'falha inesperada'))
        setSaving(false)
        return
      }
      setModal(false)
      setEditingCompany(null)
      setForm(emptyForm)
      setNotice('Cliente e assinatura atualizados com sucesso.')
      setSaving(false)
      await loadData()
      return
    }
    setNotice('Criando empresa e assinatura...')
    let { data: { session: currentSession } } = await supabase.auth.getSession()
    if (!currentSession?.access_token) {
      const { data: refreshed, error: refreshError } = await supabase.auth.refreshSession()
      currentSession = refreshed.session
      if (refreshError || !currentSession?.access_token) {
        setNotice('Sua sessão administrativa não está mais válida. Faça login novamente e tente criar o cliente.')
        setSaving(false)
        return
      }
    }

    const { data: existingSlugs, error: slugsError } = await supabase.from('crm_companies').select('slug')
    if (slugsError) { setNotice('Não foi possível verificar os endereços disponíveis.'); setSaving(false); return }
    const taken = new Set((existingSlugs || []).map((item: { slug: string }) => item.slug))
    const baseSlug = slug
    let suffix = 2
    while (taken.has(slug)) slug = `${baseSlug}-${suffix++}`

    const response = await fetch('/api/admin/provision-client', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${currentSession.access_token}` },
      body: JSON.stringify({
        name, slug, contactName: contact, email: contactEmail,
        phone: form.contact_phone.trim() || null,
        accountStatus: form.account_status, subscriptionStatus: form.subscription_status,
        planName: form.plan_name, userLimit: Number(form.user_limit), monthlyPrice: price, propertyLimit: properties, photoLimit: photos,
      }),
    })
    const provision = await response.json().catch(() => ({}))
    if (!response.ok) {
      setNotice(`Cliente não criado: ${provision.error || 'falha ao criar o acesso do cliente'}`)
      setSaving(false)
      return
    }

    setModal(false)
    setForm(emptyForm)
    setNotice(provision.initialPassword ? `Cliente criado com acesso automático. Login: ${provision.email} | Senha inicial: ${provision.initialPassword}. Painel: https://versuscrm.vercel.app/${provision.slug}/area-cliente. Oriente o cliente a trocar a senha após o primeiro acesso.` : `Cliente criado e conta existente vinculada. Login: ${provision.email}. A senha atual foi mantida. Painel: https://versuscrm.vercel.app/${slug}/area-cliente.`)
    setSaving(false)
    await loadData()
  }
  if (loading) return <main className="min-h-screen bg-[#0b1020] text-white grid place-items-center">Carregando Versus CRM...</main>
  if (!session) return <main className="min-h-screen bg-[#0b1020] text-[#0b2940] grid place-items-center px-4 py-8"><section className="w-full max-w-md rounded-2xl border border-[#dfe4e8] bg-white p-8 shadow-2xl text-[#0b2940]"><Brand subtitle="PAINEL ADMINISTRATIVO"/><h1 className="mt-10 text-2xl font-bold text-[#0b2940]">Acesso administrativo</h1><p className="mt-2 text-sm text-[#68737d]">Entre com sua conta de administrador do Versus CRM.</p><form onSubmit={login} className="mt-8 grid gap-4"><Field label="E-mail"><input className="input" type="email" autoComplete="username" inputMode="email" autoCapitalize="none" spellCheck={false} required value={email} onChange={e => setEmail(e.target.value)}/></Field><Field label="Senha"><input className="input" type="password" autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)}/></Field><button className="rounded-lg bg-[#d3aa62] px-4 py-3 font-bold text-[#061d2d]">Entrar no painel</button>{error && <p role="alert" aria-live="polite" className="rounded-lg border border-[#b42318]/20 bg-[#b42318]/5 p-3 text-sm text-[#b42318]">{error}</p>}</form></section></main>
  async function runAsaasSync(mode:'preview'|'sync') {
    if(mode==='sync' && !window.confirm('Criar no Asaas os clientes ausentes e vincular os existentes? Nenhuma cobrança ou assinatura será gerada.')) return
    const {data:{session:current}}=await supabase.auth.getSession()
    if(!current?.access_token){setNotice('Sessão administrativa expirada.');return}
    setAsaasSyncBusy(true);setNotice(mode==='preview'?'Preparando prévia da sincronização...':'Sincronizando clientes no Asaas...')
    try{
      const response=await fetch('/api/admin/sync-asaas-customers',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+current.access_token},body:JSON.stringify({mode})})
      const result=await response.json()
      if(!response.ok) throw new Error(result.error||'Falha na sincronização.')
      setAsaasSync(result);setNotice(mode==='preview'?'Prévia concluída. Revise os resultados antes de sincronizar.':'Sincronização concluída. Confira o relatório abaixo.')
    }catch(e){setNotice(e instanceof Error?e.message:'Falha na sincronização.')}finally{setAsaasSyncBusy(false)}
  }

  async function manageClientAccess(company: Company) {
    const first = window.prompt(`Defina uma senha inicial/nova para ${company.name} (mínimo de 12 caracteres):`)
    if (first === null) return
    if (first.length < 12) { setNotice('A senha precisa ter pelo menos 12 caracteres.'); return }
    const second = window.prompt('Digite a mesma senha novamente para confirmar:')
    if (second === null) return
    if (first !== second) { setNotice('As senhas não conferem. Nenhuma alteração foi feita.'); return }
    const { data: { session: current } } = await supabase.auth.getSession()
    if (!current?.access_token) { setNotice('Sua sessão administrativa expirou. Entre novamente.'); return }
    setNotice('Atualizando acesso de ' + company.name + '...')
    const response = await fetch('/api/admin/manage-client-access', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + current.access_token },
      body: JSON.stringify({ companyId: company.id, password: first }),
    })
    const result = await response.json().catch(() => ({}))
    if (!response.ok) { setNotice(result.error || 'Não foi possível atualizar o acesso.'); return }
    setNotice(`Acesso de ${result.email} configurado com sucesso. A senha definida já pode ser usada na área do cliente.`)
  }

  return <main className="min-h-screen bg-[#f4f6f8] text-[#202a33]"><aside className={`fixed inset-y-0 left-0 z-40 flex flex-col bg-[#061d2d] text-[#e8eef2] shadow-lg transition-all duration-200 ${sidebarCollapsed ? 'w-[70px]' : 'w-[230px]'}`}><a href="/" className="flex h-24 shrink-0 flex-col items-center justify-center border-b border-[#23394a] text-[#d3aa62] no-underline"><strong className="font-serif text-[31px] tracking-tight">VERSUS</strong>{!sidebarCollapsed && <small className="mt-1 text-[7px] tracking-[4px] text-white">CRM</small>}</a><nav className="grid gap-1 overflow-y-auto p-2"><p className={`px-3 pb-2 pt-3 text-[10px] font-bold uppercase tracking-[.15em] text-[#9aabb6] ${sidebarCollapsed ? 'hidden' : ''}`}>Plataforma</p><Nav icon={<LayoutDashboard/>} active={view === 'overview'} onClick={() => setView('overview')}>Visão geral</Nav><Nav icon={<CreditCard/>} active={view === 'subscriptions'} onClick={() => setView('subscriptions')}>Assinaturas</Nav><Nav icon={<Pencil/>} active={view === 'plans'} onClick={() => {setView('plans');setSearch('')}}>Planos</Nav><Nav icon={<Globe2/>} active={view === 'domains'} onClick={() => setView('domains')}>Sites e domínios</Nav><Nav icon={<ClipboardList/>} active={view === 'leads'} onClick={() => {setView('leads');loadPublicLeads()}}>Leads</Nav><Nav icon={<Check/>} active={view === 'catalog'} onClick={() => {setView('catalog');loadData()}}>Solicitações {requests.filter(item => item.status === 'pending').length > 0 ? `(${requests.filter(item => item.status === 'pending').length})` : ''}</Nav><Nav icon={<Calculator/>} active={view === 'calculator'} onClick={() => setView('calculator')}>Calculadora</Nav></nav><div className="mt-auto border-t border-[#23394a] p-2"><Nav icon={<ExternalLink/>} onClick={() => window.open("https://versuscrm-site.vercel.app", "_blank", "noopener,noreferrer")}>Página de vendas</Nav><button onClick={() => setSidebarCollapsed(v => !v)} className="mt-2 flex w-full items-center justify-center gap-1 rounded-lg py-2 text-xs text-[#d3aa62] hover:bg-[#142f43]" aria-label={sidebarCollapsed ? 'Expandir menu' : 'Recolher menu'}>{sidebarCollapsed ? <Menu className="size-4"/> : <><ChevronLeft className="size-4"/> Recolher menu</>}</button></div></aside><section className={`min-w-0 transition-[margin] duration-200 ${sidebarCollapsed ? 'ml-[70px]' : 'ml-[230px]'}`}><header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-[#dfe4e8] bg-white px-5 shadow-sm md:px-8"><div><p className="text-xs text-[#68737d]">Versus CRM / {title[0]}</p><strong>Central de gestão</strong></div><div className="relative"><button onClick={()=>{setAlertOpen(v=>!v);if(!alertOpen)loadLeadAlerts(adminUserId)}} aria-label="Notificações de leads" title="Notificações de leads" className="relative flex items-center gap-2 rounded-lg border border-[#d3aa62]/50 bg-[#fffaf0] px-3 py-2 text-[#0b2940] shadow-sm hover:bg-[#f8edd8]"><Bell className="size-5"/><span className="hidden text-sm font-semibold sm:inline">Notificações</span>{alertRows.filter(n=>n.status!=="read").length>0&&<span className="absolute -right-2 -top-2 min-w-5 rounded-full bg-red-600 px-1 text-center text-[10px] font-bold leading-5 text-white shadow">{alertRows.filter(n=>n.status!=="read").length}</span>}</button>{alertOpen && (
<div className="absolute right-0 top-12 z-50 w-[min(92vw,380px)] overflow-hidden rounded-xl border border-[#dfe4e8] bg-white shadow-xl">
  <div className="flex items-center justify-between border-b border-[#e7ebef] p-4">
    <strong>Alertas e novos leads</strong>
    <button onClick={() => setAlertOpen(false)} aria-label="Fechar"><X className="size-4"/></button>
  </div>
  <div className="max-h-[420px] overflow-auto">
    {alertRows.length > 0 ? alertRows.map(alert => (
      <button key={alert.id} onClick={() => markAlertRead(alert)} className="block w-full border-b border-[#edf0f2] p-4 text-left hover:bg-[#f7f9fb]">
        <div className="flex items-start gap-2">
          <span className={alert.status !== "read" ? "mt-1 size-2 shrink-0 rounded-full bg-[#d3aa62]" : "mt-1 size-2 shrink-0 rounded-full bg-transparent"} />
          <div>
            <strong className="block text-sm">{alert.title}</strong>
            {(alert.request_id || alert.action?.match(/(?:view_request|view_catalog_request):([0-9a-f-]{8,})/i)?.[1]) && <span className="mt-1 block text-[10px] font-bold text-[#52616b]">Código: SOL-{String(alert.request_id || alert.action?.match(/(?:view_request|view_catalog_request):([0-9a-f-]{8,})/i)?.[1]).replace(/-/g, "").slice(0,8).toUpperCase()}</span>}
            <span className="mt-1 block text-xs text-[#68737d]">{alert.message}</span>
            <span className="mt-1 block text-[10px] text-[#8a95a3]">{new Date(alert.created_at).toLocaleString("pt-BR")}</span>
          </div>
        </div>
      </button>
    )) : <p className="p-5 text-sm text-[#68737d]">Nenhum alerta por enquanto.</p>}
  </div>
</div>
)}</div></header><div className="mx-auto max-w-[1400px] p-5 md:p-8">{view !== 'overview' && <div className="flex flex-wrap items-start justify-between gap-4"><div><h1 className="text-3xl font-bold tracking-tight">{title[0]}</h1><p className="mt-1 text-sm text-[#68737d]">{title[1]}</p></div>{view === 'plans' ? <button onClick={() => {setEditingPlan(null);setPlanForm(emptyPlanForm);setPlanModal(true);setNotice('')}} className="flex items-center gap-2 rounded-lg bg-[#d3aa62] px-4 py-3 font-bold text-[#061d2d]"><Plus/> Cadastrar plano</button> : view !== 'catalog' && view !== 'subscriptions' && view !== 'domains' && <button onClick={() => { setEditingCompany(null); setForm(emptyForm); setNotice(''); setModal(true) }} className="flex items-center gap-2 rounded-lg bg-[#d3aa62] px-4 py-3 font-bold text-[#061d2d]"><Plus/> Cadastrar cliente</button>}</div>}{view !== 'catalog' && view !== 'plans' && view !== 'overview' && <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4"><Stat label="Clientes cadastrados" value={companies.length} hint="Contas na plataforma"/><Stat label="Assinaturas ativas" value={totals.active} hint="Status de assinatura"/><Stat label="MRR atual" value={money(totals.mrr)} hint="Receita recorrente"/><Stat label="Limites controlados" value="100%" hint="Definidos pelo admin"/></div>}<div className={view === 'catalog' ? 'mt-4 flex flex-wrap items-center justify-between gap-3' : 'mt-6 flex flex-wrap items-center justify-between gap-3'}>{view !== 'catalog' && view !== 'plans' && view !== 'overview' && (<div className="relative w-full max-w-md"><Search className="absolute left-3 top-3 size-4 text-[#68737d]"/><input className="input pl-10" placeholder={view === 'leads' ? 'Buscar leads por nome, e-mail ou WhatsApp...' : 'Buscar clientes...'} value={search} onChange={e => setSearch(e.target.value)}/></div>)}{view !== 'overview' && <button onClick={loadData} className="flex items-center gap-2 rounded-lg border border-[#dfe4e8] px-3 py-2 text-sm text-[#68737d]"><RefreshCw/> Atualizar</button>}</div>{notice && view !== 'overview' && <p className="mt-4 text-sm text-[#68737d]">{notice}</p>}{asaasSync&&view==='subscriptions'&&<section className="mt-4 rounded-xl border border-[#dfe4e8] bg-white p-4"><div className="flex flex-wrap items-center justify-between gap-2"><strong>Relatório Sinc. Asaas</strong><button onClick={()=>setAsaasSync(null)} className="text-sm text-[#68737d]">Fechar</button></div><p className="mt-2 text-sm text-[#68737d]">Total: {asaasSync.total} · Criados: {asaasSync.summary?.created||0} · Vinculados: {asaasSync.summary?.linked||0} · Já vinculados: {asaasSync.summary?.alreadyLinked||0} · Ambíguos: {asaasSync.summary?.ambiguous||0} · Erros: {asaasSync.summary?.errors||0}</p><div className="mt-3 max-h-72 overflow-auto"><table className="w-full text-left text-xs"><thead><tr className="border-b"><th className="p-2">Cliente</th><th className="p-2">E-mail</th><th className="p-2">Resultado</th><th className="p-2">Detalhe</th></tr></thead><tbody>{(asaasSync.report||[]).map((item:any)=><tr key={item.companyId} className="border-b"><td className="p-2">{item.name}</td><td className="p-2">{item.email||'—'}</td><td className="p-2">{item.status}</td><td className="p-2">{item.message||item.asaasCustomerId||'—'}</td></tr>)}</tbody></table></div></section>}{view === 'overview' ? <OverviewDashboard companies={companies} subscriptions={subscriptions} propertyUsage={propertyUsage} propertyUsageError={propertyUsageError} onAddClient={() => { setEditingCompany(null); setForm(emptyForm); setNotice(''); setModal(true) }}/> : view === 'calculator' ? <PricingCalculator plans={plans}/> : view === 'plans' ? <div className="mt-4 overflow-hidden rounded-xl border border-[#dfe4e8] bg-white"><div className="overflow-x-auto"><table className="w-full min-w-[850px] text-left text-sm"><thead className="bg-[#f5f7f8] text-xs uppercase text-[#68737d]"><tr><th className="p-4">Nº</th><th className="p-4">Plano</th><th className="p-4">Mensalidade</th><th className="p-4">Usuários</th><th className="p-4">Imóveis</th><th className="p-4">Fotos/imóvel</th><th className="p-4">Status</th><th className="p-4">Ações</th></tr></thead><tbody>{plans.map(plan => <tr key={plan.id} className="border-t border-[#edf0f2]"><td className="p-4">{plan.plan_number}</td><td className="p-4"><strong>{plan.name}</strong><span className="block text-xs text-[#68737d]">{plan.description}</span></td><td className="p-4">{money(plan.monthly_price)}</td><td className="p-4">{plan.user_limit}</td><td className="p-4">{plan.property_limit}</td><td className="p-4">{plan.photo_limit}</td><td className="p-4">{plan.active ? 'Ativo' : 'Inativo'}</td><td className="p-4"><button onClick={() => {setEditingPlan(plan);setPlanForm({name:plan.name,description:plan.description||'',monthly_price:formatPlanPrice(plan.monthly_price),user_limit:String(plan.user_limit),property_limit:String(plan.property_limit),photo_limit:String(plan.photo_limit),active:plan.active});setPlanModal(true)}} className="rounded-lg border px-3 py-2 text-xs font-semibold"><Pencil className="mr-1 inline size-3"/>Editar</button></td></tr>)}</tbody></table></div>{plans.length===0&&<p className="p-6 text-sm text-[#68737d]">Nenhum plano cadastrado.</p>}</div> : view === 'catalog' ? <div className="mt-4 grid gap-4">{requests.filter(item => item.status === 'pending').map(item => {
  const before = item.current_data || {}, after = item.proposed_data || {}
  const labels: Record<string,string> = {name:'Nome',normalized_name:'Nome normalizado',legal_name:'Razão social',trade_name:'Nome fantasia',document:'Documento',cnpj:'CNPJ',phone:'Telefone',email:'E-mail',website:'Site',partnership_manager_name:'Responsável',partnership_manager_phone:'Telefone do responsável',description:'Descrição',logo_url:'Logo',active:'Ativo',address:'Endereço',number:'Número',complement:'Complemento',neighborhood:'Bairro',city:'Cidade',state:'Estado',cep:'CEP',construction_year:'Ano de construção',delivery_year:'Ano de entrega',units:'Unidades',towers:'Torres',floors:'Andares',builder:'Construtora',features:'Características',source_urls:'Fontes',evidence:'Evidências',confidence:'Confiança',cnae:'CNAE',cnae_description:'Descrição CNAE',status:'Status',opened_at:'Data de abertura',legal_nature:'Natureza jurídica',capital_social:'Capital social',unit_area_min:'Área mínima',unit_area_max:'Área máxima',unit_bedrooms_min:'Dormitórios mínimos',unit_bedrooms_max:'Dormitórios máximos',unit_bathrooms_min:'Banheiros mínimos',unit_bathrooms_max:'Banheiros máximos',unit_parking_min:'Vagas mínimas',unit_parking_max:'Vagas máximas',unit_specs_evidence:'Evidências das unidades',unit_specs_source_url:'Fonte das unidades',unit_specs_confidence:'Confiança das unidades',fonte_unica:'Fonte única',cover_image_url:'Imagem de capa',page_published:'Página publicada',page_slug:'Slug da página',details:'Detalhes'}
  const actionName = item.action === 'create' ? 'Novo cadastro' : item.action === 'delete' ? 'Exclusão solicitada' : 'Alteração solicitada'
  const hiddenSystemFields = new Set(['updated_at','normalized_name','fonte_unica','evidence','confidence','source_urls'])
  const values = item.action === 'delete' ? Object.entries(before).filter(([key]) => !hiddenSystemFields.has(key)) : Object.entries(after).filter(([key,value]) => !hiddenSystemFields.has(key) && JSON.stringify(before[key] ?? null) !== JSON.stringify(value ?? null))
  const showValue = (value: unknown) => value == null || value === '' ? '—' : typeof value === 'boolean' ? (value ? 'Sim' : 'Não') : Array.isArray(value) ? (value.length ? value.join(', ') : '—') : typeof value === 'object' ? JSON.stringify(value) : String(value)
  return <article key={item.id} className="rounded-xl border border-[#dfe4e8] bg-white p-5 shadow-sm"><div className="flex flex-wrap items-start justify-between gap-3"><div><span className={`rounded-full px-3 py-1 text-xs font-bold ${item.status === 'approved' ? 'bg-green-100 text-green-800' : item.status === 'rejected' ? 'bg-red-100 text-red-800' : 'bg-[#fff5dd] text-[#805b15]'}`}>{item.status === 'approved' ? 'Aprovada' : item.status === 'rejected' ? 'Recusada' : 'Aguardando aprovação'}</span><h2 className="mt-3 text-xl font-bold">{actionName}: {String(after.name || before.name || 'Cadastro')}</h2><p className="mt-1 text-xs text-[#68737d]">{item.entity_type === 'developer' ? 'Construtora' : 'Condomínio'} · {item.company_name || 'Imobiliária'} · {item.requester_name || item.requester_email || 'Solicitante'} · {new Date(item.created_at).toLocaleString('pt-BR')}</p></div></div><div className="mt-5"><div className="mb-2 grid grid-cols-2 gap-3 px-3 text-xs font-bold uppercase tracking-wide text-[#68737d]"><span>{item.action === 'create' ? 'Valor solicitado' : item.action === 'delete' ? 'Dados atuais' : 'De · Atual'}</span>{item.action === 'update' && <span>Para · Solicitado</span>}</div><div className="grid gap-3 sm:grid-cols-2">{values.map(([key,value]) => <div key={key} className="rounded-lg border border-[#e7ebef] bg-[#f8fafb] p-3 text-sm"><strong className="block border-b border-[#e7ebef] pb-2">{labels[key] || key}</strong>{item.action === 'update' ? <div className="mt-2 grid grid-cols-2 gap-3"><div className="min-w-0"><span className="mb-1 block text-[11px] font-semibold text-[#68737d]">DE</span><p className="break-words text-[#344451]">{showValue(before[key])}</p></div><div className="min-w-0 border-l border-[#e1e6e9] pl-3"><span className="mb-1 block text-[11px] font-semibold text-[#168044]">PARA</span><p className="break-words font-semibold text-[#174b32]">{showValue(value)}</p></div></div> : <p className="mt-2 break-words font-semibold text-[#174b32]">{showValue(value)}</p>}</div>)}</div>{item.action === 'update' && values.length === 0 && <p className="rounded-lg bg-[#f8fafb] p-4 text-sm text-[#68737d]">Não foram identificadas diferenças entre os dados atuais e os solicitados.</p>}</div><div className="mt-5 flex flex-wrap gap-2 border-t border-[#edf0f2] pt-4">{item.status === 'pending' ? <><button onClick={() => decideCatalogRequest(item,'approved')} className="rounded-lg bg-[#d3aa62] px-4 py-2.5 text-sm font-bold text-[#061d2d]">Aprovar e aplicar</button><button onClick={() => decideCatalogRequest(item,'rejected')} className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-semibold text-red-700">Rejeitar</button></> : <p className="text-sm text-[#68737d]">{item.status === 'approved' ? 'Aprovação concluída.' : 'Solicitação recusada.'}</p>}</div></article>
})}{requests.filter(item => item.status !== 'pending').length > 0 && (() => { const completed = requests.filter(item => item.status !== 'pending'); const pages = Math.ceil(completed.length / 5); const page = Math.min(requestHistoryPage, pages); const visible = completed.slice((page - 1) * 5, page * 5); return <section className="mt-8 rounded-xl border border-[#dfe4e8] bg-white p-5 shadow-sm"><div className="mb-4 flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-xl font-bold text-[#0b2940]">Histórico de solicitações</h2><p className="mt-1 text-sm text-[#68737d]">Solicitações aprovadas e recusadas.</p></div><span className="rounded-full bg-[#eef2f5] px-3 py-1 text-xs font-bold text-[#52616b]">{completed.length} registro(s)</span></div><div className="grid gap-2">{visible.map(item => { const data = item.proposed_data || item.current_data || {}; const code = 'SOL-' + String(item.id).replace(/-/g,'').slice(0,8).toUpperCase(); return <article key={item.id} id={"catalog-request-" + item.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#e7ebef] bg-[#f8fafb] p-3 scroll-mt-24"><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><strong className="text-sm text-[#0b2940]">{code}</strong><span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${item.status === 'approved' ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>{item.status === 'approved' ? 'Aprovada' : 'Recusada'}</span></div><p className="mt-1 truncate text-sm font-semibold text-[#344451]">{String(data.name || 'Solicitação de condomínio')}</p><p className="mt-1 text-xs font-semibold text-[#344451]">Cliente solicitante: {item.company_name || 'Não identificado'}</p><p className="mt-1 text-xs text-[#68737d]">Solicitado por: {item.requester_name || item.requester_email || 'Usuário não identificado'} · {item.entity_type === 'developer' ? 'Construtora' : 'Condomínio'} · {new Date(item.created_at).toLocaleString('pt-BR')}</p></div></article>})}</div>{pages > 1 && <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#edf0f2] pt-4"><button disabled={page <= 1} onClick={() => setRequestHistoryPage(p => Math.max(1,p-1))} className="rounded-lg border border-[#dfe4e8] px-3 py-2 text-sm font-semibold text-[#344451] disabled:opacity-40">← Anterior</button><span className="text-xs font-semibold text-[#68737d]">Página {page} de {pages}</span><button disabled={page >= pages} onClick={() => setRequestHistoryPage(p => Math.min(pages,p+1))} className="rounded-lg border border-[#dfe4e8] px-3 py-2 text-sm font-semibold text-[#344451] disabled:opacity-40">Próxima →</button></div>}</section>})()}{requests.length === 0 && brokerRequests.length === 0 && <div className="rounded-xl border border-dashed border-[#d3aa62] bg-white p-10 text-center text-[#68737d]">✓<p className="mt-2">Nenhuma solicitação pendente no momento.</p></div>}</div> : view === 'leads' ? <><div className="mt-4 overflow-hidden rounded-xl border border-[#dfe4e8] bg-white"><table className="w-full text-left text-sm"><thead className="border-b border-[#dfe4e8] text-[#68737d]"><tr><th className="p-4">Contato</th><th className="p-3 text-center">WhatsApp</th><th className="p-4">Interesse</th><th className="p-4">Campanha</th><th className="p-4">Origem</th><th className="p-4">Recebido em</th><th className="p-4">Status</th><th className="p-4 text-right">Ações</th></tr></thead><tbody>{publicLeads.filter(l=>l.status!=='convertido').filter(l=>[l.nome,l.email,l.telefone,l.interesse].some(v=>String(v||'').toLowerCase().includes(search.toLowerCase()))).map(lead=><tr key={lead.id} id={"public-lead-" + lead.id} className="border-b border-[#edf0f2] scroll-mt-24"><td className="p-4"><strong>{lead.nome}</strong>{lead.mensagem&&<span className="mt-1 block max-w-md text-xs text-[#68737d]">{lead.mensagem}</span>}{lead.origem_url&&<a href={lead.origem_url} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-xs text-[#0b2940] hover:underline">Ver site de origem <ExternalLink className="size-3"/></a>}</td><td className="p-3 text-center">{lead.telefone&&<a href={"https://wa.me/" + (String(lead.telefone).replace(/\\D/g,'').startsWith('55') ? String(lead.telefone).replace(/\\D/g,'') : "55" + String(lead.telefone).replace(/\\D/g,''))} target="_blank" rel="noreferrer" title={'Conversar no WhatsApp com ' + lead.nome} aria-label={'WhatsApp ' + lead.nome} className="inline-flex size-12 items-center justify-center rounded-full bg-[#25D366] text-white shadow-sm transition hover:scale-105 hover:bg-[#1ebe5d] hover:shadow-md focus:outline-none focus:ring-2 focus:ring-[#128C4A] focus:ring-offset-2"><MessageCircle className="size-7 stroke-[2.2]"/></a>}</td><td className="p-4">{lead.interesse||'Interesse comercial'}</td><td className="p-4">{lead.campanha||'Orgânico / direto'}</td><td className="p-4">{lead.origem_url||'Site institucional'}</td><td className="p-4 whitespace-nowrap">{new Date(lead.created_at).toLocaleString('pt-BR')}</td><td className="p-4"><select className="input min-w-[155px] text-xs" value={leadStatusDraft[lead.id] || lead.status} onChange={e=>{const value=e.target.value;if(value==='convert_client'){setLeadStatusDraft(prev=>({...prev,[lead.id]:value}));return}setLeadStatusDraft(prev=>({...prev,[lead.id]:value}));updateLeadStatus(lead,value)}}><option value="novo">Novo</option><option value="contatado">Em contato</option><option value="qualificado">Qualificado</option><option value="convert_client">Converter cliente</option><option value="convertido">Convertido</option><option value="perdido">Perdido</option></select>{(leadStatusDraft[lead.id]||lead.status)==='convert_client'&&<button onClick={()=>convertLeadToClient(lead)} className="mt-2 rounded-md bg-[#0b2940] px-3 py-2 text-xs font-semibold text-white hover:bg-[#173c58]">Atualizar</button>}{lead.status==='convertido'&&<span className="block mt-1 text-[10px] text-emerald-700">Cliente criado</span>}</td><td className="p-4 text-right"><button onClick={() => deleteLead(lead)} title="Excluir lead" aria-label={'Excluir lead de ' + lead.nome} className="inline-flex items-center justify-center rounded-lg border border-red-200 p-2 text-red-600 transition hover:bg-red-50"><Trash2 className="size-4"/></button></td></tr>)}</tbody></table>{publicLeads.filter(l=>l.status!=='convertido').length===0&&<p className="p-8 text-center text-[#68737d]">Nenhum interessado cadastrado pelo site institucional.</p>}</div></> : <div className="mt-4 overflow-hidden rounded-xl border border-[#dfe4e8] bg-white"><table className="w-full text-left text-sm"><thead className="border-b border-[#dfe4e8] text-[#68737d]"><tr><th className="p-4">Cliente</th><th className="p-4">Site público</th><th className="p-4">Sinc. Asaas</th><th className="p-4">Assinatura</th><th className="p-4">Plano</th></tr></thead><tbody>{filtered.map(c => { const s = subs.get(c.id); return <tr key={c.id} className="border-b border-[#edf0f2]"><td className="p-4"><strong>{c.name}</strong><span className="block text-xs text-[#68737d]">{c.contact_email}</span></td><td className="p-4"><a className="inline-flex items-center gap-1 text-[#0b2940] hover:underline" href={'/' + c.slug} target="_blank" rel="noreferrer">versuscrm.vercel.app/{c.slug} <ExternalLink className="size-3"/></a></td><td className="p-4"><span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${c.asaas_sync_enabled ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>{c.asaas_sync_enabled ? "Sim" : "Não"}</span></td><td className="p-4">{s ? statusLabel[s.status] || s.status : '—'}</td><td className="p-4">{s ? (s.plan_name + ' · ' + money(s.monthly_price)) : '—'}<span className="block text-xs text-[#68737d]">{s?.property_limit || c.max_properties} imóveis · {s?.photo_limit || c.max_photos_per_property || 35} fotos/imóvel</span><div className="mt-3 flex flex-wrap gap-2"><button onClick={() => { setEditingCompany(c); setForm({ name: c.name, slug: c.slug, contact_name: c.contact_name || '', contact_email: c.contact_email || '', contact_phone: c.contact_phone || '', account_status: c.status || 'active', subscription_status: s?.status || 'trial', monthly_price: String(s?.monthly_price ?? 100), property_limit: String(s?.property_limit ?? c.max_properties ?? 100), photo_limit: String(s?.photo_limit ?? c.max_photos_per_property ?? 35), plan_name: s?.plan_name || 'Essencial', user_limit: String(s?.user_limit ?? 2), asaas_sync_enabled: c.asaas_sync_enabled ? 'Sim' : 'Não' }); setNotice(''); setModal(true) }} className="inline-flex items-center gap-1 rounded-lg border border-[#91a8ff]/40 px-3 py-2 text-xs font-semibold text-[#0b2940] hover:bg-[#d3aa62]/10"><Pencil className="size-3"/> Editar cliente</button><button onClick={() => manageClientAccess(c)} className="rounded-lg border border-[#91a8ff]/40 px-3 py-2 text-xs font-semibold text-[#0b2940] hover:bg-[#d3aa62]/10">Criar / redefinir acesso</button></div></td></tr> })}</tbody></table>{filtered.length === 0 && <p className="p-8 text-center text-[#68737d]">Nenhum cliente encontrado.</p>}</div> }</div></section>{planModal && <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 p-4"><section className="w-full max-w-2xl rounded-2xl bg-white p-6 shadow-2xl"><div className="mb-5 flex items-center justify-between"><div><h2 className="text-xl font-bold">{editingPlan ? 'Editar plano' : 'Cadastrar plano'}</h2><p className="text-sm text-[#68737d]">Defina preço e limites comerciais deste plano.</p></div><button onClick={()=>setPlanModal(false)}><X/></button></div><form onSubmit={async e=>{e.preventDefault();setPlanSaving(true);const payload={...(editingPlan?{}:{code:slugify(planForm.name)}),name:planForm.name.trim(),description:planForm.description.trim()||null,monthly_price:parseCurrencyInput(planForm.monthly_price),user_limit:Number(planForm.user_limit),property_limit:Number(planForm.property_limit),photo_limit:Number(planForm.photo_limit),active:planForm.active,updated_at:new Date().toISOString()};if(!payload.name||![payload.monthly_price,payload.user_limit,payload.property_limit,payload.photo_limit].every(Number.isFinite)||payload.monthly_price<0||payload.user_limit<1||payload.property_limit<1||payload.photo_limit<1){setNotice('Confira os dados e limites do plano.');setPlanSaving(false);return}const result=editingPlan?await supabase.from('crm_plans').update(payload).eq('id',editingPlan.id):await supabase.from('crm_plans').insert(payload);if(result.error){setNotice('Não foi possível salvar o plano: '+result.error.message)}else{setNotice('Plano salvo com sucesso.');setPlanModal(false);const {data}=await supabase.from('crm_plans').select('*').order('display_order');setPlans((data||[]) as Plan[])}setPlanSaving(false)}} className="grid gap-4"><div className="grid gap-4 sm:grid-cols-2"><Field label="Nome do plano *"><input className="input" required value={planForm.name} onChange={e=>setPlanForm(v=>({...v,name:e.target.value}))}/></Field><Field label="Mensalidade (R$) *"><div className="relative"><span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-[#68737d]">R$</span><input className="input pl-10" type="text" inputMode="numeric" placeholder="0,00" required value={planForm.monthly_price} onChange={e=>setPlanForm(v=>({...v,monthly_price:formatCurrencyInput(e.target.value)}))}/></div></Field><Field label="Quantidade de usuários *"><input className="input" type="number" min="1" required value={planForm.user_limit} onChange={e=>setPlanForm(v=>({...v,user_limit:e.target.value}))}/></Field><Field label="Limite de imóveis *"><input className="input" type="number" min="1" required value={planForm.property_limit} onChange={e=>setPlanForm(v=>({...v,property_limit:e.target.value}))}/></Field><Field label="Fotos por imóvel *"><input className="input" type="number" min="1" required value={planForm.photo_limit} onChange={e=>setPlanForm(v=>({...v,photo_limit:e.target.value}))}/></Field></div><Field label="Descrição"><textarea className="input min-h-20" value={planForm.description} onChange={e=>setPlanForm(v=>({...v,description:e.target.value}))}/></Field><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={planForm.active} onChange={e=>setPlanForm(v=>({...v,active:e.target.checked}))}/> Plano ativo e disponível para contratação</label><div className="flex justify-end gap-3 border-t pt-4"><button type="button" onClick={()=>setPlanModal(false)} className="rounded-lg border px-4 py-2">Cancelar</button><button disabled={planSaving} className="rounded-lg bg-[#d3aa62] px-5 py-2 font-bold text-[#061d2d]">{planSaving?'Salvando...':'Salvar plano'}</button></div></form></section></div>}{modal && <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4"><section className="max-h-[calc(100dvh-2rem)] w-full max-w-2xl overflow-y-auto overscroll-contain rounded-2xl border border-[#dfe4e8] bg-white p-6 shadow-2xl"><div className="flex items-start justify-between"><div><h2 className="text-xl font-bold">{editingCompany ? 'Editar cliente' : 'Cadastrar cliente'}</h2><p className="mt-1 text-sm text-[#68737d]">Edite os dados, a situação da conta e os limites do plano.</p></div><button onClick={() => { setModal(false); setEditingCompany(null) }} aria-label="Fechar"><X/></button></div><form onSubmit={saveClient} className="mt-6 grid gap-4">{notice && <p role="status" aria-live="polite" className="rounded-lg border border-[#d3aa62]/40 bg-[#fff8e8] p-3 text-sm text-[#5c461e]">{notice}</p>}<div className="grid gap-4 md:grid-cols-2"><Field label="Nome da imobiliária/corretor *"><input className="input" required value={form.name} onChange={e => { updateForm('name', e.target.value); updateForm('slug', slugify(e.target.value)) }}/></Field><Field label="Endereço do site (automático)"><input className="input" value={form.slug ? 'https://versuscrm.vercel.app/' + form.slug : 'Digite o nome para gerar o endereço'} readOnly /></Field><p className="md:col-span-2 -mt-3 text-xs text-[#68737d]">Ao alterar o nome, o endereço é atualizado automaticamente. O endereço anterior continuará redirecionando para o novo.</p><Field label="Nome do contato *"><input className="input" required value={form.contact_name} onChange={e => updateForm('contact_name', e.target.value)}/></Field><Field label="E-mail *"><input className="input" required type="email" value={form.contact_email} onChange={e => updateForm('contact_email', e.target.value)}/></Field><Field label="Telefone"><input className="input" value={form.contact_phone} onChange={e => updateForm('contact_phone', e.target.value)}/></Field><Field label="Status da conta"><select className="input" value={form.account_status} onChange={e => updateForm('account_status', e.target.value)}><option value="pending">Pendente</option><option value="active">Ativa</option><option value="suspended">Suspensa</option><option value="cancelled">Cancelada</option></select></Field><Field label="Plano contratado *"><select className="input" required value={form.plan_name} onChange={e => updateForm('plan_name', e.target.value)}>{!plans.some(p=>p.name===form.plan_name) && <option value={form.plan_name}>{form.plan_name} (legado)</option>}{plans.filter(p=>p.active).map(p=><option key={p.id} value={p.name}>{p.name}</option>)}</select><small className="text-xs text-[#68737d]">Preço e limites são definidos automaticamente pelo cadastro do plano.</small></Field><Field label="SincAsaas"><select className="input" value={form.asaas_sync_enabled} onChange={e => updateForm('asaas_sync_enabled', e.target.value)}><option value="Sim">Sim</option><option value="Não">Não</option></select></Field><Field label="Status da assinatura"><select className="input" value={form.subscription_status} onChange={e => updateForm('subscription_status', e.target.value)}><option value="trial">Teste</option><option value="active">Ativa</option><option value="pending">Pendente de pagamento</option><option value="past_due">Inadimplente</option><option value="cancelled">Cancelada</option></select></Field></div><div className="flex flex-wrap justify-between gap-3 border-t border-[#dfe4e8] pt-4">{editingCompany && <button type="button" disabled={saving} onClick={() => deleteClient(editingCompany)} className="inline-flex items-center gap-2 rounded-lg border border-red-300 px-4 py-3 text-sm font-bold text-red-700 hover:bg-red-50 disabled:opacity-50"><Trash2 className="size-4"/> Excluir cliente e dados</button>}<div className="ml-auto flex gap-3"><button type="button" onClick={() => { setModal(false); setEditingCompany(null) }} className="rounded-lg border border-[#dfe4e8] px-4 py-3 text-sm">Cancelar</button><button disabled={saving} className="rounded-lg bg-[#d3aa62] px-4 py-3 font-bold text-[#061d2d]">{saving ? 'Salvando...' : editingCompany ? 'Salvar alterações' : 'Salvar cliente'}</button></div></div></form></section></div>}</main>
}
function Field({ label, children }: { label: string; children: React.ReactNode }) { return <label className="grid gap-2 text-sm">{label}{children}</label> }
function Brand({ subtitle }: { subtitle: string }) { return <div className="flex items-center gap-2 px-2 text-xl font-black tracking-tight"><span className="grid size-9 place-items-center rounded-xl bg-gradient-to-br from-[#a6b9ff] to-[#647ef0] text-[#061d2d]">V</span><span>versus<small className="block text-[9px] tracking-[.17em] text-[#8d9ab3]">{subtitle}</small></span></div> }
function Nav({ children, icon, active, onClick }: { children: React.ReactNode; icon: React.ReactNode; active?: boolean; onClick?: () => void }) { return <button onClick={onClick} className={`flex w-full items-center gap-3 rounded-lg px-3 py-3 text-left text-sm ${active ? 'bg-[#829cff19] text-[#c2ceff]' : 'text-[#aebbd1] hover:bg-[#829cff19]'}`}>{icon}{children}</button> }
function Stat({ label, value, hint }: { label: string; value: string | number; hint: string }) { return <article className="rounded-xl border border-[#dfe4e8] bg-white p-5"><p className="text-sm text-[#68737d]">{label}</p><strong className="mt-3 block text-3xl">{value}</strong><small className="mt-1 block text-[#68737d]">{hint}</small></article> }

function OverviewDashboard({ companies, subscriptions, propertyUsage, propertyUsageError, onAddClient }: { companies: Company[]; subscriptions: Subscription[]; propertyUsage: PropertyUsage[] | null; propertyUsageError: string; onAddClient: () => void }) {
  const [usagePage, setUsagePage] = useState(1)
  const activeCompanies = companies.filter(company => company.status === 'active').length
  const trialSubscriptions = subscriptions.filter(subscription => subscription.status === 'trial').length
  const activeSubscriptions = subscriptions.filter(subscription => subscription.status === 'active')
  const monthlyRevenue = activeSubscriptions.reduce((sum, subscription) => sum + Number(subscription.monthly_price || 0), 0)
  const monthStart = new Date()
  const monthlySignups = Array.from({ length: 6 }, (_, index) => {
    const date = new Date(monthStart.getFullYear(), monthStart.getMonth() - 5 + index, 1)
    const count = companies.filter(company => {
      const createdAt = new Date(company.created_at)
      return createdAt.getFullYear() === date.getFullYear() && createdAt.getMonth() === date.getMonth()
    }).length
    return { label: date.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', ''), count }
  })
  const maxSignups = Math.max(1, ...monthlySignups.map(month => month.count))
  const subscriptionStatuses = [
    { key: 'active', label: 'Ativas', color: 'bg-[#d3aa62]' },
    { key: 'trial', label: 'Em teste', color: 'bg-[#173d57]' },
    { key: 'pending', label: 'Pendentes', color: 'bg-[#7b91a1]' },
    { key: 'past_due', label: 'Inadimplentes', color: 'bg-[#bd6b52]' },
    { key: 'cancelled', label: 'Canceladas', color: 'bg-[#c8cfd4]' },
  ].map(status => ({ ...status, count: subscriptions.filter(subscription => subscription.status === status.key).length }))
  const planCounts = subscriptions.reduce<Record<string, number>>((counts, subscription) => {
    counts[subscription.plan_name] = (counts[subscription.plan_name] || 0) + 1
    return counts
  }, {})
  const plans = Object.entries(planCounts).sort((left, right) => right[1] - left[1])
  const maxPlanCount = Math.max(1, ...plans.map(([, count]) => count))
  const subscriptionByCompany = new Map(subscriptions.map(subscription => [subscription.company_id, subscription]))
  const recentCompanies = [...companies].sort((left, right) => new Date(right.created_at).getTime() - new Date(left.created_at).getTime()).slice(0, 5)
  const usageByCompany = new Map((propertyUsage || []).map(item => [item.company_id, item]))
  const propertyRows = companies.map(company => {
    const usage = usageByCompany.get(company.id)
    const subscription = subscriptionByCompany.get(company.id)
    const limit = usage?.limit || subscription?.property_limit || company.max_properties || 0
    const used = usage?.used || 0
    return { company, subscription, limit, used, remaining: Math.max(0, limit - used), percent: limit ? Math.min(100, used / limit * 100) : 0 }
  }).sort((left, right) => right.percent - left.percent || left.remaining - right.remaining || left.company.name.localeCompare(right.company.name, 'pt-BR'))
  const usagePageCount = Math.max(1, Math.ceil(propertyRows.length / 10))
  const currentUsagePage = Math.min(usagePage, usagePageCount)
  const visiblePropertyRows = propertyRows.slice((currentUsagePage - 1) * 10, currentUsagePage * 10)
  const upgradeCandidates = propertyRows.filter(row => row.percent >= 80)

  return <div className="mt-0 grid gap-5">
    <section className="overflow-hidden rounded-2xl bg-[#0b2940] p-6 text-white shadow-sm md:flex md:items-end md:justify-between md:p-8">
      <div><span className="text-xs font-bold uppercase tracking-[.18em] text-[#d3aa62]">Painel executivo</span><h1 className="mt-2 text-2xl font-bold md:text-3xl">A saúde da sua operação</h1><p className="mt-2 max-w-2xl text-sm text-[#c4d0d8]">Clientes, assinaturas e receita em uma visão clara da plataforma.</p></div>
      <div className="mt-5 flex flex-col items-start gap-3 md:mt-0 md:items-end"><button onClick={onAddClient} className="inline-flex items-center gap-2 rounded-lg bg-[#d3aa62] px-4 py-3 text-sm font-bold text-[#061d2d] shadow-sm transition hover:bg-[#e0bd75]"><Plus className="size-4"/> Cadastrar cliente</button><span className="flex items-center gap-2 text-xs text-[#c4d0d8]"><span className="size-2 rounded-full bg-[#d3aa62]"/>{companies.length} clientes acompanhados</span></div>
    </section>

    <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <article className="rounded-xl border border-[#dfe4e8] bg-white p-5"><div className="flex items-center justify-between"><span className="text-sm font-medium text-[#68737d]">Clientes cadastrados</span><Building2 className="size-5 text-[#d3aa62]"/></div><strong className="mt-4 block text-3xl font-bold text-[#0b2940]">{companies.length}</strong><small className="mt-1 block text-[#68737d]">{activeCompanies} contas ativas</small></article>
      <article className="rounded-xl border border-[#dfe4e8] bg-white p-5"><div className="flex items-center justify-between"><span className="text-sm font-medium text-[#68737d]">Assinaturas ativas</span><CreditCard className="size-5 text-[#d3aa62]"/></div><strong className="mt-4 block text-3xl font-bold text-[#0b2940]">{activeSubscriptions.length}</strong><small className="mt-1 block text-[#68737d]">de {subscriptions.length} assinaturas</small></article>
      <article className="rounded-xl border border-[#dfe4e8] bg-white p-5"><div className="flex items-center justify-between"><span className="text-sm font-medium text-[#68737d]">Contas em teste</span><UserRound className="size-5 text-[#d3aa62]"/></div><strong className="mt-4 block text-3xl font-bold text-[#0b2940]">{trialSubscriptions}</strong><small className="mt-1 block text-[#68737d]">Acompanhe a conversão para planos pagos</small></article>
      <article className="rounded-xl border border-[#dfe4e8] bg-white p-5"><div className="flex items-center justify-between"><span className="text-sm font-medium text-[#68737d]">MRR ativo</span><Globe2 className="size-5 text-[#d3aa62]"/></div><strong className="mt-4 block text-3xl font-bold text-[#0b2940]">{money(monthlyRevenue)}</strong><small className="mt-1 block text-[#68737d]">Receita recorrente mensal</small></article>
    </section>

    <section className="grid gap-5 xl:grid-cols-5">
      <article className="rounded-xl border border-[#dfe4e8] bg-white p-5 shadow-sm xl:col-span-3">
        <div className="flex flex-wrap items-start justify-between gap-2"><div><h3 className="font-bold text-[#0b2940]">Novos clientes</h3><p className="mt-1 text-xs text-[#68737d]">Cadastros por mês · últimos 6 meses</p></div><span className="rounded-full bg-[#fff8e8] px-3 py-1 text-xs font-semibold text-[#775c25]">{companies.length} no total</span></div>
        <div className="mt-6 grid h-48 grid-cols-6 items-end gap-3 border-b border-[#e7ebef] pb-2 sm:gap-5">{monthlySignups.map((month, index) => <div key={`${month.label}-${index}`} className="flex h-full flex-col items-center justify-end gap-2"><span className="text-xs font-semibold text-[#52616b]">{month.count || ''}</span><div className="flex h-32 w-full items-end rounded-t-md bg-[#f3f5f6]"><div className="w-full rounded-t-md bg-gradient-to-t from-[#b98b3e] to-[#e0bd75] transition-all" style={{ height: `${month.count ? Math.max(10, month.count / maxSignups * 100) : 3}%` }} title={`${month.count} cliente(s)`}/></div><span className="text-[11px] capitalize text-[#68737d]">{month.label}</span></div>)}</div>
      </article>

      <article className="rounded-xl border border-[#dfe4e8] bg-white p-5 shadow-sm xl:col-span-2">
        <div><h3 className="font-bold text-[#0b2940]">Status das assinaturas</h3><p className="mt-1 text-xs text-[#68737d]">Distribuição da carteira atual</p></div>
        <div className="mt-5 grid gap-4">{subscriptionStatuses.map(status => <div key={status.key}><div className="mb-1.5 flex items-center justify-between text-xs"><span className="flex items-center gap-2 text-[#52616b]"><span className={`size-2.5 rounded-sm ${status.color}`}/>{status.label}</span><strong className="text-[#0b2940]">{status.count}</strong></div><div className="h-2 overflow-hidden rounded-full bg-[#edf0f2]"><div className={`h-full rounded-full ${status.color}`} style={{ width: `${subscriptions.length ? status.count / subscriptions.length * 100 : 0}%` }}/></div></div>)}</div>
      </article>
    </section>

    <section className="grid gap-5 xl:grid-cols-2">
      <article className="rounded-xl border border-[#dfe4e8] bg-white p-5 shadow-sm xl:col-span-2">
        <div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="font-bold text-[#0b2940]">Uso do limite de imóveis</h3><p className="mt-1 text-xs text-[#68737d]">Imóveis cadastrados em relação à quantidade contratada por cliente</p></div>{propertyUsage && <span className={`rounded-full px-3 py-1 text-xs font-semibold ${upgradeCandidates.length ? 'bg-[#fff8e8] text-[#775c25]' : 'bg-[#edf7ef] text-[#28733f]'}`}>{upgradeCandidates.length ? `${upgradeCandidates.length} para acompanhar` : 'Nenhum cliente perto do limite'}</span>}</div>
        {propertyUsage ? <><div className="mt-5 divide-y divide-[#edf0f2]">{visiblePropertyRows.map(({ company, subscription, limit, used, remaining, percent }) => {
          const attention = percent >= 80
          const reached = used >= limit
          const barColor = reached ? 'bg-[#bd5148]' : attention ? 'bg-[#d3aa62]' : 'bg-[#173d57]'
          return <div key={company.id} className="grid gap-3 py-4 md:grid-cols-[minmax(150px,1fr)_minmax(180px,1.5fr)_auto] md:items-center">
            <div className="min-w-0"><strong className="block truncate text-sm text-[#0b2940]">{company.name}</strong><span className="block truncate text-xs text-[#68737d]">{subscription?.plan_name || 'Plano não identificado'}</span></div>
            <div><div className="mb-1.5 flex items-center justify-between gap-3 text-xs"><span className="font-semibold text-[#344451]">{used} de {limit} imóveis contratados</span><span className="text-[#68737d]">{Math.round(percent)}%</span></div><div className="h-2 overflow-hidden rounded-full bg-[#edf0f2]"><div className={`h-full rounded-full ${barColor}`} style={{ width: `${percent}%` }}/></div></div>
            <div className="text-left md:min-w-40 md:text-right"><span className={`text-xs font-semibold ${reached ? 'text-[#a33c35]' : attention ? 'text-[#775c25]' : 'text-[#68737d]'}`}>{reached ? 'Limite atingido · oferecer aumento' : attention ? `${remaining} disponíveis · oferecer aumento` : `${remaining} imóveis disponíveis`}</span></div>
          </div>
        })}</div><div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#edf0f2] pt-4"><span className="text-xs text-[#68737d]">{propertyRows.length ? `Mostrando ${(currentUsagePage - 1) * 10 + 1}–${Math.min(currentUsagePage * 10, propertyRows.length)} de ${propertyRows.length} clientes` : 'Nenhum cliente cadastrado'}</span>{usagePageCount > 1 && <div className="flex items-center gap-2"><button type="button" disabled={currentUsagePage <= 1} onClick={() => setUsagePage(page => Math.max(1, page - 1))} className="rounded-lg border border-[#dfe4e8] px-3 py-2 text-xs font-semibold text-[#344451] disabled:opacity-40">Anterior</button><span className="text-xs text-[#68737d]">Página {currentUsagePage} de {usagePageCount}</span><button type="button" disabled={currentUsagePage >= usagePageCount} onClick={() => setUsagePage(page => Math.min(usagePageCount, page + 1))} className="rounded-lg border border-[#dfe4e8] px-3 py-2 text-xs font-semibold text-[#344451] disabled:opacity-40">Próxima</button></div>}</div></> : <p className={`mt-5 rounded-lg p-4 text-sm ${propertyUsageError ? 'bg-[#fff3f1] text-[#9b3f37]' : 'bg-[#f7f8f9] text-[#68737d]'}`}>{propertyUsageError || 'Carregando o uso de imóveis...'}</p>}
      </article>

      <article className="rounded-xl border border-[#dfe4e8] bg-white p-5 shadow-sm"><div><h3 className="font-bold text-[#0b2940]">Planos contratados</h3><p className="mt-1 text-xs text-[#68737d]">Composição das assinaturas cadastradas</p></div>{plans.length ? <div className="mt-5 grid gap-4">{plans.map(([name, count]) => <div key={name}><div className="mb-1.5 flex items-center justify-between text-sm"><span className="font-medium text-[#344451]">{name}</span><span className="text-xs text-[#68737d]">{count} {count === 1 ? 'cliente' : 'clientes'}</span></div><div className="h-2 overflow-hidden rounded-full bg-[#edf0f2]"><div className="h-full rounded-full bg-[#173d57]" style={{ width: `${count / maxPlanCount * 100}%` }}/></div></div>)}</div> : <p className="mt-5 rounded-lg bg-[#f7f8f9] p-4 text-sm text-[#68737d]">Nenhuma assinatura cadastrada.</p>}</article>

      <article className="rounded-xl border border-[#dfe4e8] bg-white p-5 shadow-sm"><div className="flex items-center justify-between"><div><h3 className="font-bold text-[#0b2940]">Cadastros recentes</h3><p className="mt-1 text-xs text-[#68737d]">Últimas contas adicionadas à plataforma</p></div><Building2 className="size-5 text-[#9aabb6]"/></div>{recentCompanies.length ? <div className="mt-4 divide-y divide-[#edf0f2]">{recentCompanies.map(company => { const subscription = subscriptionByCompany.get(company.id); return <div key={company.id} className="flex items-center justify-between gap-3 py-3"><div className="min-w-0"><strong className="block truncate text-sm text-[#0b2940]">{company.name}</strong><span className="block truncate text-xs text-[#68737d]">{company.contact_email}</span></div><div className="shrink-0 text-right"><span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${company.status === 'active' ? 'bg-emerald-50 text-emerald-700' : 'bg-[#fff8e8] text-[#775c25]'}`}>{statusLabel[company.status] || company.status}</span><span className="mt-1 block text-[10px] text-[#68737d]">{subscription ? `${subscription.plan_name} · ${statusLabel[subscription.status] || subscription.status}` : 'Sem assinatura'}</span></div></div> })}</div> : <p className="mt-5 rounded-lg bg-[#f7f8f9] p-4 text-sm text-[#68737d]">Nenhum cliente cadastrado.</p>}</article>
    </section>
  </div>
}

// Classes kept local to preserve the existing visual language.

function PricingCalculator({ plans }: { plans: Plan[] }) {
  const [selectedPlanId, setSelectedPlanId] = useState('')
  const [extraProperties, setExtraProperties] = useState(0)
  const [extraUsers, setExtraUsers] = useState(0)
  const activePlans = plans.filter(plan => plan.active).sort((a, b) => a.monthly_price - b.monthly_price)
  const benchmarkPlans = activePlans.filter(plan => !/personalizado|custom/i.test(`${plan.name} ${plan.code}`))
  const selectedPlan = activePlans.find(plan => plan.id === selectedPlanId) || activePlans[0]

  const averageStep = (getCapacity: (plan: Plan) => number) => {
    const ordered = [...benchmarkPlans].sort((a, b) => getCapacity(a) - getCapacity(b))
    const rates: number[] = []
    for (let index = 1; index < ordered.length; index += 1) {
      const previous = ordered[index - 1]
      const current = ordered[index]
      const capacityDelta = getCapacity(current) - getCapacity(previous)
      const priceDelta = current.monthly_price - previous.monthly_price
      if (capacityDelta > 0 && priceDelta > 0) rates.push(priceDelta / capacityDelta)
    }
    return rates.length ? rates.reduce((sum, rate) => sum + rate, 0) / rates.length : 0
  }
  const propertyRate = averageStep(plan => plan.property_limit)
  const userRate = averageStep(plan => plan.user_limit)
  const propertyAddition = Math.max(0, Number(extraProperties) || 0) * propertyRate
  const userAddition = Math.max(0, Number(extraUsers) || 0) * userRate
  const estimatedTotal = Number(selectedPlan?.monthly_price || 0) + propertyAddition + userAddition

  return <section className="mt-6 grid gap-5 lg:grid-cols-[1.1fr_.9fr]">
    <article className="rounded-xl border border-[#dfe4e8] bg-white p-6 shadow-sm">
      <div className="flex items-start gap-3"><span className="rounded-lg bg-[#fff8e8] p-2 text-[#b88735]"><Calculator className="size-5"/></span><div><h2 className="text-lg font-bold text-[#0b2940]">Monte uma proposta</h2><p className="mt-1 text-sm text-[#68737d]">Escolha um plano e ajuste os adicionais para simular o valor mensal.</p></div></div>
      {activePlans.length ? <div className="mt-6 grid gap-5">
        <label className="grid gap-2 text-sm font-semibold text-[#344451]">Plano base<select className="input font-normal" value={selectedPlan?.id || ''} onChange={event => setSelectedPlanId(event.target.value)}>{activePlans.map(plan => <option key={plan.id} value={plan.id}>{plan.name} · {money(plan.monthly_price)}/mês</option>)}</select></label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="grid gap-2 text-sm font-semibold text-[#344451]">Imóveis adicionais<input className="input" type="number" min="0" step="1" value={extraProperties} onChange={event => setExtraProperties(Math.max(0, Number(event.target.value) || 0))}/><span className="text-xs font-normal text-[#68737d]">Acima dos {selectedPlan?.property_limit || 0} imóveis incluídos.</span></label>
          <label className="grid gap-2 text-sm font-semibold text-[#344451]">Usuários adicionais<input className="input" type="number" min="0" step="1" value={extraUsers} onChange={event => setExtraUsers(Math.max(0, Number(event.target.value) || 0))}/><span className="text-xs font-normal text-[#68737d]">Acima dos {selectedPlan?.user_limit || 0} usuários incluídos.</span></label>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#edf0f2] pt-4"><p className="text-xs text-[#68737d]">Estimativa mensal; não altera a assinatura do cliente.</p><button type="button" onClick={() => { setExtraProperties(0); setExtraUsers(0) }} className="rounded-lg border border-[#dfe4e8] px-3 py-2 text-sm text-[#344451] hover:bg-[#f7f8f9]">Zerar adicionais</button></div>
      </div> : <p className="mt-6 rounded-lg bg-[#fff8e8] p-4 text-sm text-[#775c25]">Cadastre ao menos um plano ativo para começar a simulação.</p>}
    </article>
    <article className="rounded-xl bg-[#0b2940] p-6 text-white shadow-sm">
      <p className="text-xs font-bold uppercase tracking-[.14em] text-[#d3aa62]">Valor mensal estimado</p><strong className="mt-2 block text-4xl">{money(estimatedTotal)}</strong><p className="mt-1 text-sm text-[#c7d3dc]">por mês</p>
      <div className="mt-6 space-y-3 border-t border-white/15 pt-5 text-sm">
        <div className="flex justify-between gap-4"><span className="text-[#c7d3dc]">Plano {selectedPlan?.name || '—'}</span><span>{money(selectedPlan?.monthly_price || 0)}</span></div>
        <div className="flex justify-between gap-4"><span className="text-[#c7d3dc]">{extraProperties} imóveis extras</span><span>+ {money(propertyAddition)}</span></div>
        <div className="flex justify-between gap-4"><span className="text-[#c7d3dc]">{extraUsers} usuários extras</span><span>+ {money(userAddition)}</span></div>
      </div>
      <div className="mt-6 rounded-lg bg-white/10 p-4 text-xs leading-relaxed text-[#e7edf2]"><strong className="block text-white">Médias de referência usadas</strong><span className="mt-2 block">{money(propertyRate)} por imóvel adicional · {money(userRate)} por usuário adicional</span><span className="mt-2 block text-[#c7d3dc]">Estimativa calculada pela média dos aumentos de preço e limite entre planos ativos. O plano Personalizado é excluído da média.</span></div>
    </article>
  </section>
}


