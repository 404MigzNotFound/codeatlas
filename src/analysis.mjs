// Pure data transforms shared by the browser, tests and snapshot builder.
const types = {
  js:'JavaScript',mjs:'JavaScript',cjs:'JavaScript',jsx:'JavaScript',ts:'TypeScript',tsx:'TypeScript',
  css:'CSS',scss:'Sass',html:'HTML',htm:'HTML',vue:'Vue',svelte:'Svelte',py:'Python',rs:'Rust',
  json:'JSON',jsonc:'JSON',go:'Go',java:'Java',kt:'Kotlin',sql:'SQL',rb:'Ruby',php:'PHP',swift:'Swift',
  md:'Markdown',txt:'Text',yml:'YAML',yaml:'YAML',toml:'TOML',sh:'Shell',cs:'C#',c:'C',h:'C',cpp:'C++',
  dart:'Dart',svg:'SVG',xml:'XML',woff:'Font',woff2:'Font',ttf:'Font',otf:'Font',
  png:'Image',jpg:'Image',jpeg:'Image',webp:'Image',gif:'Image',ico:'Image',avif:'Image'
};
export const palette=['#56d8ff','#a58aff','#50dfb0','#ffae62','#659dff','#f580b8','#f7d472','#51ddd9','#8ca6d6','#ea8790','#b8dd73'];
export const langColors={JavaScript:'#f5d15e',TypeScript:'#619bff',CSS:'#a78bfa',HTML:'#ff906a',Python:'#4bd5ce',SVG:'#58d6ff',Font:'#ec88c8',Markdown:'#88a6db',JSON:'#65d9a7'};
export function lang(p){
  const ext=p.includes('.')?p.split('.').pop().toLowerCase():'';
  return Object.hasOwn(types,ext)?types[ext]:'Other';
}
export const canRead=p=>!['Font','Image','Other'].includes(lang(p));
export const canScan=p=>/\.(?:[cm]?[tj]sx?|vue|svelte|html?|css|scss|py)$/i.test(p);
export const folder=p=>p.includes('/')?p.split('/')[0]:'';
export const leaf=p=>p.slice(p.lastIndexOf('/')+1);
export const fmt=n=>n<1024?n+' B':n<1048576?(n/1024).toFixed(1)+' KB':(n/1048576).toFixed(1)+' MB';

export function parseRepo(value){
  const m=value.trim().match(/^(?:https:\/\/github\.com\/)?([a-z\d](?:[a-z\d-]{0,38}))\/([a-z\d_.-]{1,104})\/?$/i);
  if(!m||!/[a-z0-9_-]/i.test(m[2].replace(/\.git$/i,''))) throw Error('Use a public GitHub URL or owner/repository.');
  return m[1]+'/'+m[2].replace(/\.git$/i,'');
}
export function resolve(path,spec,paths){
  let base=spec.startsWith('/')?[]:path.split('/').slice(0,-1);
  for(const part of spec.split(/[?#]/)[0].split('/')){
    if(part==='..'){if(!base.length)return; base.pop();}
    else if(part && part!=='.')base.push(part);
  }
  const name=base.join('/');
  if(paths.has(name)) return name;
  for(const ext of ['.js','.ts','.jsx','.tsx','.mjs','.cjs','.py','.json','.css','.vue']){
    for(const stem of [name,name+'/index',name.replace(/\.js$/,'')]) if(paths.has(stem+ext))return stem+ext;
  }
  if(paths.has(name+'/__init__.py'))return name+'/__init__.py';
}
export function inspect(path,src,paths){
  const language=lang(path), refs=new Set(), symbols=new Set(), calls=new Set();
  function add(ref){
    if(!ref||/^(?:[a-z]+:|\/\/|#)/i.test(ref))return;
    const target=resolve(path,ref,paths);
    if(target&&target!==path)refs.add(target);
  }
  // Skip comment tokens while retaining literal module specifiers.
  const stripped=src.replace(/"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|\/\*[\s\S]*?\*\/|\/\/[^\n]*/g,x=>x.startsWith('/')?x.replace(/[^\n]/g,' '):x);
  if(['JavaScript','TypeScript','Vue','Svelte'].includes(language)){
    for(const m of stripped.matchAll(/\b(?:import\s*(?:\(\s*)?|from\s*|require\s*\(\s*)["']([^"'\n]+)["']/g)) if(/^[./]/.test(m[1])) add(m[1]);
    const code=stripped.replace(/"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/g,' ');
    for(const m of code.matchAll(/\b(?:function\s+([\w$]+)|(?:let|const|var)\s+([\w$]+)\s*=\s*(?:async\s*)?(?:function\b|(?:\([^)]{0,240}\)|[\w$]+)\s*=>))/g))symbols.add(m[1]||m[2]);
    for(const m of code.matchAll(/\b([a-zA-Z_$][\w$]*)\s*\(/g)) if(calls.size<600)calls.add(m[1]);
  }
  if(language==='Python'){
    for(const m of src.matchAll(/^\s*(?:from|import)\s+([\w.]+)/gm)){
      const dots=m[1].match(/^\.+/)?.[0].length||0;
      add((dots?'../'.repeat(dots-1):'/')+m[1].slice(dots).replaceAll('.','/'));
    }
    for(const m of src.matchAll(/^\s*(?:async\s+)?def\s+(\w+)/gm))symbols.add(m[1]);
  }
  if(language==='HTML')for(const m of src.matchAll(/<(?:script|link|img)\b[^>]*?\b(?:src|href)\s*=\s*["']([^"']+)["']/gi))add(m[1]);
  if(language==='CSS'||language==='Sass')for(const m of stripped.matchAll(/(?:@import\s+|url\(\s*)["']?([^'"\s)]+)/gi))add(m[1]);
  const score=/^(JavaScript|TypeScript|Python|Svelte|Vue)$/.test(language)?
    1+(stripped.match(/\b(?:if|for|while|case|catch|elif|except)\b|&&|\|\|/g)||[]).length:null;
  return {lines:src?src.split(/\r?\n/).length-(src.endsWith('\n')?1:0):0,score,refs:[...refs],symbols:[...symbols].slice(0,150),calls:[...calls]};
}
export function connections(files){
  const paths=new Map(files.map(f=>[f.path,f]));
  for(const f of files){f.out=[]; f.in=[]; f.links=[];}
  for(const f of files)for(const path of f.stats?.refs||[]){
    const to=paths.get(path); if(!to)continue;
    const used=to.stats?.symbols?.filter(x=>f.stats.calls?.includes(x))||[];
    f.out.push(to);to.in.push(f); f.links.push({to,used});
  }
  return paths;
}
export function diff(newer,older){
  const before=new Map(older.map(row=>[row[0],row[2]]));
  const states=new Map();
  for(const [path,,sha] of newer){
    if(!before.has(path))states.set(path,'added');
    else if(before.get(path)!==sha)states.set(path,'modified');
    before.delete(path);
  }
  for(const path of before.keys())states.set(path,'removed');
  return states;
}
export function group(files){
  const map=new Map();
  for(const f of files){
    const key=folder(f.path);
    if(!map.has(key))map.set(key,{key,files:[]});
    map.get(key).files.push(f);
  }
  const groups=[...map.values()].sort((a,b)=>b.files.length-a.files.length||a.key.localeCompare(b.key));
  groups.forEach((g,i)=>{
    g.color=palette[i%palette.length];
    for(const f of g.files)f.group=g;
  });
  return groups;
}
