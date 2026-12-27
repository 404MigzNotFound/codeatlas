import {diff,palette} from './analysis.mjs';
import {api,revision} from './repository.mjs';

const $=id=>document.getElementById(id);
export function timeMachine(app){
  const {city,notify,showReader}=app;
  let token,recorder,frameId,author=false;
  const enabled=!!(globalThis.MediaRecorder&&HTMLCanvasElement.prototype.captureStream);
  if(!enabled){$('record').disabled=true;$('record').title='Use a browser with canvas recording.'}
  function stop(){
    token?.abort();token=null;
    cancelAnimationFrame(frameId);
    if(recorder?.state==='recording')recorder.stop();
    $('play').textContent='Play';$('record').textContent='Record';
    $('play').disabled=false;$('record').disabled=!enabled;
  }
  function capture(){
    const canvas=document.createElement('canvas');
    canvas.width=1280;canvas.height=720;const g=canvas.getContext('2d');
    const stream=canvas.captureStream(24),chunks=[];
    const video=recorder=new MediaRecorder(stream);
    video.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
    video.onstop=()=>{
      stream.getTracks().forEach(t=>t.stop());if(!chunks.length)return;
      const a=document.createElement('a');
      a.href=URL.createObjectURL(new Blob(chunks,{type:video.mimeType}));
      a.download='codeatlas-history.'+(video.mimeType.includes('mp4')?'mp4':'webm');a.click();
      setTimeout(()=>URL.revokeObjectURL(a.href),60000);
    };
    video.start();
    function tick(){
      g.fillStyle='#0c1421';g.fillRect(0,0,1280,720);
      const scale=Math.min(1280/city.canvas.width,720/city.canvas.height);
      const w=city.canvas.width*scale,h=city.canvas.height*scale;
      g.drawImage(city.canvas,(1280-w)/2,0,w,h);
      g.fillStyle='#eef6ff';g.font='600 22px system-ui';g.fillText('CodeAtlas  /  '+app.repo.name,32,38,1216);
      g.font='18px system-ui';g.fillText($('revision').textContent,32,694,1216);
      frameId=requestAnimationFrame(tick);
    }
    tick();
  }
  async function play(record){
    if(token){stop();return}
    const controller=token=new AbortController(),r=app.repo;
    const active=()=>token===controller&&city.mode==='history'&&r===app.repo;
    try{
      if(record)capture();
      $(record?'record':'play').textContent='Stop';$(record?'play':'record').disabled=true;
      for(let i=r.hist.length-1;i>=0&&active();i--){
        await app.compare(i,Math.min(i+1,r.hist.length-1),true);
        if(!active())break;
        await new Promise(resolve=>setTimeout(resolve,1350));
      }
    }catch(err){notify(err.message)}
    finally{if(token===controller)stop()}
  }
  $('play').onclick=()=>play(false);$('record').onclick=()=>play(true);
  for(const id of ['older','newer','range','baseline'])$(id).addEventListener('pointerdown',stop);
  $('moreHistory').onclick=async()=>{
    const r=app.repo;stop();
    if(r.local){notify('Use the history exporter with a larger commit count.');return}
    const b=$('moreHistory');b.disabled=true;
    try{
      const list=await api(r.name,'/commits?sha='+r.hist.at(-1).sha+'&per_page=31',app.signal);
      if(r!==app.repo)return;
      const added=list.filter(x=>!r.hist.some(y=>y.sha===x.sha));
      r.hist.push(...added.map(({sha,author,commit})=>({sha,author:author?.login||commit.author.name,date:commit.author.date,msg:commit.message.split('\n')[0].slice(0,180)})));
      if(added.length)app.mode('history');
      notify(added.length?added.length+' older commits loaded':'Earliest available commit reached');
    }catch(err){if(r===app.repo)notify(err.message)}
    finally{b.disabled=false}
  };
  $('authors').onclick=()=>{
    author=!author;$('authors').setAttribute('aria-pressed',author);
    app.compare(app.current,app.base);
  };
  $('branches').onclick=async()=>{
    stop();const repo=app.repo;
    if(repo.local){notify('Branch comparison requires a public GitHub repository.');return}
    const root=showReader('Compare branches',true);
    root.textContent='Reading branches…';
    try{
      const list=await api(repo.name,'/branches?per_page=100',app.signal);
      if(repo!==app.repo||!$('reader').open)return;
      if(list.length<2){root.textContent='Only one branch is available. Use the timeline to compare commits.';return}
      root.replaceChildren();
      const pair=document.createElement('div');pair.className='columns';
      const choices=['Baseline','Target'].map((label,i)=>{
        const side=document.createElement('div'),pick=document.createElement('select'),info=document.createElement('p');
        pick.setAttribute('aria-label',label);for(const b of list)pick.add(new Option(b.name,b.commit.sha));
        pick.selectedIndex=i;
        side.append(label,pick,info);pair.append(side);return {pick,info};
      });
      const summary=document.createElement('p'),changes=document.createElement('div');changes.className='compareList';
      root.append(pair,summary,changes);
      let generation=0;
      const trees={name:repo.name,hist:list.map(b=>({sha:b.commit.sha}))};
      async function load(){
        const pass=++generation;changes.replaceChildren();summary.textContent='Reading Git trees…';
        try{
          const ids=choices.map(c=>c.pick.selectedIndex);
          const [left,right]=await Promise.all(ids.map(i=>revision(trees,i,app.signal)));
          if(pass!==generation)return;
          if(ids.some(i=>trees.hist[i].partial))throw Error('Both branches must have complete Git trees.');
          const states=diff(right,left),maps=[new Map(left),new Map(right)];
          choices.forEach(({info},i)=>info.textContent=maps[i].size+' files');
          summary.textContent=states.size+' changed paths'+(states.size>500?' · First 500 shown':'');
          for(const [path,kind] of [...states].slice(0,500)){
            const line=document.createElement('div');line.className='columns';
            for(const [i,map] of maps.entries()){
              const cell=document.createElement('div');
              cell.textContent=map.has(path)?path+' · '+map.get(path)+' B':'—';
              if(map.has(path))cell.className=kind;
              line.append(cell);
            }
            changes.append(line);
          }
        }catch(err){summary.textContent=err.message}
      }
      for(const {pick} of choices)pick.onchange=load;
      await load();
    }catch(err){root.textContent=err.message}
  };
  return {stop,paint(c,states){
    const colors=new Map();
    for(const entry of app.repo.hist)if(!colors.has(entry.author))colors.set(entry.author,palette[colors.size%palette.length]);
    city.authorTint=author?colors.get(c.author):null;
    $('authors').style.color=city.authorTint||'';
    $('authors').title='Color paths in this comparison by the selected commit’s author';
    $('branches').disabled=$('moreHistory').disabled=!!app.repo.local;
    if(!city.reduced)city.morph={start:performance.now(),states};
  }};
}
