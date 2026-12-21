import express from "express";
import crypto from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename=fileURLToPath(import.meta.url),__dirname=path.dirname(__filename),PUBLIC_DIR=path.join(__dirname,"public");
const app=express(),PORT=process.env.PORT||3000,ADMIN_PASSWORD=process.env.ADMIN_PASSWORD||"troque-esta-senha";
app.use(express.json());app.use(express.static(PUBLIC_DIR));

let queue=[],current=null,lastResult=null,spinning=false;
const registrations=new Map();
const prizes=Array.from({length:10},(_,i)=>(i+1)*1000);
const COOLDOWN=24*60*60*1000;

function publicState(){
  const safeCurrent=current?{id:current.id,name:current.name,startedAt:current.startedAt}:null;
  return {queue,current:safeCurrent,lastResult,spinning};
}
function adminState(){
  return {queue,current,lastResult,spinning,cooldowns:[...registrations.entries()].map(([name,at])=>({name,at,remaining:Math.max(0,COOLDOWN-(Date.now()-at))})).filter(x=>x.remaining>0)};
}
function admin(req,res,next){const token=req.get("x-admin-password");if(!token||token!==ADMIN_PASSWORD)return res.status(401).json({error:"Senha incorreta."});next()}

app.get("/api/state",(_req,res)=>res.json(publicState()));
app.get("/api/admin/state",admin,(_req,res)=>res.json(adminState()));
app.get("/api/admin/check",admin,(_req,res)=>res.json({ok:true}));

app.post("/api/join",(req,res)=>{
  const name=String(req.body?.name||"").trim().slice(0,24);
  if(!name)return res.status(400).json({error:"Digite seu nome."});
  const key=name.toLocaleLowerCase("pt-BR");
  if(queue.some(p=>p.name.toLocaleLowerCase("pt-BR")===key)||current?.name.toLocaleLowerCase("pt-BR")===key)
    return res.status(409).json({error:"Esse nome já está participando."});
  const previous=registrations.get(key);
  if(previous&&Date.now()-previous<COOLDOWN){
    const remaining=COOLDOWN-(Date.now()-previous),hours=Math.ceil(remaining/3600000);
    return res.status(429).json({error:`Você já se cadastrou. Aguarde mais ${hours} hora(s) para se cadastrar novamente.`});
  }
  registrations.set(key,Date.now());
  queue.push({id:crypto.randomUUID(),name,joinedAt:Date.now()});
  res.json({ok:true,state:publicState()});
});

app.post("/api/admin/start",admin,(_req,res)=>{
  if(spinning)return res.status(409).json({error:"Já existe uma rodada em andamento."});
  if(!queue.length)return res.status(400).json({error:"Não há jogadores cadastrados."});
  const player=queue.shift(),targetIndex=crypto.randomInt(0,10);
  current={id:player.id,name:player.name,targetIndex,startedAt:Date.now()};spinning=true;
  const prize=prizes[targetIndex];
  setTimeout(()=>{if(spinning&&current?.id===player.id){lastResult={name:player.name,prize,targetIndex,at:Date.now()};current=null;spinning=false}},6500);
  res.json({ok:true,state:adminState()});
});
app.post("/api/admin/skip",admin,(_req,res)=>{
  if(!queue.length)return res.status(400).json({error:"Não há jogadores na lista."});
  const skipped=queue.shift();res.json({ok:true,skipped:skipped.name,state:adminState()});
});
app.post("/api/admin/clear",admin,(_req,res)=>{
  if(spinning)return res.status(409).json({error:"Aguarde a bolinha terminar antes de limpar."});
  queue=[];res.json({ok:true,state:adminState()});
});
app.post("/api/admin/reset",admin,(_req,res)=>{
  if(spinning)return res.status(409).json({error:"Aguarde a bolinha terminar antes de resetar."});
  queue=[];lastResult=null;registrations.clear();res.json({ok:true,state:adminState()});
});

app.get("/admin",(_req,res)=>res.sendFile(path.join(PUBLIC_DIR,"admin.html")));
app.listen(PORT,()=>console.log(`Vitorcrf1 Prêmios online na porta ${PORT}`));
