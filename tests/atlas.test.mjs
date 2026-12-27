import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {deflateRawSync} from 'node:zlib';
import {inspect,resolve,group,connections,diff,lang,parseRepo} from '../src/analysis.mjs';
import {localRepo,folderRepo,zipRepo,demo,scan,remote,revision,readText} from '../src/repository.mjs';
import {layout} from '../src/city.mjs';

const snapshot=()=>demo(JSON.parse(readFileSync(new URL('../data/packetforge.json',import.meta.url))));
const signal=()=>new AbortController().signal;
test('GitHub URLs reduce to an owner and repository, without extra URL components',()=>{
  assert.equal(parseRepo('  https://github.com/Org/project.git/  '),'Org/project');
  assert.equal(parseRepo('user/code-atlas'),'user/code-atlas');
  for(const value of ['https://example.org/me/repo','x/..','one','org/repo/issues','user/repo?key=1','name/%23','owner/.git'])assert.throws(()=>parseRepo(value));
});
test('relative resolution uses the caller directory, index modules and TS aliases',()=>{
  const set=new Set(['src/lib/index.js','src/index.ts','src/lib/view.tsx']);
  assert.equal(resolve('src/app.js','./lib',set),'src/lib/index.js');
  assert.equal(resolve('src/app.js','./lib/view',set),'src/lib/view.tsx');
  assert.equal(resolve('src/lib/index.js','../index.js',set),'src/index.ts');
  assert.equal(resolve('src/lib/index.js','../../../src/index.ts',set),undefined);
  assert.equal(lang('constructor'),'Other');
});
test('public and local JS links are unique and include possible function calls',()=>{
  const paths=new Set(['app.js','lib.ts','lib2.ts','lib3.ts']);
  const f={path:'app.js',stats:inspect('app.js',"// import './lib3'\nimport {run} from './lib'\nrequire('./lib')\nimport('./lib2')\nrun()",paths)};
  const to={path:'lib.ts',stats:inspect('lib.ts','export function run() {if(test) return 1}\n',paths)};
  const other={path:'lib2.ts'};
  connections([f,to,other]);
  assert.deepEqual(f.out,[to,other]);assert.equal(to.in[0],f);assert.deepEqual(f.links[0].used,['run']);
  assert.equal(to.stats.score,2);assert.equal(to.stats.lines,1);
});
test('HTML, CSS and Python references resolve against the project',()=>{
  const paths=new Set(['styles/home.css','img/cover.svg','lib/__init__.py','logic.py']);
  assert.deepEqual(inspect('index.html','<link href="styles/home.css?v=3">',paths).refs,['styles/home.css']);
  assert.deepEqual(inspect('styles/home.css','a{background:url(../img/cover.svg)}',paths).refs,['img/cover.svg']);
  assert.deepEqual(inspect('app.py','import lib\nfrom logic import run',paths).refs,['lib/__init__.py','logic.py']);
});
test('snapshot deltas reconstruct all 12 commits and the expected import graph',()=>{
  const data=snapshot(),hist=data.hist;
  assert.deepEqual(hist.map(c=>c.tree.length),[102,99,95,95,95,90,88,82,82,82,82,79]);
  const files=hist[0].tree.map(([path])=>({path,stats:data.stats.get(path)}));
  const paths=connections(files);
  assert.equal(files.reduce((n,f)=>n+f.in.length,0),230);
  assert.equal(paths.get('app.js').out.length,26);
  assert.equal(diff(hist[0].tree,hist[1].tree).size,10);
  assert.equal(diff(hist[1].tree,hist[0].tree).get('core/diagnosis.js'),'removed');
});
test('compare by object id even when file sizes are equal',()=>{
  const older=[['a',1,'x'],['b',3,'z']],newer=[['a',1,'y'],['c',2,'x']];
  assert.deepEqual([...diff(newer,older)],[['a','modified'],['c','added'],['b','removed']]);
});
test('city lots fit inside the district without overlap and all dimensions are finite',()=>{
  for(const n of [1,3,102,3000]){
    const files=Array.from({length:n},(_,i)=>({path:'dir'+(i%29)+'/file'+i+'.js',size:i**2,in:[],out:[]}));
    for(const metric of ['size','lines','score','links']){
      const {blocks,lots}=layout(group(files),metric);
      assert.equal(lots.length,n);
      for(const b of blocks)for(const lot of b.lots){
        assert.ok(Math.abs(lot.x-b.x)+lot.w/2<=b.w/2+1e-6);
        assert.ok(Math.abs(lot.y-b.y)+lot.d/2<=b.d/2+1e-6);
        assert.ok(lot.h>0&&Number.isFinite(lot.h));
        for(const other of b.lots)if(lot!==other)assert.ok(Math.abs(lot.x-other.x)>=(lot.w+other.w)/2||Math.abs(lot.y-other.y)>=(lot.d+other.d)/2);
      }
    }
  }
});
test('local files remain local, common secret and dependency paths are excluded',async t=>{
  t.mock.method(globalThis,'fetch',()=>{throw Error('Unexpected network')});
  const files=['app.js','lib.js','node_modules/x.js','.git/config','.env.local','app.key','../secret'].map(path=>({webkitRelativePath:'project/'+path,size:18,text:async()=>"import './lib.js'"}));
  const repo=folderRepo(files);
  assert.equal(repo.name,'project');
  const nodes=repo.hist[0].tree.map(([path,size])=>({path,size}));
  await scan(repo,nodes,signal(),()=>{});
  assert.deepEqual(nodes.map(f=>f.path),['app.js','lib.js']);
  assert.deepEqual(nodes[0].stats.refs,['lib.js']);assert.equal(globalThis.fetch.mock.callCount(),0);
  assert.throws(()=>localRepo([],'empty'));
});
function fixture(method){
  const file=Buffer.from('project/app.js'),data=Buffer.from('const a = 1\n');
  const packed=method?deflateRawSync(data):data;
  const local=Buffer.alloc(30),central=Buffer.alloc(46),end=Buffer.alloc(22);
  local.writeUInt32LE(0x04034b50);local.writeUInt16LE(file.length,26);
  central.writeUInt32LE(0x02014b50);central.writeUInt16LE(method,10);
  central.writeUInt32LE(packed.length,20);central.writeUInt32LE(data.length,24);central.writeUInt16LE(file.length,28);
  end.writeUInt32LE(0x06054b50);end.writeUInt16LE(1,10);end.writeUInt32LE(30+file.length+packed.length,16);
  return new File([local,file,packed,central,file,end],'test.zip');
}
test('stored and deflated ZIP entries load without a network or disk extraction',async()=>{
  for(const method of [0,8]){
    const repo=await zipRepo(fixture(method));
    assert.equal(await readText(repo,{path:'app.js',size:12},signal()),'const a = 1\n');
  }
  await assert.rejects(()=>zipRepo(new File(['bad'],'bad.zip')),/Invalid ZIP/);
});
test('remote tree is pinned to a commit and repeated reads reuse the revision',async t=>{
  const calls=[];
  t.mock.method(globalThis,'fetch',async url=>{
    calls.push(url);
    if(url.includes('/commits?'))return Response.json([{sha:'aaaa',commit:{message:'First',author:{date:'2026-01-01'}}}]);
    if(url.includes('/git/trees/'))return Response.json({tree:[{type:'blob',path:'app.js',size:4,sha:'abcd'}]});
    return Response.json({default_branch:'main'});
  });
  const repo=await remote('owner/project',signal());
  await revision(repo,0,signal());
  assert.equal(calls.length,3);assert.ok(calls[2].includes('/git/trees/aaaa?recursive=1'));
});
test('rate limiting has a local import fallback',async t=>{
  t.mock.method(globalThis,'fetch',async()=>new Response('',{status:403}));
  await assert.rejects(remote('owner/project',signal()),/limit reached/);
});
