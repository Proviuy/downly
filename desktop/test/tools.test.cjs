const test=require('node:test'),assert=require('node:assert/strict');
test('PDF page ranges: inclusive, no duplicates, bounds checked',async()=>{
 global.window={};
 const {parsePages}=await import('../../tools-engine.mjs');
 assert.deepEqual(parsePages('1, 3-5, 3',5),[0,2,3,4]);
 assert.throws(()=>parsePages('1-9',5));
 assert.throws(()=>parsePages('0',5));
 assert.throws(()=>parsePages('5-3',5));
 assert.throws(()=>parsePages('a',5));
 delete global.window;
});
