import {parse} from '../vendor/acorn.mjs';
import {inspect,resolve,lang} from './analysis.mjs';

// The AST is consumed here, never serialized to the UI. Repositories are data.
function javascript(path,text,paths){
  const options={ecmaVersion:'latest',locations:true,allowHashBang:true};
  let root;
  try{root=parse(text,{...options,sourceType:'module'})}
  catch{root=parse(text,{...options,sourceType:'script',allowReturnOutsideFunction:true})}
  const refs=new Set(),packages=new Set(),calls=new Set(),symbols=new Map();
  const imports=[],uses=new Map(),exported=new Set(),functions=new Map(),aliases=[];
  let score=1;
  function ref(s){
    if(typeof s!=='string'||!s)return;
    if(!/^[./]/.test(s)){packages.add(s.split('/').slice(0,s.startsWith('@')?2:1).join('/'));return}
    const target=resolve(path,s,paths);
    if(target)refs.add(target);
    return target;
  }
  const work=[[root,null]];
  while(work.length){
    const [n,parent]=work.pop();
    const t=n.type,line=n.loc.start.line;
    if(t==='ImportDeclaration'){
      const to=ref(n.source.value);
      for(const item of n.specifiers){
        imports.push({name:item.local.name,line,to,original:item.imported?.name||item.local.name});
      }
    }
    if(t==='ImportExpression')ref(n.source.value);
    if(t==='ExportAllDeclaration'||t==='ExportNamedDeclaration')ref(n.source?.value);
    if(t==='ExportSpecifier')exported.add(n.local?.name);
    if(t.startsWith('Export')&&n.declaration){
      const d=n.declaration;
      if(d.id?.name)exported.add(d.id.name);
      if(d.type==='Identifier')exported.add(d.name);
      for(const v of d.declarations||[])exported.add(v.id.name);
    }
    if(t==='Identifier'&&!parent?.type.startsWith('Import')&&
        !(parent?.type==='MemberExpression'&&parent.property===n&&!parent.computed)&&
        !(parent?.type==='Property'&&parent.key===n&&!parent.computed)&&parent?.id!==n){
      uses.set(n.name,(uses.get(n.name)||0)+1);
    }
    if(t==='CallExpression'||t==='NewExpression'){
      if(n.callee.name==='require')ref(n.arguments[0]?.value);
      if(n.callee.name)calls.add(n.callee.name);
    }
    if(['IfStatement','ForStatement','ForInStatement','ForOfStatement','WhileStatement','DoWhileStatement',
      'LogicalExpression','ConditionalExpression','CatchClause'].includes(t)||t==='SwitchCase'&&n.test)score++;
    if(t==='ClassDeclaration'&&n.id)symbols.set(n.id.name,line);
    if(t==='FunctionDeclaration'||t==='FunctionExpression'||t==='ArrowFunctionExpression'){
      const name=n.id?.name||parent?.id?.name||parent?.key?.name;
      if(name){
        symbols.set(name,line);
        if(t==='FunctionDeclaration'||parent?.type==='VariableDeclarator')functions.set(name,line);
      }
    }
    for(const [k,v] of Object.entries(n)){
      if(k==='loc'||!v||typeof v!=='object')continue;
      if(Array.isArray(v)){
        for(let i=v.length-1;i>=0;i--)if(v[i]?.type)work.push([v[i],n]);
      }else if(v.type)work.push([v,n]);
    }
  }
  for(const i of imports)if(calls.has(i.name)&&i.to)aliases.push(i.original);
  const unused=imports.filter(i=>!uses.has(i.name)).map(i=>({name:i.name,line:i.line,kind:'import'}));
  for(const [name,line] of functions)if(!exported.has(name)&&!uses.has(name))unused.push({name,line,kind:'function'});
  return {parser:'Acorn',score,lines:text?text.split('\n').length-Number(text.endsWith('\n')):0,
    refs:[...refs].slice(0,2000),packages:[...packages].slice(0,120),calls:[...new Set([...calls,...aliases])].slice(0,600),
    symbols:[...symbols.keys()].slice(0,200),locations:[...symbols].slice(0,200),unused:unused.slice(0,100)};
}

function fingerprints(text){
  // Index normalized five-line windows. Treat matches as candidates, not proof.
  const lines=text.split(/\r?\n/).map(x=>x.trim().replace(/\s+/g,' '));
  const blocks=[];
  for(let i=0;i+5<=lines.length&&blocks.length<1200;i++){
    const s=lines.slice(i,i+5).join('\n');
    if(s.length<110||!/[A-Za-z]/.test(s))continue;
    let h=0;
    for(let j=0;j<s.length;j++)h=(Math.imul(h,31)+s.charCodeAt(j))|0;
    blocks.push([h,s.length,i+1]);
  }
  return blocks;
}
export function analyzeSource(path,text,paths){
  let result;
  if(lang(path)==='JavaScript'){
    try{result=javascript(path,text,paths)}catch{/* JSX and incomplete files use the pattern reader. */}
  }
  if(!result)result={...inspect(path,text,paths),parser:'Patterns'};
  result.blocks=fingerprints(text);
  return result;
}
export function impact(file){
  const found=new Map([[file,0]]);
  for(const [f,level] of found)for(const parent of f.in)if(!found.has(parent))found.set(parent,level+1);
  found.delete(file);
  return found;
}
// Iterative Kosaraju handles long dependency chains without exhausting the stack.
export function cycles(files){
  const seen=new Set(),order=[],groups=[];
  for(const f of files){
    if(seen.has(f))continue;
    const stack=[[f,0]];seen.add(f);
    while(stack.length){
      const frame=stack.at(-1),to=frame[0].out[frame[1]++];
      if(!to){order.push(stack.pop()[0]);continue}
      if(!seen.has(to)){seen.add(to);stack.push([to,0])}
    }
  }
  seen.clear();
  for(const f of order.reverse()){
    if(seen.has(f))continue;
    const set=[f];seen.add(f);
    for(const n of set)for(const prev of n.in)if(!seen.has(prev)){seen.add(prev);set.push(prev)}
    if(set.length>1||f.out.includes(f))groups.push(set);
  }
  return groups;
}
export function audit(files){
  const scanned=files.filter(f=>f.stats),unused=[],dupes=[],tech=new Set(),index=new Map(),pairs=new Set();
  const high=scanned.filter(f=>f.stats.score>=20).sort((a,b)=>b.stats.score-a.stats.score);
  const kernels=cycles(scanned),hubs=scanned.slice().sort((a,b)=>b.in.length-a.in.length).filter(f=>f.in.length);
  const names=new Set(files.map(f=>f.path.split('/').pop()));
  const packages=new Set(scanned.flatMap(f=>f.stats.packages||[]));
  const stacks={React:'react','Next.js':'next',Vue:'vue',Angular:'@angular/core',Express:'express',Svelte:'svelte',Vite:'vite',Django:'django',Flask:'flask',Three:'three'};
  for(const [name,key] of Object.entries(stacks))if(packages.has(key))tech.add(name);
  for(const [file,tool] of [['Cargo.toml','Rust'],['package.json','Node.js'],['vite.config.ts','Vite'],['pubspec.yaml','Dart'],['next.config.js','Next.js'],['pyproject.toml','Python'],['index.html','Web'],['Dockerfile','Docker']])if(names.has(file))tech.add(tool);
  for(const f of scanned){
    for(const u of f.stats.unused||[])unused.push({...u,file:f});
    for(const [hash,len,line] of f.stats.blocks||[]){
      const id=hash+':'+len,prior=index.get(id);
      if(!prior){if(index.size<100000)index.set(id,{file:f,line});continue}
      if(prior.file===f)continue;
      const pair=JSON.stringify([prior.file.path,f.path]);
      if(pairs.has(pair)||dupes.length>=500)continue;
      pairs.add(pair);dupes.push([prior,{file:f,line}]);
    }
    for(const [target,a,b] of f.stats.matches||[]){
      const to=files.find(n=>n.path===target);
      if(to)dupes.push([{file:f,line:a},{file:to,line:b}]);
    }
  }
  return {scanned,high,unused,dupes,tech:[...tech],kernels,hubs,ast:scanned.filter(f=>f.stats.parser==='Acorn').length};
}
export const heat=score=>score==null?'#586c87':score>=40?'#fc6977':score>=20?'#ffac54':score>=10?'#f6d569':'#52dbb5';
