const test=require('node:test');
const assert=require('node:assert/strict');
const {validateURL,ensureAccessible,formatsFor,insideFolder}=require('../lib/formats.cjs');
test('detects supported individual video links without tracking',()=>{
 const urls=['https://www.youtube.com/watch?v=example&list=no','https://www.tiktok.com/@example/video/1234','https://www.instagram.com/reel/abc_123/','https://x.com/example/status/123','https://www.twitch.tv/videos/123','https://kick.com/example/clips/clip_abc'];
 for(const u of urls)assert.ok(validateURL(u).platform);
 assert.equal(validateURL(urls[0]).url,'https://www.youtube.com/watch?v=example');
});
test('rejects arbitrary hosts, channels, credentials and music subdomain',()=>{
 for(const u of ['https://youtube.com.evil.test/watch?v=x','https://127.0.0.1/a','https://a:b@www.youtube.com/watch?v=x','https://www.youtube.com/playlist?list=abc','https://music.youtube.com/watch?v=x','http://www.youtube.com/watch?v=x']){
  assert.throws(()=>validateURL(u));
 }
});
test('selects available video formats, merges audio only when possible, excludes DRM',()=>{
 const info={formats:[
  {format_id:'18',vcodec:'avc1.123',acodec:'mp4a',ext:'mp4',height:360,fps:30},
  {format_id:'137',vcodec:'avc1',acodec:'none',ext:'mp4',height:1080,fps:30},
  {format_id:'299',vcodec:'avc1',acodec:'none',ext:'mp4',height:1080,fps:60,tbr:9000},
  {format_id:'140',vcodec:'none',acodec:'mp4a',ext:'m4a',abr:128},
  {format_id:'drm',vcodec:'avc1',acodec:'mp4a',ext:'mp4',height:2160,has_drm:true}
 ]};
 assert.deepEqual(formatsFor(info,true).map(x=>x.engineId),['299+140','18']);
 assert.deepEqual(formatsFor(info,false).map(x=>x.engineId),[]);
 const result=formatsFor(info,true);
 assert.deepEqual(result.map(x=>x.label),['1080p · MP4 · 60 fps','360p · MP4 · 60 fps']);
 assert.deepEqual(result.map(x=>x.converted),[false,true]);
 assert.throws(()=>ensureAccessible({availability:'private'}));
 assert.throws(()=>ensureAccessible({is_live:true}));
});
test('does not accept files outside download folder',()=>{
 const temp=require('node:os').tmpdir();
 assert.ok(insideFolder(temp,require('node:path').join(temp,'movie.mp4')));
 assert.ok(!insideFolder(temp,require('node:path').join(temp,'..','movie.mp4')));
});

