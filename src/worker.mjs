import {analyzeSource} from './intelligence.mjs';
let paths;
self.onmessage=({data})=>{
  if(data.paths){paths=new Set(data.paths);return}
  try{self.postMessage({id:data.id,stats:analyzeSource(data.path,data.text,paths)})}
  catch{self.postMessage({id:data.id,error:'Could not analyze this file.'})}
};
