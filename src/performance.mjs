import {analyzeSource} from './intelligence.mjs';
import {group,connections} from './analysis.mjs';

let connection;
async function db(){
  if(!globalThis.indexedDB)return;
  return connection??=new Promise(resolve=>{
    const req=indexedDB.open('codeatlas2',1);
    req.onupgradeneeded=()=>req.result.createObjectStore('analysis');
    req.onsuccess=()=>resolve(req.result);
    req.onerror=req.onblocked=()=>resolve();
  });
}
async function cache(key,data){
  if(!key)return;
  try{
    const base=await db();if(!base)return;
    const store=base.transaction('analysis',data?'readwrite':'readonly').objectStore('analysis');
    if(data){
      const count=store.count();
      count.onsuccess=()=>{if(count.result>=350)store.clear();store.put(data,key)};
      return;
    }
    return await new Promise(resolve=>{
      const req=store.get(key);req.onsuccess=()=>resolve(req.result);req.onerror=()=>resolve();
    });
  }catch{return}
}

export function analyzer(repo,paths,signal){
  let worker,id=0;
  const pending=new Map();
  function dispose(){
    worker?.terminate();worker=null;
    for(const p of pending.values())p.reject(Error('Analysis cancelled'));
    pending.clear();
  }
  if(globalThis.Worker)try{
    worker=new Worker(new URL('./worker.mjs',import.meta.url),{type:'module'});
    worker.onerror=dispose;
    worker.onmessage=({data})=>{
      const p=pending.get(data.id);pending.delete(data.id);
      if(!p)return;
      if(data.error)p.reject(Error(data.error));else p.resolve(data.stats);
    };
    worker.postMessage({paths:[...paths]});
    signal.addEventListener('abort',dispose,{once:true});
  }catch{dispose()}
  return {
    async run(f,read){
      const key=!repo.local&&repo.name+'/'+repo.hist[0].sha+'/'+f.path;
      const value=await cache(key);
      signal.throwIfAborted();
      if(value)return value;
      const text=await read();signal.throwIfAborted();
      let result;
      if(worker)try{
        result=await new Promise((resolve,reject)=>{
          pending.set(++id,{resolve,reject});worker.postMessage({id,path:f.path,text});
        });
      }catch{signal.throwIfAborted()}
      result??=analyzeSource(f.path,text,paths);
      if(!repo.local)cache(key,result);
      return result;
    },
    close(){signal.removeEventListener('abort',dispose);dispose()}
  };
}

// Bound draw calls independently of the input size. Preserve a selected file
// and aggregate connected paths to the same bucket as their visible tower.
export function districts(groups,selected,limit=1200){
  const count=groups.reduce((n,g)=>n+g.files.length,0);
  if(count<=limit)return groups;
  const nodes=[],owner=new Map(),ordered=groups.flatMap(g=>g.files);
  const stride=Math.ceil(count/(limit-1));
  for(let i=0;i<count;i+=stride){
    const batch=ordered.slice(i,i+stride);
    if(batch.includes(selected)){nodes.push(selected);owner.set(selected,selected);batch.splice(batch.indexOf(selected),1)}
    if(!batch.length)continue;
    const a=batch[0],last=batch.at(-1),prefix=a.group===last.group?a.group.key:'More folders';
    const stats={refs:[],lines:0,score:null};let size=0;
    for(const f of batch){
      size+=f.size;stats.lines+=f.stats?.lines||0;
      if(f.stats?.score)stats.score=Math.max(stats.score||0,f.stats.score);
    }
    const node={path:(prefix?prefix+'/':'')+batch.length+' files · '+(i+1),size,stats,members:batch,in:[],out:[],links:[]};
    nodes.push(node);for(const f of batch)owner.set(f,node);
  }
  const original=selected?.group;
  const result=group(nodes);
  if(selected)selected.group=original;
  for(const n of nodes)if(n.members){
    for(const key of ['in','out'])n[key]=[...new Set(n.members.flatMap(f=>f[key].map(x=>owner.get(x))))].filter(x=>x&&x!==n);
  }
  return result;
}

// WebGL2 instancing for dense maps. Face normals and roof heights are shared
// by all instances. Depth testing rejects fragments behind closer buildings.
export class Towers{
  constructor(){
    this.canvas=document.createElement('canvas');
    const gl=this.gl=this.canvas.getContext('webgl2',{alpha:true,antialias:true,premultipliedAlpha:true});
    if(!gl)throw Error('WebGL2 unavailable');
    const program=this.program=gl.createProgram();
    function shader(type,source){
      const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);
      if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));
      gl.attachShader(program,s);gl.deleteShader(s);
    }
    shader(gl.VERTEX_SHADER,VERTEX);shader(gl.FRAGMENT_SHADER,FRAGMENT);
    gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error('Program link failed');
    gl.useProgram(program);
    const vertices=[];
    for(let side=0;side<5;side++){
      const x=[-.5,.5,.5,-.5],y=[-.5,-.5,.5,.5];
      for(const i of [0,1,2,2,3,0]){
        const k=side===4?i:(side+(i===1||i===2?1:0))%4;
        vertices.push(x[k],y[k],side===4||i>=2?1:0,[.48,.64,.4,.66,1][side]);
      }
    }
    this.mesh=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,this.mesh);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(vertices),gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,4,gl.FLOAT,false,0,0);
    this.instances=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,this.instances);
    for(const i of [1,2]){
      gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,4,gl.FLOAT,false,32,(i-1)*16);
      gl.vertexAttribDivisor(i,1);
    }
    gl.enable(gl.DEPTH_TEST);
  }
  draw(ctx,rows,[W,H,cx,cy,S,co,si,pitch,ratio]){
    const gl=this.gl,c=this.canvas;
    if(gl.isContextLost())throw Error('Context lost');
    if(c.width!==Math.round(W*ratio)||c.height!==Math.round(H*ratio)){
      c.width=Math.round(W*ratio);c.height=Math.round(H*ratio);
    }
    gl.viewport(0,0,c.width,c.height);
    gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.uniform4f(gl.getUniformLocation(this.program,'view'),W,H,cx,cy);
    gl.uniform4f(gl.getUniformLocation(this.program,'camera'),S,co,si,pitch);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(rows),gl.DYNAMIC_DRAW);
    gl.drawArraysInstanced(gl.TRIANGLES,0,30,rows.length/8);
    ctx.drawImage(c,0,0,W,H);
  }
  dispose(){
    const g=this.gl;g.deleteBuffer(this.mesh);g.deleteBuffer(this.instances);g.deleteProgram(this.program);
    g.getExtension('WEBGL_lose_context')?.loseContext();
  }
}
const VERTEX=`#version 300 es
layout(location=0) in vec4 vertex;
layout(location=1) in vec4 lot;
layout(location=2) in vec4 paint;
uniform vec4 view,camera;
out vec3 tint;
out vec2 uv;
void main(){
  vec2 p=lot.xy+lot.zw*vertex.xy;
  float h=paint.x*vertex.z+.11;
  float d=dot(p,camera.zy);
  float up=sqrt(1.-camera.w*camera.w);
  vec2 xy=vec2(p.x*camera.y-p.y*camera.z,d*camera.w-h*up);
  vec2 px=(view.zw+xy*camera.x)/view.xy;
  gl_Position=vec4(px.x*2.-1.,1.-px.y*2.,-(d*up+h*camera.w)/180.,1.);
  tint=paint.yzw*vertex.w;
  uv=vec2(h*camera.x,vertex.w);
}`;
const FRAGMENT=`#version 300 es
precision mediump float;
in vec3 tint;
in vec2 uv;
out vec4 color;
void main(){
  float stripe=uv.y>.95?1.:.68+.32*step(.62,fract(uv.x/4.));
  color=vec4(tint*stripe,1.);
}`;
