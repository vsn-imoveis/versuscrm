"use client";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { createBrowserClient } from "@supabase/ssr";

function AuthCallbackContent() {
 const params=useSearchParams();
 const [message,setMessage]=useState("Validando link seguro...");
 const [recovery,setRecovery]=useState(false);
 const [password,setPassword]=useState("");
 const [confirm,setConfirm]=useState("");
 const [busy,setBusy]=useState(false);
 const [supabase,setSupabase]=useState<any>(null);
 const next=params?.get("next")||"/";
 const recoveryFlow=params?.get("flow")==="recovery";
 useEffect(()=>{(async()=>{
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY??process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if(!url||!key){setMessage("Configuração de autenticação indisponível.");return}
  const client=createBrowserClient(url,key);setSupabase(client);
  const hash=new URLSearchParams(location.hash.replace(/^#/,""));
  const access=hash.get("access_token"),refresh=hash.get("refresh_token"),type=hash.get("type");
  const code=params?.get("code");
  let error:any=null;
  if(access&&refresh){const r=await client.auth.setSession({access_token:access,refresh_token:refresh});error=r.error}
  else if(code){const r=await client.auth.exchangeCodeForSession(code);error=r.error}
  else {const r=await client.auth.getSession();if(!r.data.session){setMessage("Link inválido ou expirado. Solicite outro e-mail.");return}}
  if(error){setMessage("Não foi possível validar o link: "+error.message);return}
  history.replaceState({},document.title,location.pathname+location.search);
  if(type==="recovery"||recoveryFlow){setRecovery(true);setMessage("Crie uma nova senha para sua conta antes de continuar.");return}
  const safe=next.startsWith("/")&&!next.startsWith("//")?next:"/";
  location.replace(safe);
 })().catch(e=>setMessage("Falha ao validar: "+(e?.message||"erro inesperado")))},[params,next]);
 async function save(){if(password.length<8){setMessage("A senha deve ter pelo menos 8 caracteres.");return}if(password!==confirm){setMessage("As senhas não coincidem.");return}setBusy(true);const {error}=await supabase.auth.updateUser({password});setBusy(false);if(error){const raw=String(error.message||"");const lower=raw.toLowerCase();let friendly="Não foi possível salvar a senha. Confira os dados e tente novamente.";if(lower.includes("different from the old password")||lower.includes("should be different"))friendly="Escolha uma senha diferente da sua senha atual.";else if(lower.includes("password")&&(lower.includes("weak")||lower.includes("strength")||lower.includes("characters")))friendly="A senha não atende aos requisitos de segurança. Use uma senha mais forte, com pelo menos 8 caracteres.";else if(lower.includes("expired")||lower.includes("invalid"))friendly="Este link de recuperação expirou ou é inválido. Solicite um novo e-mail de recuperação.";setMessage(friendly);return}await supabase.auth.signOut();location.replace(next.startsWith("/")&&!next.startsWith("//")?next:"/")}
 return <main style={{position:"fixed",inset:0,zIndex:9999,minHeight:"100vh",width:"100vw",boxSizing:"border-box",display:"flex",alignItems:"center",justifyContent:"center",padding:"24px 16px",background:"#f4f6f8",fontFamily:"Inter,Arial,sans-serif",color:"#102333",overflowY:"auto"}}><section style={{width:"100%",maxWidth:460,boxSizing:"border-box",background:"#fff",border:"1px solid #e2e7eb",borderRadius:18,padding:"36px 32px",boxShadow:"0 18px 55px rgba(16,35,51,.09)"}}><div style={{height:4,width:52,background:"#d3aa62",borderRadius:4,marginBottom:24}}/><div style={{fontSize:11,fontWeight:700,letterSpacing:2,color:"#9b793c",textTransform:"uppercase",marginBottom:10}}>SEGURANÇA DA CONTA</div><h1 style={{fontSize:26,lineHeight:1.25,fontWeight:700,margin:"0 0 12px",color:"#102333"}}>{recovery?"Redefinir senha":"Validando acesso"}</h1><p role="status" style={{fontSize:14,lineHeight:1.6,color:"#617181",margin:"0 0 26px"}}>{message}</p>{recovery&&<form onSubmit={e=>{e.preventDefault();void save()}}><label htmlFor="new-password" style={{display:"block",fontSize:13,fontWeight:600,margin:"0 0 8px",color:"#34495a"}}>Nova senha</label><input id="new-password" type="password" autoComplete="new-password" required minLength={8} value={password} onChange={e=>setPassword(e.target.value)} style={{display:"block",width:"100%",height:48,boxSizing:"border-box",padding:"0 14px",margin:"0 0 20px",border:"1px solid #cbd5df",borderRadius:9,background:"#fff",color:"#102333",fontSize:15,outlineColor:"#c9a257"}}/><label htmlFor="confirm-password" style={{display:"block",fontSize:13,fontWeight:600,margin:"0 0 8px",color:"#34495a"}}>Confirmar senha</label><input id="confirm-password" type="password" autoComplete="new-password" required minLength={8} value={confirm} onChange={e=>setConfirm(e.target.value)} style={{display:"block",width:"100%",height:48,boxSizing:"border-box",padding:"0 14px",margin:"0 0 24px",border:"1px solid #cbd5df",borderRadius:9,background:"#fff",color:"#102333",fontSize:15,outlineColor:"#c9a257"}}/><button type="submit" disabled={busy} style={{width:"100%",minHeight:50,padding:"14px 18px",background:busy?"#c6b18b":"#d3aa62",color:"#102333",border:0,borderRadius:9,fontSize:15,fontWeight:700,cursor:busy?"wait":"pointer"}}>{busy?"Salvando nova senha…":"Salvar nova senha"}</button></form>}</section></main>
}
export default function AuthCallbackPage(){return <Suspense fallback={<main>Validando...</main>}><AuthCallbackContent/></Suspense>}
