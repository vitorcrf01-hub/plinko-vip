import express from "express";
import crypto from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
const __filename=fileURLToPath(import.meta.url),__dirname=path.dirname(__filename),PUBLIC_DIR=path.join(__dirname,"public");
const app=express(),PORT=process.env.PORT||3000,ADMIN_PASSWORD=process.env.ADMIN_PASSWORD||"troque-esta-senha";
app.use(express.json());app.use(express.static(PUBLIC_DIR));
let queue=[],current=null,lastResult=null,spinning=false;
const prizes=Array.from({length:10},(_,i)=>(i+1)*1000);
function publicState(){return{queue,current,lastResult,spinning}}
function admin(req,res,next){const token=req.get("x-admin-password");if(!token||token!==ADMIN_PASSWORD)return res.status(401).json({error:"Senha incorreta."});next()}
app.get("/api/state",(_req,res)=>res.json(publicState()));
app.get("/api/admin/check",admin,(_req,res)=>res.json({ok:true}));
app.post("/api/join",(req,res)=>{const name=String(req.body?.name||"").trim().slice(0,24);if(!name)return res.status(400).json({error:"Digite seu nome."});if(queue.some(p=>p.name.toLowerCase()===name.toLowerCase())||current?.name.toLowerCase()===name.toLowerCase())return res.status(409).json({error:"Esse nome já está participando."});queue.push({id:crypto.randomUUID(),name,joinedAt:Date.now()});res.json({ok:true,state:publicState()})});
app.post("/api/admin/start",admin,(_req,res)=>{if(spinning)return res.status(409).json({error:"Já existe uma rodada em andamento."});if(!queue.length)return res.status(400).json({error:"A fila está vazia."});const player=queue.shift(),targetIndex=crypto.randomInt(0,10);current={id:player.id,name:player.name,targetIndex,startedAt:Date.now()};spinning=true;const prize=prizes[targetIndex];setTimeout(()=>{if(spinning&&current?.id===player.id){lastResult={name:player.name,prize,targetIndex,at:Date.now()};current=null;spinning=false}},6500);res.json({ok:true,state:publicState()})});
app.post("/api/admin/skip",admin,(_req,res)=>{if(!queue.length)return res.status(400).json({error:"A fila está vazia."});const skipped=queue.shift();res.json({ok:true,skipped:skipped.name,state:publicState()})});
app.post("/api/admin/clear",admin,(_req,res)=>{if(spinning)return res.status(409).json({error:"Aguarde a bolinha terminar antes de limpar."});queue=[];res.json({ok:true,state:publicState()})});
app.get("/admin",(_req,res)=>res.sendFile(path.join(PUBLIC_DIR,"admin.html")));
app.listen(PORT,()=>console.log(`Plinko VIP online na porta ${PORT}`));