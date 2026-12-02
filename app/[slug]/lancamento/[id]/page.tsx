import { notFound, permanentRedirect } from "next/navigation";
import type { Metadata } from "next";
import { createClient } from "@supabase/supabase-js";
import InteractivePlans from "./interactive-plans";
import LaunchPaymentSimulator from "./payment-simulator";
import LaunchContactModal from "./contact-modal";

type Props = { params: Promise<{ slug: string; id: string }> };
type Launch = {
  id: string; code?: string | null; name: string; property_type?: string | null; description?: string | null;
  address?: string | null; neighborhood?: string | null; city?: string | null;
  price?: number | string | null; delivery_date?: string | null; photos?: string[] | null;
  details?: Record<string, any> | null;
};

function launchSeoSlug(launch: Launch) {
  return [launch.code, launch.neighborhood, launch.name].filter(Boolean).join("-")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "");
}

async function loadLaunch(slug: string, requested: string) {
  // Toda a leitura pública usa o mesmo cliente anônimo, sem cookies do painel.
  // Isso evita que a sessão autenticada interfira nas políticas públicas do Supabase.
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !supabaseKey) throw new Error("Supabase público não configurado para a página do lançamento.");
  const supabase = createClient(supabaseUrl, supabaseKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
  });
  const { data: tenantData, error: tenantError } = await supabase.rpc("get_public_tenant_by_slug", { p_slug: slug });
  if (tenantError) {
    console.error("[public-launch] tenant lookup failed", { slug, code: tenantError.code, message: tenantError.message });
    throw new Error("Não foi possível carregar os dados públicos da imobiliária.");
  }
  const tenant = Array.isArray(tenantData) ? tenantData[0] : tenantData;
  if (!tenant || tenant.status !== "active") return { tenant: null, launch: null, launchContactPhone: null };
  const cleanRequested = requested.endsWith(".html") ? requested.slice(0, -5) : requested;
  const isUuid = /^[0-9a-f]{8}-[0-9a-f-]{27,}$/i.test(cleanRequested);
  const requestedCode = isUuid ? "" : cleanRequested.split("-")[0];
  let query = supabase.from("crm_launches").select("*")
    .eq("company_id", tenant.id).eq("published", true);
  query = isUuid ? query.eq("id", cleanRequested) : query.ilike("code", requestedCode);
  const { data, error } = await query.maybeSingle();
  if (error) {
    console.error("[public-launch] launch lookup failed", { slug, requested, code: error.code, message: error.message });
    throw new Error("Não foi possível carregar os dados públicos do lançamento.");
  }
  const launch = (data as Launch | null) ?? null;
  let launchContactPhone: string | null = null;
  if (launch) {
    const { data: creatorPhone, error: creatorPhoneError } = await supabase.rpc("get_public_launch_contact_phone", { p_slug: slug, p_launch_id: launch.id });
    if (creatorPhoneError) console.error("[public-launch] creator phone lookup failed", creatorPhoneError.message);
    launchContactPhone = typeof creatorPhone === "string" ? creatorPhone : null;
  }
  return { tenant, launch, launchContactPhone };
}
const money = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 }) : "Consulte valores";
};
const dateBR = (v: unknown) => {
  if (!v) return "";
  const d = new Date(String(v) + "T12:00:00");
  return Number.isNaN(d.getTime()) ? String(v) : d.toLocaleDateString("pt-BR");
};
const safeUrl = (v: unknown) => {
  try { const u = new URL(String(v || "")); return ["https:", "http:"].includes(u.protocol) ? u.toString() : ""; }
  catch { return ""; }
};
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug, id } = await params;
  const { tenant, launch } = await loadLaunch(slug, id);
  if (!tenant || !launch) return { title: "Lançamento não encontrado", robots: { index: false, follow: false } };
  const place = [launch.neighborhood, launch.city].filter(Boolean).join(", ");
  const description = [launch.name, place, launch.details?.starting_price ? "A partir de " + money(launch.details.starting_price) : ""].filter(Boolean).join(" · ").slice(0, 160);
  const photos = Array.isArray(launch.photos) ? launch.photos : [];
  const cover = safeUrl(launch.details?.cover_image_url) || safeUrl(photos[0]);
  const canonical = "https://app.versuscrm.com.br/" + encodeURIComponent(slug) + "/lancamento/" + encodeURIComponent(launchSeoSlug(launch)) + ".html";
  return { title: launch.name + " | " + tenant.name, description, alternates: { canonical },
    robots: { index: true, follow: true, googleBot: { index: true, follow: true, "max-image-preview": "large" } },
    openGraph: { type: "website", url: canonical, siteName: tenant.name, title: launch.name + " | " + tenant.name, description, ...(cover ? { images: [{ url: cover }] } : {}) },
    twitter: { card: "summary_large_image", title: launch.name, description, ...(cover ? { images: [cover] } : {}) } };
}
export default async function PublicLaunchPage({ params }: Props) {
  const { slug, id } = await params;
  const { tenant, launch, launchContactPhone } = await loadLaunch(slug, id);
  if (!tenant || !launch) notFound();
  const canonicalPath = "/" + encodeURIComponent(slug) + "/lancamento/" + launchSeoSlug(launch) + ".html";
  const requestedPath = id.endsWith(".html") ? id.slice(0, -5) : id;
  if (requestedPath !== launchSeoSlug(launch)) permanentRedirect(canonicalPath);
  const d = launch.details || {};
  const gallery = [...new Set([safeUrl(d.cover_image_url), ...(Array.isArray(launch.photos) ? launch.photos.map(safeUrl) : []), ...(Array.isArray(d.gallery_urls) ? d.gallery_urls.map(safeUrl) : [])].filter(Boolean))];
  const plans = Array.isArray(d.plans) ? d.plans : [];

  const amenities = Array.isArray(d.amenities) ? d.amenities : [];
  const amenityIcon = (item: any) => {
    if (item && typeof item === "object" && item.icon) return String(item.icon);
    const label = String(typeof item === "string" ? item : item?.name || item?.description || "Diferencial").trim();
    const firstCodePoint = label.codePointAt(0) || 0;
    if (firstCodePoint >= 0x1f000) return "";
    const value = label.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    const icons: [RegExp, string][] = [
      [/piscina.*infantil|infantil.*piscina/, "💦"], [/piscina|prainha/, "🏊"],
      [/academia|fitness|musculacao/, "🏋️"], [/salao.*festa|festas|gourmet|churrasqueira/, "🎉"],
      [/brinquedoteca|brinquedo/, "🧸"], [/playground|parquinho/, "🛝"],
      [/quadra|tenis|esportivo|futebol|poliesportiva/, "🏀"], [/pet|animal|pet place/, "🐾"],
      [/sauna|spa|massagem/, "🧖"], [/coworking|trabalho|business/, "💻"],
      [/biciclet|bike/, "🚲"], [/jardim|bosque|praca|paisagismo/, "🌳"],
      [/solarium|deck|terraco/, "☀️"], [/sala de jogos|games|jogos/, "🎮"],
      [/lavanderia/, "🧺"], [/portaria|seguranca|monitoramento/, "🛡️"],
      [/vaga|garagem|estacionamento/, "🚗"], [/elevador/, "🛗"],
      [/cinema/, "🎬"], [/lounge|convivencia/, "🛋️"], [/pista de caminhada|caminhada/, "🚶"],
      [/default|diferencial/, "✨"]
    ];
    return icons.find(([pattern]) => pattern.test(value))?.[1] || "✨";
  };
  const amenityLabel = (item: any) => String(typeof item === "string" ? item : item?.name || item?.description || "Diferencial");

  const phone = String(launchContactPhone || tenant.whatsapp || tenant.contact_phone || "").replace(/\D/g, "");
  const video = safeUrl(d.video_url);
  const videoEmbed = video.includes("youtube.com/watch?v=") ? "https://www.youtube.com/embed/" + new URL(video).searchParams.get("v") : video.includes("youtu.be/") ? "https://www.youtube.com/embed/" + new URL(video).pathname.slice(1) : video;
  const statusLabels: Record<string, string> = { pre_launch: "Pré-lançamento", launch: "Lançamento", under_construction: "Em obras", ready: "Pronto" };
  const facts = [
    ["Torres", d.towers], ["Andares", d.floors], ["Unidades", d.total_units], ["Elevadores", d.elevators],
    ["Área do terreno", d.land_area ? Number(d.land_area).toLocaleString("pt-BR") + " m²" : ""],
    ["Área construída", d.built_area ? Number(d.built_area).toLocaleString("pt-BR") + " m²" : ""],
    ["Entrega", dateBR(launch.delivery_date)], ["Status", statusLabels[String(d.status)] || d.status]
  ].filter((x) => x[1] !== null && x[1] !== undefined && x[1] !== "");
  const price = launch.price || d.starting_price;
  return <main style={{minHeight:"100vh",background:"#fff",color:"#0b2940",fontFamily:"Arial, sans-serif"}}>
    <header className="site-header" style={{minHeight:82,height:"auto",background:"#061d2d",color:"#fff",display:"flex",alignItems:"center",padding:"8px 4.7%",gap:28,boxSizing:"border-box"}}>
      <a className="brand" href={"/"+encodeURIComponent(slug)} aria-label={tenant.name} style={{width:200,minWidth:200,height:66,display:"flex",flexDirection:"column",alignItems:"flex-start",justifyContent:"center",color:tenant.primary_color||"#d3aa62",textDecoration:"none",lineHeight:.92,overflow:"hidden"}}>
        {tenant.logo_url ? <img src={tenant.logo_url} alt={tenant.name} style={{display:"block",width:"100%",maxWidth:190,maxHeight:64,objectFit:"contain",objectPosition:"left center"}}/> : <><b style={{font:"32px Georgia,serif",letterSpacing:-.8,maxWidth:190,whiteSpace:"normal"}}>{tenant.name}</b></>}
      </a>
      <form action={"/"+encodeURIComponent(slug)} method="get" className="header-search" style={{flex:1,maxWidth:720,margin:"0 auto",position:"relative"}}>
        <input name="q" placeholder="Buscar imóvel — Bairro, cidade, código ou condomínio" style={{width:"100%",height:42,border:0,borderRadius:24,padding:"0 52px 0 20px",background:"#fff",color:"#263746",fontSize:13,outline:"none"}}/>
        <button type="submit" aria-label="Buscar" style={{position:"absolute",right:5,top:5,width:32,height:32,border:0,borderRadius:"50%",background:tenant.primary_color||"#d3aa62",color:"#061d2d",fontSize:16,cursor:"pointer"}}>⌕</button>
      </form>
      <div className="header-actions" style={{display:"flex",alignItems:"center",gap:12}}>
        {phone ? <LaunchContactModal slug={slug} launchId={launch.id} launchName={launch.name} companyName={tenant.name} targetPhone={phone} variant="header" primaryColor={tenant.primary_color||"#d3aa62"} /> : <a href={"/"+encodeURIComponent(slug)} style={{color:"#fff",textDecoration:"none"}}>Início</a>}
        <a className="header-btn login" href={"/"+encodeURIComponent(slug)} style={{color:"#fff",textDecoration:"none",fontWeight:800,fontSize:12,padding:"12px 4px",whiteSpace:"nowrap"}}>Entrar</a>
      </div>
    </header>
    <div className="launch-page-container" style={{maxWidth:1240,margin:"auto",padding:"28px 22px 80px"}}>
      <div className="launch-breadcrumb" style={{fontSize:12,color:"#7b8790",marginBottom:18}}><a href={"/"+encodeURIComponent(slug)} style={{color:"inherit"}}>Início</a>　›　Lançamentos　›　<strong>{launch.name}</strong></div>
      {gallery.length ? <section className="launch-gallery" style={{display:"grid",gridTemplateColumns:"minmax(0,2fr) minmax(0,1fr)",gridTemplateRows:"repeat(2,minmax(0,1fr))",gap:6,borderRadius:14,overflow:"hidden",height:390,background:"#eef1f2"}}>
        <img src={gallery[0]} alt={launch.name} style={{width:"100%",height:"100%",objectFit:"cover",gridColumn:"1",gridRow:"1 / span 2"}}/>
        {gallery[1] ? <img src={gallery[1]} alt={launch.name+" foto 2"} style={{width:"100%",height:"100%",objectFit:"cover",gridColumn:"2",gridRow:gallery[2]?"1 / 2":"1 / span 2"}}/> : null}
        {gallery[2] ? <img src={gallery[2]} alt={launch.name+" foto 3"} style={{width:"100%",height:"100%",objectFit:"cover",gridColumn:"2",gridRow:"2"}}/> : null}
      </section> : <div style={{height:260,background:"#f1f3f4",borderRadius:14,display:"grid",placeItems:"center",color:"#71808a"}}>Imagens do empreendimento em breve</div>}
      {gallery.length>3 ? <div style={{display:"flex",gap:8,overflowX:"auto",padding:"10px 0"}}>{gallery.slice(3).map(src=><img key={src} src={src} alt="Foto do empreendimento" style={{width:110,height:76,objectFit:"cover",borderRadius:8}}/>)}</div> : null}
      <section className="launch-content-grid" style={{display:"grid",gridTemplateColumns:"minmax(0,1fr) 330px",gap:32,alignItems:"start"}}>
        <div className="launch-main-column" style={{paddingTop:28,minWidth:0}}>
          <div style={{fontSize:11,fontWeight:800,letterSpacing:2,color:"#b78d48",textTransform:"uppercase"}}>{launch.property_type || "Lançamento imobiliário"}</div>
          <h1 style={{fontSize:"clamp(30px,4vw,44px)",lineHeight:1.1,margin:"9px 0",color:"#061d2d"}}>{launch.name}</h1>
          <div style={{fontSize:14,color:"#65737c"}}>{[launch.address,launch.neighborhood,launch.city,d.state].filter(Boolean).join(" · ")}</div>
          {facts.length ? <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(125px,1fr))",gap:10,marginTop:24}}>{facts.map(([label,value])=><div key={String(label)} style={{padding:15,border:"1px solid #e1e6e9",borderRadius:10}}><strong style={{fontSize:19,display:"block"}}>{String(value)}</strong><span style={{fontSize:11,color:"#6c7881"}}>{label}</span></div>)}</div> : null}
          {launch.description ? <section style={{marginTop:34}}><h2>Sobre o empreendimento</h2><p style={{fontSize:15,lineHeight:1.8,color:"#52616a",whiteSpace:"pre-line"}}>{launch.description}</p></section> : null}
          <InteractivePlans plans={plans} />
          {amenities.length ? <section style={{marginTop:32}}><h2>Lazer e diferenciais</h2><div style={{display:"flex",flexWrap:"wrap",gap:9}}>{amenities.map((item:any,i:number)=><span key={i} style={{display:"inline-flex",alignItems:"center",gap:7,padding:"9px 13px",border:"1px solid #e1e6e9",borderRadius:22,fontSize:12}}><span aria-hidden="true" style={{fontSize:15,lineHeight:1}}>{amenityIcon(item)}</span>{amenityLabel(item)}</span>)}</div></section> : null}
          {videoEmbed ? <section style={{marginTop:34}}><h2>Vídeo de apresentação</h2>{videoEmbed.includes("youtube.com/embed/") || videoEmbed.includes("player.vimeo.com/video/") ? <div style={{position:"relative",paddingTop:"56.25%",borderRadius:12,overflow:"hidden"}}><iframe src={videoEmbed} title={"Vídeo de "+launch.name} allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowFullScreen style={{position:"absolute",inset:0,width:"100%",height:"100%",border:0}}/></div> : <a href={video} target="_blank" rel="noreferrer" style={{color:"#8a682f"}}>Assistir vídeo do empreendimento</a>}</section> : null}
          {d.payment_notes || d.entry_percent || d.monthly_installment || d.intermediate_installments || d.keys_balance_percent || d.starting_price || launch.price ? <LaunchPaymentSimulator startingPrice={d.starting_price || launch.price} entryPercent={d.entry_percent} constructionMonths={d.construction_months} monthlyInstallment={d.monthly_installment} keysBalancePercent={d.keys_balance_percent} intermediateInstallments={d.intermediate_installments} paymentNotes={d.payment_notes} financingAvailable={d.financing_available} deliveryDate={d.delivery_date || launch.delivery_date} /> : null}
        </div>
        <aside className="launch-contact-aside" style={{position:"sticky",top:20,marginTop:-245,zIndex:5,border:"1px solid #e1e6e9",borderRadius:15,padding:22,boxShadow:"0 10px 28px #0b294014",background:"#fff"}}>
          <div style={{fontSize:10,letterSpacing:2,color:"#7d8990",fontWeight:800}}>VALORES A PARTIR DE</div>
          <div style={{fontSize:30,fontWeight:800,color:"#061d2d",margin:"8px 0 18px"}}>{money(price)}</div>
          {launch.delivery_date ? <div style={{padding:"12px 0",borderTop:"1px solid #e1e6e9",fontSize:13}}>Previsão de entrega <strong style={{display:"block",marginTop:5}}>{dateBR(launch.delivery_date)}</strong></div> : null}
          {phone ? <LaunchContactModal slug={slug} launchId={launch.id} launchName={launch.name} companyName={tenant.name} targetPhone={phone} variant="aside" primaryColor={tenant.primary_color||"#d3aa62"} /> : null}
          <div style={{fontSize:11,color:"#78848c",lineHeight:1.5,marginTop:14}}>Consulte disponibilidade, valores e condições atualizadas com nossa equipe.</div>
        </aside>
      </section>
    </div>
    <footer style={{background:"#061d2d",color:"#d8e0e5",padding:"28px 5%",fontSize:12}}>© {new Date().getFullYear()} {tenant.name}. Todos os direitos reservados.</footer>
    {phone ? <LaunchContactModal slug={slug} launchId={launch.id} launchName={launch.name} companyName={tenant.name} targetPhone={phone} variant="floating" primaryColor={tenant.primary_color||"#d3aa62"} /> : null}

    <style>{`@media (max-width:760px) {
.launch-page-container{padding:14px 14px 44px!important}
main>header.site-header{min-height:64px!important;padding:6px 14px!important;gap:10px!important}
main>header.site-header .brand{width:104px!important;min-width:104px!important;height:50px!important}
main>header.site-header .brand img{max-width:104px!important;max-height:48px!important}
main>header.site-header .brand b{font-size:23px!important}
main>header.site-header .header-search{display:none!important}
main>header.site-header .header-actions{margin-left:auto!important;gap:7px!important}
main>header.site-header .header-btn{font-size:11px!important;padding:9px 10px!important}
.launch-breadcrumb{font-size:11px!important;line-height:1.5!important;overflow-wrap:anywhere!important;margin-bottom:12px!important}
.launch-gallery{height:clamp(210px,58vw,300px)!important;grid-template-columns:minmax(0,1fr)!important;grid-template-rows:minmax(0,1fr)!important}
.launch-gallery img:first-child{grid-column:1!important;grid-row:1!important;min-width:0!important}
.launch-gallery img:not(:first-child){display:none!important}
.launch-content-grid{grid-template-columns:minmax(0,1fr)!important;gap:20px!important}
.launch-main-column{padding-top:18px!important;min-width:0!important}
.launch-main-column h1{font-size:clamp(26px,7vw,34px)!important;overflow-wrap:anywhere!important}
.launch-main-column h2{font-size:21px!important;line-height:1.25!important}
.launch-main-column p{overflow-wrap:anywhere!important}
.launch-contact-aside{position:static!important;top:auto!important;margin:0!important;padding:18px!important;width:auto!important}
.launch-contact-aside>div:nth-child(2){font-size:26px!important;overflow-wrap:anywhere!important}
.launch-main-column>section{max-width:100%!important}
.launch-main-column iframe{max-width:100%!important}
main footer{padding:22px 16px!important;line-height:1.6!important}
}
@media(max-width:420px){.launch-page-container{padding-left:11px!important;padding-right:11px!important}main>header.site-header .brand{width:88px!important;min-width:88px!important}main>header.site-header .brand b{font-size:20px!important}main>header.site-header .header-btn{font-size:10px!important;padding:8px 9px!important}.launch-gallery{height:220px!important}.launch-contact-aside{padding:14px!important}}`}</style>
  </main>;
}
