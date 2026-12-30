import { readFile } from "node:fs/promises";
import path from "node:path";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ slug: string; legacy: string[] }> };

const allowedScreens = new Set([
  "index.html",
  "painel-login.html",
  "painel-cadastro.html",
  "painel-v2.html",
  "painel-v4.html",
  "painel-v5.html",
  "painel-v6.html",
  "painel-v7.html",
  "painel-v8.html",
  "painel-v11.html",
  "painel-2colunas.html",
  "painel-2colunas-v3.html",
  "cadastrar-condominio.html",
  "editar-condominio.html",
  "condominios.html",
  "construtoras.html",
  "lancamentos.html",
  "listar-lancamentos.html",
  "perfil-site.html",
  "personalizacao-site.html",
  "site-preview.html",
  "proprietario.html",
  "proprietario-acesso.html",
  "solicitacoes-proprietario.html",
  "vendedor.html",
]);

export async function GET(request: NextRequest, context: Context) {
  const { slug, legacy } = await context.params;
  const requestedFile = legacy.join("/");

  if (requestedFile === "index.html") {
    return NextResponse.redirect(new URL(`/${encodeURIComponent(slug)}/admin/painel-login.html`, request.url));
  }

  if (!allowedScreens.has(requestedFile)) {
    return NextResponse.redirect(new URL(`/${encodeURIComponent(slug)}/admin`, request.url));
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !supabaseAnonKey) {
    return new NextResponse("Supabase do Versus não configurado.", { status: 503 });
  }

  const supabase = await createSupabaseServerClient();
  const { data: { session } } = await supabase.auth.getSession();
  const user = session?.user ?? null;
  const isLoginScreen = requestedFile === "painel-login.html";
  // Legacy VSN pages authenticate with the Supabase browser session (localStorage).
  // A server cookie may be absent even when the browser is signed in, so do not
  // redirect a valid browser navigation to the dashboard here. Each screen must
  // validate its own browser session and company membership before showing data.


  const { data: tenantData, error: tenantError } = await supabase
    .rpc("get_public_tenant_by_slug", { p_slug: slug });
  const tenant = Array.isArray(tenantData) ? tenantData[0] : tenantData;
  if (tenantError || !tenant || tenant.status !== "active") {
    return new NextResponse("Imobiliária não encontrada ou inativa.", { status: 404 });
  }

  const { data: membership, error: membershipError } = user
    ? await supabase
        .from("crm_memberships")
        .select("company_id, user_id, role")
        .eq("company_id", tenant.id)
        .eq("user_id", user.id)
        .maybeSingle()
    : { data: null, error: null };

  const { data: ownerAccount } = user
    ? await supabase
        .from("crm_owner_accounts")
        .select("company_id, user_id, contact_id, status")
        .eq("company_id", tenant.id)
        .eq("user_id", user.id)
        .eq("status", "active")
        .maybeSingle()
    : { data: null };

  const isOwnerPortal = ["proprietario.html", "painel-cadastro.html"].includes(requestedFile) && !!ownerAccount;
  // Owner portal access is checked in the browser against the active
  // crm_owner_accounts row; do not redirect before its localStorage session loads.

  // A login/dashboard HTML is still tenant-protected when a session exists.
  // Never let an authenticated user from another company reach it.
  if (user && (membershipError || !membership) && !isOwnerPortal) {
    return new NextResponse("Acesso negado: esta conta não pertence a esta imobiliária.", {
      status: 403,
      headers: { "Cache-Control": "private, no-store, max-age=0" }
    });
  }
  const effectiveRole = membership?.role ?? (isOwnerPortal ? "owner" : user && isLoginScreen ? "unauthorized" : "member");

  const filePath = path.join(process.cwd(), "public", "legacy-admin", requestedFile);
  let html: string;
  try {
    html = await readFile(filePath, "utf8");
  } catch {
    return NextResponse.redirect(new URL(`/${encodeURIComponent(slug)}/admin`, request.url));
  }

  const config = JSON.stringify({
    slug,
    companyId: tenant.id,
    userId: user?.id ?? null,
    membershipRole: effectiveRole,
    tenantName: tenant.name,
    ownerContactId: ownerAccount?.contact_id ?? null,
    accessToken: session?.access_token ?? null,
    refreshToken: session?.refresh_token ?? null,
    supabaseUrl,
    supabaseAnonKey
  }).replace(/</g, "\\u003c");

  html = html.replace("<head>", `<head><script>window.__VERSUS_CONFIG=${config};window.__VERSUS_TENANT__=Object.freeze({slug:window.__VERSUS_CONFIG.slug,companyId:window.__VERSUS_CONFIG.companyId,userId:window.__VERSUS_CONFIG.userId,role:window.__VERSUS_CONFIG.membershipRole});window.__vsnCompanyId=window.__VERSUS_CONFIG.companyId;window.__vsnMembershipRole=window.__VERSUS_CONFIG.membershipRole;window.__vsnOwnerContactId=window.__VERSUS_CONFIG.ownerContactId;</script><script>(function(){var c=window.__VERSUS_CONFIG;if(!c)return;var replaceText=function(root,n){var walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT),nodes=[];while(walker.nextNode())nodes.push(walker.currentNode);nodes.forEach(function(node){var parent=node.parentElement;if(!parent||/^(SCRIPT|STYLE|NOSCRIPT)$/.test(parent.tagName))return;var previous=node.nodeValue;var next=previous.replace(/VSN\\s+Imóveis/gi,n);if(next!==previous)node.nodeValue=next})};var apply=function(t){var n=String(t||"Imobiliária").trim();if(!n)return;var p=n.split(/\\s+/),a=p.shift()||n,b=p.join(" ")||"IMÓVEIS";document.title=document.title.replace(/VSN Imóveis/gi,n);document.querySelectorAll(".admin-brand,.sidebar-brand,.brand,.lbrand").forEach(function(el){var primary=el.querySelector("span,strong");var secondary=el.querySelector("small");if(primary)primary.textContent=a;if(secondary)secondary.textContent=b;el.setAttribute("aria-label",n)});var main=document.getElementById("adminBrandText"),sub=document.getElementById("adminBrandSub");if(main)main.textContent=a;if(sub)sub.textContent=b;replaceText(document.body,n);if(!window.__versusBrandObserver&&window.MutationObserver){window.__versusBrandObserver=new MutationObserver(function(){replaceText(document.body,n)});window.__versusBrandObserver.observe(document.body,{childList:true,subtree:true,characterData:true})}};var load=function(){if(c.tenantName){apply(c.tenantName);return}fetch(c.supabaseUrl+"/rest/v1/rpc/get_public_tenant_by_slug",{method:"POST",headers:{apikey:c.supabaseAnonKey,"Content-Type":"application/json"},body:JSON.stringify({p_slug:c.slug})}).then(function(r){return r.ok?r.json():null}).then(function(d){var t=Array.isArray(d)?d[0]:d;if(t&&t.status==="active")apply(t.name)}).catch(function(e){console.warn("Não foi possível carregar a marca da imobiliária.",e)})};if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",load,{once:true});else load()})();</script>`);
  const tenantAdminBase = `/${encodeURIComponent(slug)}/admin/`;
  html = html.replace(/href=(["'])\/\1/g, `href="/${encodeURIComponent(slug)}"`);
  // Legacy VSN pages use relative HTML links. Make every internal admin link
  // explicitly tenant-scoped so it never resolves outside the current slug.
  html = html.replace(/\bhref=(["'])((?:\.\/)?[A-Za-z0-9_-]+\.html(?:[?#][^"']*)?)\1/gi,
    (_match, quote, target) => 'href="' + tenantAdminBase + target.replace(/^\.\//, '') + '"');
  // The legacy dashboard also navigates through inline JavaScript. Scope
  // those destinations to the current tenant just like ordinary anchor links.
  html = html.replace(/((?:window\.)?location\.href\s*=\s*["'])\/admin\/([A-Za-z0-9_-]+\.html(?:[?#][^"']*)?)(["'])/gi,
    (_match, prefix, target, suffix) => prefix + tenantAdminBase + target + suffix);
  html = html.replace(/((?:window\.)?location\.href\s*=\s*["'])([A-Za-z0-9_-]+\.html(?:[?#][^"']*)?)(["'])/gi,
    (_match, prefix, target, suffix) => prefix + tenantAdminBase + target + suffix);
  html = html.replace(/(window\.open\(\s*["'])\/admin\/([A-Za-z0-9_-]+\.html(?:[?#][^"']*)?)(["'])/gi,
    (_match, prefix, target, suffix) => prefix + tenantAdminBase + target + suffix);




  {
    html = html.replace("</head>", `<style id="versus-mobile-menu-drawer">
      @media(max-width:760px){
        html,body{width:100%!important;max-width:100%!important;margin:0!important;padding:0!important;padding-left:0!important;overflow-x:hidden!important;box-sizing:border-box!important}
        html body{padding-left:0!important;padding-right:0!important}
        html body>#app.wrap,html body>#app{
          position:fixed!important;top:72px!important;right:0!important;bottom:0!important;left:0!important;
          inset:72px 0 0 0!important;width:100vw!important;max-width:100vw!important;min-width:0!important;
          margin:0!important;padding:14px!important;box-sizing:border-box!important;transform:none!important
        }
        html body>#app.wrap #versusContentFrame,html body>#app #versusContentFrame{
          display:block!important;width:100%!important;max-width:100%!important;min-width:0!important;margin:0!important
        }
        body.versus-mobile-menu-open:after{content:"";position:fixed;inset:72px 0 0 0;background:rgba(2,15,25,.48);z-index:3890}
        .admin-sidebar{position:fixed!important;top:72px!important;left:0!important;bottom:0!important;height:auto!important;min-height:0!important;max-height:none!important;width:min(82vw,300px)!important;overflow-y:auto!important;z-index:4000!important;transform:translateX(-105%);transition:transform .22s ease,box-shadow .22s ease;box-shadow:none!important}
        body.versus-mobile-menu-open .admin-sidebar{transform:translateX(0);box-shadow:12px 0 32px rgba(0,0,0,.28)!important}
        body.versus-mobile-menu-open #vsnSidebarToggle{z-index:4100!important}
        /* No celular, o menu é drawer: nunca reservar uma coluna para ele. */
        body>#app.wrap,body>#app{
          position:fixed!important;inset:72px 0 0 0!important;left:0!important;right:0!important;
          width:100%!important;max-width:100%!important;min-width:0!important;height:auto!important;
          margin:0!important;padding:14px!important;box-sizing:border-box!important;
          transform:none!important;overflow:auto!important;
        }
        body>.top{position:relative!important;left:0!important;width:100%!important;max-width:100%!important;margin:0!important;padding:0 12px 0 62px!important;box-sizing:border-box!important}
        .admin-sidebar{display:flex!important;flex-direction:column!important}
        #vsnSidebarToggle{position:fixed!important;left:12px!important;top:32px!important;transform:none!important;z-index:4100!important}
        body.versus-mobile-menu-open #vsnSidebarToggle{left:12px!important}
        body.versus-mobile-menu-open:after{cursor:pointer}
      }
    </style></head>`);
    html = html.replace("</body>", `<script id="versus-iframe-back-to-dashboard">
      (function(){
        if(window.top===window.self)return;
        document.addEventListener("click",function(event){
          var node=event.target&&event.target.closest?event.target.closest("a,button,[role='button']"):null;
          if(!node)return;
          var href=node.getAttribute("href")||"";
          var label=(node.textContent||node.getAttribute("aria-label")||"").trim().toLowerCase();
          var goesToDashboard=/painel-login\\.html(?:[?#]|$)/i.test(href)||label.includes("voltar ao painel");
          if(!goesToDashboard)return;
          event.preventDefault();
          event.stopImmediatePropagation();
          try{window.top.location.assign("/${encodeURIComponent(slug)}/admin/painel-login.html");}
          catch(_){window.location.assign("/${encodeURIComponent(slug)}/admin/painel-login.html");}
        },true);
      })();
    </script></body>`);
    html = html.replace("</body>", `<script id="versus-mobile-menu-controller">
      (function(){
        var button=document.getElementById("vsnSidebarToggle");
        var menu=document.querySelector(".admin-sidebar");
        if(!button||!menu)return;
        function mobile(){return window.matchMedia("(max-width:760px)").matches}
        function closeMenu(){
          document.body.classList.remove("versus-mobile-menu-open");
          document.body.classList.add("vsn-sidebar-collapsed");
          button.setAttribute("aria-expanded","false");
          button.setAttribute("aria-label","Abrir menu lateral");
          button.title="Abrir menu";
        }
        function openMenu(){
          document.body.classList.remove("vsn-sidebar-collapsed");
          document.body.classList.add("versus-mobile-menu-open");
          button.setAttribute("aria-expanded","true");
          button.setAttribute("aria-label","Fechar menu lateral");
          button.title="Fechar menu";
        }
        if(mobile())closeMenu();
        button.addEventListener("click",function(event){
          if(!mobile())return;
          event.preventDefault();
          event.stopImmediatePropagation();
          if(document.body.classList.contains("versus-mobile-menu-open"))closeMenu();
          else openMenu();
        },true);
        document.addEventListener("click",function(event){
          if(!mobile()||!document.body.classList.contains("versus-mobile-menu-open"))return;
          if(!menu.contains(event.target)&&!button.contains(event.target))closeMenu();
        },true);
        // Fecha o drawer ao selecionar qualquer item/ação do menu, mesmo quando o toque cai em um ícone ou texto interno.
        function clickedInsideMenu(event){
          var target=event.target;
          if(!target||!target.closest)return false;
          return !!target.closest(".admin-sidebar a,.admin-sidebar button,.admin-sidebar [role='button']");
        }
        document.addEventListener("click",function(event){
          if(!mobile()||!document.body.classList.contains("versus-mobile-menu-open"))return;
          if(clickedInsideMenu(event)){
            // Deixa o handler de navegação do item executar primeiro (ele carrega a tela/iframe).
            // Fecha o drawer logo depois, sem cancelar o clique original.
            window.setTimeout(closeMenu,80);
          }
        },false);
        // Também fecha ao tocar fora do drawer (incluindo a área escurecida).
        document.addEventListener("touchend",function(event){
          if(!mobile()||!document.body.classList.contains("versus-mobile-menu-open"))return;
          var target=event.target;
          if(target&&menu.contains(target)&&clickedInsideMenu(event)){
            window.setTimeout(closeMenu,120);
          }else if(target&&!menu.contains(target)&&!button.contains(target)){
            closeMenu();
          }
        },{capture:false,passive:true});
        window.addEventListener("resize",function(){
          if(!mobile()){
            document.body.classList.remove("versus-mobile-menu-open");
            document.body.classList.remove("vsn-sidebar-collapsed");
          }else closeMenu();
        });
        document.addEventListener("keydown",function(event){if(event.key==="Escape"&&mobile())closeMenu()});
      })();
    </script></body>`);
  }

  if (request.nextUrl.searchParams.get("versus_content") === "1") {
    html = html.replace("</head>", `<style id="versus-content-only">
      html,body{min-height:100%;height:auto!important;margin:0!important;padding:0!important;padding-left:0!important;width:100%!important;max-width:100%!important;overflow-x:hidden!important;box-sizing:border-box!important}
      body{position:relative!important;left:0!important;right:auto!important;transform:none!important}
      /* O shell externo do VersusCRM mantém cabeçalho e menu. Dentro do iframe fica somente a tela selecionada. */
      .admin-main>.admin-top,.admin-top,.top,body>.top,.admin-sidebar,body>.admin-sidebar,.vsn-sidebar-toggle,#vsnSidebarToggle,.admin-main>header,body>header,body>aside{display:none!important;visibility:hidden!important}
      .admin-main{margin:0!important;padding:0!important;width:100%!important;min-width:0!important}
      .admin-main>.wrap,.wrap,#app,section#app{display:block!important;position:relative!important;left:0!important;right:auto!important;transform:none!important;margin:0!important;padding:22px!important;width:100%!important;max-width:100%!important;min-width:0!important;min-height:calc(100vh - 44px)!important;box-sizing:border-box!important}
      body.vsn-sidebar-collapsed{--vsn-sidebar-width:0px}
      @media(max-width:760px){html,body{padding-left:0!important;width:100%!important;max-width:100%!important}.admin-main,.admin-main>.wrap,.wrap,#app,section#app{left:0!important;margin:0!important;padding:16px!important;width:100%!important;max-width:100%!important;min-width:0!important;transform:none!important}}
    </style></head>`);
  }

  return new NextResponse(html, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "private, no-store, max-age=0",
      "X-Content-Type-Options": "nosniff"
    }
  });
}
