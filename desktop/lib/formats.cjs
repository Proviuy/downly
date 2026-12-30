'use strict';

const path = require('node:path');

const HOSTS = {
  youtube: ['youtube.com','www.youtube.com','m.youtube.com','youtu.be'],
  tiktok: ['tiktok.com','www.tiktok.com','m.tiktok.com','vm.tiktok.com','vt.tiktok.com'],
  instagram: ['instagram.com','www.instagram.com'],
  twitter: ['x.com','www.x.com','mobile.twitter.com','twitter.com','www.twitter.com'],
  twitch: ['twitch.tv','www.twitch.tv','m.twitch.tv','clips.twitch.tv'],
  kick: ['kick.com','www.kick.com'],
};
const VIDEO_EXT = new Set(['mp4','webm','mkv','mov','m4v','ts','flv']);

function validateURL(raw) {
  if (typeof raw !== 'string' || raw.length > 2048) throw new Error('Enlace inválido.');
  let u; try {u = new URL(raw.trim());} catch {throw new Error('Pegá un enlace válido.');}
  if(u.protocol!=='https:' || u.username || u.password || u.port) throw new Error('El enlace debe ser HTTPS.');
  const p=Object.keys(HOSTS).find(k=>HOSTS[k].includes(u.hostname));
  if(!p) throw new Error('No es una de las seis plataformas compatibles.');
  const pathname=u.pathname;
  const slug='[A-Za-z0-9_-]+';
  let valid=false;
  if(p==='youtube') valid=u.hostname==='youtu.be'?new RegExp('^/'+slug+'/?$').test(pathname):(pathname==='/watch'&&new RegExp('^'+slug+'$').test(u.searchParams.get('v')||''))||new RegExp('^/shorts/'+slug+'/?$').test(pathname);
  if(p==='tiktok') valid=['vm.tiktok.com','vt.tiktok.com'].includes(u.hostname)?new RegExp('^/'+slug+'/?$').test(pathname):/^\/@[^/]+\/video\/\d+\/?$/.test(pathname)||/^\/t\/[A-Za-z0-9_-]+\/?$/.test(pathname);
  if(p==='instagram') valid=new RegExp('^/(p|reel|reels|tv)/'+slug+'/?$').test(pathname);
  if(p==='twitter') valid=/^\/(?:[A-Za-z0-9_]+\/status|i\/web\/status)\/\d+\/?$/.test(pathname);
  if(p==='twitch') valid=u.hostname==='clips.twitch.tv'?new RegExp('^/'+slug+'/?$').test(pathname):/^\/videos\/\d+\/?$/.test(pathname)||new RegExp('^/'+slug+'/clip/'+slug+'/?$').test(pathname);
  if(p==='kick') valid=new RegExp('^/'+slug+'/(videos|clips)/'+slug+'/?$').test(pathname)||(new RegExp('^/'+slug+'/clip/?$').test(pathname)&&new RegExp('^'+slug+'$').test(u.searchParams.get('clip')||''));
  if(!valid)throw new Error('Pegá el enlace de un video o clip individual, no de un canal o lista.');
  const query=new URLSearchParams();
  if(p==='youtube'&&pathname==='/watch')query.set('v',u.searchParams.get('v'));
  if(p==='kick'&&u.searchParams.has('clip'))query.set('clip',u.searchParams.get('clip'));
  u.search=query.toString();u.hash='';
  return {url:u.href,platform:p};
}

function ensureAccessible(info) {
  if(!info||typeof info!=='object'||['playlist','multi_video'].includes(info._type)||info.entries)throw new Error('Se requiere un video individual.');
  if(info.is_live||['is_live','is_upcoming','post_live'].includes(info.live_status))throw new Error('Este archivo aún no está disponible como video finalizado.');
  if(['private','premium_only','subscriber_only','needs_auth'].includes(info.availability))throw new Error('El contenido está restringido. Utilizá las opciones autorizadas de tu cuenta.');
  if(info.has_drm)throw new Error('El video cuenta con protección y no puede descargarse.');
  return info;
}

const cleanId=id=>typeof id==='string'&&/^[\w.-]{1,100}$/.test(id);
const hasVideo=f=>typeof f.vcodec==='string'&&f.vcodec!=='none';
const hasAudio=f=>typeof f.acodec==='string'&&f.acodec!=='none';
const finite=n=>Number.isFinite(Number(n))?Number(n):0;
const sourceRate=f=>finite(f.fps);
const original60=f=>Math.abs(sourceRate(f)-60)<0.001;
const h264=f=>/^avc1|^h264/i.test(f.vcodec||'');
const watermark=f=>f.has_watermark===true||(/watermark/i.test(f.format_note||'')&&!/no.watermark|without.watermark|watermark.free/i.test(f.format_note||''));
function formatsFor(info, canMerge) {
  if(!canMerge)return [];
  const formats=Array.isArray(info.formats)?info.formats:[];
  const audio=formats.filter(a=>!a.has_drm&&cleanId(a.format_id)&&a.vcodec==='none'&&hasAudio(a)&&['m4a','webm','mp4','opus','ogg'].includes(a.ext));
  const choices=new Map();
  for(const f of formats){
    if(f.has_drm||!cleanId(f.format_id)||!hasVideo(f)||!VIDEO_EXT.has(f.ext)||!finite(f.height))continue;
    if(['mhtml','images'].includes(f.protocol))continue;
    let a=null;
    if(!hasAudio(f)){
      const pref=f.ext==='mp4'?['m4a','mp4']:f.ext==='webm'?['webm','opus']:[];
      const matches=audio.filter(x=>pref.includes(x.ext));
      a=[...(matches.length?matches:audio)].sort((x,y)=>finite(y.abr||y.tbr)-finite(x.abr||x.tbr))[0];
      if(!a)continue;
    }
    const height=finite(f.width)&&finite(f.width)<finite(f.height)?finite(f.width):finite(f.height);
    const fps=sourceRate(f),bitrate=finite(f.tbr||f.vbr);
    const v={engineId:f.format_id+(a?'+'+a.format_id:''),height,ext:'mp4',label:height+'p · MP4 · 60 fps',merge:Boolean(a),fps,bitrate,converted:!original60(f),
      native:fps>=59.5,watermark:watermark(f),direct:f.ext==='mp4'&&h264(f)};
    const previous=choices.get(height);
    // Priorizar las versiones no marcadas cuando la fuente ofrece esa información, luego
    // frecuencia nativa cercana a 60 y calidad de video; una opción por resolución.
    function compare(x,y){return Number(y.watermark)-Number(x.watermark)||Number(x.native)-Number(y.native)||x.bitrate-y.bitrate||Number(x.direct)-Number(y.direct)||x.fps-y.fps;}
    if(!previous||compare(v,previous)>0)choices.set(height,v);
  }
  return [...choices.values()].sort((a,b)=>b.height-a.height);
}

function displayName(filePath){return path.basename(filePath);}
function insideFolder(folder,filePath){
  const rel=path.relative(path.resolve(folder),path.resolve(filePath));
  return Boolean(rel)&&!path.isAbsolute(rel)&&rel!=='..'&&!rel.startsWith('..'+path.sep);
}
module.exports={validateURL,ensureAccessible,formatsFor,insideFolder,displayName};

