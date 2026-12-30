'use strict';
const {contextBridge, ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('downly',Object.freeze({
  paste:()=>ipcRenderer.invoke('downly:clipboard'),
  state:()=>ipcRenderer.invoke('downly:state'),
  chooseFolder:()=>ipcRenderer.invoke('downly:choose-folder'),
  inspect:(url,authorized)=>ipcRenderer.invoke('downly:inspect',url,authorized),
  download:(token,selection,authorized)=>ipcRenderer.invoke('downly:download',token,selection,authorized),
  cancel:()=>ipcRenderer.invoke('downly:cancel'),
  openFolder:()=>ipcRenderer.invoke('downly:open-folder'),
  minimize:()=>ipcRenderer.send('downly:minimize'),
  close:()=>ipcRenderer.send('downly:close'),
  onProgress:(callback)=>{
    const listener=(_event,data)=>callback(data);
    ipcRenderer.on('downly:progress',listener);
    return ()=>ipcRenderer.removeListener('downly:progress',listener);
  }
}));
