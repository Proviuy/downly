'use strict';
const fs=require('node:fs'),path=require('node:path');
const root=__dirname;
const iconsDir=path.join(root,'ui','assets','icons');
fs.mkdirSync(iconsDir,{recursive:true});
for(const name of ['youtube','tiktok','instagram','x','twitch','kick']){
 fs.copyFileSync(path.join(root,'node_modules','simple-icons','icons',name+'.svg'),path.join(iconsDir,name+'.svg'));
}
fs.writeFileSync(path.join(root,'build','icon.png'),Buffer.from(fs.readFileSync(path.join(root,'build','icon.png.b64'),'utf8'),'base64'));
