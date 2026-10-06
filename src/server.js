import express from "express";
import crypto from "node:crypto";

const app = express();
app.use(express.json({ limit: "256kb" }));
const PORT = Number(process.env.PORT || 8080);
const startedAt = new Date().toISOString();
const ledger = [];
let enclave = { state: "LOCKED", verified: false, evidenceId: null };

const primes = [2,3,5,7,11,13,17,19,23,29,31,37];
const omega = primes.map(Math.sqrt);
const oracleEpoch = performance.now();

function oracleState() {
  const t = (performance.now() - oracleEpoch) / 1000;
  const theta = omega.map(w => t*w);
  return { t, primes, omega, theta, wrapped: theta.map(x => x % (2*Math.PI)) };
}
function append(operation,status,details={}) {
  const previous = ledger.at(-1)?.hash || "GENESIS";
  const event = { event_id: crypto.randomUUID(), timestamp:new Date().toISOString(), source:"living-system-runtime", operation,status,previous,details };
  event.hash = crypto.createHash("sha256").update(JSON.stringify(event)).digest("hex");
  ledger.push(event); return event;
}
function requireBearer(req,res,next) {
  const expected=process.env.ADAM_GATEWAY_TOKEN;
  if (!expected) return res.status(503).json({error:"gateway token not configured"});
  const supplied=req.headers.authorization?.replace(/^Bearer\s+/i,"") || "";
  const a=Buffer.from(supplied), b=Buffer.from(expected);
  if(a.length!==b.length || !crypto.timingSafeEqual(a,b)) return res.status(401).json({error:"unauthorized"});
  next();
}

app.get("/v1/health", (_req,res)=>res.json({ok:true,service:"living-system-runtime",startedAt}));
app.get("/v1/telemetry", (_req,res)=>res.json({startedAt,uptime_s:process.uptime(),ledger_events:ledger.length,enclave}));
app.get("/v1/oracle", (_req,res)=>res.json(oracleState()));
app.get("/v1/enclave/status", (_req,res)=>res.json(enclave));
app.get("/v1/ledger/head", (_req,res)=>res.json(ledger.at(-1) || {hash:"GENESIS"}));

app.post("/v1/ledger/append", requireBearer, (req,res)=>{
  const {operation,status,details}=req.body || {};
  const allowed=new Set(["REQUESTED","ACCEPTED","EXECUTED_UNVERIFIED","VERIFIED","REJECTED"]);
  if(!operation || !allowed.has(status)) return res.status(400).json({error:"invalid evidence event"});
  res.status(201).json(append(operation,status,details));
});

app.post("/v1/enclave/mount-request", requireBearer, (req,res)=>{
  const scope=Array.isArray(req.body?.scope)?req.body.scope:["mount:ro","securefs:verify"];
  const ev=append("ENCLAVE_MOUNT","REQUESTED",{scope});
  res.status(202).json({request_id:ev.event_id,state:"REQUESTED",message:"Privileged mount must be executed by a separately trusted SYNAPSE worker."});
});

app.post("/v1/enclave/verify", requireBearer, (req,res)=>{
  const {mounted,securefs_verified,evidence_id}=req.body || {};
  if(mounted===true && securefs_verified===true && typeof evidence_id==="string"){
    const ev=append("ENCLAVE_VERIFY","VERIFIED",{evidence_id});
    enclave={state:"MOUNTED_VERIFIED",verified:true,evidenceId:ev.event_id};
    return res.json({ok:true,enclave,event:ev});
  }
  const ev=append("ENCLAVE_VERIFY","REJECTED",{reason:"insufficient signed/executable evidence"});
  res.status(422).json({ok:false,event:ev});
});

app.post("/v1/gemini/dispatch", requireBearer, async (req,res)=>{
  if(!process.env.GEMINI_ENDPOINT || !process.env.GEMINI_API_KEY) return res.status(503).json({error:"Gemini adapter not configured"});
  const ev=append("GEMINI_DISPATCH","ACCEPTED",{});
  try{
    const upstream=await fetch(process.env.GEMINI_ENDPOINT,{method:"POST",headers:{"content-type":"application/json","x-goog-api-key":process.env.GEMINI_API_KEY},body:JSON.stringify(req.body||{})});
    const text=await upstream.text();
    append("GEMINI_DISPATCH",upstream.ok?"VERIFIED":"REJECTED",{request_id:ev.event_id,http_status:upstream.status});
    res.status(upstream.status).type(upstream.headers.get("content-type")||"text/plain").send(text);
  }catch(error){
    append("GEMINI_DISPATCH","REJECTED",{request_id:ev.event_id,error:String(error?.message||error)});
    res.status(502).json({error:"upstream dispatch failed"});
  }
});

app.listen(PORT,()=>console.log(`Living System Runtime listening on :${PORT}`));
