'use strict';
const {app,BrowserWindow,screen,ipcMain,dialog,shell,clipboard,protocol,net,nativeTheme}=require('electron');
const fs=require('node:fs');
const path=require('node:path');
const {spawn}=require('node:child_process');
const {randomUUID}=require('node:crypto');
const {pathToFileURL}=require('node:url');
protocol.registerSchemesAsPrivileged([{scheme:'downly',privileges:{standard:true,secure:true,supportFetchAPI:true,corsEnabled:true,stream:true,codeCache:true}}]);
nativeTheme.themeSource='dark';
const {validateURL,ensureAccessible,formatsFor,insideFolder,displayName}=require('./lib/formats.cjs');

let win=null,folder=null,lookup=null,active=null;
const toolsDir=app.isPackaged?path.join(process.resourcesPath,'tools'):path.join(__dirname,'tools');
const bin=(name)=>path.join(toolsDir,process.platform==='win32'?name+'.exe':name);
const engine=()=>bin('yt-dlp');
const engineAvailable=()=>fs.existsSync(engine());
const canMerge=()=>fs.existsSync(bin('ffmpeg'))&&fs.existsSync(bin('ffprobe'));
function assertSender(e){if(!win||e.sender!==win.webContents||e.senderFrame?.url!==win.webContents.getURL())throw new Error('Solicitud inválida.');}
function notify(data){if(win&&!win.isDestroyed())win.webContents.send('downly:progress',data);}
function baseArgs(){
  const args=['--ignore-config','--no-cache-dir','--no-playlist','--no-colors','--socket-timeout','20','--retries','1','--extractor-retries','1','--no-warnings','--use-extractors','default,-generic'];
  if(canMerge())args.push('--ffmpeg-location',toolsDir);
  if(fs.existsSync(bin('node')))args.push('--js-runtimes','node:'+bin('node'));
  return args;
}
function stopChild(child){
  if(!child||child.exitCode!==null)return;
  if(process.platform==='win32'&&child.pid){
    const killer=spawn('taskkill.exe',['/PID',String(child.pid),'/T','/F'],{windowsHide:true,stdio:'ignore',shell:false});
    killer.on('error',()=>child.kill());
  }else child.kill();
}
function runProcess(executable,args,{timeout=90000,jobType,onLine,errorMessage='La operación no se pudo completar.'}={}){
  if(active) return Promise.reject(new Error('Hay otra operación en curso.'));
  if(!fs.existsSync(executable))return Promise.reject(new Error('Falta un componente en esta instalación.'));
  return new Promise((resolve,reject)=>{
    const child=spawn(executable,args,{windowsHide:true,shell:false,stdio:['ignore','pipe','pipe']});
    const job={child,cancelled:false,type:jobType};active=job;
    let out='',stderr='',pending='',failure=null;
    const timer=setTimeout(()=>{failure=new Error('La operación superó el tiempo permitido.');stopChild(child);},timeout);
    child.stdout.setEncoding('utf8');child.stderr.setEncoding('utf8');
    child.stdout.on('data',chunk=>{
      out+=chunk;if(out.length>24*1024*1024){failure=new Error('Respuesta demasiado grande.');stopChild(child);return;}
      if(onLine){pending+=chunk;let i;while((i=pending.indexOf('\n'))>=0){onLine(pending.slice(0,i).trim());pending=pending.slice(i+1);}}
    });
    child.stderr.on('data',chunk=>{stderr=(stderr+chunk).slice(-4000);});
    child.on('error',err=>{failure=err;});
    child.on('close',(code)=>{
      clearTimeout(timer);if(active===job)active=null;
      if(onLine&&pending.trim())onLine(pending.trim());
      if(job.cancelled)return reject(new Error('Operación cancelada.'));
      if(failure)return reject(failure);
      if(code!==0)return reject(new Error(errorMessage));
      resolve(out);
    });
  });
}
function runEngine(args,opts={}){return runProcess(engine(),[...baseArgs(),...args],{...opts,errorMessage:'La plataforma no entregó un archivo compatible. Puede requerir un acceso no permitido o haber cambiado su servicio.'});}
function exact60(rate){
  const [a,b='1']=String(rate||'').split('/').map(Number);return Number.isFinite(a)&&Number(b)>0&&Math.abs(a/Number(b)-60)<0.0001;
}
function safeFilename(title){
  const name=String(title||'Video').replace(/[<>:"/\\|?*\x00-\x1f]/g,'_').replace(/[. ]+$/g,'').slice(0,110).trim()||'Video';
  return /^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:\.|$)/i.test(name)?'Video '+name:name;
}
function usableDestination(folder,name){
  let candidate=path.join(folder,name+'.mp4'),n=2;
  while(fs.existsSync(candidate))candidate=path.join(folder,name+' ('+(n++)+').mp4');
  return candidate;
}
async function convertVideo(input,output){
  const metadata=JSON.parse(await runProcess(bin('ffprobe'),['-v','error','-show_streams','-show_format','-of','json',input],{jobType:'probe'}));
  const video=metadata.streams.find(x=>x.codec_type==='video'),audio=metadata.streams.find(x=>x.codec_type==='audio');
  if(!video)throw Error('No se encontró una pista de video.');
  const duration=Number(metadata.format?.duration)||Number(video.duration)||0;
  const copyVideo=video.codec_name==='h264'&&exact60(video.avg_frame_rate)&&exact60(video.r_frame_rate);
  const base=['-hide_banner','-nostdin','-y','-i',input,'-map','0:v:0','-map','0:a:0?'];
  const sound=audio?.codec_name==='aac'?['-c:a','copy']:['-c:a','aac','-b:a','192k'];
  const encoders=copyVideo?'':await runProcess(bin('ffmpeg'),['-hide_banner','-encoders'],{jobType:'encoders'});
  const choices=copyVideo?[['-c:v','copy']]:[
    ...(encoders.includes('libx264 ')?[['-c:v','libx264','-preset','veryfast','-crf','20']]:[]),
    ...(encoders.includes('libopenh264 ')?[['-c:v','libopenh264','-b:v',String(Math.max(1200000,Math.min(24000000,(video.width||1280)*(video.height||720)*8)))]]:[]),
    ['-c:v','mpeg4','-q:v','3']
  ];
  for(const [idx,codec] of choices.entries()){
    const options=copyVideo?codec:[...codec,'-vf','fps=60,pad=ceil(iw/2)*2:ceil(ih/2)*2','-pix_fmt','yuv420p','-r','60'];
    try{
      await runProcess(bin('ffmpeg'),[...base,...options,...sound,'-movflags','+faststart','-progress','pipe:1','-nostats',output],
        {jobType:'convert',timeout:60*60*1000,errorMessage:'No se pudo convertir a MP4 a 60 fps.',onLine(line){
          if(line.startsWith('out_time_us=')&&duration>0){let n=Number(line.slice(12));if(Number.isFinite(n))notify({state:'converting',percent:Math.max(0,Math.min(99,n/1000000/duration*100))});}
        }});
      const result=JSON.parse(await runProcess(bin('ffprobe'),['-v','error','-select_streams','v:0','-show_entries','stream=avg_frame_rate','-of','json',output],{jobType:'probe'}));
      if(!exact60(result.streams?.[0]?.avg_frame_rate))throw Error('El archivo no quedó a 60 fps.');
      return;
    }catch(err){if(err.message==='Operación cancelada.'||idx===choices.length-1)throw err;fs.rmSync(output,{force:true});}
  }
}
function safeThumb(raw){try{const u=new URL(raw);return u.protocol==='https:'&&!u.username&&!u.password?u.href:'';}catch{return '';}}
function publicInfo(info,platform,token,variants){
  return {token,platform,title:String(info.title||'Video').slice(0,300),uploader:String(info.uploader||'').slice(0,180),duration:Math.max(0,Number(info.duration)||0),thumbnail:safeThumb(info.thumbnail),formats:variants.map(({id,label,ext,height,converted})=>({id,label,ext,height,converted}))};
}
function register(name,fn){ipcMain.handle('downly:'+name,(e,...args)=>{assertSender(e);return fn(...args);});}

function createWindow(){
  const area=screen.getPrimaryDisplay().workAreaSize;
  const width=Math.min(930,Math.max(360,area.width-40));
  const height=Math.min(760,Math.max(380,area.height-40));
  win=new BrowserWindow({width,height,frame:false,transparent:true,resizable:false,maximizable:false,fullscreenable:false,hasShadow:true,backgroundColor:'#00000000',show:false,
    title:'Downly · by Provi',icon:path.join(__dirname,'build','icon.png'),webPreferences:{preload:path.join(__dirname,'preload.cjs'),contextIsolation:true,sandbox:true,nodeIntegration:false,webSecurity:true,spellcheck:false}});
  win.webContents.setWindowOpenHandler(()=>({action:'deny'}));
  win.webContents.on('will-navigate',e=>e.preventDefault());
  win.webContents.session.setPermissionRequestHandler((_wc,_permission,cb)=>cb(false));
  win.once('ready-to-show',()=>win?.show());
  win.on('close',e=>{
    if(active){const choice=dialog.showMessageBoxSync(win,{type:'question',buttons:['Seguir trabajando','Cerrar Downly'],defaultId:0,cancelId:0,message:'Hay una operación en curso.',detail:'¿Querés cancelarla y cerrar la aplicación?'});if(choice!==1){e.preventDefault();return;}active.cancelled=true;stopChild(active.child);}
  });
  win.on('closed',()=>{win=null;});
  win.loadURL('downly://app/index.html').catch(()=>{if(process.argv.includes('--smoke-test'))app.exit(1);});
  if(process.argv.includes('--smoke-test')){
    win.webContents.once('did-finish-load',async()=>{
      try {
        const check=await win.webContents.executeJavaScript("Boolean(window.downly && document.getElementById('desktop-shell') && document.getElementById('dl-download') && document.querySelectorAll('.dl-tab').length===6 && getComputedStyle(document.getElementById('desktop-shell')).borderRadius==='20px' && getComputedStyle(document.body).colorScheme==='dark' && document.querySelectorAll('.dl-tool-tab').length===3 && !document.getElementById('dl-permission'))");
        if(!check||!engineAvailable()||!canMerge())throw new Error('No se pudo verificar la interfaz o los motores.');
        const docs=await win.webContents.executeJavaScript(`(async()=>{
          const engine=await import('downly://app/tools-engine.mjs');
          const canvas=document.createElement('canvas');canvas.width=64;canvas.height=48;
          const ctx=canvas.getContext('2d');ctx.fillStyle='#ff5555';ctx.fillRect(0,0,64,48);
          const image=new File([await new Promise(r=>canvas.toBlob(r,'image/jpeg'))],'prueba.jpg',{type:'image/jpeg'});
          const pdf=await engine.convert('jpg-pdf',[image,image],{});
          const file=new File([pdf.blob],'prueba.pdf',{type:'application/pdf'});
          const count=await engine.pageCount(file);
          const edit=await engine.convert('edit',[file],{action:'keep',pages:'1'});
          const extracted=new File([edit.blob],'extraido.pdf',{type:'application/pdf'});
          const jpg=await engine.convert('pdf-jpg',[extracted],{});
          return count===2&&await engine.pageCount(extracted)===1&&jpg.blob.size>0&&jpg.name.endsWith('.jpg');
        })()`);
        if(!docs)throw Error('Falló la prueba de herramientas PDF.');
        const work=fs.mkdtempSync(path.join(app.getPath('temp'),'downly-smoke-'));
        try{
          const raw=path.join(work,'source.mp4'),out=path.join(work,'out.mp4');
          await runProcess(bin('ffmpeg'),['-hide_banner','-nostdin','-y','-f','lavfi','-i','testsrc2=size=160x120:rate=30','-t','1','-c:v','mpeg4',raw],{jobType:'smoke'});
          await convertVideo(raw,out);
          if(!fs.existsSync(out))throw new Error('Falló la prueba de MP4 a 60 fps.');
        }finally{fs.rmSync(work,{recursive:true,force:true});}

        app.exit(0);
      }catch(err){console.error(err);app.exit(1);}
    });
    setTimeout(()=>app.exit(1),90000).unref();
  }
}

app.whenReady().then(()=>{
  const uiRoot=path.join(__dirname,'ui');
  protocol.handle('downly',async request=>{
    try{const u=new URL(request.url);if(u.hostname!=='app')return new Response('Not found',{status:404});
      const file=path.resolve(uiRoot,'.'+decodeURIComponent(u.pathname));
      if(!insideFolder(uiRoot,file)||!fs.existsSync(file)||!fs.statSync(file).isFile())return new Response('Not found',{status:404});
      const response=await net.fetch(pathToFileURL(file).href);
      if(/\.m?js$/i.test(file)){const headers=new Headers(response.headers);headers.set('Content-Type','text/javascript; charset=utf-8');return new Response(response.body,{status:response.status,headers});}
      return response;
    }catch{return new Response('Not found',{status:404});}
  });
  folder=app.getPath('downloads');
  register('clipboard',()=>clipboard.readText());
  register('state',()=>({folder,engineReady:engineAvailable(),mergeReady:canMerge()}));
  register('choose-folder',async()=>{
    if(active)return folder;
    const result=await dialog.showOpenDialog(win,{title:'Elegí dónde guardar los videos',defaultPath:folder,properties:['openDirectory','createDirectory']});
    if(!result.canceled&&result.filePaths[0])folder=result.filePaths[0];return folder;
  });
  register('inspect',async(raw)=>{
    if(active)throw new Error('Esperá a que termine la operación anterior.');
    lookup=null;
    const request=validateURL(raw);
    const out=await runEngine(['--dump-single-json','--skip-download','--',request.url],{jobType:'inspect',timeout:90000});
    let info;try{info=ensureAccessible(JSON.parse(out));}catch(err){if(err instanceof SyntaxError)throw new Error('No se pudo leer la información del video.');throw err;}
    const variants=formatsFor(info,canMerge()).map(v=>({...v,id:randomUUID()}));
    if(!variants.length)throw new Error('No hay calidades de video y audio compatibles para este enlace.');
    const token=randomUUID();lookup={token,url:request.url,title:info.title,formats:new Map(variants.map(v=>[v.id,v]))};
    return publicInfo(info,request.platform,token,variants);
  });
  register('download',async(token,selection)=>{
    if(active)throw new Error('Hay otra operación en curso.');
    if(!lookup||lookup.token!==token||!lookup.formats.has(selection))throw new Error('La selección ya no está disponible. Volvé a buscar el video.');
    if(!canMerge())throw new Error('Falta FFmpeg para convertir a MP4 a 60 fps.');
    const selected=lookup.formats.get(selection),dest=folder,title=safeFilename(lookup.title);
    if(!fs.existsSync(dest)||!fs.statSync(dest).isDirectory())throw new Error('La carpeta de descarga no está disponible.');
    const work=fs.mkdtempSync(path.join(dest,'.downly-'));
    let saved='';
    try{
      const args=['--format',selected.engineId,'--windows-filenames','--no-overwrites','--no-simulate','--no-playlist','--newline','--progress',
        '--progress-template','download:DOWNLY_PROGRESS:%(progress._percent_str)s|%(progress._speed_str)s|%(progress._eta_str)s',
        '--print','after_move:DOWNLY_FILE:%(filepath)s','--output',path.join(work,'source.%(ext)s')];
      if(selected.merge)args.push('--merge-output-format','mkv');
      args.push('--',lookup.url);
      notify({state:'preparing',percent:0});
      await runEngine(args,{jobType:'download',timeout:60*60*1000,onLine(line){
        if(line.startsWith('DOWNLY_FILE:'))saved=line.slice(12).trim();
        if(line.startsWith('DOWNLY_PROGRESS:')){
          const [percent,speed,eta]=line.slice(16).split('|');const n=Number.parseFloat(percent);
          if(Number.isFinite(n))notify({state:'downloading',percent:Math.max(0,Math.min(100,n)),speed:(speed||'').trim(),eta:(eta||'').trim()});
        }
      }});
      if(!saved||!insideFolder(work,saved)||!fs.existsSync(saved))throw new Error('No se pudo confirmar que el video se guardara.');
      notify({state:'converting',percent:0});
      const converted=path.join(work,'final.mp4');await convertVideo(saved,converted);
      const result=usableDestination(dest,title);fs.renameSync(converted,result);
      notify({state:'done',percent:100});return {filename:displayName(result),folder:dest};
    }finally{fs.rmSync(work,{recursive:true,force:true});}
  });
  register('cancel',()=>{if(active){active.cancelled=true;stopChild(active.child);return true;}return false;});
  register('open-folder',async()=>{if(!fs.existsSync(folder))return false;const error=await shell.openPath(folder);return !error;});
  ipcMain.on('downly:minimize',e=>{assertSender(e);win.minimize();});
  ipcMain.on('downly:close',e=>{assertSender(e);win.close();});
  createWindow();app.on('activate',()=>{if(!win)createWindow();});
});
app.on('window-all-closed',()=>{if(process.platform!=='darwin')app.quit();});

