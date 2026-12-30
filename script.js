'use strict';
const $ = id => document.getElementById(id);
const platforms = {
  youtube: {name:'YouTube',logo:'youtube',placeholder:'https://www.youtube.com/watch?v=...',hosts:['youtube.com','youtu.be']},
  tiktok: {name:'TikTok',logo:'tiktok',placeholder:'https://www.tiktok.com/@usuario/video/...',hosts:['tiktok.com']},
  instagram: {name:'Instagram',logo:'instagram',placeholder:'https://www.instagram.com/reel/...',hosts:['instagram.com']},
  twitter: {name:'X / Twitter',logo:'x',placeholder:'https://x.com/usuario/status/...',hosts:['x.com','twitter.com']},
  twitch: {name:'Twitch',logo:'twitch',placeholder:'https://www.twitch.tv/videos/...',hosts:['twitch.tv']},
  kick: {name:'Kick',logo:'kick',placeholder:'https://kick.com/usuario/clips/...',hosts:['kick.com']}
};
let current='youtube', ready=false, engineChecked=false, token=null, requestId=0, requestController=null, busy=false;
const tabs=[...document.querySelectorAll('.dl-tab')];
const url=$('dl-url'),quality=$('dl-quality'),message=$('dl-message'),permission=$('dl-permission');
function platformFor(raw){
  try {
    const u=new URL(raw);
    if(u.protocol!=='https:' || u.username || u.password || u.port)return null;
    return Object.keys(platforms).find(k=>platforms[k].hosts.some(h=>u.hostname===h||u.hostname.endsWith('.'+h)))||null;
  } catch{return null;}
}
function showResult(data, example=false){
  $('dl-result').hidden=false;
  $('dl-example-label').textContent=example?'Vista previa · datos de ejemplo':'Video encontrado';
  $('dl-video-title').textContent=data.title;
  $('dl-video-meta').textContent=platforms[current].name+(data.uploader?' · '+data.uploader:'');
  $('dl-duration').textContent=data.duration?new Date(data.duration*1000).toISOString().slice(11,19).replace(/^00:/,''):'';
  const thumb=$('dl-thumb');thumb.hidden=true;thumb.removeAttribute('src');
  if(!example && typeof data.thumbnail==='string' && data.thumbnail.startsWith('https://')){
    thumb.onload=()=>{thumb.hidden=false;};thumb.onerror=()=>{thumb.hidden=true;};thumb.src=data.thumbnail;
  }
  quality.replaceChildren(...data.formats.map(f=>new Option(f.label,f.id)));
  const preferable=data.formats.find(f=>f.label.includes('1080p'));
  if(preferable)quality.value=preferable.id;
  token=example?null:data.token;
  $('dl-download').disabled=!token||busy;
  $('dl-result-note').textContent=example?'Calidades ilustrativas; dependen de cada video.':'La disponibilidad depende del archivo original.';
}
function demo(){
  const formats=(current==='youtube'?[2160,1440,1080,720,480,360,240,144]:[1080,720,480,360]).map(n=>({id:String(n),label:n+'p · MP4'}));
  showResult({title:'Un día en Punta del Este',duration:272,formats},true);
}
function selectPlatform(key, keepURL=false){
  if(requestController)requestController.abort();
  requestId++;requestController=null;busy=false;token=null;
  current=key;quality.disabled=false;document.body.dataset.platform=key;
  tabs.forEach(t=>t.setAttribute('aria-selected',String(t.dataset.platform===key)));
  $('dl-platform-name').textContent=platforms[key].name;
  $('dl-platform-icon').dataset.logo=platforms[key].logo;
  url.placeholder=platforms[key].placeholder;if(!keepURL)url.value='';
  message.textContent='';
  $('dl-search-btn').disabled=false;$('dl-search-btn').textContent='Buscar →';
  $('dl-result').hidden=true;
  if(engineChecked&&!ready)demo();
}
tabs.forEach(tab=>tab.addEventListener('click',()=>selectPlatform(tab.dataset.platform)));
$('dl-paste').addEventListener('click',async()=>{
  try{url.value=await navigator.clipboard.readText();url.dispatchEvent(new Event('input'));}
  catch{message.textContent='Pegá el enlace en el campo con Ctrl+V o desde tu dispositivo.';}
  url.focus();
});
url.addEventListener('input',()=>{
  const detected=platformFor(url.value.trim());
  if(detected&&detected!==current)selectPlatform(detected,true);
  else if(token||busy){token=null;requestId++;requestController?.abort();busy=false;$('dl-result').hidden=true;$('dl-search-btn').disabled=false;$('dl-search-btn').textContent='Buscar →';}
});
permission.addEventListener('change',()=>{
  $('dl-download').disabled=!token||busy||!permission.checked;
});
function engineUI(){
  engineChecked=true;
  $('dl-state').dataset.ready=String(ready);
  $('dl-state-text').textContent=ready?'Motor conectado':'Vista previa · v0.1';
  $('dl-info').hidden=ready;
  if(!ready)demo();
}
(async()=>{
  if(['localhost','127.0.0.1','::1'].includes(location.hostname)){
    try{const response=await fetch('/api/health',{cache:'no-store'});ready=response.ok&&(await response.json()).ready===true;}catch{}
  }
  engineUI();
})();
async function api(path,data,signal){
  const response=await fetch('/api/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),signal});
  if(!response.ok){
    let detail='No se pudo completar la solicitud.';
    try{detail=(await response.json()).error||detail;}catch{}
    throw new Error(detail);
  }
  return response;
}
$('dl-form').addEventListener('submit',async e=>{
  e.preventDefault();
  const detected=platformFor(url.value.trim());
  if(!detected){message.textContent='Ingresá un enlace HTTPS válido de una de las seis plataformas.';return;}
  if(detected!==current)selectPlatform(detected,true);
  if(!permission.checked){message.textContent='Confirmá que tenés autorización para descargar el contenido.';return;}
  if(!ready){message.textContent='El enlace es válido. Iniciá el motor local para consultar las calidades reales.';return;}
  const id=++requestId;requestController?.abort();requestController=new AbortController();
  $('dl-search-btn').disabled=true;$('dl-search-btn').textContent='Buscando…';
  $('dl-result').hidden=true;token=null;message.textContent='Consultando las calidades disponibles…';
  try{
    const response=await api('inspect',{url:url.value.trim(),authorized:true},requestController.signal);
    const data=await response.json();if(id!==requestId)return;
    showResult(data);message.textContent='';
  }catch(err){if(id===requestId)message.textContent=err.message;}
  finally{if(id===requestId){$('dl-search-btn').disabled=false;$('dl-search-btn').textContent='Buscar →';}}
});
$('dl-download').addEventListener('click',async()=>{
  if(!ready||!token||busy||!permission.checked)return;
  busy=true;const id=requestId;const selected=quality.value;const note=$('dl-result-note');
  $('dl-download').disabled=true;quality.disabled=true;note.textContent='Preparando la descarga. Puede tardar varios minutos…';
  try{
    const response=await api('download',{token,format:selected,authorized:true});
    const blob=await response.blob();
    const disposition=response.headers.get('Content-Disposition')||'';
    const match=disposition.match(/filename="?([^";]+)"?/i);
    const a=document.createElement('a');const objectURL=URL.createObjectURL(blob);
    a.href=objectURL;a.download=match?match[1]:'downly-video';a.click();
    setTimeout(()=>URL.revokeObjectURL(objectURL),10000);
    if(id===requestId)note.textContent='Archivo listo.';
  }catch(err){if(id===requestId)note.textContent=err.message;}
  finally{if(id===requestId){busy=false;quality.disabled=false;$('dl-download').disabled=!token||!permission.checked;}}
});
selectPlatform('youtube');
