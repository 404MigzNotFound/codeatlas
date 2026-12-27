import {heat} from './intelligence.mjs';
import {lang,langColors,leaf} from './analysis.mjs';

export const views={city:'Cyberpunk city',islands:'Floating islands',galaxy:'Galaxy',network:'Neural network',plan:'Blueprint',area:'Treemap'};

function tile(items,x,y,w,h,draw){
  if(!items.length)return;
  if(items.length===1){draw(items[0].item,x,y,w,h);return}
  const sum=items.reduce((a,b)=>a+b.weight,0);
  let cut=0,total=0;
  while(cut<items.length-1&&total<sum*.5)total+=items[cut++].weight;
  const k=total/sum;
  if(w>=h){
    tile(items.slice(0,cut),x,y,w*k,h,draw);
    tile(items.slice(cut),x+w*k,y,w*(1-k),h,draw);
  }else{
    tile(items.slice(0,cut),x,y,w,h*k,draw);
    tile(items.slice(cut),x,y+h*k,w,h*(1-k),draw);
  }
}
export function renderView(city){
  const {ctx:g,W,H,scene,view,zoom:z,hover,selected}=city;
  const {lots,blocks}=scene;
  const focus=selected||hover,neighbors=focus?new Set([focus,...focus.in,...focus.out]):null;
  const center=[W/2+city.panX,H/2+city.panY+4],theta=city.angle-.66;
  const co=Math.cos(theta),si=Math.sin(theta);
  const unit=Math.max(.1,Math.min((W-46)/scene.w,(H-176)/scene.d))*z;
  const area=view==='area',plan=view==='plan',sky=view==='galaxy',cloud=view==='islands',graph=view==='network';
  const points=new Map(),labels=[],placed=[];
  const visible=f=>!city.query||f.path.toLowerCase().includes(city.query)||f.members?.some(a=>a.path.toLowerCase().includes(city.query));
  const color=f=>!visible(f)||neighbors&&!neighbors.has(f)&&f!==hover?'#2a425f':city.heat?heat(f.stats?.score):city.byLanguage?langColors[lang(f.path)]||'#9babc9':f.group.color;
  const dot=(x,y,r,c)=>{g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fillStyle=c;g.fill()};
  function poly(points,fill,stroke){
    g.beginPath();for(const a of points)g.lineTo(...a);g.closePath();g.fillStyle=fill;g.fill();
    if(stroke){g.strokeStyle=stroke;g.stroke()}
  }
  function line(a,b,c,width=1){g.beginPath();g.moveTo(...a);g.lineTo(...b);g.strokeStyle=c;g.lineWidth=width;g.stroke();g.lineWidth=1}
  function tag(text,x,y,max=110){
    if(max<34)return;
    g.font='600 12px Segoe UI, sans-serif';
    const title=text.length>20?text.slice(0,18)+'…':text;
    const width=Math.min(max,g.measureText(title).width+16);
    if(x+width/2>W-4||x<width/2+3||y<55||y>H-32)return;
    if(placed.some(p=>Math.abs(p.y-y)<24&&Math.abs(p.x-x)<(p.width+width)/2+4))return;
    placed.push({x,y,width});
    g.fillStyle='#081421e8';g.beginPath();g.roundRect(x-width/2,y-10,width,21,5);g.fill();
    g.textAlign='center';g.fillStyle='#e5f3ff';g.textBaseline='middle';g.fillText(title,x,y,max-8);
  }
  function hit(f,x,y,w,h){
    city.hits.push({file:f,left:x-w/2,right:x+w/2,top:y-h/2,bottom:y+h/2});points.set(f,[x,y]);
  }
  const gradient=g.createRadialGradient(W/2,H/2,0,W/2,H/2,Math.max(W,H)*.75);
  gradient.addColorStop(0,sky?'#291b4d':cloud?'#275c76':plan?'#143962':'#11223d');gradient.addColorStop(1,cloud?'#0b233d':'#050b19');
  g.fillStyle=gradient;g.fillRect(0,0,W,H);
  city.hits=[];
  const rotate=(x,y)=>[center[0]+(x*co-y*si)*unit,center[1]+(x*si+y*co)*unit];
  if(sky||cloud){
    for(let i=0;i<380;i++)dot((i*121.44+i*i*6.325)%W,(i*79.81+i*i*1.31)%H,i%7===0?1.2:.6,i%4===0?'#ccdaffad':'#92aeed60');
  }
  if(area){
    const tw=(W-54)*z,th=Math.max(130,H-184)*z;
    tile(blocks.map(b=>({item:b,weight:b.lots.reduce((s,n)=>s+Math.max(n.file.size,1),0)})),center[0]-tw/2,center[1]-th/2,tw,th,(b,x,y,w,h)=>{
      g.fillStyle=b.group.color+'24';g.fillRect(x+1,y+1,w-2,h-2);
      const margin=h>55&&w>80?24:2;
      if(margin>2)labels.push([b.group.key||'root',x+w/2,y+12,w-3]);
      tile(b.lots.map(l=>({item:l.file,weight:Math.max(l.file.size,1)})),x+2,y+margin,Math.max(1,w-4),Math.max(1,h-margin-2),(f,x,y,w,h)=>{
        const c=color(f);
        g.fillStyle=c+'88';g.fillRect(x+1,y+1,Math.max(.5,w-2),Math.max(.5,h-2));
        if(w>65&&h>21&&city.labels)tag(leaf(f.path),x+w/2,y+h/2,w-4);
        hit(f,x+w/2,y+h/2,w,h);
      });
    });
  }else if(plan){
    const step=Math.max(10,unit*.5);
    for(let x=center[0]%step;x<W;x+=step)line([x,0],[x,H],'#7baeff26');
    for(let y=center[1]%step;y<H;y+=step)line([0,y],[W,y],'#7baeff26');
    for(const b of blocks){
      const x=center[0]+b.x*unit,y=center[1]+b.y*unit;
      g.strokeStyle='#85dfffb0';g.strokeRect(x-b.w*unit/2,y-b.d*unit/2,b.w*unit,b.d*unit);
      labels.push([b.group.key||'root',x,y-b.d*unit/2,b.w*unit]);
      for(const l of b.lots){
        const x=center[0]+l.x*unit,y=center[1]+l.y*unit,w=l.w*unit,h=l.d*unit,c=color(l.file);
        g.strokeStyle=c;g.strokeRect(x-w/2,y-h/2,w,h);
        g.fillStyle=c+'33';g.fillRect(x-w/2,y-h/2,w,h);
        line([x-w/2,y-h/2],[x+w/2,y+h/2],c+'99');
        if(w>60&&city.labels)tag(leaf(l.file.path),x,y,w);
        hit(l.file,x,y,w,h);
      }
    }
  }else if(cloud){
    const s=Math.max(.1,Math.min(W-60,(H-175)/Math.max(.35,city.pitch))/Math.hypot(scene.w,scene.d)*z*.98);
    const pos=(x,y,h=0)=>{
      return [center[0]+(x*Math.cos(city.angle)-y*Math.sin(city.angle))*s,
        center[1]+((x*Math.sin(city.angle)+y*Math.cos(city.angle))*city.pitch-h)*s];
    };
    const at=b=>pos(b.x,b.y);
    const order=[...blocks].sort((a,b)=>at(a)[1]-at(b)[1]);
    const connected=new Set();
    const byFile=new Map();
    for(const b of blocks)for(const l of b.lots)byFile.set(l.file,b);
    for(const b of order)for(const l of b.lots)for(const t of l.file.out){
      const d=byFile.get(t);if(!d||d===b||connected.size>48)continue;
      const pair=[b.group.key,d.group.key].sort().join('/');
      if(connected.has(pair))continue;connected.add(pair);
      line(at(b),at(d),'#533d39',8);g.setLineDash([2,1]);line(at(b),at(d),'#e8bf87',6);g.setLineDash([]);
    }
    for(const b of order){
      const grid=(x,y,h)=>pos(b.x+x*b.w*.78,b.y+y*b.d*.78,h);
      const corners=[[-.5,-.36],[-.36,-.5],[.36,-.5],[.5,-.36],[.5,.36],[.36,.5],[-.36,.5],[-.5,.36]];
      const land=corners.map(([x,y])=>grid(x,y,0));
      for(let i=0;i<8;i++){
        const [x,y]=corners[i],[u,v]=corners[(i+1)%8];
        poly([land[i],land[(i+1)%8],grid(u*.7,v*.7,-.68),grid(x*.7,y*.7,-.68)],['#486678','#5b7c8a','#355568'][i%3]);
        poly([grid(x*.7,y*.7,-.67),grid(u*.7,v*.7,-.67),grid(0,0,-1.4)],i%2?'#263e58':'#39546d');
      }
      poly(land,'#3e8b78','#8cdcca');
      const places=b.lots.map(l=>({l,at:pos(b.x+(l.x-b.x)*.69,b.y+(l.y-b.y)*.69)})).sort((a,b)=>a.at[1]-b.at[1]);
      for(const {l,at:[x,y]} of places){
        const r=Math.max(1.4,s*.153),c=color(l.file),h=Math.max(3,r*(.65+.64*l.h));
        g.fillStyle=c;g.fillRect(x-r,y-h,r*2,h);g.fillStyle='#101b3755';g.fillRect(x,y-h,r,h);
        poly([[x-r*1.26,y-h],[x,y-h-r],[x+r*1.26,y-h]],'#ffe8c5',c);
        if(r>3){
          g.fillStyle='#112544aa';g.fillRect(x-r*.38,y-r*.85,r*.65,r*.85);
          g.fillStyle='#fff0a2';for(let level=y-h+1.3;level<y-r;level+=3.5)g.fillRect(x-r*.67,level,r*.48,1.4);
        }
        hit(l.file,x,y-h/2,r*2,h+r);
      }
      labels.push([b.group.key||'root',at(b)[0],Math.min(...land.map(p=>p[1]))-14]);
    }
  }else{
    const total=blocks.length;
    for(const [i,b] of blocks.entries()){
      const a=i*2.39996,dist=total===1?0:Math.sqrt(i/total)*Math.min(W-86,H-196)*.445*z;
      const dx=Math.cos(a+theta)*dist,dy=Math.sin(a+theta)*dist;
      const x=center[0]+dx*1.2,y=center[1]+dy;
      const r=Math.max(8,Math.min(W-90,H-176)*.32*z/Math.sqrt(Math.max(1,total)))*Math.max(.55,Math.sqrt(b.lots.length/blocks[0].lots.length));
      if(sky){
        for(const q of [.52,1]){
          g.beginPath();g.ellipse(x,y,r*q,r*q*.72,0,0,Math.PI*2);g.strokeStyle=b.group.color+'50';g.stroke();
        }
        dot(x,y,r*.24,b.group.color+'35');dot(x,y,r*.14,b.group.color);dot(x-1,y-1,r*.07,'#fff4d0');
      }
      for(let j=0;j<b.lots.length;j++){
        const l=b.lots[j],t=sky?j*2.4+theta:Math.PI*2*j/b.lots.length+theta;
        const rad=sky?r*(j%2?.52:1):r*(.37+.6*Math.sqrt((j+1)/b.lots.length));
        hit(l.file,x+Math.cos(t)*rad,y+Math.sin(t)*rad*(sky?.72:1),Math.max(10,z*12),Math.max(10,z*12));
      }
      labels.push([b.group.key||'root',x,y-r*(sky?.72:1)-14]);
    }
  }
  let k=0;
  if(graph||focus||city.mode==='imports')for(const [file,a] of points){
    for(const to of file.out){
      if(focus&&file!==focus&&to!==focus)continue;
      const b=points.get(to);if(!b||k++>800)continue;
      const c=focus?(file===focus?'#85faff':'#ffd47d'):color(file);
      line(a,b,c+(focus?'bd':'50'),focus?1.55:.9);
      city.routes.push([a,b,0,c]);
    }
  }
  if(sky||graph)for(const [f,[x,y]] of points){
    const c=color(f),r=Math.max(1.5,Math.min(11,(sky?2+Math.log10(f.size+1):2+Math.sqrt(f.in.length+1))*Math.sqrt(z)));
    if(graph)dot(x,y,r*1.85,c+'22');
    dot(x,y,r,c);
    if(sky){dot(x+r*.23,y+r*.18,r*.77,'#17234866');dot(x-r*.24,y-r*.3,r*.22,'#fff9')}
  }
  if(focus&&points.has(focus)){
    const [x,y]=points.get(focus);g.strokeStyle='#fff';g.lineWidth=2;
    g.beginPath();g.arc(x,y,11,0,Math.PI*2);g.stroke();g.lineWidth=1;tag(leaf(focus.path),x,y-28);
  }else if(city.labels)for(const args of labels.slice(0,24))tag(...args);
  city.project=(x,y)=>{const lot=lots.find(l=>l.x===x&&l.y===y);return points.get(lot?.file)||rotate(x,y)};
  city.effects();
}
