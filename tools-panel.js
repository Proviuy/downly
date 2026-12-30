'use strict';
(()=>{
const nav=document.querySelector('.dl-tools-nav'),panel=document.getElementById('dl-tool-main'),video=document.getElementById('dl-video-main');
if(!nav||!panel||!video)return;
const el=id=>document.getElementById(id),tabs=[...nav.querySelectorAll('.dl-tool-tab')],social=[...document.querySelectorAll('.dl-tab')];
const input=el('tool-file'),run=el('tool-run'),save=el('tool-save'),status=el('tool-status'),dirs=el('tool-directions'),editFields=el('tool-edit-fields');
let mode='',kind='',files=[],busy=false,downloadURL='',revision=0;
const badges={word:'<span class="half-pdf">P</span><span class="half-word">W</span>',edit:'<span class="half-pdf">P</span><span class="half-edit">✎</span>',jpeg:'<span class="half-pdf">P</span><span class="half-image">▧</span>'};
const spec={
 'pdf-word':{accept:'.pdf,application/pdf',file:'Seleccioná un PDF',hint:'Extrae el texto editable. No conserva exactamente el diseño, las imágenes ni los PDF escaneados.'},
 'word-pdf':{accept:'.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document',file:'Seleccioná un Word (.docx)',hint:'Convierte el texto del documento a PDF. Esta primera versión no conserva imágenes, tablas ni diseño complejo.'},
 'pdf-jpg':{accept:'.pdf,application/pdf',file:'Seleccioná un PDF',hint:'Una imagen JPEG por página; si hay varias, se guardan juntas en un ZIP.'},
 'jpg-pdf':{accept:'.jpg,.jpeg,image/jpeg',file:'Seleccioná una o varias imágenes JPEG',hint:'Une las imágenes seleccionadas en un solo PDF, una imagen por página.'},
 edit:{accept:'.pdf,application/pdf',file:'Seleccioná el PDF que querés editar',hint:'El original no se modifica. Podés extraer o quitar páginas y guardar una copia.'}
};
function say(s,error=false){status.textContent=s;status.dataset.error=String(error)}
function resetOutput(){if(downloadURL)URL.revokeObjectURL(downloadURL);downloadURL='';save.hidden=true;save.removeAttribute('href')}
function configure(next){
 kind=next;revision++;files=[];input.value='';input.accept=spec[kind].accept;input.multiple=kind==='jpg-pdf';
 el('tool-file-label').textContent=spec[kind].file;el('tool-file-name').textContent='Hasta 100 MB en total';
 el('tool-hint').textContent=spec[kind].hint;editFields.hidden=kind!=='edit';el('tool-pages').value='';el('tool-page-count').textContent='';
 dirs.querySelectorAll('button').forEach(b=>b.setAttribute('aria-selected',String(b.dataset.kind===kind)));
 resetOutput();say('');run.disabled=true;
}
function open(next){
 if(busy||document.querySelector('.dl-tab:disabled'))return;
 mode=next;document.body.dataset.platform='tools';video.hidden=true;panel.hidden=false;
 tabs.forEach(b=>b.setAttribute('aria-selected',String(b.dataset.tool===mode)));social.forEach(b=>b.setAttribute('aria-selected','false'));
 el('tool-icon').innerHTML=badges[mode];el('tool-title').textContent=mode==='word'?'PDF ↔ Word':mode==='jpeg'?'PDF ↔ JPEG':'Editar PDF';
 el('tool-description').textContent=mode==='edit'?'Extraé o eliminá páginas de tu documento.':'Convertí tus archivos desde tu dispositivo.';
 dirs.hidden=mode==='edit';dirs.replaceChildren();
 if(mode!=='edit'){
  const options=mode==='word'?[['pdf-word','PDF → Word'],['word-pdf','Word → PDF']]:[['pdf-jpg','PDF → JPEG'],['jpg-pdf','JPEG → PDF']];
  for(const [k,label] of options){const b=document.createElement('button');b.type='button';b.textContent=label;b.dataset.kind=k;b.addEventListener('click',()=>{if(!busy)configure(k)});dirs.append(b)}
  configure(options[0][0]);
 }else configure('edit');
}
tabs.forEach(b=>b.addEventListener('click',()=>open(b.dataset.tool)));
social.forEach(b=>b.addEventListener('click',()=>{if(busy)return;panel.hidden=true;video.hidden=false;tabs.forEach(t=>t.setAttribute('aria-selected','false'));resetOutput();}));
input.addEventListener('change',async()=>{
 const rev=++revision;resetOutput();files=[...input.files];say('');el('tool-page-count').textContent='';
 el('tool-file-name').textContent=files.length?files.map(f=>f.name).join(', '):'Hasta 100 MB en total';
 run.disabled=!files.length;
 if(kind==='edit'&&files.length){
  run.disabled=true;say('Leyendo páginas…');
  try{const engine=await import('./tools-engine.mjs');const count=await engine.pageCount(files[0]);if(rev!==revision)return;el('tool-page-count').textContent=count+' páginas';say('');run.disabled=false}
  catch(e){if(rev===revision)say(e.message||String(e),true)}
 }
});
run.addEventListener('click',async()=>{
 if(busy||!files.length)return;busy=true;resetOutput();say('Preparando…');run.disabled=true;input.disabled=true;tabs.forEach(b=>b.disabled=true);social.forEach(b=>b.disabled=true);dirs.querySelectorAll('button').forEach(b=>b.disabled=true);
 try{
  const engine=await import('./tools-engine.mjs');
  const result=await engine.convert(kind,files,{action:el('tool-action').value,pages:el('tool-pages').value},s=>say(s));
  downloadURL=URL.createObjectURL(result.blob);save.href=downloadURL;save.download=result.name;save.textContent='Guardar '+result.name;save.hidden=false;say('Listo. Tu archivo se procesó en este dispositivo.');
 }catch(e){say('No se pudo convertir. '+(e?.message||String(e)),true)}
 finally{busy=false;run.disabled=false;input.disabled=false;tabs.forEach(b=>b.disabled=false);social.forEach(b=>b.disabled=false);dirs.querySelectorAll('button').forEach(b=>b.disabled=false)}
});
})();
