import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const cors = {"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info","Access-Control-Allow-Methods":"POST, OPTIONS"};
const out = (body: unknown, status=200) => new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json"}});
const generateInitialPassword = () => {
 const bytes = new Uint8Array(24);
 crypto.getRandomValues(bytes);
 return Array.from(bytes, value => value.toString(16).padStart(2, "0")).join("");
};
Deno.serve(async req => {
 if(req.method==="OPTIONS") return new Response("ok",{headers:cors});
 if(req.method!=="POST") return out({error:"Método não permitido."},405);
 try {
  const url=Deno.env.get("SUPABASE_URL")!, anon=Deno.env.get("SUPABASE_ANON_KEY")!, key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  if(!url||!anon||!key) return out({error:"Configuração do Supabase incompleta."},500);
  const token=(req.headers.get("authorization")||"").replace(/^Bearer\s+/i,"");
  if(!token) return out({error:"Sessão administrativa ausente."},401);
  const auth=createClient(url,anon,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data:u,error:ue}=await auth.auth.getUser(token);
  if(ue||!u.user) return out({error:"Sessão inválida."},401);
  const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
  const b=await req.json().catch(()=>null), action=String(b?.action||"");

  // Tenant team operations are authorized by the caller's membership, never by user_metadata.
  if(["team-list","team-invite","team-role","team-remove","team-update","team-transfer-leads","team-transfer-properties"].includes(action)) {
   const companyId=String(b?.companyId||"").trim();
   if(!companyId) return out({error:"Imobiliária não informada."},400);
   const {data:company,error:companyError}=await db.from("crm_companies").select("id,name,status").eq("id",companyId).maybeSingle();
   if(companyError||!company||company.status!=="active") return out({error:"Imobiliária não encontrada ou inativa."},404);
   const {data:callerMembership,error:callerError}=await db.from("crm_memberships").select("role").eq("company_id",companyId).eq("user_id",u.user.id).maybeSingle();
   if(callerError||!callerMembership||!["owner","admin"].includes(callerMembership.role)) return out({error:"Somente o proprietário ou administrador desta imobiliária pode gerenciar a equipe."},403);
   const isOwner=callerMembership.role==="owner";
   const {data:subscription,error:subscriptionError}=await db.from("crm_subscriptions").select("plan_code,plan_name,status,monthly_price,user_limit,property_limit,photo_limit").eq("company_id",companyId).order("created_at",{ascending:false}).limit(1).maybeSingle();
   if(subscriptionError)return out({error:"Não foi possível consultar a assinatura da imobiliária."},500);
   // Resolve o plano pelo catálogo central. O nome é fallback para registros antigos
   // cujo plan_code foi gravado incorretamente antes da integração com crm_plans.
   let catalogPlan:any=null;
   if(subscription?.plan_code){
    const {data}=await db.from("crm_plans").select("id,plan_number,code,name,description,monthly_price,user_limit,property_limit,photo_limit,active").eq("code",subscription.plan_code).maybeSingle();
    catalogPlan=data;
   }
   if(!catalogPlan&&subscription?.plan_name){
    const {data}=await db.from("crm_plans").select("id,plan_number,code,name,description,monthly_price,user_limit,property_limit,photo_limit,active").ilike("name",subscription.plan_name).maybeSingle();
    catalogPlan=data;
   }
   const planCode=String(catalogPlan?.code||subscription?.plan_code||"start").toLowerCase();
   const planName=String(catalogPlan?.name||subscription?.plan_name||"Start");
   const userLimit=Number(catalogPlan?.user_limit??subscription?.user_limit??1);
   const propertyLimit=Number(catalogPlan?.property_limit??subscription?.property_limit??0);
   const photoLimit=Number(catalogPlan?.photo_limit??subscription?.photo_limit??35);
   const monthlyPrice=Number(catalogPlan?.monthly_price??subscription?.monthly_price??0);
   if(action==="team-list") {
    const {data:members,error}=await db.from("crm_memberships").select("user_id,role,created_at").eq("company_id",companyId).order("created_at",{ascending:true});
    if(error) return out({error:"Não foi possível carregar a equipe."},500);
    const ids=(members||[]).map(x=>x.user_id).filter(Boolean);
    // O painel só precisa consultar os usuários vinculados a esta imobiliária.
    // Evita paginar toda a tabela global do Auth (até 10 mil contas) e buscar
    // todos os leads para depois contar em memória.
    const [
     profilesResult,permissionResult,rolePermissionResult,permissionRowsResult,
     ...memberResults
    ]=await Promise.all([
     db.from("profiles").select("id,full_name,phone,cpf_cnpj,creci,company,avatar_url").in("id",ids.length?ids:["00000000-0000-0000-0000-000000000000"]),
     db.from("permissions").select("key,label,description,category").order("category").order("label"),
     db.from("role_permissions").select("role,permission_key,allowed"),
     db.from("crm_membership_permissions").select("user_id,permission_key,allowed").eq("company_id",companyId),
     ...ids.map(async(userId:string)=>{
      const [authResult,leadResult,propertyResult,contactResult,requestResult]=await Promise.all([
       db.auth.admin.getUserById(userId),
       db.from("crm_leads").select("id",{count:"exact",head:true}).eq("company_id",companyId).eq("assigned_to",userId),
       db.from("properties").select("id",{count:"exact",head:true}).eq("company_id",companyId).eq("created_by",userId),
       db.from("crm_contacts").select("id",{count:"exact",head:true}).eq("company_id",companyId).eq("created_by",userId),
       db.from("crm_requests").select("id",{count:"exact",head:true}).eq("company_id",companyId).eq("assigned_to",userId)
      ]);
      return {userId,email:authResult.data?.user?.email||"",authError:authResult.error,assignedLeads:leadResult.count||0,leadError:leadResult.error,assignedProperties:propertyResult.count||0,propertyError:propertyResult.error,assignedContacts:contactResult.count||0,contactError:contactResult.error,assignedRequests:requestResult.count||0,requestError:requestResult.error};
     })
    ]);
    if(profilesResult.error)return out({error:"Não foi possível carregar os perfis da equipe."},500);
    if(permissionResult.error)return out({error:"Não foi possível carregar o catálogo de permissões."},500);
    if(rolePermissionResult.error)return out({error:"Não foi possível carregar as permissões padrão das funções."},500);
    if(permissionRowsResult.error)return out({error:"Não foi possível carregar as permissões individuais."},500);
    if(memberResults.some(x=>x.authError))return out({error:"Não foi possível consultar os e-mails da equipe."},500);
    if(memberResults.some(x=>x.leadError||x.propertyError||x.contactError||x.requestError))return out({error:"Não foi possível consultar todas as dependências dos membros."},500);
    const profiles=profilesResult.data||[];
    const memberDetails=new Map(memberResults.map(x=>[x.userId,x]));
    const permissionOverrides:Record<string,Record<string,boolean>>={};
    (permissionRowsResult.data||[]).forEach((row:any)=>{(permissionOverrides[row.user_id]||(permissionOverrides[row.user_id]={}))[row.permission_key]=row.allowed;});
    const rows=(members||[]).map(m=>{
     const profile=profiles.find(p=>p.id===m.user_id);
     const detail=memberDetails.get(m.user_id);
     return {...m,...(profile||{}),email:detail?.email||"",assigned_leads:detail?.assignedLeads||0,assigned_properties:detail?.assignedProperties||0,assigned_contacts:detail?.assignedContacts||0,assigned_requests:detail?.assignedRequests||0};
    });
    const {count:usedProperties,error:propertiesCountError}=await db.from("properties").select("id",{count:"exact",head:true}).eq("company_id",companyId);
    if(propertiesCountError)return out({error:"Não foi possível consultar a quantidade de imóveis."},500);
    return out({ok:true,company:{id:company.id,name:company.name},subscription:{planCode,planName,planNumber:catalogPlan?.plan_number??null,monthlyPrice,propertyLimit,usedProperties:usedProperties||0,photoLimit,userLimit,usedUsers:rows.length,availableUsers:Math.max(0,userLimit-rows.length),status:subscription?.status||"active"},members:rows,permissionCatalog:permissionResult.data||[],rolePermissions:rolePermissionResult.data||[],permissionOverrides,canManageAdmins:isOwner,currentUserId:u.user.id});
   }
   const targetId=String(b?.userId||"").trim();
   if(action==="team-invite") {
    const {count:memberCount,error:memberCountError}=await db.from("crm_memberships").select("user_id",{count:"exact",head:true}).eq("company_id",companyId);
    if(memberCountError)return out({error:"Não foi possível conferir o limite de usuários."},500);
    if((memberCount||0)>=userLimit)return out({error:"O plano "+(subscription?.plan_name||planCode)+" permite até "+userLimit+" usuário(s). Remova um membro ou altere o plano para adicionar outro."},403);
    const email=String(b?.email||"").trim().toLowerCase(),name=String(b?.fullName||"").trim(),role=String(b?.role||"agent");
    if(!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email)||!name) return out({error:"Informe nome e e-mail válidos."},400);
    if(!["admin","manager","agent","member"].includes(role)||(!isOwner&&role==="admin")) return out({error:"Você não tem permissão para conceder essa função."},403);
    let found:any;
    for(let page=1;page<=10&&!found;page++){const {data,error}=await db.auth.admin.listUsers({page,perPage:1000});if(error)return out({error:"Não foi possível verificar o e-mail informado."},500);found=data.users.find(x=>String(x.email||"").trim().toLowerCase()===email);if(data.users.length<1000)break;}
    let userId:string,invitationSent=false;
    if(found){userId=found.id;const {data:existing,error}=await db.from("crm_memberships").select("user_id").eq("company_id",companyId).eq("user_id",userId).maybeSingle();if(error)return out({error:"Não foi possível verificar o vínculo existente."},500);if(existing)return out({error:"Este usuário já faz parte desta imobiliária."},409);}
    else {
      const redirectTo=String(b?.redirectTo||"").trim();
      const inviteOptions:any={data:{full_name:name,invited_company_id:companyId,invited_company_name:company.name}};
      if(redirectTo&&/^https:\/\//i.test(redirectTo))inviteOptions.redirectTo=redirectTo;
      const {data,error}=await db.auth.admin.inviteUserByEmail(email,{...inviteOptions});
      if(error||!data.user)return out({error:"Não foi possível enviar o convite: "+(error?.message||"usuário não retornado")},400);
      userId=data.user.id;invitationSent=true;
    }
    const {data:existingProfile,error:profileReadError}=await db.from("profiles").select("id").eq("id",userId).maybeSingle();
    if(profileReadError)return out({error:"Não foi possível verificar o perfil do membro."},500);
    if(!existingProfile){const {error:profileError}=await db.from("profiles").insert({id:userId,full_name:name,role:"user"});if(profileError)return out({error:"Convite enviado, mas não foi possível preparar o perfil: "+profileError.message},500);}
    const {error:membershipError}=await db.from("crm_memberships").insert({company_id:companyId,user_id:userId,role});
    if(membershipError)return out({error:"Não foi possível vincular o usuário: "+membershipError.message},500);
    return out({ok:true,email,role,invitationSent,message:invitationSent?"Convite enviado por e-mail.":"Usuário existente vinculado à imobiliária."});
   }
   if(!targetId||targetId===u.user.id)return out({error:"Selecione um membro diferente de você."},400);
   const {data:target,error:targetError}=await db.from("crm_memberships").select("user_id,role").eq("company_id",companyId).eq("user_id",targetId).maybeSingle();
   if(targetError||!target)return out({error:"Membro não encontrado nesta imobiliária."},404);
   if(target.role==="owner")return out({error:"O proprietário principal não pode ser alterado ou removido por esta tela."},403);
   if(!isOwner&&target.role==="admin")return out({error:"Somente o proprietário pode gerenciar outro administrador."},403);
   if(action==="team-transfer-leads"||action==="team-transfer-properties") {
    const transferTo=String(b?.transferTo||"").trim();
    if(!transferTo||transferTo===targetId)return out({error:"Selecione outro membro para receber os dados."},400);
    const {data:recipient,error:recipientError}=await db.from("crm_memberships").select("user_id,role").eq("company_id",companyId).eq("user_id",transferTo).maybeSingle();
    if(recipientError||!recipient)return out({error:"O usuário de destino não pertence a esta imobiliária."},400);
    if(action==="team-transfer-leads"){
     const {data:transferred,error:transferError}=await db.from("crm_leads").update({assigned_to:transferTo,updated_at:new Date().toISOString()}).eq("company_id",companyId).eq("assigned_to",targetId).select("id");
     if(transferError)return out({error:"Não foi possível transferir os leads: "+transferError.message},500);
     return out({ok:true,transferredCount:(transferred||[]).length});
    }
    const {data:transferred,error:transferError}=await db.from("properties").update({created_by:transferTo,updated_at:new Date().toISOString()}).eq("company_id",companyId).eq("created_by",targetId).select("id");
    if(transferError)return out({error:"Não foi possível transferir os imóveis: "+transferError.message},500);
    return out({ok:true,transferredCount:(transferred||[]).length});
   }
   if(action==="team-update") {
    const patch=b?.profile&&typeof b.profile==="object"?b.profile:{};
    const allowedFields=["full_name","phone","cpf_cnpj","creci","company"];
    const profilePatch:Record<string,string|null>={};
    for(const field of allowedFields) if(Object.prototype.hasOwnProperty.call(patch,field)) profilePatch[field]=String(patch[field]??"").trim()||null;
    if(Object.prototype.hasOwnProperty.call(profilePatch,"full_name")&&!profilePatch.full_name)return out({error:"Informe o nome completo."},400);
    if(Object.keys(profilePatch).length){
     const {error}=await db.from("profiles").update(profilePatch).eq("id",targetId);
     if(error)return out({error:"Não foi possível atualizar os dados cadastrais: "+error.message},400);
    }
    const requestedRole=String(b?.role||target.role);
    if(requestedRole!==target.role){
     if(!["admin","manager","agent","member"].includes(requestedRole)||(!isOwner&&requestedRole==="admin"))return out({error:"Função inválida ou sem permissão."},403);
     const {error}=await db.from("crm_memberships").update({role:requestedRole}).eq("company_id",companyId).eq("user_id",targetId);
     if(error)return out({error:"Não foi possível alterar a função: "+error.message},400);
    }
    const overrides=b?.permissions&&typeof b.permissions==="object"?b.permissions:{};
    const {data:catalog,error:catalogError}=await db.from("permissions").select("key");
    if(catalogError)return out({error:"Não foi possível validar o catálogo de permissões."},500);
    const validKeys=new Set((catalog||[]).map((item:any)=>item.key));
    for(const [permissionKey,value] of Object.entries(overrides)){
     if(!validKeys.has(permissionKey))return out({error:"Permissão não reconhecida: "+permissionKey},400);
     if(value===null){
      const {error}=await db.from("crm_membership_permissions").delete().eq("company_id",companyId).eq("user_id",targetId).eq("permission_key",permissionKey);
      if(error)return out({error:"Não foi possível restaurar a permissão herdada: "+error.message},400);
     }else if(typeof value==="boolean"){
      const {error}=await db.from("crm_membership_permissions").upsert({company_id:companyId,user_id:targetId,permission_key:permissionKey,allowed:value,updated_at:new Date().toISOString()},{onConflict:"company_id,user_id,permission_key"});
      if(error)return out({error:"Não foi possível salvar a permissão: "+error.message},400);
     }else return out({error:"Valor de permissão inválido."},400);
    }
    return out({ok:true,role:requestedRole,profileUpdated:Object.keys(profilePatch).length>0,permissionsUpdated:Object.keys(overrides).length});
   }
   if(action==="team-role") {
    const role=String(b?.role||"");
    if(!["admin","manager","agent","member"].includes(role)||(!isOwner&&role==="admin"))return out({error:"Função inválida ou sem permissão."},403);
    const {error}=await db.from("crm_memberships").update({role}).eq("company_id",companyId).eq("user_id",targetId);
    if(error)return out({error:"Não foi possível alterar a função: "+error.message},400);
    return out({ok:true,role});
   }
   if(action==="team-remove") {
    const transferTo=String(b?.transferTo||"").trim();
    if(transferTo===targetId)return out({error:"O novo responsável deve ser outro membro."},400);
    const {data:recipient,error:recipientError}=transferTo?await db.from("crm_memberships").select("user_id").eq("company_id",companyId).eq("user_id",transferTo).maybeSingle():{data:null,error:null};
    if(transferTo&&(recipientError||!recipient))return out({error:"O novo responsável não pertence a esta imobiliária."},400);
    const [leads,properties,contacts,requests]=await Promise.all([
     db.from("crm_leads").select("id",{count:"exact",head:true}).eq("company_id",companyId).eq("assigned_to",targetId),
     db.from("properties").select("id",{count:"exact",head:true}).eq("company_id",companyId).eq("created_by",targetId),
     db.from("crm_contacts").select("id",{count:"exact",head:true}).eq("company_id",companyId).eq("created_by",targetId),
     db.from("crm_requests").select("id",{count:"exact",head:true}).eq("company_id",companyId).eq("assigned_to",targetId)
    ]);
    if([leads,properties,contacts,requests].some(x=>x.error))return out({error:"Não foi possível verificar todas as dependências do corretor. Nenhum vínculo foi removido."},500);
    const dependencies={leads:leads.count||0,properties:properties.count||0,contacts:contacts.count||0,requests:requests.count||0};
    const total=Object.values(dependencies).reduce((sum,n)=>sum+n,0);
    if(total&&!transferTo)return out({error:"Este corretor possui dependências: "+dependencies.properties+" imóvel(is), "+dependencies.contacts+" cliente(s), "+dependencies.leads+" lead(s) e "+dependencies.requests+" solicitação(ões). Selecione outro usuário para transferir tudo antes da remoção.",dependencies},409);
    if(total&&transferTo){
     const now=new Date().toISOString();
     const transfers=[
      {table:"properties",column:"created_by",count:dependencies.properties,patch:{created_by:transferTo,updated_at:now},label:"imóveis"},
      {table:"crm_contacts",column:"created_by",count:dependencies.contacts,patch:{created_by:transferTo,updated_at:now},label:"clientes"},
      {table:"crm_leads",column:"assigned_to",count:dependencies.leads,patch:{assigned_to:transferTo,assigned_by:u.user.id,assigned_at:now,updated_at:now},label:"leads"},
      {table:"crm_requests",column:"assigned_to",count:dependencies.requests,patch:{assigned_to:transferTo},label:"solicitações"}
     ];
     for(const transfer of transfers){
      if(!transfer.count)continue;
      const {error}=await db.from(transfer.table).update(transfer.patch).eq("company_id",companyId).eq(transfer.column,targetId);
      if(error)return out({error:"A transferência de "+transfer.label+" falhou. O corretor continua na equipe. Nenhum vínculo foi removido. Detalhe: "+error.message},500);
     }
    }
    const {error:removeError}=await db.from("crm_memberships").delete().eq("company_id",companyId).eq("user_id",targetId);
    if(removeError)return out({error:"As dependências foram transferidas, mas não foi possível remover o vínculo. "+removeError.message},500);
    return out({ok:true,transferred:dependencies,removed:true});
   }
  }

  const {data:p,error:pe}=await db.from("profiles").select("role").eq("id",u.user.id).maybeSingle();
  if(pe||p?.role!=="admin") return out({error:"Somente o administrador do VersusCRM pode executar esta operação."},403);
  if(action==="provision") {
   const companyId=String(b.companyId||""),email=String(b.email||"").trim().toLowerCase(),companyName=String(b.companyName||"").trim();
   if(!companyId||!companyName||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return out({error:"Empresa, nome e e-mail válidos são obrigatórios."},400);
   const {data:c,error:ce}=await db.from("crm_companies").select("id,name,contact_name,contact_email").eq("id",companyId).maybeSingle();
   if(ce||!c||String(c.contact_email||"").trim().toLowerCase()!==email) return out({error:"Empresa não encontrada ou e-mail diferente do cadastro."},400);
   const {data:m,error:me}=await db.from("crm_memberships").select("user_id").eq("company_id",companyId).maybeSingle();
   if(me) return out({error:"Não foi possível verificar os vínculos existentes."},500);
   if(m) return out({error:"Esta empresa já possui um usuário vinculado. Nenhuma conta foi alterada."},409);
   const initialPassword=generateInitialPassword(); let userId:string|undefined,created=false;
   for(let page=1;page<=10&&!userId;page++){const {data,error}=await db.auth.admin.listUsers({page,perPage:1000});if(error)return out({error:"Não foi possível verificar contas existentes."},500);const found=data.users.find(x=>String(x.email||"").trim().toLowerCase()===email);if(found)userId=found.id;if(data.users.length<1000)break;}
   if(userId){const {data:links,error}=await db.from("crm_memberships").select("company_id").eq("user_id",userId);if(error)return out({error:"Não foi possível validar os vínculos da conta existente."},500);if((links||[]).some(x=>x.company_id!==companyId))return out({error:"Este e-mail já está vinculado a outra empresa."},409);const {error:updateUserError}=await db.auth.admin.updateUserById(userId,{password:initialPassword,email_confirm:true,user_metadata:{company_id:companyId,company_name:c.name}});if(updateUserError)return out({error:"Não foi possível definir a senha inicial: "+updateUserError.message},400);}
   else{const {data,error}=await db.auth.admin.createUser({email,password:initialPassword,email_confirm:true,user_metadata:{company_id:companyId,company_name:c.name}});if(error||!data.user)return out({error:error?.message||"Não foi possível criar a conta."},400);userId=data.user.id;created=true;}
   const {error:prof}=await db.from("profiles").upsert({id:userId,full_name:c.contact_name||c.name,role:"owner"},{onConflict:"id"});
   if(prof){if(created&&userId)await db.auth.admin.deleteUser(userId);return out({error:"Falha ao criar perfil: "+prof.message},500);}
   const {error:link}=await db.from("crm_memberships").insert({company_id:companyId,user_id:userId,role:"owner"});
   if(link){if(created&&userId)await db.auth.admin.deleteUser(userId);return out({error:"Falha ao vincular usuário: "+link.message},500);}
   // Initialize every application permission for the new tenant owner.
   const {data:catalog,error:catalogError}=await db.from("permissions").select("key");
   if(catalogError||!catalog?.length){await db.from("crm_memberships").delete().eq("company_id",companyId).eq("user_id",userId);if(created&&userId)await db.auth.admin.deleteUser(userId);return out({error:"Não foi possível carregar as permissões dos módulos: "+(catalogError?.message||"catálogo vazio")},500);}
   const permissionKeys=[...new Set(catalog.map((x:any)=>x.key).filter((x:any)=>typeof x==="string"&&x.length))];
   const {data:existingPermissions,error:existingError}=await db.from("user_permissions").select("permission_key").eq("user_id",String(userId));
   if(existingError){await db.from("crm_memberships").delete().eq("company_id",companyId).eq("user_id",userId);if(created&&userId)await db.auth.admin.deleteUser(userId);return out({error:"Não foi possível consultar permissões existentes: "+existingError.message},500);}
   const existingKeys=new Set((existingPermissions||[]).map((x:any)=>x.permission_key));
   const {error:enableError}=await db.from("user_permissions").update({allowed:true}).eq("user_id",String(userId)).in("permission_key",permissionKeys);
   if(enableError){await db.from("crm_memberships").delete().eq("company_id",companyId).eq("user_id",userId);if(created&&userId)await db.auth.admin.deleteUser(userId);return out({error:"Não foi possível habilitar permissões: "+enableError.message},500);}
   const missing=permissionKeys.filter((key:string)=>!existingKeys.has(key)).map((permission_key:string)=>({user_id:String(userId),permission_key,allowed:true}));
   if(missing.length){const {error:insertError}=await db.from("user_permissions").insert(missing);if(insertError){await db.from("crm_memberships").delete().eq("company_id",companyId).eq("user_id",userId);if(created&&userId)await db.auth.admin.deleteUser(userId);return out({error:"Não foi possível gravar permissões: "+insertError.message},500);}}
   return out({ok:true,email,role:"owner",permissionsEnabled:permissionKeys.length,profileCreated:true,accessCreated:true,initialPassword});
  }
  if(action==="manage-access") {
   const companyId=String(b.companyId||"").trim(),password=String(b.password||"");
   if(!companyId||password.length<12)return out({error:"Informe a empresa e uma senha com pelo menos 12 caracteres."},400);
   const {data:c,error:ce}=await db.from("crm_companies").select("id,name,contact_name,contact_email").eq("id",companyId).maybeSingle();
   if(ce||!c||!c.contact_email)return out({error:"Empresa não encontrada ou sem e-mail de contato."},404);
   const email=String(c.contact_email).trim().toLowerCase();
   const {data:ms,error:me}=await db.from("crm_memberships").select("user_id,company_id").eq("company_id",companyId).limit(2);
   if(me)return out({error:"Não foi possível consultar o vínculo da empresa."},500);
   if((ms||[]).length>1)return out({error:"A empresa possui múltiplos usuários vinculados."},409);
   let userId:string|undefined,createdId:string|undefined;
   if(ms?.[0]?.user_id){userId=ms[0].user_id;const {error}=await db.auth.admin.updateUserById(userId,{password,email,email_confirm:true,user_metadata:{company_id:companyId,company_name:c.name}});if(error)return out({error:"Não foi possível atualizar a senha: "+error.message},400);}
   else{
    let existing:any;
    for(let page=1;page<=10&&!existing;page++){const {data,error}=await db.auth.admin.listUsers({page,perPage:1000});if(error)return out({error:"Não foi possível verificar contas existentes."},500);existing=data.users.find(x=>String(x.email||"").trim().toLowerCase()===email);if(data.users.length<1000)break;}
    if(existing){const {data:links,error}=await db.from("crm_memberships").select("company_id").eq("user_id",existing.id);if(error)return out({error:"Não foi possível validar os vínculos da conta existente."},500);if((links||[]).some(x=>x.company_id!==companyId))return out({error:"Este e-mail já está vinculado a outra empresa."},409);userId=existing.id;const {error:up}=await db.auth.admin.updateUserById(userId,{password,email_confirm:true,user_metadata:{company_id:companyId,company_name:c.name}});if(up)return out({error:"Não foi possível atualizar a conta: "+up.message},400);}
    else{const {data,error}=await db.auth.admin.createUser({email,password,email_confirm:true,user_metadata:{company_id:companyId,company_name:c.name}});if(error||!data.user)return out({error:"Não foi possível criar o acesso: "+(error?.message||"usuário não retornado")},400);userId=data.user.id;createdId=userId;}
    const {error:link}=await db.from("crm_memberships").insert({company_id:companyId,user_id:userId,role:"owner"});if(link){if(createdId)await db.auth.admin.deleteUser(createdId);return out({error:"Falha ao vincular usuário: "+link.message},500);}
   }
   const verifier=createClient(url,anon,{auth:{persistSession:false,autoRefreshToken:false}});
   const {data:v,error:ve}=await verifier.auth.signInWithPassword({email,password});
   if(ve||!v.user||v.user.id!==userId)return out({error:"A senha foi gravada, mas a validação do login falhou."},502);
   await verifier.auth.signOut();
   const {error:sync}=await db.from("profiles").upsert({id:userId,full_name:c.contact_name||c.name,role:"owner"},{onConflict:"id"});
   if(sync)return out({error:"A senha foi validada, mas não foi possível sincronizar o perfil: "+sync.message},500);
   return out({ok:true,email,companyName:c.name,credentialsVerified:true,profileSynchronized:true,membershipSynchronized:true,action:ms?.length?"password_reset":"access_created"});
  }
  if(action==="decide-catalog") {
   const id=String(b.requestId||""),decision=String(b.decision||"");
   if(!id||!["approved","rejected"].includes(decision))return out({error:"Solicitação e decisão válidas são obrigatórias."},400);
   const {data:item,error:re}=await db.from("crm_catalog_change_requests").select("*").eq("id",id).eq("status","pending").maybeSingle();
   if(re||!item)return out({error:"Solicitação não encontrada ou já analisada."},409);
   if(decision==="approved"){
    const table=item.entity_type==="developer"?"crm_developers":item.entity_type==="condominium"?"crm_condominiums":null;
    const fields:Record<string,string[]>={developer:["name","legal_name","document","phone","website","partnership_manager_name","partnership_manager_phone","description","logo_url","active"],condominium:["name","address","neighborhood","city","state","construction_year","builder","details"]};
    const allowed=fields[item.entity_type];if(!table||!allowed)return out({error:"Tipo de cadastro não reconhecido."},400);
    const values=Object.fromEntries(Object.entries(item.proposed_data||{}).filter(([k])=>allowed.includes(k)));
    if(item.action==="create"){if(!values.name)return out({error:"O cadastro não possui nome."},400);const {error}=await db.from(table).insert({...values,company_id:item.company_id,...(item.entity_type==="developer"?{created_by:item.requested_by}:{})});if(error)return out({error:"Não foi possível criar o cadastro: "+error.message},400);}
    else{if(!item.record_id)return out({error:"Registro de destino não informado."},400);const {data:existing,error}=await db.from(table).select("id,company_id").eq("id",item.record_id).maybeSingle();if(error||!existing||existing.company_id!==item.company_id)return out({error:"Registro não encontrado para esta imobiliária."},404);if(item.action==="update"){const {error}=await db.from(table).update(values).eq("id",item.record_id).eq("company_id",item.company_id);if(error)return out({error:"Não foi possível aplicar as alterações: "+error.message},400);}else if(item.action==="delete"){const {error}=await db.from(table).delete().eq("id",item.record_id).eq("company_id",item.company_id);if(error)return out({error:"Não foi possível excluir o cadastro: "+error.message},400);}else return out({error:"Ação não reconhecida."},400);}
   }
   const {error:de}=await db.from("crm_catalog_change_requests").update({status:decision,decision_by:u.user.id,decision_at:new Date().toISOString(),decision_note:String(b.note||"").trim()||null,updated_at:new Date().toISOString()}).eq("id",id).eq("status","pending");
   if(de)return out({error:"A decisão foi executada, mas não foi possível registrar o resultado: "+de.message},500);
   return out({ok:true,status:decision});
  }
  return out({error:"Ação administrativa desconhecida."},400);
 } catch(e){return out({error:e instanceof Error?e.message:"Erro interno."},500);}
});