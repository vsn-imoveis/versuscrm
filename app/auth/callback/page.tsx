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
 const next=params?.get("next")||"/";\n const recoveryFlow=params?.get("flow")==="recovery";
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
 async function save(){if(password.length<8){setMessage("A senha deve ter pelo menos 8 caracteres.");return}if(password!==confirm){setMessage("As senhas não coincidem.");return}setBusy(true);const {error}=await supabase.auth.updateUser({password});setBusy(false);if(error){setMessage("Não foi possível salvar: "+error.message);return}await supabase.auth.signOut();location.replace(next.startsWith("/")&&!next.startsWith("//")?next:"/")}
 return <main style={{minHeight:"100vh",display:"grid",placeItems:"center",padding:24,background:"#f5f6f8",fontFamily:"Arial,sans-serif"}}><section style={{width:"min(440px,100%)",background:"#fff",border:"1px solid #e3e6e8",borderRadius:16,padding:28}}><div style={{height:4,width:44,background:"#d3aa62",marginBottom:22}}/><h1>{recovery?"Redefinir senha":"Validando acesso"}</h1><p role="status">{message}</p>{recovery&&<><label>Nova senha</label><input type="password" autoComplete="new-password" value={password} onChange={e=>setPassword(e.target.value)} style={{display:"block",width:"100%",padding:12,margin:"8px 0 16px",boxSizing:"border-box"}}/><label>Confirmar senha</label><input type="password" autoComplete="new-password" value={confirm} onChange={e=>setConfirm(e.target.value)} style={{display:"block",width:"100%",padding:12,margin:"8px 0 16px",boxSizing:"border-box"}}/><button disabled={busy} onClick={save} style={{padding:14,background:"#d3aa62",border:0,borderRadius:8,fontWeight:700}}>{busy?"Salvando...":"Salvar nova senha"}</button></>}</section></main>
}
export default function AuthCallbackPage(){return <Suspense fallback={<main>Validando...</main>}><AuthCallbackContent/></Suspense>}
