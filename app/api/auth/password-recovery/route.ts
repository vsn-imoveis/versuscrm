import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function POST(request: NextRequest) {
 const supabaseUrl=process.env.NEXT_PUBLIC_SUPABASE_URL;
 const secretKey=process.env.SUPABASE_SECRET_KEY??process.env.SUPABASE_SERVICE_ROLE_KEY;
 const resendKey=process.env.RESEND_API_KEY;
 const from=process.env.RESEND_FROM_EMAIL??"Versus CRM <nao-responda@versuscrm.com.br>";
 const generic={message:"Solicitação processada. Confira seu e-mail."};
 if(!supabaseUrl||!secretKey||!resendKey)return NextResponse.json(generic);
 let body:{email?:string;redirectTo?:string};
 try{body=await request.json()}catch{return NextResponse.json(generic)}
 const email=String(body.email??"").trim().toLowerCase();
 let tenantLogin:URL,redirectTo:URL;
 try{tenantLogin=new URL(String(body.redirectTo??""));if(tenantLogin.origin!==new URL(request.url).origin||!tenantLogin.pathname.endsWith("/admin/painel-login.html"))throw Error();redirectTo=new URL("/auth/callback",tenantLogin.origin);redirectTo.searchParams.set("next",tenantLogin.pathname);redirectTo.searchParams.set("flow","recovery")}catch{return NextResponse.json(generic)}
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return NextResponse.json(generic);
 const tenantMatch=tenantLogin.pathname.split("/").filter(Boolean); const slugPart=tenantMatch.length===3&&tenantMatch[1]==="admin"&&tenantMatch[2]==="painel-login.html"?tenantMatch[0]:null;
 if(!slugPart)return NextResponse.json(generic);
 const slug=decodeURIComponent(slugPart);
 const admin=createClient(supabaseUrl,secretKey,{auth:{persistSession:false,autoRefreshToken:false}});
 // Resolve the tenant from its slug, then verify that the requested email's Auth user
 // is explicitly a member of that tenant. Never issue a recovery link cross-company.
 const {data:company,error:companyError}=await admin.from("crm_companies").select("id").eq("slug",slug).maybeSingle();
 if(companyError||!company)return NextResponse.json(generic);
 let matchingUser:any=null;
 for(let page=1;page<=100;page++){
  const {data:users,error:userError}=await admin.auth.admin.listUsers({page,perPage:1000});
  if(userError||!users?.users?.length)break;
  matchingUser=users.users.find((u:any)=>String(u.email||"").trim().toLowerCase()===email)||null;
  if(matchingUser||users.users.length<1000)break;
 }
 if(!matchingUser)return NextResponse.json(generic);
 const {data:membership,error:membershipError}=await admin.from("crm_memberships").select("company_id,user_id").eq("company_id",company.id).eq("user_id",matchingUser.id).maybeSingle();
 if(membershipError||!membership)return NextResponse.json(generic);
 const {data,error}=await admin.auth.admin.generateLink({type:"recovery",email,options:{redirectTo:redirectTo.toString()}});
 if(error||!data?.properties?.action_link){console.warn("[password-recovery] generateLink failed",error?.message);return NextResponse.json(generic)}
 const actionLink=data.properties.action_link;
 const html='<!doctype html><html lang="pt-BR"><body style="margin:0;background:#f3f5f8;font-family:Arial,Helvetica,sans-serif;color:#17202a;padding:28px 12px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center"><table role="presentation" width="600" style="max-width:600px;width:100%;background:#fff;border:1px solid #e5e8ed;border-radius:16px;overflow:hidden" cellpadding="0" cellspacing="0"><tr><td align="center" style="background:#081b2b;padding:30px"><div style="font-size:28px;letter-spacing:3px;font-weight:800;color:#f0cb70">VERSUS CRM</div><div style="font-size:11px;letter-spacing:3px;color:#e0e6ed;margin-top:8px">GESTÃO IMOBILIÁRIA INTELIGENTE</div></td></tr><tr><td style="padding:36px"><div style="font-size:12px;letter-spacing:2px;font-weight:bold;color:#b18a36">SEGURANÇA DA SUA CONTA</div><h1 style="font-size:27px;line-height:1.3;margin:14px 0 20px">Redefina sua senha</h1><p style="font-size:16px;line-height:1.7;color:#4b5563">Recebemos uma solicitação para redefinir a senha da sua conta Versus CRM. Clique abaixo para criar uma nova senha e voltar ao seu painel.</p><div style="text-align:center;margin:30px 0"><a href="'+actionLink+'" style="display:inline-block;background:#d4ad58;color:#081b2b;padding:16px 32px;border-radius:9px;text-decoration:none;font-weight:bold">REDEFINIR MINHA SENHA</a></div><p style="font-size:14px;line-height:1.7;color:#687383">Se você não solicitou essa alteração, ignore este e-mail. Sua senha atual continuará válida.</p><p style="font-size:13px;color:#8993a1">Por segurança, não compartilhe este link.</p></td></tr><tr><td align="center" style="background:#f7f8fa;padding:20px;color:#788291;font-size:12px;line-height:1.7">Versus CRM · Gestão imobiliária inteligente<br>suporte@versuscrm.com.br</td></tr></table></td></tr></table></body></html>';
 const sent=await fetch("https://api.resend.com/emails",{method:"POST",headers:{Authorization:"Bearer "+resendKey,"Content-Type":"application/json"},body:JSON.stringify({from,to:[email],subject:"Recuperação de acesso | Versus CRM",html}),cache:"no-store"});
 if(!sent.ok)console.error("[password-recovery] Resend failed",sent.status,await sent.text().catch(()=> ""));
 return NextResponse.json(generic);
}