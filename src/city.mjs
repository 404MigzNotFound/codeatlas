import {renderView} from './views.mjs';
import {motion,skies,street} from './motion.mjs';
import {districts,Towers} from './performance.mjs';
import {heat} from './intelligence.mjs';
import {langColors,lang,fmt} from './analysis.mjs';

const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const changes={added:'#46edab',modified:'#ffb450',removed:'#ff738c'};
function hash(s){
  let v=5381;
  for(let i=0;i<s.length;i++)v=(Math.imul(v,33)^s.charCodeAt(i))>>>0;
  return v;
}
function mix(hex,t){
  const rgb=parseInt(hex.slice(1),16);
  return 'rgb('+[16,8,0].map((shift,i)=>Math.round([6,14,32][i]*(1-t)+(rgb>>shift&255)*t)).join(',')+')';
}

// Weighted binary partition keeps every district contiguous. Pick a grid
// that favors square lots while avoiding empty rows in narrow districts.
export function layout(groups,metric='size'){
  const blocks=[],lots=[];
  const count=groups.reduce((n,g)=>n+g.files.length,0);
  const length=Math.sqrt(count)*1.52;
  const sizes=metric==='size'?groups.flatMap(g=>g.files.map(f=>f.size)).sort((a,b)=>a-b):[];
  const scale=Math.max(4000,(sizes[Math.floor(sizes.length*.85)]||0)*.43);
  const weight=gs=>gs.reduce((n,g)=>n+g.files.length+Math.sqrt(g.files.length)*0.8,0);
  function split(gs,x,y,w,d){
    if(gs.length>1){
      const total=weight(gs);
      let n=1,part=weight(gs.slice(0,1));
      while(n<gs.length-1&&Math.abs(part+weight([gs[n]])-total/2)<Math.abs(part-total/2)){
        part+=weight([gs[n++]]);
      }
      const frac=part/total,across=w>=d;
      const k=across?w*frac:d*frac;
      split(gs.slice(0,n),x,y,across?k:w,across?d:k);
      split(gs.slice(n),x+(across?k:0),y+(across?0:k),across?w-k:w,across?d:d-k);
      return;
    }
    const group=gs[0],files=group.files,num=files.length;
    const margin=Math.min(.31,w*.095,d*.095),a=w-2*margin,b=d-2*margin;
    const block={x:x+w/2,y:y+d/2,w:a,d:b,group,lots:[]};
    blocks.push(block);
    let best=Infinity,cols=1;
    for(let c=1;c<=num;c++){
      const r=Math.ceil(num/c),score=Math.abs(Math.log((a/c)/(b/r)))+(r*c-num)/num*1.6;
      if(score<best){best=score;cols=c;}
    }
    const rows=Math.ceil(num/cols);
    files.forEach((file,i)=>{
      const seed=hash(file.path),row=Math.floor(i/cols),col=i%cols;
      const cx=x+margin+(col+.5+(row===rows-1?(rows*cols-num)/2:0))*a/cols;
      const cy=y+margin+(row+.5)*b/rows;
      const fill=.66+.14*(seed%101)/100;
      const raw=metric==='size'?Math.sqrt(file.size/scale):metric==='links'?Math.sqrt(file.in.length+file.out.length)*.57:
        metric==='lines'?Math.sqrt((file.stats?.lines||0)/90):Math.sqrt((file.stats?.score||0)/12);
      const height=raw<=1.4?raw*1.68:2.352+Math.log1p(raw-1.4)*1.6;
      const h=.18+Math.min(5.6,height)*Math.min(1,length/9);
      const lot={x:cx,y:cy,w:a/cols*fill,d:b/rows*fill,seed,h,file};
      lots.push(lot);block.lots.push(lot);
    });
  }
  if(groups.length)split(groups,-length*.55,-length*.455,length*1.1,length*.91);
  return {blocks,lots,w:length*1.1,d:length*.91};
}

export class City {
  constructor(canvas,tip,choose){
    this.canvas=canvas;this.ctx=canvas.getContext('2d',{alpha:false});
    this.tip=tip;this.choose=choose;this.labels=true;this.metric='size';this.mode='city';
    this.points=new Map();this.hits=[];this.reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.view="city";this.reset();
    this.controls();motion(this);
    new ResizeObserver(()=>this.resize()).observe(canvas);
    this.resize();
  }
  reset(){
    this.stop?.();if(this.walk)this.street(false);
    this.angle=.66;this.pitch=.54;this.zoom=1;this.panX=0;this.panY=0;
    this.draw();
  }
  resize(){
    const {clientWidth:w,clientHeight:h}=this.canvas;
    const ratio=Math.min(devicePixelRatio||1,this.cap||2,Math.sqrt(4800000/(w*h)));
    if(!w||!h)return;
    this.W=w;this.H=h;this.ratio=ratio;
    this.canvas.width=Math.round(w*ratio);this.canvas.height=Math.round(h*ratio);
    this.ctx.setTransform(ratio,0,0,ratio,0,0);
    this.draw();
  }
  set(groups){
    this.groups=groups;
    this.clustered=groups.reduce((n,g)=>n+g.files.length,0)>1200;
    const visible=districts(groups,this.selected);
    this.scene=layout(visible,this.metric);
    this.hover=null;this.tip.hidden=true;
    if(!this.reduced&&!this.started){this.born=performance.now();this.started=true;}
    this.draw();
  }
  draw(){
    if(!this.pending)this.pending=requestAnimationFrame(()=>{this.pending=null;
      const t=performance.now();this.render();
      if(this.points.size){
        this.slow=performance.now()-t>21?(this.slow||0)+1:0;
        if(this.slow>=4&&this.ratio>1){this.cap=1;this.resize()}
      }else if(this.cap){this.cap=null;this.slow=0;this.resize()}});
  }
  zoomBy(factor,x=this.W/2,y=this.H/2){
    const z=clamp(this.zoom*factor,.32,9),k=z/this.zoom;
    this.panX=this.panX*k+(x-this.W/2)*(1-k);
    this.panY=this.panY*k+(y-this.H/2)*(1-k);
    this.zoom=z;this.draw();
  }
  hit(x,y){
    for(let i=this.hits.length-1;i>=0;i--){
      const t=this.hits[i];
      if(x<t.left||x>t.right||y<t.top||y>t.bottom)continue;
      if(t.poly){
        let inside=false;
        for(let j=0,k=t.poly.length-1;j<t.poly.length;k=j++){
          const [ax,ay]=t.poly[j],[bx,by]=t.poly[k];
          if((ay>y)!==(by>y)&&x<(bx-ax)*(y-ay)/(by-ay)+ax)inside=!inside;
        }
        if(!inside)continue;
      }
      return t.file;
    }
  }
  controls(){
    const el=this.canvas,points=this.points;
    let drag=false,origin,dist;
    const clear=()=>{this.hover=null;this.tip.hidden=true;this.draw()};
    el.addEventListener('contextmenu',e=>e.preventDefault());
    el.addEventListener('wheel',e=>{
      e.preventDefault();clear();
      this.zoomBy(Math.exp(-clamp(e.deltaY*(e.deltaMode?16:1),-200,200)*.0016),e.offsetX,e.offsetY);
    },{passive:false});
    el.onpointerdown=e=>{
      el.setPointerCapture(e.pointerId);points.set(e.pointerId,[e.clientX,e.clientY]);
      drag=points.size>1;origin=[e.clientX,e.clientY];dist=null;clear();
    };
    el.onpointermove=e=>{
      const p=points.get(e.pointerId);
      if(!p){
        if(e.pointerType==='touch')return;
        const file=this.hit(e.offsetX,e.offsetY);
        el.style.cursor=file?'pointer':'grab';
        if(this.hover!==file){this.hover=file;this.draw();}
        this.tip.hidden=!file;
        if(file){
          this.tip.textContent=file.path+'  ·  '+fmt(file.size);
          this.tip.style.left=clamp(e.offsetX+14,8,this.W-this.tip.offsetWidth-8)+'px';
          this.tip.style.top=clamp(e.offsetY-44,8,this.H-40)+'px';
        }
        return;
      }
      const dx=e.clientX-p[0],dy=e.clientY-p[1];
      if(Math.hypot(e.clientX-origin[0],e.clientY-origin[1])>4)drag=true;
      if(!drag)return;
      points.set(e.pointerId,[e.clientX,e.clientY]);el.style.cursor='grabbing';
      if(this.walk){this.walk.angle-=dx*.006;this.draw();return}
      if(points.size===2){
        const [a,b]=points.values(),r=Math.hypot(a[0]-b[0],a[1]-b[1]);
        if(dist&&r)this.zoomBy(r/dist);dist=r;
        this.panX+=dx/2;this.panY+=dy/2;
      }else if(this.view==='area'||this.view==='plan'||e.shiftKey||e.buttons!==1||this.moveMode){
        this.panX+=dx;this.panY+=dy;
      }else{
        this.angle-=dx*.007;
        this.pitch=clamp(this.pitch+dy*.003,.16,.995);
      }
      this.draw();
    };
    el.onpointerleave=clear;
    el.onpointercancel=e=>{points.delete(e.pointerId);drag=true;clear()};
    el.onpointerup=e=>{
      if(!points.delete(e.pointerId))return;
      el.style.cursor='grab';
      if(!drag)this.choose(this.hit(e.offsetX,e.offsetY));
      clear();
    };
    el.onkeydown=e=>{
      if(this.walk)return;
      const actions={ArrowLeft:()=>this.angle+=.12,ArrowRight:()=>this.angle-=.12,
        ArrowUp:()=>this.pitch=clamp(this.pitch+.06,.16,.995),ArrowDown:()=>this.pitch=clamp(this.pitch-.06,.16,.995),
        '+':()=>this.zoomBy(1.2),'=':()=>this.zoomBy(1.2),'-':()=>this.zoomBy(.83),'0':()=>this.reset()};
      if(Object.hasOwn(actions,e.key)){e.preventDefault();actions[e.key]();this.draw();}
    };
  }
  render(){
    if(!this.W||!this.scene)return;
    this.routes=[];
    if(this.walk)return street(this);
    if(this.view!=='city'&&this.mode!=='history')return renderView(this);
    const {ctx:g,W,H,scene,angle,pitch,mode,selected,hover}=this;
    const {lots,blocks,w,d}=scene;
    const focus=selected||hover;
    const co=Math.cos(angle),si=Math.sin(angle),up=Math.sqrt(1-pitch*pitch);
    const vertical=mode==='history'?160:0;
    const available=H-vertical;
    const rear=Math.hypot(w,d)*pitch/2;
    // Keep the camera stable while orbiting. Fit the actual skyline at home.
    let top=rear+.12*up;
    for(const b of lots){
      const roof=((b.w/2-b.x)*.613+(b.d/2-b.y)*.79)*pitch+(b.h+.32)*up;
      top=Math.max(top,roof);
    }
    const bottom=rear+.65*up;
    const narrow=W<600, padTop=narrow?76:102, padBottom=narrow?52:60;
    const S=Math.min((W-(narrow?22:74))/(Math.hypot(w,d)+.52),Math.max(95,available-padTop-padBottom)/(top+bottom),116)*this.zoom;
    const cx=W/2+this.panX,cy=available/2+S*(top-bottom)/2+this.panY+(padTop-padBottom)/2;
    const progress=this.born==null?1:clamp((performance.now()-this.born)/640,0,1);
    if(progress<1)this.draw();else this.born=null;
    const elapsed=this.morph?Math.min(1,(performance.now()-this.morph.start)/650):1;
    if(elapsed<1)this.draw();
    const rise=b=>{
      if(this.morph){
        const state=this.morph.states.get(b.file.path);
        if(state==='added')return b.h*(.05+.95*elapsed);
        if(state==='removed')return b.h*(1-.92*elapsed);
        if(state==='modified')return b.h*(1+.18*Math.sin(Math.PI*elapsed));
      }
      return progress===1?b.h:b.h*(1-Math.pow(1-clamp(progress*1.22-(b.seed%100)/500,0,1),3));
    };
    const proj=(x,y,z=0)=>[cx+(x*co-y*si)*S,cy+((x*si+y*co)*pitch-z*up)*S];
    this.project=proj;
    const depth=o=>o.x*si+o.y*co;
    const path=(a,close=false)=>{
      g.beginPath();g.moveTo(...a[0]);for(let i=1;i<a.length;i++)g.lineTo(...a[i]);if(close)g.closePath();
    };
    function polygon(a,fill,stroke,width=.8){
      path(a,true);g.fillStyle=fill;g.fill();
      if(stroke){g.strokeStyle=stroke;g.lineWidth=width;g.stroke();}
    }
    function line(a,b,color,width=1){
      g.beginPath();g.moveTo(...a);g.lineTo(...b);g.strokeStyle=color;g.lineWidth=width;g.stroke();
    }
    function dot(a,r,c){g.beginPath();g.arc(...a,r,0,Math.PI*2);g.fillStyle=c;g.fill();}
    const corners=(x,y,w,d,z)=>[proj(x-w/2,y-d/2,z),proj(x+w/2,y-d/2,z),proj(x+w/2,y+d/2,z),proj(x-w/2,y+d/2,z)];
    const front=si>0?(co>0?2:1):(co>0?3:0);
    const back=(front+2)%4,left=(front+1)%4,right=(front+3)%4;
    const bg=g.createRadialGradient(W*.5,H*.44,0,W*.5,H*.45,Math.max(W,H)*.75);
    const sky=skies[this.light];
    bg.addColorStop(0,sky[0]);bg.addColorStop(.57,sky[1]);bg.addColorStop(1,sky[2]);
    g.fillStyle=bg;g.fillRect(0,0,W,H);
    const span=Math.hypot(W+Math.abs(this.panX),H+Math.abs(this.panY))/pitch,step=clamp(S*1.16,27,85);
    g.save();g.translate(cx,cy);g.scale(1,pitch);g.rotate(angle);
    g.lineWidth=1;g.strokeStyle='#577fb52b';g.beginPath();
    for(let i=-Math.ceil(span/step)*step;i<span;i+=step){
      g.moveTo(i,-span);g.lineTo(i,span);g.moveTo(-span,i);g.lineTo(span,i);
    }
    g.stroke();g.restore();
    this.hits=[];
    function base(x,y,w,d,z,h,top,side,edge){
      const a=corners(x,y,w,d,z),b=corners(x,y,w,d,z-h);
      polygon([a[left],a[front],a[right],b[right],b[front],b[left]],side,edge,.85);
      polygon(a,top,edge,.9);return a;
    }
    if(!lots.length)return;
    const pad=Math.min(.35,w*.04);
    base(0,0,w+pad,d+pad,-.31,.21,'#0d1d37','#070e1c','#294665');
    base(0,0,w+pad,d+pad,-.08,.22,'#101f33','#132a46','#45709c');
    base(0,0,w,d,0,.1,'#0a1324','#192d49','#314c6b');
    const light=S>10&&lots.length<700;
    const rich=S>19&&lots.length<450;
    for(const b of blocks){
      const {x,y,w,d,group}=b;
      const color=mode==='history'?'#6887bc':group.color;
      base(x,y,w,d,.1,.11,mix(color,.15),'#162c44',mix(color,.55));
      if(light){
        for(const axis of [0,1]){
          const long=axis?d:w;
          const p=t=>axis?proj(x-w/2-.135,y+t,0):proj(x+t,y-d/2-.135,0);
          g.setLineDash([2,4]);line(p(-long/2),p(long/2),'#6e9abe99',1);g.setLineDash([]);
          for(let i=0;i<long-.28;i+=1.47){
            const t=i-long/2+.1;
            line(p(t),p(t+.13),i%3<1?'#ffbc74':'#91e6ff',1.65);
          }
        }
        if(!focus&&mode==='city'){
          const b1=proj(x-w/2,y+d/2+.115,0),b2=proj(x+w/2,y+d/2+.115,0);
          this.routes.push([b1,b2,0,color]);
        }
        const a=corners(x,y,w-.14,d-.14,.105);
        for(let i=0;i<4;i++){
          const u=a[i],v=a[(i+1)%4];
          line(u,[u[0]+(v[0]-u[0])*.16,u[1]+(v[1]-u[1])*.16],color,1.4);
        }
      }
    }
    const map=new Map(),placed=[];
    const linked=focus?new Set([focus,...focus.in,...focus.out]):null;
    const match=f=>!this.query||f.path.toLowerCase().includes(this.query)||f.members?.some(m=>m.path.toLowerCase().includes(this.query));
    const shade=(f)=>mode==='history'?(this.authorTint&&this.change?.has(f.path)?this.authorTint:changes[this.change?.get(f.path)||f.members?.map(x=>this.change?.get(x.path)).find(Boolean)]||'#446080'):
      this.heat?heat(f.stats?.score):this.byLanguage?(langColors[lang(f.path)]||'#9babc9'):f.group.color;
    for(const lot of lots){
      const {x,y,w,d,h,file}=lot;
      map.set(file,proj(x,y,rise(lot)+.11));
      if(light){
        const a=corners(x,y,w,d,.11);
        const shadow=corners(x+.23,y+.14,w,d,.11);
        polygon([a[0],a[1],shadow[1],shadow[2],shadow[3],a[3]],'#00091a77');
      }
    }
    lots.sort((a,b)=>depth(a)-depth(b));
    let gpu=false;
    if(lots.length>360&&!this.noGL){
      try{
        this.gpu??=new Towers();
        const rows=[];
        for(const lot of lots){
          const {x,y,w,d,file}=lot,[sx,sy]=map.get(file);
          if(sx+S*(w+d)<0||sx-S*(w+d)>W||sy+S*(lot.h+w+d)<0||sy-S*(w+d)>H)continue;
          const color=focus===file||hover===file?'#ffffff':!match(file)||linked&&!linked.has(file)?'#344e70':shade(file);
          const rgb=parseInt(color.slice(1),16);
          rows.push(x,y,w,d,rise(lot),(rgb>>16)/255,((rgb>>8)&255)/255,(rgb&255)/255);
        }
        this.gpu.draw(g,rows,[W,H,cx,cy,S,co,si,pitch,this.ratio]);gpu=true;
      }catch{this.noGL=true;this.gpu?.dispose();this.gpu=null}
    }else if(this.gpu){this.gpu.dispose();this.gpu=null}
    for(const lot of lots){
      const {x,y,w,d,file,seed}=lot,h=rise(lot),active=focus===file||hover===file;
      const a=corners(x,y,w,d,h+.11),b=corners(x,y,w,d,.11);
      if(a[right][0]<-4||a[left][0]>W+4||a[back][1]>H+8||b[front][1]<0)continue;
      const muted=!match(file)||linked&&!linked.has(file)&&!active;
      let color=active?'#e4faff':shade(file);
      if(muted)color='#344e70';
      const poly=[a[back],a[right],b[right],b[front],b[left],a[left]];
      this.hits.push({file,poly,left:a[left][0],right:a[right][0],top:a[back][1],bottom:b[front][1]});
      if(gpu)continue;
      const tone=t=>mix(color,t);
      for(const [index,level] of [[left,.58],[right,.34]]){
        const l=a[index],r=a[front],bottom=b[front][1];
        const grad=g.createLinearGradient(0,r[1],0,bottom);
        grad.addColorStop(0,tone(level+.12));grad.addColorStop(1,tone(level*.44));
        polygon([l,r,b[front],b[index]],grad,tone(level+.04),.72);
        if(light&&!muted&&h*S*up>8){
          const dx=r[0]-l[0],dy=r[1]-l[1],tall=bottom-r[1];
          const rows=clamp(Math.floor(tall/5),1,58),cols=clamp(Math.round(Math.abs(dx)/5),1,15);
          for(let j=0;j<rows;j++){
            const oy=(j+.64)*tall/rows;
            const start=[l[0]+dx*.08,l[1]+dy*.08+oy],end=[r[0]-dx*.08,r[1]-dy*.08+oy];
            line(start,end,'#06132c8a',Math.min(3,tall/rows*.58));
            if(!rich)continue;
            let bits=Math.imul(seed+j*131,2654435761)>>>0;
            for(let k=0;k<cols;k++){
              const u=(k+.18)/cols,v=(k+.8)/cols;
              if((bits>>k&3)===0||(j%6===0&&seed%5===0)){
                line([l[0]+dx*u,l[1]+dy*u+oy],[l[0]+dx*v,l[1]+dy*v+oy],
                  k%4===0?'#eaffffbd':color,Math.min(2,tall/rows*.34));
              }
            }
          }
          if(seed%4===1)line([l[0]+dx*.18,l[1]+dy*.18],[l[0]+dx*.18,l[1]+dy*.18+tall],color,1.2);
        }
      }
      line(a[front],b[front],tone(.75),.9);
      polygon(a,color,muted?color:'#ffffff88',.95);
      if(rich&&w*S>12&&d*S>12&&!muted){
        polygon(corners(x,y,w*.78,d*.78,h+.12),tone(.74),color,.75);
        const ext=lang(file.path);
        if(['JSON','SQL','YAML'].includes(ext)){
          for(let i=0;i<3;i++){
            const p=proj(x,y,h+.16+.085*i);g.beginPath();g.ellipse(...p,w*S*.26,d*S*pitch*.26,0,0,Math.PI*2);
            g.fillStyle=tone(.55+.13*i);g.fill();g.strokeStyle=color;g.stroke();
          }
        }else if(/(?:api|route|server)/i.test(file.path)){
          for(const sign of [-1,1]){
            const p=proj(x+sign*w*.21,y,h+.48);
            line(proj(x+sign*w*.21,y,h+.1),p,color,2);dot(p,2,'#fff2da');
          }
        }else if(['CSS','HTML','Vue','Svelte'].includes(ext)||/component|^ui\//i.test(file.path)){
          base(x,y,w*.65,d*.65,h+.22,.11,tone(.85),tone(.58),color);
          base(x,y,w*.36,d*.36,h+.34,.12,color,tone(.67),tone(.95));
        }else if(seed%3!==0){
          const s=seed%3===1?.45:.62;
          base(x,y,w*s,d*s,h+.21,.09,tone(.98),tone(.48),tone(.89));
        }else polygon(corners(x,y,w*.52,d*.52,h+.13),tone(.53),tone(.9));
        if(h>2.5&&seed%3!==1){
          const tip=proj(x,y,h+.62);
          line(proj(x,y,h+.19),tip,'#c6e8ff',1.15);dot(tip,2.9,'#ff7e7777');dot(tip,1.45,'#ffe5bb');
        }
      }
      if(active){path(poly,true);g.strokeStyle='#fff';g.lineWidth=2;g.stroke();}
    }
    // Edges are drawn after buildings so the path between two roofs stays visible.
    if(mode==='imports'||focus&&mode==='city'){
      let drawn=0;
      for(const {file} of lots)for(const other of file.out){
        if(focus&&focus!==file&&focus!==other||!map.has(other)||drawn++>(focus?120:160))continue;
        const a=map.get(file),b=map.get(other),lift=clamp(Math.abs(a[0]-b[0])*.24,35,166);
        const color=focus?(focus===file?'#6df8fc':'#ffce77'):file.group.color;
        this.routes.push([a,b,lift,color]);
        g.beginPath();g.moveTo(...a);
        g.bezierCurveTo(a[0],a[1]-lift,b[0],b[1]-lift,...b);
        g.lineWidth=focus?1.85:1.1;g.strokeStyle=color+(focus?'dd':'5c');g.stroke();
        if(focus){
          dot(a,2.6,color);polygon([[b[0],b[1]+2],[b[0]-4,b[1]-7],[b[0]+4,b[1]-7]],color);
        }
      }
    }
    if(this.labels&&!this.points.size&&progress>=.78){
      const label=(text,at,color,isFile)=>{
        const font=W<550?10.5:12;
        g.font='600 '+font+'px "Segoe UI",system-ui,sans-serif';
        const str=text.length>21?text.slice(0,19)+'…':text;
        const width=Math.ceil(g.measureText(str).width)+30,hh=W<550?21:25;
        let tx=Math.round(at[0]-width/2),ty=Math.round(at[1]-hh-19);
        if(tx<6||tx+width>W-7||ty<54||ty>available-48)return;
        if(placed.some(([a,b,c])=>a<tx+width+4&&tx<c+4&&Math.abs(ty-b)<hh+5))return;
        placed.push([tx,ty,tx+width]);
        line([at[0],ty+hh],at,color+'a8',1);dot(at,2.2,color);
        g.beginPath();g.roundRect(tx,ty,width,hh,6);
        g.fillStyle='#0b1425f5';g.fill();g.strokeStyle=isFile?color:color+'6a';g.lineWidth=1;g.stroke();
        dot([tx+12,ty+hh/2],3.2,color);
        g.fillStyle='#edf4ff';g.textBaseline='middle';g.fillText(str,tx+21,ty+hh/2);
      };
      if(focus&&map.has(focus))label(focus.path,map.get(focus),'#ebfaff',true);
      if(!focus)for(const block of blocks.slice(0,W<550?5:9)){
        if(block.lots.length<2&&blocks.length>5)continue;
        const anchor=block.lots.map(l=>map.get(l.file)).sort((a,b)=>a[1]-b[1])[0];
        label(block.group.key||'root',anchor,this.byLanguage||mode==='history'?'#95b9e8':block.group.color);
      }
    }
    this.effects();
  }
}
