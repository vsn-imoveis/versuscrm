"use client";
import { useState, type CSSProperties, type FormEvent } from "react";
type Props={slug:string;launchId:string;launchName:string;companyName:string;targetPhone:string;primaryColor?:string;variant:"header"|"aside"|"floating"};
const digits=(v:string)=>v.replace(/\D/g,"");
const field:CSSProperties={width:"100%",height:66,boxSizing:"border-box",border:"1px solid #34435a",borderRadius:12,padding:"0 20px",background:"rgba(3,10,24,.78)",color:"#f7f9fc",fontSize:18,outline:"none"};
function Mark({size=26}:{size?:number}){return <svg viewBox="0 0 32 32" width={size} height={size} fill="currentColor" aria-hidden="true"><path d="M16.02 3C8.85 3 3.02 8.78 3.02 15.9c0 2.28.6 4.5 1.75 6.45L3 29l6.83-1.78a13.1 13.1 0 0 0 6.19 1.56h.01c7.17 0 13-5.78 13-12.9 0-3.45-1.35-6.69-3.8-9.12A12.94 12.94 0 0 0 16.02 3Zm0 23.6h-.01a10.8 10.8 0 0 1-5.5-1.5l-.4-.23-4.05 1.06 1.08-3.92-.26-.41a10.64 10.64 0 0 1-1.64-5.7c0-5.9 4.84-10.7 10.79-10.7 2.88 0 5.59 1.11 7.63 3.14a10.58 10.58 0 0 1 3.16 7.56c0 5.9-4.84 10.7-10.8 10.7Zm5.92-8.02c-.32-.16-1.9-.93-2.2-1.03-.3-.11-.51-.16-.73.16-.22.32-.84 1.03-1.03 1.24-.19.22-.38.24-.7.08-.33-.16-1.37-.5-2.6-1.6-.96-.85-1.61-1.9-1.8-2.22-.19-.32-.02-.49.14-.65.14-.14.32-.38.49-.57.16-.19.21-.32.32-.54.1-.21.05-.4-.03-.56-.08-.16-.73-1.73-1-2.37-.27-.62-.53-.54-.73-.55h-.62c-.22 0-.57.08-.87.4-.3.32-1.14 1.1-1.14 2.67 0 1.57 1.17 3.08 1.33 3.3.16.21 2.3 3.5 5.58 4.9.78.34 1.39.54 1.86.69.78.25 1.49.22 2.05.13.63-.1 1.9-.78 2.17-1.54.27-.76.27-1.4.19-1.54-.08-.14-.3-.22-.62-.38Z"/></svg>}
export default function LaunchContactModal({slug,launchId,launchName,companyName,targetPhone,primaryColor="#d3aa62",variant}:Props){
 const [open,setOpen]=useState(false),[loading,setLoading]=useState(false),[error,setError]=useState("");
 async function submit(e:FormEvent<HTMLFormElement>){e.preventDefault();setLoading(true);setError("");const data=new FormData(e.currentTarget);const name=String(data.get("name")||"").trim(),phone=String(data.get("phone")||"").trim(),email=String(data.get("email")||"").trim(),interest=String(data.get("interest")||"Comprar um imóvel");
 try{const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY??process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;if(!url||!key)throw new Error("Atendimento temporariamente indisponível.");
 const res=await fetch(`${url}/rest/v1/rpc/register_public_crm_lead`,{method:"POST",headers:{apikey:key,Authorization:`Bearer ${key}`,"Content-Type":"application/json"},body:JSON.stringify({p_slug:slug,p_name:name,p_email:email,p_phone:phone,p_interest:interest,p_property:launchName+" · "+launchId,p_message:interest+" — interesse no lançamento "+launchName+"."})});
 if(!res.ok)throw new Error(await res.text()||"Não foi possível registrar seus dados.");
 const dest=digits(targetPhone);if(!dest)throw new Error("O WhatsApp do consultor deste lançamento não está cadastrado.");const number=dest.startsWith("55")?dest:"55"+dest;
 const pageSlug=window.location.pathname.split("/").pop()||"",shortCode=(pageSlug.match(/^(la\d+)-/i)?.[1]||launchId).toUpperCase();
 const msg="Olá, me chamo "+name+" e gostaria de mais informações sobre este lançamento.\nProjeto: "+launchName+"\nCódigo: "+shortCode+"\nInteresse: "+interest+"\n\nLink: "+window.location.href;
 window.location.assign("https://wa.me/"+number+"?text="+encodeURIComponent(msg));
 }catch(err){setError(err instanceof Error?err.message:"Não foi possível continuar.");setLoading(false);}}
 const trigger=variant==="floating"?<button type="button" onClick={()=>setOpen(true)} aria-label="Fale pelo WhatsApp" title="Fale pelo WhatsApp" style={{position:"fixed",right:24,bottom:24,zIndex:1000,width:60,height:60,border:0,borderRadius:"50%",background:"#25D366",color:"#fff",display:"flex",alignItems:"center",justifyContent:"center",boxShadow:"0 5px 18px rgba(0,0,0,.25)",cursor:"pointer"}}><Mark size={32}/></button>:variant==="header"?<button type="button" onClick={()=>setOpen(true)} className="header-btn gold" style={{background:primaryColor,color:"#111",border:0,fontWeight:800,fontSize:12,padding:"12px 22px",borderRadius:24,whiteSpace:"nowrap",cursor:"pointer"}}>Fale comigo</button>:<button type="button" onClick={()=>setOpen(true)} style={{display:"block",width:"100%",textAlign:"center",background:primaryColor,color:"#061d2d",padding:15,border:0,borderRadius:25,fontWeight:900,marginTop:14,cursor:"pointer"}}>Tenho interesse</button>;
 return <>{trigger}{open?<div onMouseDown={e=>{if(e.target===e.currentTarget&&!loading)setOpen(false)}}  className="launch-contact-overlay" style={{position:"fixed",inset:0,zIndex:2000,display:"flex",alignItems:"center",justifyContent:"center",padding:18,background:"rgba(2,7,17,.78)",backdropFilter:"blur(7px)",overflowY:"auto",overscrollBehavior:"contain"}}>
 <section className="launch-contact-dialog" role="dialog" aria-modal="true" aria-labelledby="launch-contact-title" style={{position:"relative",width:"min(720px,100%)",maxHeight:"min(94vh,900px)",overflowY:"auto",border:"1px solid #263954",borderRadius:26,background:"#0d1a33",color:"#f4f7fb",boxShadow:"0 25px 90px rgba(0,0,0,.55)",overscrollBehavior:"contain",WebkitOverflowScrolling:"touch"}}>
 <header className="launch-contact-header" style={{padding:"34px 40px 28px",borderBottom:"1px solid rgba(255,255,255,.09)"}}><button type="button" aria-label="Fechar" onClick={()=>setOpen(false)} disabled={loading} style={{position:"absolute",right:28,top:26,border:0,background:"transparent",color:"#a9b5c8",fontSize:28,cursor:"pointer"}}>×</button><div style={{color:primaryColor,fontWeight:800,letterSpacing:1.4,fontSize:13,marginBottom:16}}>{companyName}</div><h2 id="launch-contact-title" style={{margin:0,fontSize:"clamp(28px,5vw,36px)",lineHeight:1.15,letterSpacing:-1}}>Vamos conversar?</h2><p style={{margin:"12px 0 0",color:"#aab5c8",fontSize:18,lineHeight:1.5}}>Deixe seus dados para continuar o atendimento pelo WhatsApp.</p></header>
 <form className="launch-contact-form" onSubmit={submit} style={{padding:"28px 40px 34px",display:"grid",gap:24}}>
 <label style={{display:"grid",gap:10,fontSize:15,fontWeight:700}}>Nome completo<input name="name" required maxLength={160} autoComplete="name" placeholder="Como podemos te chamar?" style={field}/></label>
 <label style={{display:"grid",gap:10,fontSize:15,fontWeight:700}}>Seu WhatsApp<input name="phone" type="tel" required maxLength={16} autoComplete="tel" inputMode="numeric" placeholder="(11) 99999-9999" onChange={(e)=>{const d=e.currentTarget.value.replace(/\D/g,"").slice(0,11);e.currentTarget.value=d.length<=2?d:d.length<=6?`(${d.slice(0,2)}) ${d.slice(2)}`:d.length<=10?`(${d.slice(0,2)}) ${d.slice(2,6)}-${d.slice(6)}`:`(${d.slice(0,2)}) ${d.slice(2,7)}-${d.slice(7)}`;}} style={field}/></label>
 <label style={{display:"grid",gap:10,fontSize:15,fontWeight:700}}>Seu e-mail<input name="email" type="email" required maxLength={254} autoComplete="email" placeholder="voce@exemplo.com" style={field}/></label>
 <label style={{display:"grid",gap:10,fontSize:15,fontWeight:700}}>O que você procura?<select name="interest" defaultValue="Comprar um imóvel" style={{...field,appearance:"auto"}}><option>Comprar um imóvel</option><option>Alugar um imóvel</option><option>Investir em imóvel</option><option>Conhecer o lançamento</option></select></label>
 {error?<p role="alert" style={{margin:0,color:"#ffb4a9",fontSize:13}}>{error}</p>:null}
 <button type="submit" disabled={loading} style={{width:"100%",minHeight:72,border:0,borderRadius:40,background:"linear-gradient(100deg,#e8bd59,#f2cb70)",color:"#171717",fontSize:19,fontWeight:900,cursor:loading?"wait":"pointer",opacity:loading ? 0.75 : 1}}>{loading?"Registrando seus dados...":"Continuar para o WhatsApp"}</button>
 </form></section><style>{`
/* Compacta o formulário também em desktop para mostrar o botão sem rolagem. */
.launch-contact-dialog { max-height: calc(100dvh - 32px) !important; }
.launch-contact-header { padding: 24px 32px 20px !important; }
.launch-contact-header h2 { font-size: 32px !important; }
.launch-contact-header p { font-size: 16px !important; line-height: 1.4 !important; margin-top: 8px !important; }
.launch-contact-header button { right: 22px !important; top: 18px !important; }
.launch-contact-form { padding: 20px 32px 24px !important; gap: 16px !important; }
.launch-contact-form label { gap: 7px !important; }
.launch-contact-form input, .launch-contact-form select { height: 56px !important; min-height: 56px !important; }
.launch-contact-form button[type=submit] { min-height: 60px !important; }
@media (max-width: 600px) {
 .launch-contact-overlay { align-items: center !important; justify-content: center !important; padding: max(12px, env(safe-area-inset-top)) 10px max(12px, env(safe-area-inset-bottom)) !important; height: 100dvh !important; box-sizing: border-box !important; }
 .launch-contact-dialog { display: flex !important; flex-direction: column !important; width: min(96vw, 500px) !important; max-width: 500px !important; height: min(90dvh, 620px) !important; min-height: min(90dvh, 620px) !important; max-height: min(90dvh, 620px) !important; border-radius: 16px !important; overflow: hidden !important; }
 .launch-contact-header { flex: 0 0 auto !important; padding: 14px 18px 12px !important; }
 .launch-contact-header h2 { font-size: 23px !important; line-height: 1.12 !important; letter-spacing: -.5px !important; }
 .launch-contact-header p { font-size: 12px !important; line-height: 1.3 !important; margin-top: 5px !important; }
 .launch-contact-header button { right: 13px !important; top: 9px !important; font-size: 23px !important; }
 .launch-contact-header div { font-size: 11px !important; margin-bottom: 7px !important; }
 .launch-contact-form { flex: 1 1 auto !important; min-height: 0 !important; overflow-y: auto !important; -webkit-overflow-scrolling: touch !important; padding: 12px 18px 14px !important; gap: 8px !important; align-content: start !important; grid-auto-rows: max-content !important; }
 .launch-contact-form label { gap: 4px !important; font-size: 12px !important; line-height: 1.2 !important; }
 .launch-contact-form input, .launch-contact-form select { height: 42px !important; min-height: 42px !important; padding: 0 11px !important; font-size: 14px !important; border-radius: 8px !important; }
 .launch-contact-form button[type=submit] { min-height: 44px !important; height: 44px !important; padding: 0 14px !important; font-size: 13px !important; line-height: 1.1 !important; border-radius: 24px !important; margin-top: 2px !important; }
}
`}</style></div>:null}</>;
}