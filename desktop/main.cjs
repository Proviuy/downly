'use strict';
const {app,BrowserWindow,screen,ipcMain,dialog,shell,clipboard}=require('electron');
const fs=require('node:fs');
const path=require('node:path');
const {spawn}=require('node:child_process');
const {randomUUID}=require('node:crypto');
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
function runEngine(args,{timeout=90000,jobType,onLine}={}){
  if(active) return Promise.reject(new Error('Hay otra operación en curso.'));
  if(!engineAvailable())return Promise.reject(new Error('Falta el motor de descargas en esta instalación.'));
  return new Promise((resolve,reject)=>{
    const child=spawn(engine(),[...baseArgs(),...args],{windowsHide:true,shell:false,stdio:['ignore','pipe','pipe']});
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
      if(code!==0)return reject(new Error('La plataforma no entregó un archivo compatible. Puede requerir un acceso no permitido o haber cambiado su servicio.'));
      resolve(out);
    });
  });
}
function safeThumb(raw){try{const u=new URL(raw);return u.protocol==='https:'&&!u.username&&!u.password?u.href:'';}catch{return '';}}
function publicInfo(info,platform,token,variants){
  return {token,platform,title:String(info.title||'Video').slice(0,300),uploader:String(info.uploader||'').slice(0,180),duration:Math.max(0,Number(info.duration)||0),thumbnail:safeThumb(info.thumbnail),formats:variants.map(({id,label,ext,height})=>({id,label,ext,height}))};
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
  win.loadFile(path.join(__dirname,'ui','index.html')).catch(()=>{if(process.argv.includes('--smoke-test'))app.exit(1);});
  if(process.argv.includes('--smoke-test')){
    win.webContents.once('did-finish-load',async()=>{
      try {
        const check=await win.webContents.executeJavaScript("Boolean(window.downly && document.getElementById('desktop-shell') && document.getElementById('dl-download') && document.querySelectorAll('.dl-tab').length===6 && getComputedStyle(document.getElementById('desktop-shell')).borderRadius==='20px')");
        if(!check||!engineAvailable()||!canMerge())throw new Error('No se pudo verificar la interfaz o los motores.');
        app.exit(0);
      }catch(err){console.error(err);app.exit(1);}
    });
    setTimeout(()=>app.exit(1),20000).unref();
  }
}

app.whenReady().then(()=>{
  folder=app.getPath('downloads');
  register('clipboard',()=>clipboard.readText());
  register('state',()=>({folder,engineReady:engineAvailable(),mergeReady:canMerge()}));
  register('choose-folder',async()=>{
    if(active)return folder;
    const result=await dialog.showOpenDialog(win,{title:'Elegí dónde guardar los videos',defaultPath:folder,properties:['openDirectory','createDirectory']});
    if(!result.canceled&&result.filePaths[0])folder=result.filePaths[0];return folder;
  });
  register('inspect',async(raw,authorized)=>{
    if(authorized!==true)throw new Error('Confirmá que tenés autorización para guardar el video.');
    if(active)throw new Error('Esperá a que termine la operación anterior.');
    lookup=null;
    const request=validateURL(raw);
    const out=await runEngine(['--dump-single-json','--skip-download','--',request.url],{jobType:'inspect',timeout:90000});
    let info;try{info=ensureAccessible(JSON.parse(out));}catch(err){if(err instanceof SyntaxError)throw new Error('No se pudo leer la información del video.');throw err;}
    const variants=formatsFor(info,canMerge()).map(v=>({...v,id:randomUUID()}));
    if(!variants.length)throw new Error('No hay calidades de video y audio compatibles para este enlace.');
    const token=randomUUID();lookup={token,url:request.url,formats:new Map(variants.map(v=>[v.id,v]))};
    return publicInfo(info,request.platform,token,variants);
  });
  register('download',async(token,selection,authorized)=>{
    if(authorized!==true)throw new Error('Confirmá que tenés autorización para guardar el video.');
    if(!lookup||lookup.token!==token||!lookup.formats.has(selection))throw new Error('La selección ya no está disponible. Volvé a buscar el video.');
    const selected=lookup.formats.get(selection);
    if(selected.merge&&!canMerge())throw new Error('Esta calidad requiere FFmpeg.');
    const dest=folder;
    if(!fs.existsSync(dest)||!fs.statSync(dest).isDirectory())throw new Error('La carpeta de descarga no está disponible.');
    let saved='';
    const args=['--format',selected.engineId,'--windows-filenames','--no-overwrites','--no-simulate','--no-playlist','--newline','--progress',
      '--progress-template','download:DOWNLY_PROGRESS:%(progress._percent_str)s|%(progress._speed_str)s|%(progress._eta_str)s',
      '--print','after_move:DOWNLY_FILE:%(filepath)s','--output',path.join(dest,'%(title).120B [%(id)s].%(ext)s')];
    if(selected.merge)args.push('--merge-output-format',selected.ext);
    args.push('--',lookup.url);
    notify({state:'preparing',percent:0});
    await runEngine(args,{jobType:'download',timeout:60*60*1000,onLine(line){
      if(line.startsWith('DOWNLY_FILE:'))saved=line.slice(12).trim();
      if(line.startsWith('DOWNLY_PROGRESS:')){
        const [percent,speed,eta]=line.slice(16).split('|');
        const n=Number.parseFloat(percent);
        if(Number.isFinite(n))notify({state:'downloading',percent:Math.max(0,Math.min(100,n)),speed:(speed||'').trim(),eta:(eta||'').trim()});
      }
    }});
    if(saved&&insideFolder(dest,saved)&&fs.existsSync(saved)){
      notify({state:'done',percent:100});
      return {filename:displayName(saved),folder:dest};
    }
    throw new Error('No se pudo confirmar que el archivo se guardara. Revisá la carpeta seleccionada.');
  });
  register('cancel',()=>{if(active){active.cancelled=true;stopChild(active.child);return true;}return false;});
  register('open-folder',async()=>{if(!fs.existsSync(folder))return false;const error=await shell.openPath(folder);return !error;});
  ipcMain.on('downly:minimize',e=>{assertSender(e);win.minimize();});
  ipcMain.on('downly:close',e=>{assertSender(e);win.close();});
  createWindow();app.on('activate',()=>{if(!win)createWindow();});
});
app.on('window-all-closed',()=>{if(process.platform!=='darwin')app.quit();});
