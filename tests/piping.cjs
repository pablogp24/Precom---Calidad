const assert=require('node:assert/strict');
global.window=global;
require('../piping.js');
(async()=>{
for(const [v,x] of [['DN100',0],['1 1/2"',1.5],['1/4',.25],['3/0',0],['4"',4],['1½',1.5]])assert.equal(fcInches(v),x)
const data=Array.from({length:2512},(_,i)=>({id:2512-i}));
let sb={from(){let n=Infinity;return {select(){return this},eq(){return this},order(){return this},limit(){return this},lt(k,v){n=v;return this},then(fn){fn({data:data.filter(x=>x.id<n).slice(0,417)})}}}};
assert.deepEqual(await fcReadPiping(sb,'test','test'),data)
const j={__joint:'1',__line:'A',__spool:'3',__iso:'ISO-1'};
assert.equal(fcCombine([j],[j]).length,1)
assert.equal(fcCombine([j],[{...j,__iso:'ISO-2'}]).length,2)
console.log('OK')
})()
