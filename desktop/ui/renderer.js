'use strict';
const $=id=>document.getElementById(id);
const api=window.downly;
const platforms={
 youtube:{name:'YouTube',logo:'youtube',placeholder:'https://www.youtube.com/watch?v=...',hosts:['youtube.com','youtu.be']},
 tiktok:{name:'TikTok',logo:'tiktok',placeholder:'https://www.tiktok.com/@usuario/video/...',hosts:['tiktok.com']},
 instagram:{name:'Instagram',logo:'instagram',placeholder:'https://www.instagram.com/reel/...',hosts:['instagram.com']},
 twitter:{name:'X / Twitter',logo:'x',placeholder:'https://x.com/usuario/status/...',hosts:['x.com','twitter.com']},
 twitch:{name:'Twitch',logo:'twitch',placeholder:'https://www.twitch.tv/videos/...',hosts:['twitch.tv']},
 kick:{name:'Kick',logo:'kick',placeholder:'https://kick.com/usuario/clips/...',hosts:['kick.com']}
};
let current='youtube',ready=false,busy=false,token=null,formatList=[],cancelled=false;
const tabs=[...document.querySelectorAll('.dl-tab')];
const url=$('dl-url'),quality=$('dl-quality'),message=$('dl-message'),permission=$('dl-permission');
const progressArea=$('dl-progress-area'),download=$('dl-download'),search=$('dl-search-btn'),searchLabel=search.innerHTML;
function platformFor(raw){
  try{const u=new URL(raw);if(u.protocol!=='https:'||u.username||u.password||u.port)return null;return Object.keys(platforms).find(k=>platforms[k].hosts.some(h=>u.hostname===h||u.hostname.endsWith('.'+h)))||null;}catch{return null;}
}
function hideResult(){
 token=null;formatList=[];$('dl-result').hidden=true;$('dl-empty').hidden=false;progressArea.hidden=true;$('dl-reveal').hidden=true;
 $('dl-thumbnail').hidden=true;$('dl-thumbnail').removeAttribute('src');setEnabled();
}
function setEnabled(){
 search.disabled=!ready||busy;download.disabled=!ready||busy||!token||!permission.checked;
 quality.disabled=busy;url.disabled=busy;$('dl-paste').disabled=busy;
 permission.disabled=busy;$('dl-folder').disabled=busy;tabs.forEach(t=>t.disabled=busy);
}
function selectPlatform(key,keepURL=false){
 current=key;document.body.dataset.platform=key;
 tabs.forEach(t=>t.setAttribute('aria-selected',String(t.dataset.platform===key)));
 $('dl-platform-name').textContent=platforms[key].name;$('dl-platform-icon').dataset.logo=platforms[key].logo;
 url.placeholder=platforms[key].placeholder;if(!keepURL)url.value='';
 message.textContent='';permission.checked=false;hideResult();
}
function showFolder(folder){const name=folder.split(/[\\/]/).filter(Boolean).pop()||folder;$('dl-folder-label').textContent=name;$('dl-folder').title=folder;}
function formatTime(seconds){
 if(!seconds)return '';
 const s=Math.floor(seconds);const h=Math.floor(s/3600),m=Math.floor((s%3600)/60);
 return h?String(h)+':'+String(m).padStart(2,'0')+':'+String(s%60).padStart(2,'0'):String(m)+':'+String(s%60).padStart(2,'0');
}
function describeChoice(){
 const selected=formatList.find(f=>f.id===quality.value);
 $('dl-result-note').textContent=selected?'Calidad seleccionada: '+selected.height+'p · '+selected.ext.toUpperCase():'Seleccioná una calidad disponible.';
}
function showResult(data){
 token=data.token;formatList=data.formats;
 $('dl-result').hidden=false;$('dl-empty').hidden=true;$('dl-video-title').textContent=data.title;
 $('dl-video-meta').textContent=platforms[current].name+(data.uploader?' · '+data.uploader:'');$('dl-duration').textContent=formatTime(data.duration);
 const thumb=$('dl-thumbnail');thumb.hidden=true;thumb.removeAttribute('src');
 if(data.thumbnail){thumb.onload=()=>{thumb.hidden=false;};thumb.onerror=()=>{thumb.hidden=true;};thumb.src=data.thumbnail;}
 quality.replaceChildren(...data.formats.map(f=>new Option(f.label,f.id)));
 const hd=data.formats.find(f=>f.height===1080);if(hd)quality.value=hd.id;
 describeChoice();setEnabled();
}
function uiError(e){return (e?.message||String(e)).replace(/^Error invoking remote method '[^']+': Error: /,'').replace(/^Error: /,'');}
tabs.forEach(t=>t.addEventListener('click',()=>{if(!busy)selectPlatform(t.dataset.platform);}));
$('win-min').addEventListener('click',()=>api.minimize());$('win-close').addEventListener('click',()=>api.close());
$('dl-paste').addEventListener('click',async()=>{
 try{url.value=await api.paste();url.dispatchEvent(new Event('input'));}
 catch{message.textContent='Pegá el enlace con Ctrl+V.';}
 url.focus();
});
url.addEventListener('input',()=>{
 const detected=platformFor(url.value.trim());
 if(detected&&detected!==current)selectPlatform(detected,true);
 else{message.textContent='';hideResult();}
});
permission.addEventListener('change',setEnabled);
quality.addEventListener('change',describeChoice);
$('dl-folder').addEventListener('click',async()=>{try{showFolder(await api.chooseFolder());}catch(e){message.textContent=uiError(e);}});
$('dl-reveal').addEventListener('click',async()=>{if(!await api.openFolder())message.textContent='No se pudo abrir la carpeta.';});
$('dl-form').addEventListener('submit',async e=>{
 e.preventDefault();if(busy||!ready)return;
 const detected=platformFor(url.value.trim());
 if(!detected){message.textContent='Ingresá un enlace de una plataforma compatible.';return;}
 if(detected!==current)selectPlatform(detected,true);
 if(!permission.checked){message.textContent='Confirmá que tenés autorización para descargar este contenido.';return;}
 hideResult();busy=true;cancelled=false;setEnabled();search.textContent='Buscando…';message.textContent='Consultando las calidades disponibles…';
 try{const result=await api.inspect(url.value.trim(),true);showResult(result);message.textContent='';}
 catch(e){message.textContent=uiError(e);}
 finally{busy=false;search.innerHTML=searchLabel;setEnabled();}
});
download.addEventListener('click',async()=>{
 if(!ready||busy||!token||!permission.checked)return;
 busy=true;cancelled=false;setEnabled();progressArea.hidden=false;$('dl-reveal').hidden=true;
 $('dl-cancel').hidden=false;$('dl-cancel').disabled=false;$('dl-progress').value=0;$('dl-progress-text').textContent='Preparando descarga…';message.textContent='';
 try{
   const result=await api.download(token,quality.value,true);
   $('dl-progress').value=100;$('dl-progress-text').textContent='Descargado: '+result.filename;
   $('dl-reveal').hidden=false;
 }catch(e){
   $('dl-progress-text').textContent=uiError(e);
 }finally{busy=false;$('dl-cancel').disabled=false;$('dl-cancel').hidden=true;setEnabled();}
});
$('dl-cancel').addEventListener('click',async()=>{
 if(!busy)return;
 cancelled=true;$('dl-cancel').disabled=true;$('dl-progress-text').textContent='Cancelando…';
 try{await api.cancel();}catch(e){$('dl-progress-text').textContent=uiError(e);}
});
if(api){
 api.onProgress(data=>{
  if(!busy||cancelled||progressArea.hidden)return;
  if(typeof data.percent==='number'){
    $('dl-progress').value=data.percent;
    $('dl-progress-text').textContent=data.state==='done'?'Finalizando…':data.percent.toFixed(0)+' %'+(data.speed?' · '+data.speed:'')+(data.eta?' · Restante '+data.eta:'');
  }
 });
 api.state().then(s=>{
  ready=s.engineReady;showFolder(s.folder);$('dl-state').dataset.ready=String(ready);
  $('dl-state-text').textContent=ready?'Motor local · v1.0':'Falta el motor de descargas';
  if(!s.mergeReady&&ready)message.textContent='FFmpeg no está disponible; algunas calidades no aparecerán.';
  setEnabled();
 }).catch(e=>{message.textContent=uiError(e);$('dl-state-text').textContent='Motor no disponible';});
}else{$('dl-state-text').textContent='Vista previa';}
selectPlatform('youtube');
