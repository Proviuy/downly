'use strict';
const fs=require('node:fs'),path=require('node:path');
const root=__dirname;
const iconsDir=path.join(root,'ui','assets','icons');
fs.mkdirSync(iconsDir,{recursive:true});
for(const name of ['youtube','tiktok','instagram','x','twitch','kick']){
 fs.copyFileSync(path.join(root,'node_modules','simple-icons','icons',name+'.svg'),path.join(iconsDir,name+'.svg'));
}
fs.writeFileSync(path.join(root,'build','icon.png'),Buffer.from(fs.readFileSync(path.join(root,'build','icon.png.b64'),'utf8'),'base64'));


// La web y escritorio usan las mismas herramientas; los paquetes se copian localmente para uso sin conexión.
const vendor=path.join(root,'ui','vendor');fs.mkdirSync(vendor,{recursive:true});
for(const name of ['tools-panel.css','tools-panel.js','tools-engine.mjs'])fs.copyFileSync(path.join(root,'..',name),path.join(root,'ui',name));
const dep=(name,...parts)=>path.join(root,'node_modules',name,...parts);
const copy=(pkg,src,dest)=>fs.copyFileSync(dep(pkg,...src.split('/')),path.join(vendor,dest));
copy('pdf-lib','dist/pdf-lib.min.js','pdf-lib.min.js');
copy('docx','dist/index.iife.js','docx.iife.js');
copy('mammoth','mammoth.browser.min.js','mammoth.browser.min.js');
copy('jszip','dist/jszip.min.js','jszip.min.js');
const pdfDir=path.join(vendor,'pdfjs');fs.mkdirSync(path.join(pdfDir,'build'),{recursive:true});
for(const name of ['pdf.mjs','pdf.worker.mjs'])fs.copyFileSync(dep('pdfjs-dist','build',name),path.join(pdfDir,'build',name));
for(const folder of ['cmaps','standard_fonts','wasm','iccs'])if(fs.existsSync(dep('pdfjs-dist',folder)))fs.cpSync(dep('pdfjs-dist',folder),path.join(pdfDir,folder),{recursive:true});
const licenses=path.join(vendor,'licenses');fs.mkdirSync(licenses,{recursive:true});
for(const pkg of ['pdf-lib','pdfjs-dist','docx','mammoth','jszip'])for(const file of fs.readdirSync(dep(pkg)).filter(n=>/^licen[sc]e|^notice/i.test(n))){const source=dep(pkg,file);if(fs.statSync(source).isFile())fs.copyFileSync(source,path.join(licenses,pkg+'-'+file));}
