(()=>{
const P={
'navy-gold':{navy:'#071F2D',navyDark:'#092B3C',navyDeep:'#041A27',gold:'#D6B36A',goldLight:'#E6C77F',light:'#F7F5F0',surface:'#FFFFFF',text:'#0B2940'},
'green-bronze':{navy:'#123B35',navyDark:'#0D302B',navyDeep:'#09241F',gold:'#B58A55',goldLight:'#C49D6D',light:'#F6F3EB',surface:'#FFFFFF',text:'#233C37'},
'graphite-copper':{navy:'#282B2D',navyDark:'#1E2022',navyDeep:'#151718',gold:'#B8754D',goldLight:'#CC8D68',light:'#F3EEE8',surface:'#FFFFFF',text:'#303234'},
'slate-terracotta':{navy:'#344B5E',navyDark:'#293C4B',navyDeep:'#1E2D39',gold:'#B96E52',goldLight:'#CE8A70',light:'#FAF6F0',surface:'#FFFFFF',text:'#34424D'},
'burgundy-gold':{navy:'#4A2636',navyDark:'#3A1E2B',navyDeep:'#2B1620',gold:'#C6A15B',goldLight:'#D9B976',light:'#F5F0E8',surface:'#FFFFFF',text:'#3E2B32'},
cyrela:{navy:'#000000',navyDark:'#171717',navyDeep:'#0A0A0A',gold:'#777777',goldLight:'#909090',light:'#FFFFFF',surface:'#FFFFFF',text:'#242424'},
eztec:{navy:'#D01239',navyDark:'#A80F2D',navyDeep:'#5C2D0A',gold:'#5C2D0A',goldLight:'#B98257',light:'#F3F3F3',surface:'#FFFFFF',text:'#333333'},
tegra:{navy:'#000000',navyDark:'#171717',navyDeep:'#000000',gold:'#EBB92D',goldLight:'#F2CB65',light:'#F9F9F9',surface:'#FFFFFF',text:'#202020'},
even:{navy:'#111111',navyDark:'#333333',navyDeep:'#000000',gold:'#83B487',goldLight:'#A5C9A7',light:'#F6F6F6',surface:'#FFFFFF',text:'#252525',footer:'#83B487'},
lavvi:{navy:'#24364A',navyDark:'#1A2938',navyDeep:'#111E2A',gold:'#B49A6A',goldLight:'#C7B087',light:'#F8F6F1',surface:'#FFFFFF',text:'#2D3033'},
lindenberg:{navy:'#393735',navyDark:'#292725',navyDeep:'#1E1D1C',gold:'#A9875C',goldLight:'#C0A17A',light:'#F4F0E8',surface:'#FFFFFF',text:'#34312D'},
mitre:{navy:'#1A1A1A',navyDark:'#333333',navyDeep:'#111111',gold:'#8A8177',goldLight:'#A69D93',light:'#F5F3EF',surface:'#FFFFFF',text:'#252525'},
helbor:{navy:'#17365D',navyDark:'#102846',navyDeep:'#0A1C32',gold:'#B99A58',goldLight:'#36AEB0',light:'#F2F4F5',surface:'#FFFFFF',text:'#263442'}
};
const F={
modern:{body:'Manrope',heading:'Montserrat'},classic:{body:'Lato',heading:'Playfair Display'},editorial:{body:'Source Sans 3',heading:'Merriweather'},minimal:{body:'Inter',heading:'Inter'},
eztec:{body:'Sarabun',heading:'Sarabun'},tegra:{body:'Roboto',heading:'Roboto'},even:{body:'DM Sans',heading:'DM Sans'},cyrela:{body:'Lato',heading:'Playfair Display'},
luxury:{body:'Montserrat',heading:'Cormorant Garamond'},architect:{body:'DM Sans',heading:'DM Sans'},humanist:{body:'Nunito Sans',heading:'Libre Baskerville'},urban:{body:'Roboto',heading:'Oswald'},helbor:{body:'Manrope',heading:'Cormorant Garamond'}
};
const FONT_CSS='https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=Lato:wght@400;700;900&family=Manrope:wght@400;500;600;700;800&family=Merriweather:wght@400;700&family=Montserrat:wght@600;700;800&family=Playfair+Display:wght@500;600;700&family=Source+Sans+3:wght@400;600;700&family=Sarabun:wght@300;400;500;600;700;800&family=Roboto:wght@300;400;500;700;900&family=DM+Sans:wght@400;500;600;700;800&family=Cormorant+Garamond:wght@400;500;600;700&family=EB+Garamond:wght@400;500;600;700&family=Libre+Baskerville:wght@400;700&family=Nunito+Sans:wght@400;500;600;700;800&family=Raleway:wght@400;500;600;700;800&family=Oswald:wght@400;500;600;700&display=swap';
function rgb(hex){const v=String(hex||'#000000').replace('#','');if(!/^[0-9a-f]{6}$/i.test(v))return '6,29,45';return [0,2,4].map(i=>parseInt(v.slice(i,i+2),16)).join(',')}
function apply(s){if(!s)return;const p=P[s.theme_palette]||P['navy-gold'];const f=F[s.font_style]||F.modern;const style=document.documentElement.style;
const vars={'--navy':p.navy,'--navy-dark':p.navyDark||p.navy,'--navy-deep':p.navyDeep||p.navyDark||p.navy,'--navy-rgb':rgb(p.navy),'--gold':p.gold,'--gold-light':p.goldLight||p.gold,'--text':p.text,'--text-rgb':rgb(p.text),'--site-surface':p.surface||p.light,'--site-background':p.light,'--site-footer':p.footer||p.navyDark||p.navy,'--site-overlay-opacity':String(p.overlayOpacity??0.72),'--font-body':f.body,'--font-heading':f.heading};
Object.entries(vars).forEach(([k,v])=>style.setProperty(k,v));
const custom=s.colors||{};
const customVars={primary:'--navy',secondary:'--navy-dark',accent:'--gold',background:'--site-background',surface:'--site-surface',text:'--text'};
Object.entries(customVars).forEach(([key,variable])=>{if(/^#[0-9a-f]{6}$/i.test(String(custom[key]||'')))style.setProperty(variable,custom[key]);});
if(custom.accent&&/^#[0-9a-f]{6}$/i.test(custom.accent))style.setProperty('--gold-light',custom.accent);
if(custom.primary&&/^#[0-9a-f]{6}$/i.test(custom.primary))style.setProperty('--navy-rgb',rgb(custom.primary));
if(custom.text&&/^#[0-9a-f]{6}$/i.test(custom.text))style.setProperty('--text-rgb',rgb(custom.text));
const liveStyleId='tenantCustomColorOverrides';
let liveStyle=document.getElementById(liveStyleId);
if(!liveStyle){liveStyle=document.createElement('style');liveStyle.id=liveStyleId;document.head.appendChild(liveStyle)}
liveStyle.textContent=`
 body{background:var(--site-background)!important;color:var(--text)!important}
 .header,header,.topbar,.site-header{background:var(--navy)!important}
 .footer,.site-footer,footer{background:var(--navy-dark)!important;color:#fff!important}
 .footer a,.footer strong,.footer .slogan,.site-footer a,.site-footer strong,footer a,footer strong{color:#fff!important}
 .footer .footer-wa-icon,.site-footer .footer-wa-icon,footer .footer-wa-icon{color:#25D366!important;opacity:1!important;text-shadow:none!important}
 .wa-top,.wa-top:hover{background:var(--navy,#082438)!important;border:1px solid #fff!important;border-color:#fff!important;color:#fff!important}
 .wa-top i,.wa-top svg{color:#fff!important;fill:#fff!important;stroke:#fff!important}
 .footer .footer-contact-link,.site-footer .footer-contact-link,footer .footer-contact-link{color:#fff!important}
 .footer-item span,.footer .muted,.site-footer span,footer span{color:#c7d1d8!important}
 .footer-item svg,.footer svg,.site-footer svg,footer svg{stroke:#fff!important}
 .footer .social svg,.site-footer .social svg,footer .social svg{fill:#fff!important;stroke:#fff!important}
 .footer-brand,.footer-logo,.footer-logo small{color:var(--gold)!important}
 .contact,.search-btn,.tab.active,.pagination button.active,.card .btn,.card button,.modal-content .btn-primary,.modal-content button.primary{background:var(--gold)!important;border-color:var(--gold)!important;color:var(--navy-deep)!important}
 .float-wa,.float-wa:hover{background:#25D366!important;border-color:#25D366!important;color:#fff!important}
 .float-wa i,.float-wa svg,.float-wa .icon{color:#fff!important;stroke:#fff!important;fill:currentColor!important;opacity:1!important}
 .float-wa svg path,.float-wa svg circle,.float-wa svg line,.float-wa svg polyline{stroke:#fff!important}
 .contact:hover,.search-btn:hover,.tab.active:hover,.pagination button.active:hover,.card .btn:hover,.card button:hover{filter:brightness(.94)}
 .tab:not(.active){background:var(--site-surface)!important;color:var(--text)!important}
 .search,.property-card,.card,.modal-content,.service,.stats,.featured{background-color:var(--site-surface)!important}
 .hero .gold-text,.all,.section-link{color:var(--gold)!important}
 .featured h2,.section-title,h2,h3,h4,p,label,.field select{color:var(--text)}
 .access-box,.access-box h1,.access-box h2,.access-box h3,.access-box h4{color:#fff!important}
 .access-box p{color:#d7e0e6!important}
 .access-box .access-options button{color:#10202a!important}
 .access-box .access-options button.secondary{color:#fff!important}
 .access-box .access-close{color:#fff!important}
 .hero h1 .gold-text{color:var(--gold)!important}
 .field select{background:var(--site-surface)!important;border-color:var(--navy)!important}
 .brand-text,.footer-logo{color:var(--gold)!important}
`;
document.documentElement.classList.add('site-theme-ready');
const bannerPaletteStyleId='siteBannerNoGradient';
let bannerPaletteStyle=document.getElementById(bannerPaletteStyleId);
if(!bannerPaletteStyle){bannerPaletteStyle=document.createElement('style');bannerPaletteStyle.id=bannerPaletteStyleId;document.head.appendChild(bannerPaletteStyle)}
bannerPaletteStyle.textContent=`.hero:before{background:var(--site-hero-image,url('/hero-v12.jpg')) center/cover no-repeat!important}`;

const cyrelaStyleId='siteCyrelaControls';
let cyrelaStyle=document.getElementById(cyrelaStyleId);
if(s.theme_palette==='cyrela'){
 if(!cyrelaStyle){cyrelaStyle=document.createElement('style');cyrelaStyle.id=cyrelaStyleId;document.head.appendChild(cyrelaStyle)}
 cyrelaStyle.textContent=`
 .contact,.search-btn,.tab.active,.pagination button.active,.card .btn,.card button,.modal-content .btn-primary,.modal-content button.primary{background:#000!important;border-color:#000!important;color:#fff!important}
 .contact:hover,.search-btn:hover,.tab.active:hover,.pagination button.active:hover,.card .btn:hover,.card button:hover{background:#292929!important;border-color:#292929!important;color:#fff!important}
 .tab{background:#fff!important;border-color:#d8d8d8!important;color:#222!important}.tab.active{background:#000!important;border-color:#000!important;color:#fff!important}
 .badge,.badge.loc{background:transparent!important;border:1px solid #fff!important;color:#fff!important}.hero .eyebrow{color:#fff!important}
 .field select:focus{border-color:#000!important;box-shadow:0 0 0 2px rgba(0,0,0,.12)!important}.all{color:#222!important}
 `;
}else if(cyrelaStyle){cyrelaStyle.remove()}
const brandStyleId='siteBrandControls';
let eztecStyle=document.getElementById('siteEztecControls');
if(s.theme_palette==='eztec'){
 if(!eztecStyle){eztecStyle=document.createElement('style');eztecStyle.id='siteEztecControls';document.head.appendChild(eztecStyle)}
 eztecStyle.textContent=`
 body{background:#F3F3F3!important;color:#333!important}
 .header{background:#fff!important;color:#555!important;box-shadow:0 2px 10px rgba(0,0,0,.06)}
 .header .nav a,.header .nav button,.header .menu a{color:#555!important}
 .brand-text,.brand-text #siteBrandName{color:#D01239!important}
 .brand-text small,.brand-text #siteBrandSub{color:#777!important}
 .contact,.search-btn,.tab.active,.pagination button.active,.card .btn,.card button,.modal-content .btn-primary,.modal-content button.primary{background:#D01239!important;border-color:#D01239!important;color:#fff!important}
 .contact:hover,.search-btn:hover,.tab.active:hover,.pagination button.active:hover,.card .btn:hover,.card button:hover{background:#A80F2D!important;border-color:#A80F2D!important;color:#fff!important}
 .tab{background:#fff!important;border-color:#ddd!important;color:#555!important}.tab.active{background:#F8E9ED!important;border-color:#F8E9ED!important;color:#D01239!important}
 .all{color:#5C2D0A!important}
 `;
}else if(eztecStyle){eztecStyle.remove()}

let evenStyle=document.getElementById('siteEvenControls');
if(s.theme_palette==='even'){
 if(!evenStyle){evenStyle=document.createElement('style');evenStyle.id='siteEvenControls';document.head.appendChild(evenStyle)}
 evenStyle.textContent=`
 body{background:#F6F6F6!important;color:#252525!important}
 .header,header,.topbar{background:#000!important;color:#fff!important}
 .header a,.header button,.header .nav a,.header .menu a{color:#fff!important}
 .contact,.search-btn,.tab.active,.pagination button.active,.card .btn,.card button,.modal-content .btn-primary,.modal-content button.primary{background:#111!important;border-color:#111!important;color:#fff!important}
 .contact:hover,.search-btn:hover,.tab.active:hover,.pagination button.active:hover,.card .btn:hover,.card button:hover{background:#333!important;border-color:#333!important;color:#fff!important}
 .tab{background:#fff!important;border-color:#222!important;color:#333!important}
 .badge,.status,.status-badge,.property-status{background:#83B487!important;color:#fff!important;border-color:#83B487!important}
 footer,.footer,.site-footer,.contact-bar,.fixed-contact-bar{background:#83B487!important;color:#fff!important}
 .all{color:#83B487!important}
 `;
}else if(evenStyle){evenStyle.remove()}

let brandStyle=document.getElementById(brandStyleId);
if(['eztec','even'].includes(s.theme_palette)){
 const primary=p.navy,hover=p.navyDark,accent=p.gold;
 if(!brandStyle){brandStyle=document.createElement('style');brandStyle.id=brandStyleId;document.head.appendChild(brandStyle)}
 brandStyle.textContent=`
 .contact,.search-btn,.tab.active,.pagination button.active,.card .btn,.card button,.modal-content .btn-primary,.modal-content button.primary{background:${primary}!important;border-color:${primary}!important;color:#fff!important}
 .contact:hover,.search-btn:hover,.tab.active:hover,.pagination button.active:hover,.card .btn:hover,.card button:hover{background:${hover}!important;border-color:${hover}!important;color:#fff!important}
 .tab{background:#fff!important;border-color:#ddd!important;color:#242424!important}.tab.active{background:${primary}!important;border-color:${primary}!important;color:#fff!important}
 .field select:focus{border-color:${primary}!important;box-shadow:0 0 0 2px ${primary}22!important}
 .all{color:${accent}!important}
 `;
}else if(brandStyle){brandStyle.remove()}

if(!document.getElementById('siteThemeFonts')){const l=document.createElement('link');l.id='siteThemeFonts';l.rel='stylesheet';l.href=FONT_CSS;document.head.appendChild(l)}
if(!document.getElementById('siteThemeTypography')){const st=document.createElement('style');st.id='siteThemeTypography';st.textContent='body,button,input,select,textarea{font-family:var(--font-body),Arial,sans-serif!important}h1,h2,h3,h4,.section-title,.featured h2{font-family:var(--font-heading),Arial,sans-serif!important}.search,.property-card,.card,.modal-content{background-color:var(--site-surface,#fff)}';document.head.appendChild(st)}
}
window.applySiteAppearance=apply;
function normalize(v){return {...(v||{}),theme_palette:v?.palette||v?.theme_palette||v?.colors?.palette||'navy-gold',font_style:v?.font||v?.font_style||'modern'};}
window.applyTenantSiteAppearance=function(v){apply(normalize(v));};
window.applyTenantSiteAppearance(window.siteCustomization||{});
function applyPreviewTexts(texts){if(!texts)return;const hero=document.querySelector('.hero');const eyebrow=hero?.querySelector('.eyebrow');const title=hero?.querySelector('h1');const description=hero?.querySelector('.hero-inner>p');const noteTitle=hero?.querySelector('.hero-note b');const noteDescription=hero?.querySelector('.hero-note p');if(eyebrow&&texts.eyebrow)eyebrow.textContent=texts.eyebrow;if(title&&(texts.hero_title||texts.hero_highlight)){const main=texts.hero_title||'Encontre o imóvel ideal em';const highlight=texts.hero_highlight||'São Paulo';title.replaceChildren(document.createTextNode(main+' '));const span=document.createElement('span');span.className='gold-text';span.textContent=highlight;title.appendChild(span)}if(description&&texts.hero_description)description.textContent=texts.hero_description;if(noteTitle&&texts.note_title)noteTitle.textContent=texts.note_title;if(noteDescription&&texts.note_description)noteDescription.textContent=texts.note_description;}
applyPreviewTexts(window.siteCustomization?.site_texts||{});
window.addEventListener('message',function(event){
  if(event.origin!==window.location.origin||!event.data)return;
  if(event.data.type==='versus-tenant-preview-appearance'||event.data.type==='versus-site-preview'){const v=event.data.customization||event.data.settings||{};window.applyTenantSiteAppearance(v);applyPreviewTexts(v.site_texts||v.texts);return;}
  if(event.data.type==='VSN_SITE_PREVIEW'){const s=event.data.settings||{};const palette=String(s.theme_palette||'').startsWith('custom:')?'navy-gold':(s.theme_palette||'navy-gold');const font=s.font_style||'modern';window.applyTenantSiteAppearance({palette,font,site_texts:s.site_texts});if(s.theme_colors){const map={primary:'--navy',secondary:'--navy-dark',accent:'--gold',background:'--site-background',surface:'--site-surface',text:'--text'};Object.entries(map).forEach(([key,variable])=>{if(s.theme_colors[key])document.documentElement.style.setProperty(variable,s.theme_colors[key])})}applyPreviewTexts(s.site_texts);}
});
})();