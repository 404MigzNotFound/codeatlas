// Run from any directory: node history.mjs /path/to/project [count|all]
import {execFileSync} from 'node:child_process';
import {writeFileSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
const cwd=resolve(process.argv[2]||'.');
const git=(...args)=>execFileSync('git',args,{cwd,maxBuffer:50*1024*1024,encoding:'utf8'});
const name=resolve(cwd,'.codeatlas-history.json');
if(existsSync(name))throw Error('Move the previous .codeatlas-history.json before generating another.');
const limit=process.argv[3]||'100';
if(limit!=='all'&&!/^[1-9]\d*$/.test(limit))throw Error('Use a positive commit count or all.');
const log=git('log','--first-parent','--format=%H%x00%aI%x00%an%x00%s',...(limit==='all'?[]:['-n',limit])).trimEnd().split('\n');
const hist=[];
let bytes=0;
for(const row of log){
  const [sha,date,author,msg]=row.split('\0');
  const tree=[];
  for(const raw of git('ls-tree','-rlz',sha).split('\0')){
    const tab=raw.indexOf('\t');if(tab<0)continue;
    const [,type,id,size]=raw.slice(0,tab).split(/\s+/);
    if(type==='blob')tree.push([raw.slice(tab+1),Number(size),id.slice(0,16)]);
  }
  const c={sha,date,author,msg,tree};
  bytes+=Buffer.byteLength(JSON.stringify(c))+1;
  if(bytes>32*1024*1024-2)throw Error('History exceeds 32 MB. Specify a smaller commit count.');
  hist.push(c);
}
writeFileSync(name,JSON.stringify(hist),{flag:'wx'});
console.log('Open the project folder in CodeAtlas. Keep the generated history file local.');
