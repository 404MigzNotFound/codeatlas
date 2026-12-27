import {analyzer} from './performance.mjs';
import {parseRepo,canRead,canScan} from './analysis.mjs';

export const MAX_FILES=100000, MAX_TEXT=512*1024;
const excluded=/(?:^|\/)(?:\.git|node_modules|__MACOSX|\.venv|\.next|__pycache__|\.env(?:\..*)?|\.DS_Store)(?:\/|$)|\.(?:pem|key|p12)$/i;

export function demo(data){
  const hist=data.hist;
  for(let i=1;i<hist.length;i++){
    const c=hist[i],map=new Map(hist[i-1].tree.map(row=>[row[0],row]));
    c.drop.forEach(p=>map.delete(p));
    c.patch.forEach(row=>map.set(row[0],row));
    c.tree=[...map.values()].sort((a,b)=>a[0].localeCompare(b[0]));
  }
  return {...data,demo:true,stats:new Map(data.analysis)};
}

export async function api(name,part,signal){
  const response=await fetch('https://api.github.com/repos/'+name+part,{signal,credentials:'omit'});
  if(response.status===403||response.status===429)throw Error('GitHub request limit reached. Open a local folder or ZIP, or try again later.');
  if(response.status===404)throw Error('Repository or revision not found. Check the public GitHub URL.');
  if(response.status===409)throw Error('This repository has no commits yet.');
  if(!response.ok)throw Error('GitHub returned '+response.status+'. Try a local folder instead.');
  return response.json();
}

export async function remote(value,signal){
  const name=parseRepo(value);
  const [meta,log]=await Promise.all([api(name,'',signal),api(name,'/commits?per_page=20',signal)]);
  if(!log.length)throw Error('No commits to display.');
  const hist=log.map(({sha,author,commit})=>({sha,author:author?.login||commit.author.name,msg:commit.message.split('\n')[0].slice(0,180),date:commit.author.date}));
  const repo={name,hist,branch:meta.default_branch,stats:new Map()};
  await revision(repo,0,signal);
  return repo;
}
// Shared comparisons may predate the initial page of commits.
export async function sharedRevisions(repo,params,signal){
  if(repo.local||repo.demo||params.get('mode')!=='history')return;
  const extra=[];
  for(const key of ['at','from']){
    const sha=params.get(key);
    if(!sha||repo.hist.some(c=>c.sha===sha)||extra.some(c=>c.sha===sha))continue;
    if(!/^[a-f0-9]{40}$/.test(sha))throw Error('Invalid comparison revision.');
    const data=await api(repo.name,'/commits/'+sha,signal);
    if(data.sha!==sha)throw Error('Comparison revision unavailable.');
    extra.push({sha,author:data.author?.login||data.commit.author.name,msg:data.commit.message.split('\n')[0].slice(0,180),date:data.commit.author.date});
  }
  repo.hist.push(...extra.sort((a,b)=>b.date.localeCompare(a.date)));
}
export async function revision(repo,index,signal){
  const c=repo.hist[index];
  if(!c.tree){
    const data=await api(repo.name,'/git/trees/'+c.sha+'?recursive=1',signal);
    const files=data.tree.filter(r=>r.type==='blob'&&!excluded.test(r.path));
    if(!files.length)throw Error('No supported files in this revision.');
    c.partial=files.length>MAX_FILES||data.truncated;
    c.tree=files.slice(0,MAX_FILES).map(r=>[r.path,r.size||0,r.sha]);
  }
  return c.tree;
}
export const urlPath=p=>p.split('/').map(encodeURIComponent).join('/');
export async function readText(repo,file,signal){
  if(file.text!=null)return file.text;
  if(file.size>MAX_TEXT||!canRead(file.path))throw Error('Preview is available for supported text files up to 512 KB.');
  let src;
  if(repo.local)src=await repo.readers.get(file.path)();
  else{
    const url='https://raw.githubusercontent.com/'+repo.name+'/'+repo.hist[0].sha+'/'+urlPath(file.path);
    const resp=await fetch(url,{signal,credentials:'omit',referrerPolicy:'no-referrer'});
    if(!resp.ok)throw Error('Source unavailable. Try opening the file on GitHub.');
    src=await resp.text();
  }
  if(src.includes('\0')||src.length>MAX_TEXT)throw Error('Binary or oversized file.');
  file.text=src;
  return src;
}
export async function scan(repo,files,signal,report){
  const paths=new Set(files.map(f=>f.path));
  let budget=repo.local?16*1024*1024:6*1024*1024;
  const todo=files.filter(f=>canScan(f.path)&&f.size<=MAX_TEXT&&!f.stats&&!f.tried)
    .sort((a,b)=>a.path.split('/').length-b.path.split('/').length)
    .filter(f=>{if(f.size>budget)return false;budget-=f.size;return true})
    .slice(0,repo.local?1200:96);
  const parser=analyzer(repo,paths,signal);
  let next=0,done=0;
  async function worker(){
    while(next<todo.length){
      signal.throwIfAborted();
      const f=todo[next++];
      f.tried=true;
      try{
        f.stats=await parser.run(f,()=>readText(repo,f,signal));
      }catch(err){if(signal.aborted)throw err;}
      report(++done,todo.length);
      if(done%12===0)await new Promise(r=>setTimeout(r,0));
    }
  }
  try{await Promise.all(Array.from({length:4},worker))}finally{parser.close()}
}

export function localRepo(entries,name){
  const items=entries.filter(e=>!excluded.test(e.path)&&!/(^|\/)\.\.?(\/|$)|^\/|\\|\0/.test(e.path));
  if(!items.length)throw Error('No project files found.');
  const root=items[0].path.split('/')[0]+'/';
  const prefix=items.every(e=>e.path.startsWith(root))?root:'';
  const readers=new Map(),tree=[];let historyFile;
  for(const e of items){
    const path=e.path.slice(prefix.length);
    if(path==='.codeatlas-history.json'){historyFile=e;continue}
    if(!path||readers.has(path))continue;
    readers.set(path,e.read);tree.push([path,e.size,'']);
    if(tree.length===MAX_FILES)break;
  }
  if(!tree.length)throw Error('No project files found.');
  return {historyFile,name:prefix.slice(0,-1)||name,local:true,readers,branch:'local',stats:new Map(),
    hist:[{tree,partial:items.length>MAX_FILES,sha:'local'}]};
}

export async function withHistory(repo){
  if(!repo.historyFile||repo.historyFile.size>32*1024*1024)return repo;
  const hist=JSON.parse(await repo.historyFile.read());
  if(!Array.isArray(hist)||!hist.length||!hist.every(c=>/^[a-f0-9]{40,64}$/.test(c.sha)&&typeof c.date==='string'&&typeof c.msg==='string'&&typeof c.author==='string'&&Array.isArray(c.tree)&&c.tree.length<=MAX_FILES&&c.tree.every(row=>Array.isArray(row)&&typeof row[0]==='string'&&Number.isSafeInteger(row[1])&&row[1]>=0&&typeof row[2]==='string')))throw Error('Invalid local history file.');
  for(const c of hist)c.tree=c.tree.filter(row=>!excluded.test(row[0]));
  repo.hist[0]={...repo.hist[0],author:'Local',date:'Workspace',msg:'Current folder',tree:repo.hist[0].tree.map(([p,size])=>[p,size,'local'])};
  // The worktree has no Git object IDs. Compare only recorded revisions.
  repo.recorded=hist;
  return repo;
}
export function folderRepo(files){
  return localRepo([...files].map(f=>({path:f.webkitRelativePath||f.name,size:f.size,read:()=>f.text()})),'Local folder');
}

// Read the central directory first. Inflate individual text entries on demand only.
export async function zipRepo(file){
  if(file.size>128*1024*1024)throw Error('ZIP exceeds 128 MB. Choose the extracted folder instead.');
  const bytes=new Uint8Array(await file.arrayBuffer()),v=new DataView(bytes.buffer);
  const u16=p=>v.getUint16(p,true),u32=p=>v.getUint32(p,true);
  let end=bytes.length-22;
  while(end>=Math.max(0,bytes.length-65557)&&u32(end)!==0x06054b50)end--;
  if(end<0||end<bytes.length-65557)throw Error('Invalid ZIP. Try the extracted folder.');
  const items=[],count=u16(end+10),decoder=new TextDecoder();
  if(count===65535||count>40000)throw Error('Open a smaller folder from this archive.');
  let p=u32(end+16);
  for(let i=0;i<count;i++){
    if(u32(p)!==0x02014b50||u16(p+8)&1)throw Error('Unsupported or encrypted archive.');
    const len=u16(p+28),method=u16(p+10),size=u32(p+24),compressed=u32(p+20),offset=u32(p+42);
    const path=decoder.decode(bytes.subarray(p+46,p+46+len));
    p+=46+len+u16(p+30)+u16(p+32);
    if(path.endsWith('/'))continue;
    items.push({path,size,async read(){
      if(size>MAX_TEXT||u32(offset)!==0x04034b50||![0,8].includes(method))throw Error('Unsupported ZIP entry.');
      const start=offset+30+u16(offset+26)+u16(offset+28);
      if(start+compressed>bytes.length||compressed>MAX_TEXT+4096)throw Error('Invalid entry length.');
      const data=bytes.subarray(start,start+compressed);
      if(!method&&size===data.length)return decoder.decode(data);
      const stream=new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
      const out=new Uint8Array(size);let cursor=0;
      for await(const chunk of stream){out.set(chunk,cursor);cursor+=chunk.length;}
      if(cursor!==size)throw Error('Truncated ZIP entry.');
      return decoder.decode(out);
    }});
  }
  return localRepo(items,file.name.replace(/\.zip$/i,''));
}
