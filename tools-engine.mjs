// Se carga únicamente al iniciar una conversión. No se envían archivos a ningún servidor.
const desktop = Boolean(window.downly);
const local = new URL('./vendor/', import.meta.url).href;
const CDN = 'https://cdn.jsdelivr.net/npm/';
const libs = {};
const asset = (name, remote) => desktop ? local + name : CDN + remote;
function classic(key, name, remote, global) {
  if (window[global]) return Promise.resolve(window[global]);
  if (!libs[key]) libs[key] = new Promise((resolve,reject)=>{
    const script=document.createElement('script'); script.src=asset(name,remote);
    script.onload=()=>window[global]?resolve(window[global]):reject(new Error('No se pudo cargar '+key));
    script.onerror=()=>reject(new Error('No se pudo cargar '+key+'. Revisá tu conexión.'));
    document.head.append(script);
  }).catch(e=>{delete libs[key];throw e});
  return libs[key];
}
const pdfLib=()=>classic('PDF','pdf-lib.min.js','pdf-lib@1.17.1/dist/pdf-lib.min.js','PDFLib');
const docxLib=()=>classic('Word','docx.iife.js','docx@9.22.0/dist/index.iife.js','docx');
const mammothLib=()=>classic('Word reader','mammoth.browser.min.js','mammoth@1.13.1/mammoth.browser.min.js','mammoth');
const zipLib=()=>classic('ZIP','jszip.min.js','jszip@3.10.1/dist/jszip.min.js','JSZip');
const pdfBase=desktop?local+'pdfjs/':CDN+'pdfjs-dist@5.7.284/';
async function pdfjs(){
  if(!libs.pdfjs) libs.pdfjs=import(pdfBase+'build/pdf.mjs').then(pdf=>{
    pdf.GlobalWorkerOptions.workerSrc=pdfBase+'build/pdf.worker.mjs';return pdf;
  }).catch(e=>{delete libs.pdfjs;throw e});
  return libs.pdfjs;
}
export function parsePages(input,count){
  const result=new Set();
  if(!Number.isInteger(count)||count<1||!input.trim())throw new Error('Indicá las páginas, por ejemplo 1,3-5.');
  for(const part of input.split(',')){
    const m=part.trim().match(/^(\d+)\s*(?:-\s*(\d+))?$/);
    if(!m)throw new Error('Usá números o rangos separados por comas, por ejemplo 1,3-5.');
    const a=Number(m[1]),b=Number(m[2]||m[1]);
    if(a<1||b<a||b>count)throw new Error('El PDF tiene '+count+' páginas. Revisá los números.');
    for(let p=a;p<=b;p++)result.add(p-1);
  }
  return [...result].sort((a,b)=>a-b);
}
const basename=f=>f.name.replace(/\.[^.]+$/,'')||'documento';
const bytes=async f=>new Uint8Array(await f.arrayBuffer());
const output=(blob,name)=>({blob,name});
const pdfBlob=b=>new Blob([b],{type:'application/pdf'});
const sizeGuard=files=>{if(!files.length)throw Error('Seleccioná un archivo.');if(files.reduce((n,f)=>n+f.size,0)>100*1024*1024)throw Error('Elegí archivos que sumen hasta 100 MB.');};
async function readPdf(file){
  const lib=await pdfjs();
  return lib.getDocument({data:await bytes(file),isEvalSupported:false,enableXfa:false,useSystemFonts:true,cMapUrl:pdfBase+'cmaps/',cMapPacked:true,standardFontDataUrl:pdfBase+'standard_fonts/',wasmUrl:pdfBase+'wasm/'}).promise;
}
export async function pageCount(file){
  sizeGuard([file]);const p=await pdfLib();const doc=await p.PDFDocument.load(await bytes(file));return doc.getPageCount();
}
async function editPDF(file,action,ranges){
  const p=await pdfLib(),source=await p.PDFDocument.load(await bytes(file));
  const n=source.getPageCount(),selected=parsePages(ranges,n),set=new Set(selected);
  const indices=action==='keep'?selected:Array.from({length:n},(_,i)=>i).filter(i=>!set.has(i));
  if(!indices.length)throw Error('El PDF resultante debe tener al menos una página.');
  const target=await p.PDFDocument.create();
  for(const page of await target.copyPages(source,indices))target.addPage(page);
  return output(pdfBlob(await target.save()),basename(file)+'-'+(action==='keep'?'extraido':'editado')+'.pdf');
}
async function jpegToPDF(files,progress){
  const p=await pdfLib(),doc=await p.PDFDocument.create();
  for(let i=0;i<files.length;i++){
    progress('Procesando imagen '+(i+1)+' de '+files.length+'…');
    const pic=await doc.embedJpg(await bytes(files[i]));
    const landscape=pic.width>pic.height, w=landscape?841.89:595.28,h=landscape?595.28:841.89;
    const page=doc.addPage([w,h]),scale=Math.min((w-24)/pic.width,(h-24)/pic.height),pw=pic.width*scale,ph=pic.height*scale;
    page.drawImage(pic,{x:(w-pw)/2,y:(h-ph)/2,width:pw,height:ph});
  }
  return output(pdfBlob(await doc.save()),basename(files[0])+'.pdf');
}
async function pdfToJPEG(file,progress){
  const pdf=await readPdf(file);try{
    if(pdf.numPages>200)throw Error('Dividí el PDF en bloques de hasta 200 páginas.');
    const zip=pdf.numPages>1?new (await zipLib())():null;
    let single;
    for(let i=1;i<=pdf.numPages;i++){
      progress('Renderizando página '+i+' de '+pdf.numPages+'…');
      const page=await pdf.getPage(i);const base=page.getViewport({scale:1});
      const viewport=page.getViewport({scale:Math.min(2.5,4000/Math.max(base.width,base.height))});
      const canvas=document.createElement('canvas');canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
      await page.render({canvas,viewport,background:'#ffffff'}).promise;
      const blob=await new Promise((res,rej)=>canvas.toBlob(b=>b?res(b):rej(Error('No se pudo crear JPEG.')),'image/jpeg',0.92));
      if(zip)zip.file('pagina-'+String(i).padStart(3,'0')+'.jpg',await blob.arrayBuffer());else single=blob;
      canvas.width=canvas.height=1;page.cleanup();
    }
    return zip?output(await zip.generateAsync({type:'blob'}),basename(file)+'-JPEG.zip'):output(single,basename(file)+'.jpg');
  }finally{await pdf.destroy();}
}
async function pdfToWord(file,progress){
  const D=await docxLib(),pdf=await readPdf(file);
  try{
    if(pdf.numPages>200)throw Error('Dividí el PDF en bloques de hasta 200 páginas.');
    const children=[];let any=false;
    for(let i=1;i<=pdf.numPages;i++){
      progress('Leyendo página '+i+' de '+pdf.numPages+'…');
      const page=await pdf.getPage(i),content=await page.getTextContent();let lines=[],line='';
      for(const item of content.items){
        if(typeof item.str!=='string')continue;
        line+=(line&&!line.endsWith(' ')&&!item.str.startsWith(' ')?' ':'')+item.str;
        if(item.hasEOL){lines.push(line);line='';}
      }
      if(line)lines.push(line);
      if(lines.some(s=>s.trim()))any=true;
      if(!lines.length)lines=[''];
      for(let j=0;j<lines.length;j++)children.push(new D.Paragraph({text:lines[j],pageBreakBefore:i>1&&j===0}));
      page.cleanup();
    }
    if(!any)throw Error('Este PDF no contiene texto seleccionable. Los escaneos requieren OCR.');
    return output(await D.Packer.toBlob(new D.Document({sections:[{children}]})),basename(file)+'.docx');
  }finally{await pdf.destroy();}
}
async function wordToPdf(file,progress){
  const M=await mammothLib(),P=await pdfLib();progress('Leyendo el documento…');
  const text=(await M.extractRawText({arrayBuffer:await file.arrayBuffer()})).value;
  if(!text.trim())throw Error('El archivo no contiene texto convertible.');
  const doc=await P.PDFDocument.create(),font=await doc.embedFont(P.StandardFonts.Helvetica);
  const w=595.28,h=841.89,margin=50,fontSize=11,lineHeight=16;
  let page=doc.addPage([w,h]),y=h-margin;
  const put=line=>{if(y<margin){page=doc.addPage([w,h]);y=h-margin;}if(line)page.drawText(line,{x:margin,y,size:fontSize,font});y-=lineHeight;};
  // StandardFonts no cubre todos los alfabetos: avisar en vez de perder caracteres.
  for(const raw of text.replace(/\r/g,'').split('\n')){
    let line='';const para=raw.replace(/\t/g,'    ').replace(/[\u2011\u202f]/g,' ');
    for(const word of para.split(/\s+/)){
      let next=line?line+' '+word:word;
      if(font.widthOfTextAtSize(next,fontSize)<=w-2*margin){line=next;continue}
      if(line)put(line);line='';
      for(const c of word){if(font.widthOfTextAtSize(line+c,fontSize)>w-2*margin){put(line);line='';}line+=c}
    }
    put(line);
  }
  return output(pdfBlob(await doc.save()),basename(file)+'.pdf');
}
export async function convert(kind,files,options,onProgress=()=>{}){
  sizeGuard(files);onProgress('Preparando herramientas…');
  if(kind==='edit')return editPDF(files[0],options.action,options.pages);
  if(kind==='jpg-pdf')return jpegToPDF(files,onProgress);
  if(kind==='pdf-jpg')return pdfToJPEG(files[0],onProgress);
  if(kind==='pdf-word')return pdfToWord(files[0],onProgress);
  if(kind==='word-pdf')return wordToPdf(files[0],onProgress);
  throw Error('Herramienta desconocida.');
}
