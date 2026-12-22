(function(){
'use strict';
let c=window.siteCustomization||{};
const palettes={
 'navy-gold':{primary:'#17243a',secondary:'#344b68',accent:'#b89a5a',bg:'#f6f7f9',text:'#17243a'},
 'black-gold':{primary:'#171717',secondary:'#35312c',accent:'#c2a36a',bg:'#f5f3ef',text:'#211f1b'},
 sand:{primary:'#45483d',secondary:'#777b68',accent:'#b69b70',bg:'#f5f2eb',text:'#383a32'},
 blue:{primary:'#17365d',secondary:'#287b91',accent:'#36aeb0',bg:'#f2f4f5',text:'#17365d'}
};
function applyCustomization(next){c=next||c;const p={...(palettes[c.palette]||palettes['navy-gold']),...(c.colors||{})};if(c.colors?.background)p.bg=c.colors.background;const root=document.documentElement;
root.style.setProperty('--gold',p.accent);root.style.setProperty('--tenant-primary',p.primary);root.style.setProperty('--tenant-secondary',p.secondary);root.style.setProperty('--tenant-accent',p.accent);root.style.setProperty('--tenant-bg',p.bg);root.style.setProperty('--tenant-surface',p.surface||p.bg);root.style.setProperty('--tenant-text',p.text);
const font=c.font==='editorial'?'Georgia,serif':c.font==='classic'?'Arial,sans-serif':'Inter,Arial,sans-serif';root.style.setProperty('--tenant-font',font);
document.body.classList.add('tenant-customized','tenant-layout-'+(['classic','editorial','premium','modern'].includes(c.layout)?c.layout:'classic'));
const texts=c.texts||{};
const hero=document.querySelector('.hero');
const h1=hero?.querySelector('h1');if(h1&&texts.title){h1.textContent=texts.title;}
const intro=hero?.querySelector('p');if(intro&&texts.description)intro.textContent=texts.description;
const cta=document.querySelector('.contact');if(cta&&texts.cta)cta.textContent=texts.cta;
if(hero){const image=window.tenantSettings?.site_cover_url;if(image)hero.style.setProperty('--site-hero-image','url("'+String(image).replace(/["\\\\]/g,'')+'")');}
const about=document.getElementById('siteAboutDescription');if(about&&window.tenantSettings?.about_text&&!about.textContent.trim())about.textContent=window.tenantSettings.about_text;
const style=document.createElement('style');style.textContent=`
body.tenant-customized{font-family:var(--tenant-font)}
body.tenant-customized .hero{background-color:var(--tenant-primary)}
body.tenant-customized .gold-text,body.tenant-customized .eyebrow,body.tenant-customized .featured-head h2:after{color:var(--tenant-accent)}
body.tenant-customized .contact,body.tenant-customized .search-btn,body.tenant-customized .tab.active{background:var(--tenant-primary);border-color:var(--tenant-primary)}
body.tenant-layout-premium .hero{background-image:linear-gradient(100deg,rgba(12,14,18,.9),rgba(25,23,20,.58)),var(--site-hero-image);background-size:cover;background-position:center}
body.tenant-layout-editorial .hero{min-height:540px;align-items:flex-end;padding-bottom:90px}
body.tenant-layout-editorial .hero-inner{max-width:760px}
body.tenant-layout-modern .hero{min-height:430px;border-radius:0 0 34px 34px}
body.tenant-customized .featured{background:var(--tenant-bg)}body.tenant-customized .property-card,body.tenant-customized .card{background-color:var(--tenant-surface)}body.tenant-customized{color:var(--tenant-text)}
body.tenant-customized .property-card,body.tenant-customized .card{border-radius:16px}
@media(max-width:700px){body.tenant-layout-editorial .hero{min-height:420px;padding-bottom:50px}body.tenant-layout-modern .hero{min-height:360px;border-radius:0 0 22px 22px}body.tenant-customized .hero h1{font-size:clamp(30px,8vw,44px)}}
`;
document.head.appendChild(style);
const texts=c.texts||{};const hero=document.querySelector('.hero');const h1=hero?.querySelector('h1');if(h1&&texts.title)h1.textContent=texts.title;const intro=hero?.querySelector('p');if(intro&&texts.description)intro.textContent=texts.description;const cta=document.querySelector('.contact');if(cta&&texts.cta)cta.textContent=texts.cta;
}
applyCustomization(c);
window.addEventListener('message',function(event){if(event.origin!==location.origin||event.data?.type!=='versus-preview-customization')return;applyCustomization(event.data.customization||{});});
})();
