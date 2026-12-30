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
let current='youtube';
const tabs=[...document.querySelectorAll('.dl-tab')];
const url=$('dl-url'),quality=$('dl-quality'),message=$('dl-message');

function platformFor(raw){
  try {
    const u=new URL(raw);
    if(u.protocol!=='https:' || u.username || u.password || u.port)return null;
    return Object.keys(platforms).find(k=>platforms[k].hosts.some(h=>u.hostname===h||u.hostname.endsWith('.'+h)))||null;
  } catch{return null;}
}

function demo(){
  const heights=current==='youtube'?[2160,1440,1080,720,480,360,240,144]:[1080,720,480,360];
  quality.replaceChildren(...heights.map(n=>new Option(n+'p · MP4 · 60 fps',String(n))));
  quality.value='1080';
  $('dl-result').hidden=false;
  $('dl-video-title').textContent='Un día en Punta del Este';
  $('dl-video-meta').textContent=platforms[current].name;
  $('dl-duration').textContent='04:32';
  $('dl-result-note').textContent='Calidades ilustrativas; dependen de cada video.';
}

function selectPlatform(key,keepURL=false){
  current=key;
  document.body.dataset.platform=key;
  tabs.forEach(t=>t.setAttribute('aria-selected',String(t.dataset.platform===key)));
  $('dl-platform-name').textContent=platforms[key].name;
  $('dl-platform-icon').dataset.logo=platforms[key].logo;
  url.placeholder=platforms[key].placeholder;
  if(!keepURL)url.value='';
  message.textContent='';
  demo();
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
  else message.textContent='';
});
$('dl-form').addEventListener('submit',e=>{
  e.preventDefault();
  const detected=platformFor(url.value.trim());
  if(!detected){message.textContent='Ingresá un enlace HTTPS válido de una de las seis plataformas.';return;}
  if(detected!==current)selectPlatform(detected,true);
  message.textContent='Enlace de '+platforms[detected].name+' reconocido. Las descargas reales aún no están disponibles.';
});
quality.addEventListener('change',()=>{
  $('dl-result-note').textContent=quality.value+'p · MP4 · 60 fps · Selección de ejemplo';
});
selectPlatform('youtube');

