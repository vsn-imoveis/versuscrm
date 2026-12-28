const https = require("https");
const http = require("http");
const dns = require("node:dns").promises;
const net = require("node:net");
const { createClient } = require("@supabase/supabase-js");

function privateAddress(address) {
 const ip=String(address||"").toLowerCase().split("%")[0];
 if(net.isIPv4(ip)){
  const [a,b,c]=ip.split(".").map(Number);
  return a===0||a===10||a===127||a>=224||(a===100&&b>=64&&b<=127)||(a===169&&b===254)||(a===172&&b>=16&&b<=31)||(a===192&&(b===168||b===0||b===2))||(a===198&&(b===18||b===19||b===51&&c===100))||(a===203&&b===0&&c===113);
 }
 if(net.isIPv6(ip)){
  const mapped=ip.match(/^(?:::ffff:|0:0:0:0:0:ffff:)(\d+\.\d+\.\d+\.\d+)$/i);
  if(mapped)return privateAddress(mapped[1]);
  if(ip==="::"||ip==="::1"||ip.startsWith("fc")||ip.startsWith("fd")||/^fe[89ab]/i.test(ip)||ip.startsWith("ff"))return true;
  const first=parseInt(ip.split(":")[0]||"0",16);
  if(!Number.isFinite(first)||first<0x2000||first>=0x4000)return true;
  if(/^2001:db8:/i.test(ip))return true;
  return false;
 }
 return true;
}
async function resolvePublicTarget(target){
 const host=target.hostname.toLowerCase().replace(/^\[|\]$/g,"");
 if(!["http:","https:"].includes(target.protocol)||target.username||target.password||host==="localhost"||host.endsWith(".localhost"))throw new Error("Endereço de imagem não permitido.");
 const records=await dns.lookup(host,{all:true,verbatim:true});
 const publicRecords=records.filter(r=>!privateAddress(r.address));
 if(!publicRecords.length)throw new Error("O endereço da imagem não é público ou não possui IP público.");
 return publicRecords[0];
}
async function downloadImage(target, redirects=0){
 if(redirects>3)throw new Error("A imagem redirecionou muitas vezes.");
 const resolved=await resolvePublicTarget(target);
 const client=target.protocol==="https:"?https:http;
 return await new Promise((resolve,reject)=>{
  const request=client.get(target,{headers:{"User-Agent":"Mozilla/5.0 VersusCRM Image Import","Accept":"image/avif,image/webp,image/png,image/jpeg,image/gif,*/*;q=0.5"},timeout:12000,lookup:(_h,options,cb)=>options&&options.all?cb(null,[resolved]):cb(null,resolved.address,resolved.family)},response=>{
   if(response.statusCode>=300&&response.statusCode<400&&response.headers.location){
    response.resume();let next;try{next=new URL(response.headers.location,target)}catch(_){return reject(new Error("Redirecionamento de imagem inválido."))}
    return downloadImage(next,redirects+1).then(resolve,reject);
   }
   if(response.statusCode<200||response.statusCode>=300){response.resume();return reject(new Error("O portal não liberou uma foto (HTTP "+response.statusCode+")."))}
   const mime=String(response.headers["content-type"]||"").split(";")[0].trim().toLowerCase();
   const extensions={"image/jpeg":"jpg","image/png":"png","image/webp":"webp","image/avif":"avif","image/gif":"gif"};
   if(!extensions[mime]){response.resume();return reject(new Error("O arquivo recebido não é uma imagem compatível."))}
   const chunks=[];let size=0;
   response.on("data",chunk=>{size+=chunk.length;if(size>8*1024*1024){request.destroy(new Error("Cada foto importada deve ter até 8 MB."));response.destroy();}else chunks.push(chunk)});
   response.on("end",()=>{const buffer=Buffer.concat(chunks);if(!buffer.length)return reject(new Error("A imagem veio vazia."));resolve({buffer,mime,ext:extensions[mime]})});
   response.on("error",reject);
  });
  request.on("timeout",()=>request.destroy(new Error("Tempo limite ao baixar uma foto.")));
  request.on("error",reject);
 });
}
async function importImages(req,res){
 const authorization=String(req.headers.authorization||"");
 if(!authorization.startsWith("Bearer "))return send(res,401,{error:"Sessão não autenticada."});
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL;
 const anon=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY||process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
 const service=process.env.SUPABASE_SECRET_KEY;
 if(!url||!anon||!service)return send(res,503,{error:!service?"Configure SUPABASE_SECRET_KEY nas variáveis de ambiente da Vercel usando uma Secret API Key do Supabase.": "Configuração do Supabase incompleta."});
 const auth=createClient(url,anon,{auth:{persistSession:false,autoRefreshToken:false},global:{headers:{Authorization:authorization}}});
 const {data:{user},error:authError}=await auth.auth.getUser();
 if(authError||!user)return send(res,401,{error:"Sessão expirada. Entre novamente."});
 const companyId=String(req.body?.companyId||"").trim(),propertyId=String(req.body?.propertyId||"").trim();
 const urls=Array.isArray(req.body?.photos)?[...new Set(req.body.photos.filter(x=>typeof x==="string"))]:[];
 if(!/^[0-9a-f-]{36}$/i.test(companyId)||!/^[0-9a-f-]{36}$/i.test(propertyId)||!urls.length||urls.length>35)return send(res,400,{error:"Imóvel, imobiliária ou lista de fotos inválida."});
 const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
 const [{data:membership,error:memberError},{data:owner,error:ownerError},{data:property,error:propertyError},{data:company,error:companyError},{data:subscriptions,error:subscriptionError}]=await Promise.all([
  admin.from("crm_memberships").select("role").eq("company_id",companyId).eq("user_id",user.id).maybeSingle(),
  admin.from("crm_owner_accounts").select("contact_id").eq("company_id",companyId).eq("user_id",user.id).eq("status","active").maybeSingle(),
  admin.from("properties").select("id,owner_contact_id,photos").eq("id",propertyId).eq("company_id",companyId).maybeSingle(),
  admin.from("crm_companies").select("status,max_photos_per_property").eq("id",companyId).maybeSingle(),
  admin.from("crm_subscriptions").select("photo_limit").eq("company_id",companyId).in("status",["active","trial"])
 ]);
 if(memberError||ownerError||propertyError||companyError||subscriptionError)return send(res,503,{error:"Não foi possível validar as permissões e os limites do imóvel."});
 if(!property)return send(res,404,{error:"Imóvel não encontrado nesta imobiliária."});
 if(!membership&&(!owner||owner.contact_id!==property.owner_contact_id))return send(res,403,{error:"Você não tem permissão para importar fotos neste imóvel."});
 if(!company||company.status!=="active")return send(res,403,{error:"Imobiliária inativa ou não encontrada."});
 const subscriptionLimits=(subscriptions||[]).filter(x=>x.photo_limit!==null&&Number.isFinite(Number(x.photo_limit))).map(x=>Number(x.photo_limit));
 const effectivePhotoLimit=subscriptionLimits.length?Math.min(...subscriptionLimits):35;
 const photoLimit=Math.max(0,Math.min(Number(company.max_photos_per_property??35),effectivePhotoLimit));
 const currentPhotos=Array.isArray(property.photos)?property.photos:[];
 const externalPhotoCount=currentPhotos.filter(x=>!String(x).includes("/storage/v1/object/public/crm-property-photos/")).length;
 const folder=companyId+"/"+propertyId;
 const {data:stored,error:listError}=await admin.storage.from("crm-property-photos").list(folder,{limit:100});
 if(listError)return send(res,503,{error:"Não foi possível validar o limite de fotos."});
 if(externalPhotoCount+(stored?.length||0)+urls.length>photoLimit)return send(res,403,{error:"O plano desta imobiliária permite no máximo "+photoLimit+" fotos por imóvel."});
 const uploadedPaths=[],uploadedUrls=[];let totalBytes=0;
 try{
  for(let i=0;i<urls.length;i++){
   const raw=String(urls[i]||"");let target;
   try{target=new URL(raw);}catch(_){throw new Error("Uma das URLs de foto é inválida.");}
   if(!["http:","https:"].includes(target.protocol))throw new Error("URL de foto não permitida.");
   const file=await downloadImage(target);
   totalBytes+=file.buffer.length;
   if(totalBytes>30*1024*1024)throw new Error("O conjunto de fotos excede 30 MB.");
   const path=folder+"/import_"+Date.now()+"_"+i+"_"+require("node:crypto").randomUUID()+"."+file.ext;
   const result=await auth.storage.from("crm-property-photos").upload(path,file.buffer,{contentType:file.mime,upsert:false,cacheControl:"31536000"});
   if(result.error)throw result.error;
   uploadedPaths.push(path);
   uploadedUrls.push(auth.storage.from("crm-property-photos").getPublicUrl(path).data.publicUrl);
  }
  return send(res,200,{photos:uploadedUrls});
 }catch(error){
  if(uploadedPaths.length)await auth.storage.from("crm-property-photos").remove(uploadedPaths);
  return send(res,422,{error:error.message||"Não foi possível importar as fotos."});
 }
}
function send(res,status,data){res.statusCode=status;res.setHeader("Content-Type","application/json; charset=utf-8");res.setHeader("Cache-Control","no-store");return res.end(JSON.stringify(data));}
function decode(s){return String(s||"").replace(/&amp;/g,"&").replace(/&quot;/g,'"').replace(/&#39;|&apos;/g,"'").replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&#(\d+);/g,(_,n)=>String.fromCharCode(Number(n))).trim();}
function plain(s){return decode(String(s||"").replace(/<script[\s\S]*?<\/script>/gi," ").replace(/<style[\s\S]*?<\/style>/gi," ").replace(/<[^>]+>/g," ").replace(/\s+/g," "));}
function meta(html,key){
 const tags=String(html||"").match(/<meta\b[^>]*>/gi)||[];
 const attr=(tag,name)=>{const re=new RegExp("\\b"+name+"\s*=\s*([\"'])(.*?)\\1","i");const m=tag.match(re);return m?decode(m[2]):"";};
 for(const tag of tags){const ident=attr(tag,"property")||attr(tag,"name")||attr(tag,"itemprop");if(ident.toLowerCase()===String(key).toLowerCase()){const val=attr(tag,"content");if(val)return val;}}
 return "";
}
function embeddedData(html){
 const out=[];const seen=new Set();
 const walk=(x,depth=0)=>{if(!x||depth>16)return;if(Array.isArray(x)){x.slice(0,5000).forEach(v=>walk(v,depth+1));return;}if(typeof x!=="object"||seen.has(x))return;seen.add(x);out.push(x);Object.keys(x).forEach(k=>{if(x[k]&&typeof x[k]==="object")walk(x[k],depth+1);});};
 const parseFragments=(raw)=>{
  let depth=0,start=-1,inString=false,escaped=false,count=0;
  for(let i=0;i<raw.length&&count<2500;i++){
   const c=raw[i];
   if(inString){if(escaped)escaped=false;else if(c==="\\")escaped=true;else if(c==='"')inString=false;continue;}
   if(c==='"'){inString=true;continue;}
   if(c==="{"){if(depth===0)start=i;depth++;}
   else if(c==="}"&&depth>0){depth--;if(depth===0&&start>=0){const chunk=raw.slice(start,i+1);if(chunk.length<2000000){try{walk(JSON.parse(chunk));count++;}catch(_){}}start=-1;}}
  }
 };
 const re=/<script([^>]*)>([\s\S]*?)<\/script>/gi;let m;
 while((m=re.exec(html))){
  const attrs=m[1]||"",body=m[2]||"";
  if(body.length>4000000)continue;
  const isJsonLd=/type=["']application\/ld\+json["']/i.test(attrs);
  const isJson=/type=["']application\/json["']/i.test(attrs);
  const isState=/__NEXT_DATA__|__INITIAL_STATE__|__APOLLO_STATE__|__NUXT__|__PRELOADED_STATE__/i.test(attrs+" "+body.slice(0,500));
  if(isJsonLd||isJson||isState){try{walk(JSON.parse(body.trim().replace(/^<!--|-->$/g,"").trim()));continue;}catch(_){}}
  // Next.js App Router streams page data through self.__next_f.push(...), not ordinary JSON script tags.
  if(/__next_f|__NEXT_DATA__|__INITIAL_STATE__|__APOLLO_STATE__|__NUXT__|__PRELOADED_STATE__|bedrooms|dormitorios|salePrice|rentPrice|floorSize|parkingSpaces|condoPrice|condominiumFee/i.test(attrs+" "+body)){
   const pushRe=/__next_f\.push\(\s*(\[[\s\S]*?\])\s*\)\s*;?/g;let pm;
   while((pm=pushRe.exec(body))){try{const arr=JSON.parse(pm[1]);if(Array.isArray(arr)){for(const item of arr){if(typeof item==="string")parseFragments(item);else if(item&&typeof item==="object")walk(item);}}}catch(_){}}
   parseFragments(body);
  }
 }
 return out;
}
function deepValue(nodes,keys){
 const wanted=new Set(keys.map(k=>String(k).toLowerCase().replace(/[^a-z0-9]/g,"")));
 for(const n of nodes){for(const [k,v] of Object.entries(n||{})){const nk=k.toLowerCase().replace(/[^a-z0-9]/g,"");if(wanted.has(nk)&&v!==null&&v!==undefined&&v!==""&&typeof v!=="object")return v;}}
 return null;
}
function propertyNode(nodes){
 let best=null,bestScore=0;
 const types=x=>Array.isArray(x["@type"])?x["@type"].join(" "):String(x["@type"]||"");
 for(const x of nodes){
  const t=types(x);
  if(/Organization|WebSite|WebPage|BreadcrumbList|PostalAddress|Person|LocalBusiness|ContactPoint|SiteNavigationElement/i.test(t)&&!/RealEstate|Residence|Apartment|House|Product/i.test(t))continue;
  const hasPropertySignals=!!(x.offers||x.price||x.salePrice||x.rentalPrice||x.rentPrice||x.floorSize||x.area||x.usableArea||x.privateArea||x.totalArea||x.numberOfBedrooms||x.bedrooms||x.bedroomCount||x.dormitorios||x.numberOfBathroomsTotal||x.parkingSpaces);
  const typedProperty=/Product|Residence|Apartment|House|SingleFamilyResidence|RealEstateListing|Accommodation|RealEstate/i.test(t);
  // An address alone is not enough: footer/contact JSON often contains a business address.
  if(!hasPropertySignals&&!typedProperty)continue;
  let score=0;
  if(typedProperty)score+=8;
  if(x.offers||x.price||x.salePrice||x.rentalPrice||x.rentPrice)score+=5;
  if(x.floorSize||x.area||x.usableArea||x.privateArea||x.totalArea)score+=4;
  if(x.numberOfBedrooms||x.bedrooms||x.bedroomCount||x.dormitorios)score+=4;
  if(x.numberOfBathroomsTotal||x.bathrooms||x.bathroomCount)score+=2;
  if(x.address&&typeof x.address==="object")score+=2;
  if(x.name||x.headline||x.title)score+=1;
  if(score>bestScore){best=x;bestScore=score;}
 }
 return best||{};
}
function valueFrom(nodes,keys){
 for(const n of nodes){for(const k of keys){const v=n?.[k];if(v!==undefined&&v!==null&&v!==""&&typeof v!=="object")return v;}}
 return null;
}
function collectFeatures(nodes,pageText="",title="",description="",isQuintoAndar=false){
 const out=[];const seen=new Set();
 const add=v=>{if(!v)return;if(typeof v==="string"){const x=plain(v).trim();if(x&&x.length<100&&!seen.has(x)){seen.add(x);out.push(x);}return;}if(Array.isArray(v)){v.forEach(add);return;}if(typeof v==="object"){if(typeof v.name==="string")add(v.name);else if(typeof v.value==="string")add(v.value);else if(typeof v.label==="string")add(v.label);else if(typeof v.description==="string")add(v.description);}};
 if(!isQuintoAndar){for(const n of nodes){for(const k of ["features","amenities","amenityFeature","propertyFeatures","propertyAmenities","characteristics","attributes","differentials","condominiumFeatures","leisure","facilities"]){if(n&&n[k]!==undefined)add(n[k]);}}}
 // Fallback: map portal-specific labels and visible feature names to the exact options used by the VSN form.
 const canonical=[
 ["Acabamento em alto padrão",["acabamento alto padrao","alto padrao"]],
 ["Adega",["adega"]],
 ["Ambientes integrados",["ambientes integrados","integracao de ambientes"]],
 ["Aquecimento a gás",["aquecimento a gas"]],
 ["Ar Condicionado",["ar condicionado","ar-condicionado","climatizacao"]],
 ["Área de serviço",["area de servico","lavanderia"]],
 ["Banheira",["banheira"]],
 ["Blackout nas janelas",["blackout","persiana blackout"]],
 ["Box no banheiro",["box no banheiro","box de vidro"]],
 ["Churrasqueira",["churrasqueira"]],
 ["Closet",["closet"]],
 ["Copa",["copa"]],
 ["Cozinha planejada",["cozinha planejada","armarios planejados na cozinha","moveis planejados na cozinha"]],
 ["Dependência para funcionários",["dependencia de empregada","dependencia para funcionarios","quarto de empregada"]],
 ["Depósito",["deposito","despensa externa"]],
 ["Despensa",["despensa"]],
 ["Dormitório para hóspedes",["dormitorio para hospedes","quarto de hospedes"]],
 ["Eletrodomésticos",["eletrodomesticos","eletrodomesticos inclusos"]],
 ["Elevador privativo",["elevador privativo"]],
 ["Escritório",["escritorio","home office"]],
 ["Espaço gourmet",["espaco gourmet"]],
 ["Fechadura digital",["fechadura digital","fechadura eletronica"]],
 ["Garden",["garden","jardim privativo"]],
 ["Hall de entrada",["hall de entrada"]],
 ["Hidromassagem",["hidromassagem","hidro"]],
 ["Infraestrutura de ar condicionado",["infraestrutura para ar condicionado","preparacao para ar condicionado"]],
 ["Isolamento acústico",["isolamento acustico"]],
 ["Lareira",["lareira"]],
 ["Lavabo",["lavabo"]],
 ["Lavanderia",["lavanderia"]],
 ["Mobiliado",["mobiliado","totalmente mobiliado","semi mobiliado","semi-mobiliado"]],
 ["Móveis planejados",["moveis planejados","marcenaria planejada"]],
 ["Pé direito alto",["pe direito alto"]],
 ["Piscina",["piscina"]],
 ["Piso aquecido",["piso aquecido"]],
 ["Piso de cerâmica",["piso ceramica","piso de ceramica"]],
 ["Piso de granito",["piso granito","piso de granito"]],
 ["Piso de madeira",["piso madeira","piso de madeira"]],
 ["Piso de mármore",["piso marmore","piso de marmore"]],
 ["Piso laminado",["piso laminado"]],
 ["Piso porcelanato",["porcelanato","piso porcelanato"]],
 ["Quarto(s) com armário(s)",["quarto com armarios","dormitorio com armarios","armarios embutidos"]],
 ["Quarto(s) com sacada",["quarto com sacada","dormitorio com sacada"]],
 ["Reformado",["reformado","reformada","reforma recente"]],
 ["Sacada",["sacada"]],
 ["Sacada com churrasqueira",["sacada com churrasqueira","varanda com churrasqueira"]],
 ["Sauna",["sauna"]],
 ["Tanque de lavar roupa",["tanque de lavar roupa"]],
 ["Teto em gesso",["teto em gesso","sanca de gesso","forro de gesso"]],
 ["Varanda",["varanda"]],
 ["Varanda gourmet",["varanda gourmet"]],
 ["Aceita pets",["aceita pets","pet friendly","permite animais"]]
 ];
 const norm=v=>plain(String(v||"")).toLocaleLowerCase("pt-BR").normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g," ").trim();
 const qaText=norm(pageText);
 const availableStart=qaText.indexOf("itens disponiveis");
 const unavailableStart=qaText.indexOf("itens indisponiveis");
 const hasQuintoAndarSections=availableStart>=0&&unavailableStart>availableStart;
 const featureSource=isQuintoAndar
   ? (hasQuintoAndarSections?qaText.slice(availableStart+"itens disponiveis".length,unavailableStart):"")
   : norm(description||title);
 const hasPhrase=(text,phrase)=>{const t=" "+norm(text)+" ",p=" "+norm(phrase)+" ";return t.includes(p);};
 const negatives=["nao possui","nao tem","nao conta com","sem ","nao aceita","nao disponivel"];
 const condoOnly=["piscina do condominio","piscina no condominio","piscina do empreendimento","piscina na area comum","churrasqueira do condominio","churrasqueira no condominio","academia do condominio"];
 for(const [label,aliases] of canonical){
  const matched=aliases.some(a=>hasPhrase(featureSource,a));
  if(!matched)continue;
  const aliasFound=aliases.find(a=>hasPhrase(featureSource,a));
  const idx=featureSource.indexOf(norm(aliasFound));
  const around=featureSource.slice(Math.max(0,idx-45),idx+norm(aliasFound).length+20);
  if(negatives.some(n=>around.includes(norm(n))))continue;
  if(label==="Piscina"&&condoOnly.some(n=>norm(description||title).includes(norm(n))))continue;
  add(label);
 }
 return out.slice(0,80);
}
function inferPropertyType(nodes,title,description){
 const v=String(deepValue(nodes,["propertyType","realEstateType","property_type","typeOfUnit","unitType"])||"");
 const raw=(v+" "+title+" "+description).toLocaleLowerCase("pt-BR");
 if(/cobertura/.test(raw))return "Cobertura";
 if(/studio|est[uú]dio/.test(raw))return "Studio";
 if(/casa de condom[ií]nio|sobrado em condom[ií]nio/.test(raw))return "Casa de condomínio";
 if(/apartamento|apto\\b/.test(raw))return "Apartamento";
 if(/terreno|lote/.test(raw))return "Terreno";
 if(/sala comercial|conjunto comercial|escrit[oó]rio comercial/.test(raw))return "Sala comercial";
 if(/casa|sobrado/.test(raw))return "Casa";
 return "";
}
function imageValues(nodes){
 const out=[];const seen=new Set();const add=v=>{if(!v||seen.has(v))return;if(typeof v==="string"){seen.add(v);if(/^https?:\/\//i.test(v)&&!out.includes(v))out.push(v);return;}if(Array.isArray(v)){seen.add(v);v.forEach(add);return;}if(typeof v==="object"){seen.add(v);add(v.url);add(v.contentUrl);add(v.src);add(v.image);add(v.images);add(v.thumbnailUrl);add(v.photo);add(v.photos);add(v.content);}};
 for(const n of nodes){add(n.image);add(n.images);add(n.thumbnailUrl);add(n.photo);add(n.photos);add(n.coverImage);add(n.mainImage);}
 return out;
}
function num(v){if(v===null||v===undefined||v==="")return null;if(typeof v==="number")return v;const s=String(v).replace(/[^\d,.-]/g,"");if(!s)return null;let n;if(s.includes(",")&&s.includes("."))n=Number(s.lastIndexOf(",")>s.lastIndexOf(".")?s.replace(/\./g,"").replace(",","."):s.replace(/,/g,""));else n=Number(s.replace(",","."));return Number.isFinite(n)?n:null;}
function find(t,re){const m=String(t||"").match(re);return m?m[1].trim():"";}

async function fetchRemoteBuffer(target,maxBytes,redirects=0){
 if(redirects>5)throw new Error("O endereço redirecionou muitas vezes.");
 const resolved=await resolvePublicTarget(target),client=target.protocol==="https:"?https:http;
 return await new Promise((resolve,reject)=>{
  const rq=client.get(target,{headers:{"User-Agent":"Mozilla/5.0 VersusCRM PDF Import","Accept":"application/pdf,application/xhtml+xml,text/html,*/*;q=0.8","Accept-Language":"pt-BR,pt;q=0.9,en;q=0.8"},timeout:25000,lookup:(_h,options,cb)=>options&&options.all?cb(null,[resolved]):cb(null,resolved.address,resolved.family)},rp=>{
   if(rp.statusCode>=300&&rp.statusCode<400&&rp.headers.location){rp.resume();let next;try{next=new URL(rp.headers.location,target);}catch(_){return reject(new Error("O site enviou um redirecionamento inválido."));}return fetchRemoteBuffer(next,maxBytes,redirects+1).then(resolve,reject);}
   if(rp.statusCode<200||rp.statusCode>=300){rp.resume();return reject(new Error("O site recusou o acesso ao arquivo (HTTP "+rp.statusCode+")."));}
   const type=String(rp.headers["content-type"]||"").split(";")[0].trim().toLowerCase();
   const length=Number(rp.headers["content-length"]||0);
   if(length>maxBytes){rp.resume();return reject(new Error("O arquivo excede o limite de "+Math.round(maxBytes/1024/1024)+" MB."));}
   const chunks=[];let size=0;
   rp.on("data",chunk=>{size+=chunk.length;if(size>maxBytes){rq.destroy(new Error("O arquivo excede o limite de "+Math.round(maxBytes/1024/1024)+" MB."));rp.destroy();}else chunks.push(chunk);});
   rp.on("end",()=>resolve({buffer:Buffer.concat(chunks),type,url:target,headers:rp.headers}));
   rp.on("error",reject);
  });
  rq.on("timeout",()=>rq.destroy(new Error("Tempo limite ao baixar o arquivo.")));
  rq.on("error",reject);
 });
}

async function importOruloLaunchPage({res,html,downloaded,source,companyId,admin}){
 const id=(source.pathname.match(/(?:empreendimentos\/|\/a\/[^/]+\/)(\d+)/i)||source.pathname.match(/(\d+)/)||[])[1]||null;
 // A página Órulo entrega a ficha completa em chunks do Next.js Flight.
 // Decodifica os chunks e recupera o objeto building mesmo quando a API pública falha.
 const extractFlightBuilding=(markup)=>{
  const chunks=[];const push=/self\.__next_f\.push\(\s*(\[[\s\S]*?\])\s*\)\s*;?/g;let match;
  while((match=push.exec(markup))){try{const row=JSON.parse(match[1]);if(Array.isArray(row))for(const item of row)if(typeof item==="string")chunks.push(item);}catch(_){}}
  const sourceText=chunks.join("\n");
  const markers=/"building"\s*:\s*/g;
  let m;
  while((m=markers.exec(sourceText))){
   let i=m.index+m[0].length;while(/\s/.test(sourceText[i]||""))i++;
   if(sourceText[i]!=="{")continue;
   let depth=0,inString=false,escaped=false;
   for(let j=i;j<sourceText.length;j++){
    const ch=sourceText[j];
    if(inString){if(escaped)escaped=false;else if(ch==="\\")escaped=true;else if(ch==='"')inString=false;continue;}
    if(ch==='"'){inString=true;continue;}
    if(ch==="{")depth++;
    else if(ch==="}"){depth--;if(depth===0){try{const value=JSON.parse(sourceText.slice(i,j+1));if(value&&typeof value==="object"&&value.id)return value;}catch(_){}break;}}
   }
  }
  return null;
 };
 const flightBuilding=extractFlightBuilding(html);
 const decodeText=v=>plain(String(v||"").replace(/<br\s*\/?>/gi,"\n"));
 const text=decodeText(html.replace(/<(br|\/p|\/div|\/li|\/h[1-6]|\/section|\/tr|\/article)\b[^>]*>/gi,"\n"));
 const lines=text.split(/\n+/).map(x=>x.replace(/\s+/g," ").trim()).filter(Boolean);
 const norm=v=>String(v||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
 const findLine=(re)=>lines.find(x=>re.test(norm(x)))||"";
 const valueAfter=(labels)=>{
  for(let i=0;i<lines.length;i++){
   const n=norm(lines[i]);
   if(labels.some(label=>n===norm(label)||n.startsWith(norm(label)+":"))){
    const inline=lines[i].split(/:\s*/).slice(1).join(":").trim();
    if(inline)return inline;
    if(lines[i+1]&&!/^(caracteristicas|tipologias|outras informacoes|mapa|descricao|plantas)$/i.test(norm(lines[i+1])))return lines[i+1];
   }
  }
  return "";
 };
 const title=meta(html,"og:title")||((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)||[])[1]||"");
 const h1=decodeText((html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)||[])[1]||"");
 const name=(h1||title).replace(/\s*[|–-]\s*Órulo.*$/i,"").replace(/\s*[|–-]\s*Orulo.*$/i,"").trim();
 const flatPageText=decodeText(html.replace(/<[^>]+>/g," ")).replace(/\s+/g," ").trim();
 const addressMatch=flatPageText.match(/((?:Rua|Avenida|Av\.?|Alameda|Travessa|Estrada|Praça|Rodovia)\s+.{2,100}?)\s+(\d+[A-Za-z]?)\s*[.,]\s*(.{2,90}?)\s*[-–]\s*(.{2,90}?)\s*\/\s*([A-Z]{2})\b/i);
 const address=addressMatch
  ? addressMatch[1].trim()+" "+addressMatch[2].trim()+". "+addressMatch[3].trim()+" - "+addressMatch[4].trim()+"/"+addressMatch[5].toUpperCase()
  : valueAfter(["Endereço","Endereco"])||((flatPageText.match(/(?:Rua|Avenida|Av\.?|Alameda|Travessa|Estrada|Praça|Rodovia)\s+.{5,180}/i)||[])[0]||"");
 const description=meta(html,"og:description")||valueAfter(["Descrição","Descricao"]);
 const data={name:name||null,developer:null,address:address||null,description:description?decodeText(description):null,plans:[],amenities:[]};
 const buildingText=lines.join("\n");
 const numberFrom=(re)=>{const m=buildingText.match(re);return m?Number(String(m[1]).replace(/\./g,"").replace(",",".")):null;};
 data.total_units=numberFrom(/(\d{1,4})\s*(?:unidades|unid\.)/i);
 data.towers=numberFrom(/(\d{1,2})\s*torres?/i);
 data.floors=numberFrom(/(\d{1,3})\s*(?:andares|pavimentos)/i);
 data.land_area=numberFrom(/(?:terreno|área do terreno)\s*:?\s*([\d.]+(?:,\d+)?)\s*m(?:²|2)/i);
 const developer=(name.match(/[-·]\s*([^|]+)/)||[])[1]||"";
 data.developer=developer.trim()||null;
 const bedrooms=buildingText.match(/(\d+)\s*(?:a\s*\d+\s*)?(?:quartos?|dormitórios?)/i);
 const suites=buildingText.match(/(\d+)\s*(?:a\s*\d+\s*)?su[ií]tes?/i);
 const parking=buildingText.match(/(\d+)\s*(?:a\s*\d+\s*)?vagas?/i);
 const areas=[...buildingText.matchAll(/(\d{2,4}(?:[.,]\d{1,2})?)\s*m(?:²|2)/gi)].map(m=>Number(m[1].replace(/\./g,"").replace(",","."))).filter(n=>n>=20&&n<=3000);
 const minArea=areas.length?Math.min(...areas):null,maxArea=areas.length?Math.max(...areas):null;
 const startPrice=(buildingText.match(/A partir de\s*(R\$\s*[\d.]+(?:,\d{2})?)/i)||[])[1]||"";
 const typologyLines=lines.filter(x=>/(apartamento|garden|duplex|cobertura|studio|loft)/i.test(x));
 const uniqueSpecs=[];
 for(const line of typologyLines){
  const area=(line.match(/(\d{2,4}(?:[.,]\d{1,2})?)\s*m(?:²|2)/i)||[])[1];
  const bedroomsLine=(line.match(/(\d+)\s*quartos?/i)||[])[1];
  const suitesLine=(line.match(/(\d+)\s*su[ií]tes?/i)||[])[1];
  const parkingLine=(line.match(/(\d+)\s*vagas?/i)||[])[1];
  if(area&&!uniqueSpecs.some(x=>x.area===Number(area.replace(/\./g,"").replace(",",".")))){
   uniqueSpecs.push({name:line.slice(0,100),area:Number(area.replace(/\./g,"").replace(",",".")),bedrooms:bedroomsLine?Number(bedroomsLine):(bedrooms?Number(bedrooms[1]):null),suites:suitesLine?Number(suitesLine):(suites?Number(suites[1]):null),parking:parkingLine?Number(parkingLine):(parking?Number(parking[1]):null)});
  }
 }
 if(!uniqueSpecs.length&&minArea)uniqueSpecs.push({name:"Tipologia",area:minArea,bedrooms:bedrooms?Number(bedrooms[1]):null,suites:suites?Number(suites[1]):null,parking:parking?Number(parking[1]):null});
 if(minArea&&data.built_area==null)data.built_area=minArea;
 if(startPrice)data.starting_price=Number(startPrice.replace(/[^\d,]/g,"").replace(/\./g,"").replace(",","."))||null;
 const amenityWords=["piscina","academia","fitness","sauna","quadra","playground","brinquedoteca","salão de festas","espaco gourmet","espaço gourmet","coworking","spa","churrasqueira","bicicletário","pet place","lavanderia","jardim"];
 data.amenities=[...new Set(amenityWords.filter(w=>norm(buildingText).includes(norm(w))).map(w=>w.replace(/\b\w/g,c=>c.toUpperCase())))];
 const nodes=embeddedData(html);
 const urls=new Map();
 const addUrl=(raw,context)=>{
  if(typeof raw!=="string")return;
  let u;try{u=new URL(decode(raw).replace(/\\u002F/g,"/").replace(/\\\//g,"/"),downloaded.url);}catch(_){return;}
  if(!/^https?:$/.test(u.protocol)||!/\.(?:png|jpe?g|webp|avif)(?:$|[?#])/i.test(u.href))return;
  const key=u.href.split("?")[0];
  const old=urls.get(key)||{url:u,context:""};
  old.context+=" "+String(context||"");
  urls.set(key,old);
 };
 const imageAttrs=/<(?:img|source|image)\b[^>]*>/gi;let tag;
 while((tag=imageAttrs.exec(html))){
  const raw=tag[0],attrs=[...raw.matchAll(/\b(src|href|data-src|data-original|data-lazy-src|srcset|alt|title)\s*=\s*["']([^"']+)["']/gi)];
  const ctx=attrs.filter(x=>/alt|title/i.test(x[1])).map(x=>x[2]).join(" ");
  for(const attr of attrs){if(/src|href/i.test(attr[1])){if(/srcset/i.test(attr[1]))attr[2].split(",").forEach(v=>addUrl(v.trim().split(/\s+/)[0],ctx));else addUrl(attr[2],ctx);}}
 }
 const walkStrings=(v,path="",depth=0)=>{
  if(depth>12||v==null)return;
  if(typeof v==="string"){if(/^https?:|^\/\//i.test(v))addUrl(v,path);return;}
  if(Array.isArray(v)){v.slice(0,2000).forEach((x,i)=>walkStrings(x,path+"["+i+"]",depth+1));return;}
  if(typeof v==="object")for(const [k,x] of Object.entries(v))walkStrings(x,path+" "+k,depth+1);
 };
 nodes.forEach(n=>walkStrings(n,"orulo data"));
 const all=[...urls.values()];
 const floorCandidates=all.filter(x=>/(planta|floor.?plan|tipologia|plantas|layout)/i.test(x.context+" "+x.url.href));
 const chosen=floorCandidates.length?floorCandidates:all.filter(x=>/(planta|floor.?plan)/i.test(x.url.href));
 const planErrors=[];
 const oruloJson=async(path)=>{
  const endpoint=new URL("https://www.orulo.com.br"+path);
  const resolved=await resolvePublicTarget(endpoint);
  return await new Promise((resolve,reject)=>{
   const request=https.get(endpoint,{headers:{"User-Agent":"Mozilla/5.0 VersusCRM Importer","Accept":"application/json, text/plain, */*","Accept-Language":"pt-BR,pt;q=0.9"},timeout:12000,lookup:(_h,options,cb)=>options&&options.all?cb(null,[resolved]):cb(null,resolved.address,resolved.family)},response=>{
    if(response.statusCode<200||response.statusCode>=300){response.resume();return reject(new Error("Órulo HTTP "+response.statusCode+" em "+path));}
    let body="";response.setEncoding("utf8");
    response.on("data",chunk=>{body+=chunk;if(body.length>4000000)request.destroy(new Error("Resposta da Órulo excedeu o limite."));});
    response.on("end",()=>{try{resolve(JSON.parse(body));}catch(_){reject(new Error("Resposta JSON inválida em "+path));}});
    response.on("error",reject);
   });
   request.on("timeout",()=>request.destroy(new Error("Tempo limite da Órulo em "+path)));
   request.on("error",reject);
  });
 };
 let buildingPayload=null,oruloImages=[];
 try{buildingPayload=await oruloJson("/api/portal/buildings/"+encodeURIComponent(id));}catch(error){planErrors.push("Ficha JSON: "+error.message);}
 try{
  const imageQuery=new URLSearchParams();
  ["520x280","1024x1024","2280x1800"].forEach(size=>imageQuery.append("dimensions[]",size));
  const imagePayload=await oruloJson("/api/portal/buildings/"+encodeURIComponent(id)+"/images?"+imageQuery.toString());
  oruloImages=Array.isArray(imagePayload?.images)?imagePayload.images:[];
 }catch(error){planErrors.push("Galeria de imagens: "+error.message);}
 const jsonObjects=[];
 const collectObjects=(value,depth=0)=>{
  if(!value||typeof value!=="object"||depth>14)return;
  if(Array.isArray(value)){value.slice(0,2000).forEach(item=>collectObjects(item,depth+1));return;}
  jsonObjects.push(value);
  Object.values(value).forEach(item=>collectObjects(item,depth+1));
 };
 collectObjects(buildingPayload);
 collectObjects(flightBuilding);
 // O objeto address da Órulo é estruturado: area representa o bairro exibido na ficha.
 const oruloAddress=flightBuilding?.address&&typeof flightBuilding.address==="object"?flightBuilding.address:{};
 const oruloArea=String(oruloAddress.area||oruloAddress.neighborhood||oruloAddress.district||"").trim();
 const oruloRegion=String(oruloAddress.region||oruloAddress.regional||oruloAddress.zone||"").trim();
 if(oruloArea){
  if(!data.neighborhood)data.neighborhood=oruloArea;
  // Em endereços como "Brooklin Paulista", a região comercial é "Brooklin".
  if(!data.region&&/^brooklin\\s+paulista$/i.test(oruloArea))data.region="Brooklin";
 }
 if(oruloRegion&&!data.region)data.region=oruloRegion;
 if(oruloAddress.street&&!data.address)data.address=String(oruloAddress.street).trim();
 if(oruloAddress.number&&!data.number)data.number=String(oruloAddress.number).trim();
 if(oruloAddress.zip_code&&!data.cep)data.cep=String(oruloAddress.zip_code).trim();
 if(oruloAddress.city&&!data.city)data.city=String(oruloAddress.city).trim();
 if(oruloAddress.state&&!data.state)data.state=String(oruloAddress.state).trim();
 const keyNorm=value=>String(value||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]/gi,"").toLowerCase();
 const lookupValue=(aliases)=>{
  const keys=new Set(aliases.map(keyNorm));
  for(const obj of jsonObjects){
   for(const [key,value] of Object.entries(obj)){
    if(keys.has(keyNorm(key))&&value!=null&&value!==""&&typeof value!=="object")return value;
   }
  }
  return null;
 };
 const asNumber=value=>{
  if(value==null)return null;
  const match=String(value).replace(/\s/g,"").match(/[\d.]+(?:,\d+)?/);
  if(!match)return null;
  const parsed=Number(match[0].replace(/\./g,"").replace(",","."));
  return Number.isFinite(parsed)?parsed:null;
 };
 const assignIf=(field,aliases,convert=value=>value)=>{
  const value=lookupValue(aliases);
  if(value!=null&&data[field]==null)data[field]=convert(value);
 };
 assignIf("name",["name","nome","building_name","empreendimento"]);
 assignIf("developer",["developer","developer_name","incorporadora","construtora","builder"]);
 assignIf("address",["address","formatted_address","endereco"]);
 assignIf("cep",["cep","zip_code","postal_code"]);
 assignIf("neighborhood",["neighborhood","neighborhood_name","address_neighborhood","district","subdistrict","bairro","bairro_nome"]);
 assignIf("region",["region","regional","zone","zona","administrative_region"]);
 assignIf("city",["city","cidade"]);
 assignIf("state",["state","estado","uf"]);
 // Normalize Órulo's one-line address, e.g. "Rua Michigan 575. Brooklin Paulista - São Paulo/SP".
 // Use the full address displayed on the Órulo page even when the JSON endpoint only returns the street.
 if(addressMatch){
  if(!data.address)data.address=addressMatch[1].trim();
  if(!data.number)data.number=addressMatch[2].trim();
  if(!data.neighborhood)data.neighborhood=addressMatch[3].trim();
  if(!data.city)data.city=addressMatch[4].trim();
  if(!data.state)data.state=addressMatch[5].toUpperCase();
 }
 const rawAddress=String(data.address||"").replace(/\s+/g," ").trim();
 if(rawAddress){
  const match=rawAddress.match(/^(.+?)\s+(\d+[A-Za-z]?)\s*[,.]\s*(.+?)\s*[-–]\s*(.+?)\/([A-Za-z]{2})$/);
  if(match){
   data.address=match[1].trim();
   if(!data.number)data.number=match[2].trim();
   if(!data.neighborhood)data.neighborhood=match[3].trim();
   if(!data.city)data.city=match[4].trim();
   if(!data.state)data.state=match[5].toUpperCase();
  }else{
   const streetNumber=rawAddress.match(/^((?:Rua|Avenida|Av\.?|Alameda|Travessa|Estrada|Praça|Rodovia)\s+.+?)\s+(\d+[A-Za-z]?)\b/i);
   if(streetNumber){data.address=streetNumber[1].trim();if(!data.number)data.number=streetNumber[2].trim();}
  }
 }
 const parseOruloDate=(value)=>{
  if(value==null||value==="")return null;
  if(typeof value==="number"){
   const date=new Date(value>100000000000?value:value*1000);
   return Number.isNaN(date.getTime())?null:date.toISOString().slice(0,10);
  }
  const raw=String(value).trim();
  let m=raw.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if(m)return m[3]+"-"+m[2].padStart(2,"0")+"-"+m[1].padStart(2,"0");
  m=raw.match(/(\d{4})-(\d{2})-(\d{2})/);
  return m?m[1]+"-"+m[2]+"-"+m[3]:null;
 };
 const launchDateMatch=flatPageText.match(/lançamento\s*:?\s*(\d{1,2}\/\d{1,2}\/\d{4})/i);
 const deliveryDateMatch=flatPageText.match(/entrega\b[\s\S]{0,300}?(\d{1,2}\/\d{1,2}\/\d{4})/i)
  ||(()=>{const index=lines.findIndex(line=>/^entrega\b/i.test(norm(line)));if(index<0)return null;for(let n=index+1;n<Math.min(lines.length,index+12);n++){const match=lines[n].match(/(\d{1,2}\/\d{1,2}\/\d{4})/);if(match)return match;}return null;})();
 const launchDateValue=launchDateMatch?.[1]||valueAfter(["Lançamento"]);
 const deliveryDateValue=deliveryDateMatch?.[1]||valueAfter(["Entrega"]);
 if(launchDateValue)data.launch_date=parseOruloDate(launchDateValue);
 if(deliveryDateValue)data.delivery_date=parseOruloDate(deliveryDateValue);
 assignIf("launch_date",["launch_date","launch_at","launching_date","launching_at","release_date","data_lancamento","date_launch"],parseOruloDate);
 assignIf("delivery_date",["delivery_date","delivery_at","expected_delivery_date","estimated_delivery_date","handover_date","opening_date","data_entrega","previsao_entrega"],parseOruloDate);
 assignIf("total_units",["total_units","units_count","number_of_units","quantidade_unidades"],asNumber);
 assignIf("towers",["towers","tower_count","number_of_towers","quantidade_torres"],asNumber);
 assignIf("floors",["floors","floor_count","number_of_floors","quantidade_andares"],asNumber);
 assignIf("land_area",["land_area","plot_area","site_area","area_terreno"],asNumber);
 assignIf("starting_price",["starting_price","price_from","min_price","preco_inicial"],asNumber);
 assignIf("built_area",["built_area","min_area","area_minima","minimum_area"],asNumber);
 const amenityValues=[];
 for(const obj of jsonObjects)for(const [key,value] of Object.entries(obj))if(/amenit|feature|leisure|lazer|diferencial/i.test(key)&&Array.isArray(value))amenityValues.push(...value);
 if(amenityValues.length)data.amenities=[...new Set([...data.amenities,...amenityValues.map(v=>typeof v==="string"?v:(v?.name||v?.description||"")).filter(Boolean)])];
 let officialFloorPlans=[];
 try{
  const query=new URLSearchParams();
  ["520x280","1024x1024","2280x1800"].forEach(size=>query.append("dimensions[]",size));
  const payload=await oruloJson("/api/portal/buildings/"+encodeURIComponent(id)+"/floor_plans?"+query.toString());
  officialFloorPlans=Array.isArray(payload?.floor_plans)?payload.floor_plans:[];
 }catch(error){planErrors.push("Plantas: "+error.message);}
 const planRows=officialFloorPlans.length?officialFloorPlans.map(item=>({
  url:item["2280x1800"]||item["1024x1024"]||item["520x280"],
  description:String(item.description||"Planta").trim(),
  id:String(item.id||"")
 })).filter(item=>item.url):chosen.slice(0,30).map(item=>({url:item.url.href,description:item.context.trim(),id:""}));
 for(const item of planRows.slice(0,30)){
  try{
   const img=await downloadImage(new URL(item.url));
   const safePlanId=String(item.id||require("node:crypto").randomUUID()).replace(/[^a-zA-Z0-9_-]/g,"");
   const path=companyId+"/orulo-floorplan-"+(id||"building")+"-"+safePlanId+"."+img.ext;
   const {error}=await admin.storage.from("crm-site-assets").upload(path,img.buffer,{contentType:img.mime,upsert:true,cacheControl:"31536000"});
   if(error)throw error;
   const publicUrl=admin.storage.from("crm-site-assets").getPublicUrl(path).data.publicUrl;
   const match=String(item.description||item.context||"").match(/(\d{2,4}(?:[.,]\d{1,2})?)\s*m\s*(?:²|2)/i);
   const area=match?Number(match[1].replace(/\./g,"").replace(",",".")):null;
   const descBedrooms=(item.description.match(/(\d+)\s*(?:dorm|quartos?)/i)||[])[1];
   const descSuites=(item.description.match(/(\d+)\s*su[ií]tes?/i)||[])[1];
   const descParking=(item.description.match(/(\d+)\s*vagas?/i)||[])[1];
   const spec=area?uniqueSpecs.find(x=>x.area===area):uniqueSpecs[data.plans.length];
   data.plans.push({name:item.description||spec?.name||"Planta",area:area||spec?.area||null,bedrooms:descBedrooms?Number(descBedrooms):(spec?.bedrooms??null),suites:descSuites?Number(descSuites):(spec?.suites??null),parking:descParking?Number(descParking):(spec?.parking??null),bathrooms:null,floorplan_image_url:publicUrl,description:item.description||spec?.name||"Planta importada da Órulo",availability_status:"available"});
  }catch(e){planErrors.push(String(item.description||item.url||"imagem").slice(0,100)+": "+(e.message||"falha ao importar")); }
 }
 // Importa também as fotos do empreendimento (fachada, lazer e áreas comuns)
 // para o mesmo armazenamento usado pela galeria do cadastro.
 const galleryImages=[],galleryErrors=[];
 const seenGallery=new Set();
 for(const item of oruloImages.slice(0,35)){
  const rawUrl=typeof item==="string"?item:
   (item?.["2280x1800"]||item?.["1024x1024"]||item?.["520x280"]||item?.large||item?.url||item?.image_url||item?.src||item?.image?.url||"");
  if(!rawUrl)continue;
  let target;try{target=new URL(rawUrl,downloaded.url);}catch(_){continue;}
  if(!/^https?:$/.test(target.protocol)||seenGallery.has(target.href.split("?")[0]))continue;
  seenGallery.add(target.href.split("?")[0]);
  try{
   const img=await downloadImage(target);
   const imageId=String(item?.id||require("node:crypto").randomUUID()).replace(/[^a-zA-Z0-9_-]/g,"");
   const path=companyId+"/orulo-gallery-"+(id||"building")+"-"+imageId+"."+img.ext;
   const {error}=await admin.storage.from("crm-site-assets").upload(path,img.buffer,{contentType:img.mime,upsert:true,cacheControl:"31536000"});
   if(error)throw error;
   const publicUrl=admin.storage.from("crm-site-assets").getPublicUrl(path).data.publicUrl;
   galleryImages.push({url:publicUrl,description:String(item?.description||item?.name||"").trim()});
  }catch(error){galleryErrors.push(String(item?.description||item?.id||"Foto").slice(0,80)+": "+(error.message||"falha ao importar"));}
 }
 const warnings=[];
 if(!data.plans.length)warnings.push("Não foi possível obter imagens de plantas pelo endpoint público da Órulo nem pela página do empreendimento.");
 if(!galleryImages.length)warnings.push("Não foi possível importar fotos da galeria do empreendimento.");

 if(!data.total_units&&!data.floors&&!data.land_area)warnings.push("A Órulo não apresentou os dados complementares da ficha técnica nesta página.");
 return send(res,200,{sourceType:"plans",sourceProvider:"orulo",sourceId:id,fileName:name||"Empreendimento Órulo",data,galleryImages,planCount:data.plans.length,galleryCount:galleryImages.length,errors:[...planErrors,...galleryErrors],warning:warnings.join(" ")||null});
}

async function importLaunchBook(req,res){
 const authorization=String(req.headers.authorization||"");
 if(!authorization.startsWith("Bearer "))return send(res,401,{error:"Sessão não autenticada."});
 const supabaseUrl=process.env.NEXT_PUBLIC_SUPABASE_URL;
 const anon=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY||process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
 const service=process.env.SUPABASE_SECRET_KEY;
 if(!supabaseUrl||!anon||!service)return send(res,503,{error:"Configuração do Supabase incompleta."});
 const auth=createClient(supabaseUrl,anon,{auth:{persistSession:false,autoRefreshToken:false},global:{headers:{Authorization:authorization}}});
 const {data:{user},error:authError}=await auth.auth.getUser();
 if(authError||!user)return send(res,401,{error:"Sessão expirada. Entre novamente."});
 const companyId=String(req.body?.companyId||"").trim();
 if(!/^[0-9a-f-]{36}$/i.test(companyId))return send(res,400,{error:"Não foi possível identificar a imobiliária."});
 const admin=createClient(supabaseUrl,service,{auth:{persistSession:false,autoRefreshToken:false}});
 const [{data:isPlatformAdmin,error:platformAdminError},{data:membership,error:membershipError},{data:company,error:companyError}]=await Promise.all([
  auth.rpc("is_crm_admin"),
  admin.from("crm_memberships").select("role").eq("company_id",companyId).eq("user_id",user.id).maybeSingle(),
  admin.from("crm_companies").select("status").eq("id",companyId).maybeSingle()
 ]);
 if(companyError)return send(res,503,{error:"Falha ao consultar a imobiliária: "+companyError.message});
 if(platformAdminError&&!membershipError&&!membership)return send(res,503,{error:"Não foi possível validar as permissões administrativas."});
 if(membershipError&&!isPlatformAdmin)return send(res,503,{error:"Falha ao consultar o vínculo da sua conta: "+membershipError.message});
 const allowedRole=membership&&["owner","admin","manager"].includes(String(membership.role||"").toLowerCase());
 if(!isPlatformAdmin&&!allowedRole)return send(res,403,{error:"Sua conta não tem permissão administrativa nesta imobiliária."});
 if(!company||company.status!=="active")return send(res,403,{error:"Imobiliária inativa ou não encontrada."});
 if(req.body?.action==="delete_launch_pdf"){
  const path=String(req.body?.path||"");
  if(!path.startsWith(companyId+"/book-imports/")||path.includes(".."))return send(res,400,{error:"Arquivo temporário inválido."});
  const {error}=await admin.storage.from("crm-launch-imports").remove([path]);
  if(error)return send(res,422,{error:"Não foi possível remover o PDF temporário."});
  return send(res,200,{deleted:true});
 }
 const raw=String(req.body?.url||"").trim();let source;
 try{source=new URL(raw);}catch(_){return send(res,400,{error:"Informe um link válido."});}
 if(!["http:","https:"].includes(source.protocol)||source.username||source.password)return send(res,400,{error:"O link deve usar HTTP ou HTTPS."});
 try{
  let downloaded=await fetchRemoteBuffer(source,100*1024*1024);
  let pdfFile=downloaded;
  if(!downloaded.buffer.subarray(0,5).equals(Buffer.from("%PDF-"))){
   if(!/html|xhtml/i.test(downloaded.type))throw new Error("O endereço não retornou um PDF nem uma página com link para o PDF.");
   if(downloaded.buffer.length>4*1024*1024)throw new Error("A página do empreendimento é muito grande para analisar.");
   const html=downloaded.buffer.toString("utf8");
   if(/(^|\.)orulo\.com\.br$/i.test(source.hostname))return await importOruloLaunchPage({res,html,downloaded,source,companyId,admin});
   const candidates=[],seen=new Set();
   const addCandidate=(rawHref,context="")=>{
    const decoded=decode(rawHref);let target;try{target=new URL(decoded,downloaded.url);}catch(_){return;}
    if(!["http:","https:"].includes(target.protocol)||target.username||target.password)return;
    const key=target.toString();if(seen.has(key))return;seen.add(key);
    const score=(/\.pdf(?:$|[?#])/i.test(target.href)?10:0)+(/book|booklet|apresenta|material|download|pdf|portfolio|implantacao|plantas/i.test(context+" "+target.href)?5:0);
    if(score)candidates.push({target,score});
   };
   const tagRe=/<(a|iframe|embed|object|link)\b[^>]*>/gi;let match;
   while((match=tagRe.exec(html))){
    const tag=match[0],href=(tag.match(/\b(?:href|src|data)\s*=\s*(["'])(.*?)\1/i)||[])[2];
    if(href)addCandidate(href,plain(tag));
   }
   const metaPdf=meta(html,"og:document")||meta(html,"og:video")||meta(html,"twitter:player");
   if(metaPdf)addCandidate(metaPdf,"pdf document");
   candidates.sort((a,b)=>b.score-a.score);
   { // Sempre importar os dados e imagens da página; nunca procurar PDF neste fluxo.
    const title=meta(html,"og:title")||((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)||[])[1]||"");
     const description=meta(html,"og:description")||meta(html,"description");
     const textContent=plain(html);
     const visibleText=decode(html.replace(/<(br|\/p|\/div|\/li|\/h[1-6]|\/section|\/tr)\b[^>]*>/gi,"\n").replace(/<script[\s\S]*?<\/script>/gi," ").replace(/<style[\s\S]*?<\/style>/gi," ").replace(/<[^>]+>/g," "));
     const normalized=visibleText.replace(/\u00a0/g," ").replace(/[ \t]+/g," ").replace(/ *\n */g,"\n");
     const norm=s=>String(s||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
     const field=(labels,pattern)=>{for(const label of labels){const re=new RegExp("(?:^|\\n)\s*"+label+"\s*:?\s*"+pattern,"im");const m=normalized.match(re);if(m)return (m[1]||"").trim();}return "";};
     const numeric=(s)=>{const m=String(s||"").match(/[\d.]+(?:,\d+)?/);if(!m)return null;const n=Number(m[0].replace(/\./g,"").replace(",","."));return Number.isFinite(n)?n:null;};
     const data={
      name:plain(title).replace(/\s*[|–-]\s*.*$/,"").trim()||null,
      developer:null,
      description:description?plain(description):null
     };
     const address=field(["ENDEREÇO","ENDERECO"],"([^\n]+)");
     const land=field(["ÁREA TERRENO","AREA TERRENO"],"([\d.,]+\s*m(?:²|2)?)");
     const towers=field(["TORRES"],"(\d+)");
     const floors=field(["PAVIMENTOS"],"([^\n]+)");
     const unitsPerFloor=field(["UNIDADES POR ANDAR"],"(\d+)");
     const totalUnits=field(["TOTAL DE UNIDADES"],"(\d+)");
     const technical=[];
     if(address)data.address=address.replace(/\s*[–-]\s*.*$/,"").trim();
     if(land)data.land_area=numeric(land);
     if(towers)data.towers=numeric(towers);
     if(floors){const firstNumber=floors.match(/(\d+)/);if(firstNumber)data.floors=Number(firstNumber[1]);technical.push("Pavimentos: "+floors);}
     if(unitsPerFloor)technical.push("Unidades por andar: "+unitsPerFloor);
     if(totalUnits)data.total_units=numeric(totalUnits);
     const normalizedForSections=norm(normalized);
     const section=(label,next)=>{const a=normalizedForSections.indexOf(norm(label));if(a<0)return "";const b=next?normalizedForSections.indexOf(norm(next),a+label.length):-1;return normalized.slice(a+label.length,b<0?Math.min(normalized.length,a+1800):b).replace(/^[\s:]+/,"").trim();};
     const common=section("ÁREAS COMUNS","TIPO:");
     const amenityNames=["Hall Social","Espaço delivery","Salão de festas","Beauty room","Sala de massagem","Piscina coberta com raia de 25m","Piscina infantil coberta","Vitality pool","Recovery pool","Sauna a vapor","Sauna seca","Pilates","Fitness","Miniquadra infantil","Playground","Brinquedoteca","Sala de reunião","Espaço Omakase","Quadra de tênis rápida"];
     const foundAmenities=amenityNames.filter(x=>norm(common).includes(norm(x)));
     const planLabels=[];
     for(const m of normalized.matchAll(/(TIPO|DUPLEX)[^\n]{0,100}?(\d{2,4}(?:[.,]\d{1,2})?)\s*m(?:²|2)[^\n]{0,70}?(\d+)\s*vagas?/gi)){
      const area=Number(m[2].replace(".","").replace(",","."));const duplex=/duplex/i.test(m[1]);
      if(!planLabels.some(x=>x.area===area))planLabels.push({area,parking:Number(m[3]),label:(duplex?"Duplex ":"Tipo ")+String(area).replace(".",",")+" m²"});
     }
     if(!planLabels.length){
      for(const m of normalized.matchAll(/(duplex|tipo)?[^\n]{0,35}?(\d{2,4}(?:[.,]\d{1,2})?)\s*m(?:²|2)[^\n]{0,60}/gi)){
       const area=Number(m[2].replace(".","").replace(",","."));if(!planLabels.some(x=>x.area===area))planLabels.push({area,parking:numeric((m[0].match(/(\d+)\s*vagas?/i)||[])[1]),label:/duplex/i.test(m[1]||m[0])?"Duplex "+m[2]+" m²":"Planta "+m[2]+" m²"});
      }

     }
     const plantHeading=norm(normalized).indexOf("plantas");
     const tourHeading=norm(normalized).indexOf("tour virtual",plantHeading+1);
     const plantText=plantHeading>=0?normalized.slice(plantHeading,tourHeading>plantHeading?tourHeading:undefined):normalized;
     const planSpecs=[];
     const planSpecRe=/(Garden|Duplex|Tipo|Apartamento|Planta)?[^\n]{0,45}?(\d{2,4}(?:[.,]\d{1,2})?)\s*m(?:²|2)(?:\s*(?:privativos?|de área))?/gi;
     for(const m of plantText.matchAll(planSpecRe)){
      const area=Number(m[2].replace(".","").replace(",","."));if(!Number.isFinite(area)||area<20||area>3000)continue;
      const around=plantText.slice(Math.max(0,m.index-100),Math.min(plantText.length,m.index+180));
      const kind=/duplex[^\\n]{0,35}inferior/i.test(around)?"Duplex inferior":/duplex[^\\n]{0,35}superior/i.test(around)?"Duplex superior":(m[1]||(/duplex/i.test(around)?"Duplex":/garden/i.test(around)?"Garden":"Planta")).trim();
      const suites=numeric((around.match(/(\d+)\s*su[ií]tes?/i)||[])[1]);
      const parking=numeric((around.match(/(\d+)\s*vagas?/i)||[])[1]);
      const spec={area,kind,suites,parking,label:kind+" "+String(area).replace(".",",")+" m²"};
      if(!planSpecs.some(x=>x.area===area&&x.kind===kind))planSpecs.push(spec);
     }
     const planLinks=[],seenPlans=new Set();
     const addPlan=(raw,ctx)=>{
      let value=decode(String(raw||"").replace(/\\\//g,"/").replace(/&amp;/g,"&")).replace(/^url\(["']?|["']?\)$/g,"");
      let target;try{target=new URL(value,downloaded.url);}catch(_){return;}
      if(!/^https?:$/.test(target.protocol))return;
      const context=String(ctx||"");
      const path=target.pathname.toLowerCase();
      if(!/plantas?|plans?|slide-plantas|floor.?plan|data-metragem/i.test(context+" "+path))return;
      if(seenPlans.has(target.href))return;
      seenPlans.add(target.href);
      const metric=(context.match(/data-metragem=["']([^"']+)["']/i)||[])[1]||"";
      const alt=(context.match(/(?:alt|title)=["']([^"']+)["']/i)||[])[1]||"";
      const label=metric||alt||target.pathname.split("/").pop();
      const areaMatch=label.match(/(\d{2,4}(?:[.,]\d{1,2})?)\s*m(?:²|2)/i);
      const area=areaMatch?Number(areaMatch[1].replace(".","").replace(",",".")):null;
      const spec=planSpecs.find(x=>x.area===area)||planLabels.find(x=>x.area===area);
      planLinks.push({target,label:spec?.label||label,area:area||spec?.area||null,parking:spec?.parking??null,suites:spec?.suites??null});
     };
     // O site Lindenberg associa cada planta ao atributo data-metragem; procura os assets dentro do mesmo bloco.
     const metricRe=/data-metragem=["']([^"']+)["']/gi;let metricMatch;
     while((metricMatch=metricRe.exec(html))){
      const from=Math.max(0,metricMatch.index-1800),to=Math.min(html.length,metricMatch.index+2600);
      const context=html.slice(from,to);
      const candidates=[...context.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)|(?:src|data-src|data-lazy-src|data-original)\s*=\s*["']([^"']+)["']/gi)];
      for(const candidate of candidates)addPlan(candidate[1]||candidate[2],context);
     }
     // Fallback: imagens com caminho /plantas/ mesmo quando o HTML não expõe extensão no atributo.
     const pathRe=/(https?:)?\/\/[^"'<> \t\r\n]+|\/[^"'<> \t\r\n]+/gi;let pathMatch;
     while((pathMatch=pathRe.exec(html))){
      const value=pathMatch[0];
      if(!/\/(?:plantas?|plans?)\//i.test(value))continue;
      const from=Math.max(0,pathMatch.index-1200),to=Math.min(html.length,pathMatch.index+1000);
      addPlan(value,html.slice(from,to));
     }
           const plans=[],errors=[];
      for(const item of planLinks.slice(0,20)){
       try{
        const image=await downloadImage(item.target);
        const filePath=companyId+"/planta-link-"+Date.now()+"-"+require("node:crypto").randomUUID()+"."+image.ext;
        const {error:upError}=await admin.storage.from("crm-site-assets").upload(filePath,image.buffer,{contentType:image.mime,upsert:false,cacheControl:"31536000"});
        if(upError)throw upError;
        const {data:{publicUrl}}=admin.storage.from("crm-site-assets").getPublicUrl(filePath);
        plans.push({name:item.label||"Planta",area:item.area,bedrooms:null,suites:item.suites??null,parking:item.parking,bathrooms:null,floorplan_image_url:publicUrl,description:item.label,availability_status:"available"});
       }catch(error){errors.push(String(item.label||item.target.pathname).slice(0,100)+": "+(error.message||"falha ao importar imagem"));}
      }
      // Associa as imagens detectadas às tipologias identificadas na seção de plantas.
      for(let i=0;i<planLinks.length;i++){
       const spec=planSpecs[i]||null;
       if(spec){planLinks[i].label=spec.label;planLinks[i].area=spec.area;planLinks[i].parking=spec.parking;planLinks[i].suites=spec.suites;}
      }
      const realization=field(["REALIZAÇÃO","REALIZACAO"],"([^\n]+)");
     const incorporation=field(["INCORPORAÇÃO E CONSTRUÇÃO","INCORPORACAO E CONSTRUCAO"],"([^\n]+)");
     const architecture=field(["ARQUITETURA"],"([^\n]+)");
     const landscaping=field(["PAISAGISMO"],"([^\n]+)");
     const interiors=field(["INTERIORES"],"([^\n]+)");
     data.developer=realization||incorporation||null;
     const design=[incorporation&&"Incorporação e construção: "+incorporation,architecture&&"Arquitetura: "+architecture,landscaping&&"Paisagismo: "+landscaping,interiors&&"Interiores: "+interiors,technical.join(" · ")].filter(Boolean);
     if(design.length)data.description=[data.description,design.join("\n")].filter(Boolean).join("\n\n");
     const amenityMap=[
      ["Piscina adulto",["piscina coberta com raia de 25m","vitality pool","recovery pool"]],
      ["Piscina infantil",["piscina infantil coberta"]],
      ["Academia",["fitness","pilates"]],
      ["Salão de festas",["salão de festas"]],
      ["Espaço delivery",["espaço delivery"]],
      ["Brinquedoteca",["brinquedoteca"]],
      ["Playground",["playground","miniquadra infantil"]],
      ["Sauna",["sauna a vapor","sauna seca"]],
      ["Quadra esportiva",["quadra de tênis rápida"]]
     ];
     data.amenities=[...new Set(amenityMap.filter(([option,terms])=>terms.some(term=>foundAmenities.some(x=>norm(x)===norm(term)))).map(([option])=>option))];
     const extraCommon=foundAmenities.length?"Áreas comuns do empreendimento: "+foundAmenities.join(", "):"";
     if(extraCommon)data.description=[data.description,extraCommon].filter(Boolean).join("\n\n");
     data.plans=plans;
    return send(res,200,{sourceType:"plans",fileName:plain(title)||"Importação por link",data,planCount:plans.length,errors});
   }
   let found=null,lastError=null;
   for(const candidate of candidates.slice(0,8)){
    try{const result=await fetchRemoteBuffer(candidate.target,100*1024*1024);if(result.buffer.subarray(0,5).equals(Buffer.from("%PDF-"))){found=result;break;}}
    catch(error){lastError=error;}
   }
   if(!found)throw new Error(lastError?.message||"Encontrei links na página, mas nenhum deles retornou um PDF válido.");
   pdfFile=found;
  }
  if(pdfFile.buffer.length<8)throw new Error("O PDF recebido está vazio ou inválido.");
  const path=companyId+"/book-imports/"+Date.now()+"-"+require("node:crypto").randomUUID()+".pdf";
  const {error:uploadError}=await admin.storage.from("crm-launch-imports").upload(path,pdfFile.buffer,{contentType:"application/pdf",upsert:false,cacheControl:"600"});
  if(uploadError)throw uploadError;
  const {data:signed,error:signedError}=await admin.storage.from("crm-launch-imports").createSignedUrl(path,900);
  if(signedError){await admin.storage.from("crm-launch-imports").remove([path]);throw signedError;}
  const disposition=String(pdfFile.headers?.["content-disposition"]||"");
  const named=(disposition.match(/filename\*?=(?:UTF-8''|["']?)([^;"']+)/i)||[])[1];
  let fileName="book-importado.pdf";
  try{const candidate=named?decodeURIComponent(named.trim()):decodeURIComponent(pdfFile.url.pathname.split("/").pop()||"");if(candidate&&/\.pdf$/i.test(candidate))fileName=candidate.replace(/[\\/:*?"<>|]/g,"_").slice(0,140);}catch(_){}
  return send(res,200,{signedUrl:signed.signedUrl,path,fileName,bytes:pdfFile.buffer.length});
 }catch(error){console.error("Importação de book por link:",error);return send(res,422,{error:error.message||"Não foi possível importar o PDF pelo link."});}
}

export default async function handler(req,res){
 if(req.method!=="POST")return send(res,405,{error:"Método não permitido."});
 if(req.body?.action==="import_images")return importImages(req,res);
 if(req.body?.action==="import_launch_pdf"||req.body?.action==="delete_launch_pdf")return importLaunchBook(req,res);
 try{
  const raw=String(req.body?.url||"").trim();let u;try{u=new URL(raw);}catch(_){return send(res,400,{error:"Informe um link válido."});}
  if(!["http:","https:"].includes(u.protocol)||u.username||u.password)return send(res,400,{error:"O link deve usar HTTP ou HTTPS."});
  async function fetchHtml(target,redirects=0){
   if(redirects>5)throw new Error("O anúncio redirecionou muitas vezes.");
   const resolved=await resolvePublicTarget(target);
   const client=target.protocol==="https:"?https:http;
   return await new Promise((resolve,reject)=>{
    const rq=client.get(target,{headers:{"User-Agent":"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126 Safari/537.36","Accept":"text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8","Accept-Language":"pt-BR,pt;q=0.9,en;q=0.8"},timeout:12000,lookup:(_hostname,options,callback)=>options&&options.all?callback(null,[resolved]):callback(null,resolved.address,resolved.family)},rp=>{
     if(rp.statusCode>=300&&rp.statusCode<400&&rp.headers.location){rp.resume();let next;try{next=new URL(rp.headers.location,target);}catch(_){return reject(new Error("O site enviou um redirecionamento inválido."));}return fetchHtml(next,redirects+1).then(resolve,reject);}
     if(rp.statusCode<200||rp.statusCode>=300){rp.resume();return reject(new Error("O portal bloqueou ou recusou a leitura (HTTP "+rp.statusCode+")."));}
     if(!String(rp.headers["content-type"]||"").toLowerCase().includes("html")){rp.resume();return reject(new Error("O link não retornou uma página HTML."));}
     let d="";rp.setEncoding("utf8");rp.on("data",c=>{d+=c;if(d.length>4000000)rq.destroy(new Error("Página muito grande para importar."));});rp.on("end",()=>resolve(d));
    });
    rq.on("timeout",()=>rq.destroy(new Error("Tempo limite ao acessar o anúncio.")));rq.on("error",reject);
   });
  }
  const html=await fetchHtml(u);
  const nodes=embeddedData(html);
  const p=propertyNode(nodes);
  const o=Array.isArray(p.offers)?p.offers[0]:(p.offers||{});
  const a=p.address||{};
  const deep=(keys)=>deepValue(nodes,keys);
  const first=(...values)=>values.find(v=>v!==null&&v!==undefined&&v!=="");
  const isFoxter=/foxterciaimobiliaria\.com\.br$/i.test(u.hostname);
  const foxterHeading=find(html,/<h1[^>]*>([\s\S]*?)<\/h1>/i);
  const title=(isFoxter?first(foxterHeading,meta(html,"og:title"),meta(html,"twitter:title"),p.headline,p.title,p.name,deep(["listingTitle","propertyTitle","displayTitle","title"])):first(p.name,p.headline,p.title,deep(["listingTitle","propertyTitle","displayTitle","title"]),meta(html,"og:title"),meta(html,"twitter:title"),find(html,/<title[^>]*>([\s\S]*?)<\/title>/i)))||"";
  const description=first(p.description,deep(["listingDescription","propertyDescription","descriptionText","description"]),meta(html,"og:description"),meta(html,"description"))||"";
  const rawVideo=first(p.videoUrl,p.video_url,p.youtubeUrl,p.youtube_url,p.embedUrl,p.embed_url,p.video,deep(["videoUrl","video_url","youtubeUrl","youtube_url","video","videoLink","video_link","embedUrl","embed_url","mediaUrl","media_url"]),meta(html,"og:video"),meta(html,"og:video:url"),meta(html,"twitter:player"),find(html,/<iframe\b[^>]*src=["']([^"']+)["']/i));
  let videoCandidate=typeof rawVideo==="string"?rawVideo:first(rawVideo?.url,rawVideo?.embedUrl,rawVideo?.embed_url,rawVideo?.src,rawVideo?.contentUrl)||"";
  if(!/(youtube(?:-nocookie)?\.com|youtu\.be|vimeo\.com|\.(?:mp4|webm|ogg)(?:$|\?))/i.test(String(videoCandidate||""))){
   const videoMatch=html.match(/https?:\\?\/\\?\/(?:www\.)?(?:youtube(?:-nocookie)?\.com\/(?:watch\?v=|embed\/|shorts\/|live\/)|youtu\.be\/|vimeo\.com\/(?:video\/)?)[^"'<>\\\s]*/i);
   if(videoMatch)videoCandidate=videoMatch[0];
  }
  videoCandidate=String(videoCandidate||"").replace(/\\\//g,"/").trim();
  if(videoCandidate.startsWith("//"))videoCandidate="https:"+videoCandidate;
  let videoUrl="";
  try{const videoTarget=new URL(videoCandidate,u.origin);if(["http:","https:"].includes(videoTarget.protocol)&&(/(^|\.)youtube(?:-nocookie)?\.com$/i.test(videoTarget.hostname)||/(^|\.)youtu\.be$/i.test(videoTarget.hostname)||/(^|\.)vimeo\.com$/i.test(videoTarget.hostname)||/\.(mp4|webm|ogg)$/i.test(videoTarget.pathname)))videoUrl=videoTarget.href;}catch(_){}

  const price=num(first(o.price,p.price,p.salePrice,p.rentalPrice,p.rentPrice,deep(["salePrice","sale_price","price","askingPrice","rentPrice","rentalPrice","monthlyRent"]),meta(html,"product:price:amount"),find(plain(html),/(R\$\s*[\d.]+(?:,[\d]{2})?)/i)));
  // Varre o texto visível inteiro: muitos portais não incluem as características no JSON-LD.
  const pageText=plain(html);
  const isNonStop=/^(?:www\.)?usenonstop\.com$/i.test(u.hostname);
  const nsStreet=pageText.match(/\b((?:Rua|Avenida|Av\.?|Alameda|Estrada|Travessa|Praça)\s+[^,]{2,90}),\s*(\d+[A-Za-z]?)(?:,\s*(\d+))?/i);
  const nsNeighborhood=pageText.match(/\b([A-ZÀ-Ú][A-Za-zÀ-ÿ' -]{2,50})\s*-\s*São Paulo\/SP/i);
  const nsCondo=pageText.match(/(?:Condomínio|Edifício)\s+([A-ZÀ-Ú][A-Za-zÀ-ÿ0-9' .-]{2,90})/i);
  const nsYear=pageText.match(/Ano de construção\s+(\d{4})/i);
  const nsIptu=pageText.match(/IPTU\s*\(anual\)\s*R\$\s*([\d.]+(?:,[\d]{1,2})?)/i);
  const nsCondoFee=pageText.match(/Condomínio\s*R\$\s*([\d.]+(?:,[\d]{1,2})?)/i);
  const text=plain(description+" "+title+" "+pageText), images=[];
  const listingId=(u.pathname.match(/\/imovel\/(\d+)/i)||[])[1];
  const photoKeys=new Set();
  const add=x=>{
    if(Array.isArray(x)){x.forEach(add);return;}
    const v=typeof x==="string"?x:(x?.url||x?.contentUrl||x?.src);
    if(!v)return;
    let absolute;
    try{absolute=new URL(decode(v),u.origin).toString();}catch(_){return;}
    if(!/^https?:\/\//i.test(absolute))return;
    let sourceImage=absolute;
    if(isNonStop){
      let original="";
      const encoded=absolute.match(/\/format\/webp\/([A-Za-z0-9_-]+)$/i);
      if(encoded){try{const decodedOriginal=Buffer.from(encoded[1],"base64url").toString("utf8");if(/^https?:\/\/images\.usenonstop\.com\.br\/property-images\//i.test(decodedOriginal))original=decodedOriginal;}catch(_){}}
      if(!original&&!/^https?:\/\/images\.usenonstop\.com\.br\/property-images\//i.test(absolute))return;
      if(original)sourceImage=original;
    }
    const path=sourceImage.split(/[?#]/)[0];
    // Procura FotoN no caminho inteiro, não só no último segmento:
    // alguns formatos do QuintoAndar acrescentam sufixos ou pastas após o nome da foto.
    const photoMatch=path.match(/(?:^|[_/.-])Foto[_-]?(\d+)(?=[^0-9]|$)/i);
    let key;
    if(photoMatch&&listingId){
      key="quintoandar:"+listingId+":foto:"+Number(photoMatch[1]);
    }else{
      // Fallback para URLs sem FotoN: remove dimensões de crop, query e fragmento.
      const normalized=path
        .replace(/\/img\/crop\/(?:square|landscape)\/\d+x\d+\/original\//i,"/img/original/")
        .replace(/\/(?:square|landscape)\/\d+x\d+\//i,"/")
        .replace(/\/+/g,"/");
      key=normalized.toLowerCase();
    }
    if(!photoKeys.has(key)){
      photoKeys.add(key);
      images.push(sourceImage);
    }
  };
  (Array.isArray(p.image)?p.image:[p.image]).forEach(add);
  imageValues(nodes).forEach(add);
  add(meta(html,"og:image"));add(meta(html,"twitter:image"));
  // QuintoAndar: as URLs da galeria são assets diretos e podem estar em src/srcset/data-src.
  const imgRe=/<img\b[^>]*>/gi;let im;
  while((im=imgRe.exec(html))&&images.length<80){
    const tag=im[0];
    const attrRe=/(?:src|data-src|data-lazy-src|data-original)\s*=\s*["']([^"']+)["']/gi;let am;
    while((am=attrRe.exec(tag))&&images.length<80)add(am[1]);
    const srcset=tag.match(/\bsrcset\s*=\s*["']([^"']+)["']/i);
    if(srcset)srcset[1].split(",").forEach(part=>add(part.trim().split(/\s+/)[0]));
  }
  // QuintoAndar: identifica URLs da galeria contendo o ID do anúncio e FotoN.
  if(listingId){
    const photoPattern=new RegExp(
      "(?:https?:\\\\/\\\\/www\\\\.quintoandar\\\\.com\\\\.br)?\\\\/img\\\\/crop\\\\/(?:square\\\\/\\\d+x\\\d+|landscape\\\\/\\\d+x\\\d+)\\\\/original\\\\/[^\\\"'<>\\\s]*?"+listingId+"[^\\\"'<>\\\s]*?(?:Foto|foto)\\\d+\\\\.jpe?g",
      "gi"
    );
    let pm;while((pm=photoPattern.exec(html))&&images.length<80)add(pm[0]);
  }
  // Referências escapadas em scripts/JSON.
  const escapedPhoto=/(?:https?:\\?\/\\?\/www\.quintoandar\.com\.br)?\\?\/img\\?\/crop\\?\/(?:square\\?\/\d+x\d+|landscape\\?\/\d+x\d+)\\?\/original\\?\/[^"'<>\\s]*?(?:Foto|foto)\d+\.jpe?g/gi;
  let ep;while((ep=escapedPhoto.exec(html))&&images.length<80)add(ep[0].replace(/\\\//g,"/").replace(/\\/g,""));
  // Campos numéricos são lidos por rótulos próximos para evitar capturar números aleatórios do rodapé.
  const labeled=(labels)=>{for(const label of labels){const esc=label.replace(/ /g,"\s+");const re=new RegExp(esc+"\s*[:\\-]?\s*(?:R\\$\s*)?([\d.]+(?:,[\d]{1,2})?)","i");const m=pageText.match(re);if(m)return m[1];}return "";};
  const labeledArea=labeled(["área privativa","área útil","área total","metragem","área"]);
  const labeledBeds=labeled(["dormitórios","dormitório","quartos","quarto"]);
  const labeledSuites=labeled(["suítes","suíte"]);
  const labeledBaths=labeled(["banheiros","banheiro"]);
  const labeledParking=labeled(["vagas","vaga","garagens","garagem"]);
  const foxterCondoFee=find(pageText,/(?:R\$\s*)?([\d.]+(?:,[\d]{1,2})?)\s*Condom[ií]nio/i);
  const foxterIptu=find(pageText,/(?:R\$\s*)?([\d.]+(?:,[\d]{1,2})?)\s*IPTU(?:\s+Anual)?/i);
  const parsedCondoFee=num(first(p.condoPrice,p.condoFee,p.condominiumFee,p.condo_fee,deep(["condoPrice","condoFee","condominiumFee","condominiumValue","monthlyCondoFee","condo_fee"]),foxterCondoFee,labeled(["condomínio","valor do condomínio","taxa condominial"]),nsCondoFee?.[1]));
  const condoFee=parsedCondoFee>100000?null:parsedCondoFee;
  const iptu=num(first(p.iptu,p.propertyTax,p.iptuValue,deep(["iptu","iptuValue","propertyTax","annualPropertyTax","taxValue"]),foxterIptu,labeled(["iptu","iptu anual","valor do iptu"]),nsIptu?.[1]));
  const constructionYear=num(first(p.constructionYear,p.yearBuilt,p.year_of_construction,deep(["constructionYear","yearBuilt","yearOfConstruction","builtYear"]),labeled(["ano de construção","ano de construcao","construído em","construida em"]),nsYear?.[1]));
  const condoMatch=pageText.match(/(?:condom[ií]nio|empreendimento)\s*[:\-]?\s*([A-ZÀ-Ú][^|•\n]{2,90})/i);
  const foxterBreadcrumb=pageText.match(/São Paulo\s*>\s*([^>]{3,70})\s*>\s*((?:Rua|Avenida|Av\.?|Alameda|Estrada|Travessa|Praça)[^>]{3,100})\s*>\s*([^>\n]{2,70})\s*>\s*\d{5,}/i);
  const foxterStreet=foxterBreadcrumb?.[2]?.trim()||"";
  const foxterNeighborhood=foxterBreadcrumb?.[1]?.trim()||"";
  const foxterCondo=foxterBreadcrumb?.[3]?.trim()||"";
  const full=typeof a==="string"?a:[a.streetAddress,a.addressLocality,a.addressRegion].filter(Boolean).join(", ");
  const structuredPurpose=String(first(p.transactionType,p.transaction_type,p.businessType,p.listingType,p.offerType,p.purpose,deep(["transactionType","transaction_type","businessType","listingType","offerType","purpose"]))||"").toLocaleLowerCase("pt-BR");
  const purposeText=plain(title+" "+description+" "+structuredPurpose).toLocaleLowerCase("pt-BR");
  const pathText=decode(u.pathname+" "+u.search).toLocaleLowerCase("pt-BR");
  const saleSignal=/(?:\bcomprar\b|\bcompra\b|\bà venda\b|\ba venda\b|\bvenda\b|\bsale\b)/i.test(purposeText)||/(?:^|[\/_-])(?:comprar|compra|venda|sale)(?:[\/_?&=-]|$)/i.test(pathText);
  const rentSignal=/(?:\balugar\b|\baluguel\b|\bloca[cç][aã]o\b|\brent\b|\bfor rent\b)/i.test(purposeText)||/(?:^|[\/_-])(?:alugar|aluguel|locacao|rent)(?:[\/_?&=-]|$)/i.test(pathText);
  const rent=rentSignal&&!saleSignal;
  const transactionType=rentSignal&&saleSignal?"both":rent?"rent":saleSignal?"sale":"";
  const propertyType=inferPropertyType(nodes,title,description);
  const features=collectFeatures(nodes,pageText,title,description,/quintoandar\.com\.br$/i.test(u.hostname));
  const result={property_type:propertyType,features,title:plain(title).slice(0,220),description:plain(description||pageText.slice(0,8000)).slice(0,8000),price:rent?null:(price||num(labeled(["preço","valor de venda","venda"]))),rent_price:rent?(price||num(labeled(["aluguel","valor da locação","valor mensal"]))):null,transaction_type:transactionType,area:num(first(p.floorSize?.value,p.floorSize,p.area,p.usableArea,p.privateArea,p.totalArea,p.livingArea,deep(["usableArea","privateArea","totalArea","livingArea","floorSize","area","areaM2","area_m2","squareMeters"]),labeledArea,find(text,/([\d.,]+)\s*m(?:²|2|etros quadrados)/i))),bedrooms:num(first(p.numberOfBedrooms,p.bedrooms,p.bedroomCount,p.dormitorios,p.quartos,deep(["numberOfBedrooms","bedrooms","bedroomCount","bedroomQuantity","dormitorios","quartos","rooms"]),labeledBeds,find(text,/(\d+)\s*(?:quartos?|dorms?\b|dormitórios?)/i))),suites:num(first(p.suites,p.suiteCount,deep(["suites","suiteCount","suiteQuantity"]),labeledSuites,find(text,/(\d+)\s*s[uú]ites?/i))),bathrooms:num(first(p.numberOfBathroomsTotal,p.bathrooms,p.bathroomCount,p.banheiros,deep(["numberOfBathroomsTotal","bathrooms","bathroomCount","bathroomQuantity","banheiros"]),labeledBaths,find(text,/(\d+)\s*banheiros?/i))),parking:num(first(p.parkingSpaces,p.parking,p.garageSpaces,p.vagas,deep(["parkingSpaces","parking","garageSpaces","garageCount","parkingCount","vagas"]),labeledParking,find(text,/(\d+)\s*(?:vagas?|garagens?)/i))),condo_fee:condoFee,iptu,construction_year:constructionYear,address:first(a.streetAddress,foxterStreet,nsStreet?.[1])||"",number:a.streetAddress?find(a.streetAddress,/[, ]+(\d+[A-Za-z]?)(?:\s|$)/):(nsStreet?.[2]||""),cep:a.postalCode||"",neighborhood:first(a.addressNeighborhood,a.neighborhood,foxterNeighborhood,nsNeighborhood?.[1])||"",city:first(a.addressLocality,/São Paulo/i.test(pageText)?"São Paulo":"")||"",state:first(a.addressRegion,/São Paulo/i.test(pageText)?"SP":"")||"",condominium_name:first(p.condominiumName,p.condoName,p.buildingName,deep(["condominiumName","condoName","buildingName","developmentName","projectName"]),foxterCondo,nsCondo?.[1],condoMatch?condoMatch[1].trim().split(/\s{2,}/)[0].slice(0,90):"")||"",photos:images.slice(0,35),video_url:videoUrl||null,source_url:u.toString()}
  if(![result.title,result.description,result.price,result.area,result.address].some(v=>v!==null&&v!==undefined&&v!=="")){
   const plainPage=plain(html).slice(0,1200).toLowerCase();
   if(/captcha|verifique se você é humano|access denied|acesso negado|cloudflare|robot check/.test(plainPage))return send(res,422,{error:"O portal bloqueou a leitura automática (proteção antirobô)."});
   return send(res,422,{error:"A página abriu, mas o portal não entregou dados estruturados suficientes. Pode carregar os dados por JavaScript ou exigir integração específica."});
  }
  return send(res,200,result);
 }catch(e){console.error("[import-property-link] Falha ao importar anúncio:",e);return send(res,502,{error:e.message||"Não foi possível ler o anúncio. O portal pode bloquear acessos automáticos."});}
};
