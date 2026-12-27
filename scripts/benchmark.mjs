// Measure graph construction and geometry only. Never report these timings as FPS.
import assert from 'node:assert/strict';
import {group,connections} from '../src/analysis.mjs';
import {districts} from '../src/performance.mjs';
import {layout} from '../src/city.mjs';
import {analyzeSource} from '../src/intelligence.mjs';
import {readFileSync} from 'node:fs';

const files=Array.from({length:100000},(_,i)=>({path:'module-'+(i%200)+'/file-'+i+'.js',size:(i%1024+1)*24}));
const sources=['analysis','app','city','intelligence','motion','performance','replay','repository','studio','views']
  .map(name=>[name+'.mjs',readFileSync(new URL('../src/'+name+'.mjs',import.meta.url),'utf8')]);
const paths=new Set(sources.map(([name])=>name));
function bench(name,fn){
  const results=[];
  for(let i=0;i<6;i++){
    const start=performance.now();
    fn();
    if(i)results.push(performance.now()-start);
  }
  console.log(name,results.sort((a,b)=>a-b)[2].toFixed(1)+' ms median, five warm runs');
}
let visible;
bench('100,000 synthetic paths, indexing through layout',()=>{
  connections(files);
  const {lots}=layout(districts(group(files),files[600]));
  visible=lots.length;
  assert.ok(visible<=1200);
  assert.equal(lots.reduce((sum,l)=>sum+(l.file.members?.length||1),0),100000);
});
console.log(visible+' rendered lots');
bench('10 CodeAtlas modules, AST and fingerprints',()=>{
  for(const [name,source] of sources)assert.equal(analyzeSource(name,source,paths).parser,'Acorn');
});
