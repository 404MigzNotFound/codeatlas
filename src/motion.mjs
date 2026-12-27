const $=id=>document.getElementById(id);
export const skies={night:['#192b47','#0c182a','#070d18'],sunset:['#ba7064','#51324e','#1b1932'],day:['#cff5ff','#86b9de','#6690bd']};
export function motion(city){
  const map=$('mini'),overlay=$('weather'),c=overlay.getContext('2d'),down=new Set();
  let tick=0,last=0,spin=false,fx='Clear',traffic=!city.reduced;
  city.light='night';$('traffic').checked=traffic;
  const spinOff=()=>{spin=false;$('tour').setAttribute('aria-pressed',false)};
  city.stop=()=>{spinOff();city.flight=null;down.clear()};
  city.canvas.addEventListener('pointerdown',city.stop);
  city.canvas.addEventListener('wheel',city.stop);
  $('light').onchange=()=>{city.light=$('light').value;city.draw()};
  $('sky').onchange=()=>{fx=$('sky').value;city.draw()};
  $('traffic').onchange=()=>{traffic=$('traffic').checked;city.draw()};
  $('minimap').onchange=()=>{map.hidden=!$('minimap').checked;city.draw()};
  $('tour').onclick=()=>{
    spin=!spin;city.flight=null;
    $('tour').setAttribute('aria-pressed',spin);$('options').hidden=true;run();
  };
  city.fly=file=>{
    if(city.mode==='history'||city.walk)return;
    city.stop();
    requestAnimationFrame(()=>{
      const lot=city.scene.lots.find(b=>b.file===file||b.file.members?.includes(file));
      if(!lot||!city.project)return;
      const [x,y]=city.project(lot.x,lot.y,lot.h*.57),z=1.46,k=z/city.zoom;
      city.flight={start:performance.now(),a:[city.panX,city.panY,city.zoom],
        b:[(city.W/2-x+city.panX)*k,(city.H/2-y+city.panY)*k,z]};
      run();
    });
  };
  for(const action of ['keydown','keyup'])window.addEventListener(action,e=>{
    if(!city.walk||document.querySelector('dialog[open]')||/INPUT|SELECT|TEXTAREA/.test(e.target.tagName))return;
    const key=e.key.toLowerCase();
    if(!['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright'].includes(key))return;
    e.preventDefault();if(action==='keydown')down.add(key);else down.delete(key);run();
  });
  window.addEventListener('blur',()=>down.clear());
  for(const b of document.querySelectorAll('[data-walk]')){
    b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);down.add(b.dataset.walk);run()};
    b.onlostpointercapture=b.onpointercancel=()=>down.delete(b.dataset.walk);
  }
  city.street=enable=>{
    city.stop();city.walk=enable?{x:0,y:city.scene.d/2+.76,angle:-Math.PI/2}:null;
    $('street').hidden=!enable;$('stage').classList.toggle('walking',enable);
    $('options').hidden=true;city.hover=null;city.tip.hidden=true;city.draw();
  };
  $('walk').onclick=()=>city.street(true);
  $('leave').onclick=()=>city.street(false);
  function navigate(dt){
    const p=city.walk,keys=(a,b)=>Number(down.has(a)||down.has(b));
    p.angle+=dt*1.95*(keys('d','arrowright')-keys('a','arrowleft'));
    const step=dt*3.5*(keys('w','arrowup')-keys('s','arrowdown'));
    const nx=p.x+step*Math.cos(p.angle),ny=p.y+step*Math.sin(p.angle);
    const clear=(x,y)=>!city.scene.lots.some(b=>Math.abs(b.x-x)<b.w/2+.045&&Math.abs(b.y-y)<b.d/2+.045);
    if(Math.abs(nx)<city.scene.w/2+2&&clear(nx,p.y))p.x=nx;
    if(Math.abs(ny)<city.scene.d/2+2&&clear(p.x,ny))p.y=ny;
    city.draw();
  }
  function film(t){
    const {W,H}=city;
    c.clearRect(0,0,W,H);
    if(fx!=='Clear'){
      const grad=c.createLinearGradient(0,0,0,H);
      grad.addColorStop(0,fx==='Mist'?'#d6e5ff55':'#263d5e42');grad.addColorStop(1,'#b1d3ff00');
      c.fillStyle=grad;c.fillRect(0,0,W,H);
      if(fx==='Rain'){
        c.strokeStyle='#b6dfff70';c.beginPath();
        for(let i=1;i<=110;i++){
          const x=((i*81113-t*.041)%(W+35)+W+35)%(W+35),y=(i*713+t*(.3+i%5*.035))%(H+24);
          c.moveTo(x,y);c.lineTo(x-1.6,y+11);
        }
        c.stroke();
      }
    }
    if(!traffic||city.walk||!city.routes)return;
    for(let i=0;i<Math.min(city.routes.length,56);i++){
      const [a,b,lift,color]=city.routes[i],u=(t*.00033+i*.385)%1,f=u*u*(3-2*u);
      const x=a[0]+(b[0]-a[0])*f,y=a[1]+(b[1]-a[1])*f-3*lift*u*(1-u);
      c.fillStyle=color+'55';c.beginPath();c.arc(x,y,4,0,7);c.fill();
      c.fillStyle='#f4fbff';c.fillRect(x-1.4,y-1.4,3,3);
    }
  }
  function frame(t){
    tick=0;
    if(document.hidden||!city.scene)return;
    const dt=Math.min(.05,(t-last)/1000);last=t;
    if(spin&&!city.walk){city.angle+=dt*.18;city.draw()}
    if(city.walk&&down.size)navigate(dt);
    if(city.flight){
      const {start,a,b}=city.flight,u=city.reduced?1:Math.min(1,Math.max(0,(t-start)/540)),v=u*u*(3-2*u);
      [city.panX,city.panY,city.zoom]=a.map((x,i)=>x+(b[i]-x)*v);
      if(u===1)city.flight=null;city.draw();
    }
    film(t);
    if(spin||city.flight||city.walk&&down.size||fx==='Rain'||traffic&&!city.walk&&city.routes?.length)run();
  }
  function run(){if(!tick)tick=requestAnimationFrame(frame)}
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)run()});
  city.effects=()=>{
    const {W,H,scene}=city;
    if(overlay.width!==W||overlay.height!==H){overlay.width=W;overlay.height=H}
    film(performance.now());if(fx==='Rain'||traffic&&city.routes?.length)run();
    if(map.hidden)return;
    const g=map.getContext('2d'),kx=map.width/scene.w,ky=map.height/scene.d;
    g.clearRect(0,0,map.width,map.height);
    for(const b of scene.lots){
      g.fillStyle=b.file===city.selected?'#ffffff':b.file.group.color;
      g.fillRect((b.x-b.w/2)*kx+map.width/2,(b.y-b.d/2)*ky+map.height/2,b.w*kx,b.d*ky);
    }
    const p=city.walk;
    if(p){g.beginPath();g.arc(p.x*kx+map.width/2,p.y*ky+map.height/2,7,0,7);g.fillStyle='white';g.fill()}
  };
  map.onclick=e=>{
    const rect=map.getBoundingClientRect(),s=city.scene;
    const x=((e.clientX-rect.left)/rect.width-.5)*s.w,y=((e.clientY-rect.top)/rect.height-.5)*s.d;
    const closest=s.lots.reduce((a,b)=>Math.hypot(a.x-x,a.y-y)<Math.hypot(b.x-x,b.y-y)?a:b);
    if(city.walk)city.street(false);
    city.choose(closest.file);
    if(!closest.file.members)city.fly(closest.file);
  };
}

// Perspective street camera with near-plane clipping, collision and a depth order.
export function street(city){
  const {ctx:g,W,H,walk:p,scene}=city;
  const sky=skies[city.light],focal=Math.min(W*.82,H*1.15),horizon=H*.57;
  const gradient=g.createLinearGradient(0,0,0,horizon);
  gradient.addColorStop(0,sky[2]);gradient.addColorStop(1,city.light==='night'?'#42618e':sky[0]);
  g.fillStyle=gradient;g.fillRect(0,0,W,horizon);g.fillStyle='#101c2c';g.fillRect(0,horizon,W,H);
  const sin=Math.sin(p.angle),cos=Math.cos(p.angle);
  const eye=(x,y)=>[-(x-p.x)*sin+(y-p.y)*cos,(x-p.x)*cos+(y-p.y)*sin];
  const project=([x,z],h)=>[W/2+focal*x/z,horizon+focal*(.48-h)/z];
  function poly(pts,color){
    g.beginPath();for(const [x,y] of pts)g.lineTo(x,y);
    g.closePath();g.fillStyle=color;g.fill();g.strokeStyle='#b6daff55';g.stroke();
  }
  city.hits=[];const faces=[];
  for(const b of scene.lots){
    const x=b.x-b.w/2,y=b.y-b.d/2;
    const corners=[eye(x,y),eye(x+b.w,y),eye(x+b.w,y+b.d),eye(x,y+b.d)];
    if(corners.every(a=>a[1]>.06)&&b.h<.48)faces.push({points:corners.map(a=>project(a,b.h)),color:b.file.group.color,z:eye(b.x,b.y)[1]-.01,b});
    for(let i=0;i<4;i++){
      if(![p.y<y,p.x>x+b.w,p.y>y+b.d,p.x<x][i])continue;
      let a=corners[i],d=corners[(i+1)%4];
      if(a[1]<.06&&d[1]<.06)continue;
      const clip=(m,n)=>[m[0]+(n[0]-m[0])*(.06-m[1])/(n[1]-m[1]),.06];
      if(a[1]<.06)a=clip(a,d);if(d[1]<.06)d=clip(d,a);
      const points=[project(a,0),project(d,0),project(d,b.h),project(a,b.h)];
      if(points.every(x=>x[0]<0)||points.every(x=>x[0]>W))continue;
      faces.push({points,a,d,b,z:(a[1]+d[1])/2,color:b.file.group.color+(i%2?'83':'56')});
    }
  }
  for(const {points,a,d,b,color,z} of faces.sort((a,b)=>b.z-a.z)){
    poly(points,'#101c32');poly(points,color);
    const xs=points.map(q=>q[0]),ys=points.map(q=>q[1]);
    city.hits.push({file:b.file,poly:points,left:Math.min(...xs),right:Math.max(...xs),top:Math.min(...ys),bottom:Math.max(...ys)});
    if(!a||z>17)continue;
    for(let j=.16;j<b.h-.04;j+=.18){
      const at=(u,v)=>project([a[0]+(d[0]-a[0])*u,a[1]+(d[1]-a[1])*u],v);
      poly([at(.08,j),at(.92,j),at(.92,j+.055),at(.08,j+.055)],b.file.group.color);
    }
  }
  city.effects();
}
