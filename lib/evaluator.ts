import { env } from "cloudflare:workers";
import { applyJornadaOpening } from "./jornada-opening";
import { correctStoredChallenge, limits } from "./challenge";
import { canonical, resolveEvaluation, validateEvaluation, type StoredPayload } from "./exercise-evaluation";
import { attemptCharged, infrastructureReasons, type ConnectionInfo } from "./evaluation-state";

const protocol = 3;
const evaluatorVersion = "3.3";
const isolationSuite = "u3-native-v1";
const leaseMs = 180_000;
const contactMs = 90_000;
const idPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const hexPattern = /^[a-f0-9]{64}$/;
const demo = "SELECT a.id FROM assignments a JOIN profiles p ON p.id=a.profile WHERE p.role='demo' AND p.control='DEMO-001'";
const studentAssignments = "SELECT a.id FROM assignments a JOIN profiles p ON p.id=a.profile WHERE a.day IN (1,2,3,4) AND p.role='student' AND p.active=1";
const studentsEnabled = "EXISTS (SELECT 1 FROM settings WHERE key='arm64.outbound.students' AND value='1')";
const pilotFolios = "SELECT j.value FROM settings cfg, json_each(cfg.value) j WHERE cfg.key='arm64.outbound.pilot'";
type Job = {id:string;assignment:string;attempt:number;sha:string;object_key:string|null;infra_failures:number};
type Proof = {
  fingerprint:string; at:string; compiler:string; linker:string; gcc:string|null;
  version:string; profile:"binutils"|"gcc"; state:"ready"|"error";
};
const headers={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"};
const json=(value:unknown,status=200)=>Response.json(value,{status,headers});
const error=(message:string,status=400)=>json({error:message},status);
const iso=(offset=0)=>new Date(Date.now()+offset).toISOString();
const query=(sql:string,...values:(string|number|null)[])=>env.DB!.prepare(sql).bind(...values);
const none=()=>new Response(null,{status:204,headers});
const backoff="strftime('%Y-%m-%dT%H:%M:%fZ','now','+'||min(300,15*(1<<min(infra_failures,5)))||' seconds')";
const token=()=>env.ARM64_EVALUATOR_TOKEN;
const hasToken=()=> /^[!-~]{32,256}$/.test(token()??"");

async function readProof(fingerprint:string) {
  const row=await query("SELECT value FROM settings WHERE key='arm64.outbound.proof'").first<{value:string}>();
  const proof=row?JSON.parse(row.value) as Proof:null;
  return proof?.fingerprint===fingerprint?proof:null;
}

const fresh=(proof:Proof|null)=>!!proof&&Date.now()-Date.parse(proof.at)<contactMs;
const fingerprint=()=>hasToken()?digest(token()!):Promise.resolve("");

export async function evaluatorConnected(profile?:string){
  if(profile&&!await query(`SELECT 1 FROM profiles WHERE id=? AND (
    (role='demo' AND control='DEMO-001') OR (role='student' AND active=1 AND ${studentsEnabled}))`,profile).first()) return false;
  const proof=await readProof(await fingerprint());
  return fresh(proof)&&proof?.state==="ready";
}

async function getInfo():Promise<ConnectionInfo> {
  const proof=await readProof(await fingerprint());
  const counts=await query(
    `SELECT count(*) FILTER (WHERE status IN ('pending','infra') OR (status='running' AND (leased_until IS NULL OR leased_until<=?))) AS pending,
      count(*) FILTER (WHERE status='running' AND leased_until>?) AS running FROM submissions`,iso(),iso(),
  ).first<{pending:number;running:number}>();
  const {results}=await query("SELECT submission,detail,at FROM evaluator_reports WHERE kind='infra' ORDER BY at DESC,id DESC LIMIT 20").all<ConnectionInfo["errors"][number]>();
  const pilot=await query("SELECT value FROM settings WHERE key='arm64.outbound.pilot'").first<{value:string}>();
  const running=counts?.running??0;
  const studentEvaluation=!!await query(`SELECT 1 WHERE ${studentsEnabled}`).first();
  return {
    credentials:hasToken(),concurrency:1,studentEvaluation,pilotFolios:pilot?JSON.parse(pilot.value):[],
    state:!fresh(proof)?"disconnected":proof?.state==="error"?"error":running?"busy":"connected",
    compiler:proof?.compiler||null,linker:proof?.linker||null,gcc:proof?.gcc??null,
    version:proof?.version??null,profile:proof?.profile??null,lastContact:proof?.at??null,
    pending:counts?.pending??0,running,
    errors:results.map(x=>({...x,detail:infrastructureReasons[x.detail]??"Error de infraestructura."})),
  };
}

export async function evaluatorAdmin(req:Request,actor:string){
  if(req.method==="GET") return json(await getInfo());
  const body=await req.json().catch(()=>null) as Record<string,unknown>|null;
  if(body?.action==="students"&&typeof body.enabled==="boolean"){
    if(body.enabled){
      const proof=await readProof(await fingerprint());
      if(!fresh(proof)||proof?.state!=="ready") return error("Inicia el evaluador y espera su conexión antes de habilitar las evaluaciones.",409);
    }
    await env.DB!.batch([
      query("INSERT OR REPLACE INTO settings (key,value) VALUES ('arm64.outbound.students',?)",body.enabled?"1":"0"),
      query("INSERT INTO audit VALUES (?,?,?,?,?)",crypto.randomUUID(),iso(),actor,
        body.enabled?"Habilitar evaluación estudiantil":"Pausar evaluación estudiantil","Jornadas 01 a 04"),
    ]);
    return json(await getInfo());
  }
  if(body?.action!=="pilot"||!Array.isArray(body.folios)||body.folios.length>5||
     body.folios.some(x=>typeof x!=="string"||!idPattern.test(x))) return error("Indica hasta cinco folios completos de DEMO-001.");
  const folios=[...new Set<string>(body.folios)];
  for(const id of folios){
    const row=await query(`SELECT 1 FROM submissions WHERE id=? AND assignment IN (${demo})`,id).first();
    if(!row) return error("Todos los folios deben pertenecer a DEMO-001.");
  }
  await env.DB!.batch([
    query("INSERT OR REPLACE INTO settings (key,value) VALUES ('arm64.outbound.pilot',?)",JSON.stringify(folios)),
    query("INSERT INTO audit VALUES (?,?,?,?,?)",crypto.randomUUID(),iso(),actor,"Seleccionar entregas piloto ARM64","Conexión ARM64"),
  ]);
  return json(await getInfo());
}

function isTool(value:unknown, prefix:RegExp):value is string {
  return typeof value==="string"&&value.length<=128&&/^[\x20-\x7e]+$/.test(value)&&prefix.test(value);
}

async function heartbeat(req:Request, credentialFingerprint:string){
  const data=await req.json().catch(()=>null) as Record<string,unknown>|null;
  if(data?.purpose!=="worker"&&data?.purpose!=="diagnostic") return error("Propósito de conexión inválido.");
  const purpose=data.purpose, key="arm64.outbound.challenge."+purpose;
  if(data.phase==="challenge"){
    const challenge=crypto.randomUUID(), expires=iso(30_000);
    await query("INSERT OR REPLACE INTO settings (key,value) VALUES (?,?)",key,JSON.stringify({challenge,expires,fingerprint:credentialFingerprint})).run();
    return json({protocol,challenge,expires});
  }
  if(data.phase!=="confirm"||typeof data.challenge!=="string"||!idPattern.test(data.challenge)||
     typeof data.proof!=="string"||!hexPattern.test(data.proof)||data.protocol!==protocol) return error("Confirmación inválida.");
  const fields=[data.version,data.architecture,data.sandbox,data.isolationSuite,data.profile,data.state,data.compiler,data.linker,data.gcc];
  if(purpose==="diagnostic"&&fields.some(value=>value!==null)) return error("Diagnóstico inválido.");
  if(purpose==="worker"&&(data.version!==evaluatorVersion||data.architecture!=="aarch64"||data.sandbox!=="gvisor-runsc"||
      data.isolationSuite!==isolationSuite||!(data.profile==="binutils"||data.profile==="gcc")||
      !(data.state==="ready"||data.state==="error"))) return error("El worker no cumple el contrato ARM64.");
  if(purpose==="worker"&&data.state==="ready"&&(!isTool(data.compiler,/^GNU assembler\b/i)||!isTool(data.linker,/^GNU ld\b/i)||
      (data.profile==="gcc"?!isTool(data.gcc,/^gcc\b/i):data.gcc!==null))) return error("Versiones GNU incompatibles.");
  if(purpose==="worker"&&data.state==="error"&&[data.compiler,data.linker,data.gcc].some(x=>x!==null)) return error("Estado de error inválido.");
  const signingKey=await crypto.subtle.importKey("raw",new TextEncoder().encode(token()!),{name:"HMAC",hash:"SHA-256"},false,["verify"]);
  const signature=Uint8Array.from(data.proof.match(/../g)!,byte=>parseInt(byte,16));
  const message=new TextEncoder().encode(JSON.stringify([purpose,data.challenge,protocol,...fields]));
  if(!await crypto.subtle.verify("HMAC",signingKey,signature,message)) return error("Firma inválida.",401);

  const at=iso();
  const match="key=? AND json_extract(value,'$.challenge')=? AND json_extract(value,'$.fingerprint')=? AND json_extract(value,'$.expires')>?";
  const args=[key,data.challenge,credentialFingerprint,at] as const;
  const consume=query("DELETE FROM settings WHERE "+match,...args);
  if(purpose==="diagnostic"){
    return (await consume.run()).meta.changes?json({ok:true,purpose,at}):error("Desafío vencido o utilizado.",409);
  }
  const proof={fingerprint:credentialFingerprint,at,compiler:data.compiler,linker:data.linker,gcc:data.gcc,
    version:data.version,profile:data.profile,state:data.state};
  const auditError=query(`INSERT INTO evaluator_reports (id,kind,detail,at)
    SELECT ?,'infra','worker_self_test_failed',? WHERE ?='error'
    AND EXISTS (SELECT 1 FROM settings WHERE ${match})
    AND NOT EXISTS (SELECT 1 FROM settings WHERE key='arm64.outbound.proof'
      AND json_extract(value,'$.state')='error' AND json_extract(value,'$.fingerprint')=?)`,
    crypto.randomUUID(),at,String(data.state),...args,credentialFingerprint);
  const [,saved]=await env.DB!.batch([
    auditError,
    query("INSERT OR REPLACE INTO settings (key,value) SELECT 'arm64.outbound.proof',? WHERE EXISTS (SELECT 1 FROM settings WHERE "+match+")",JSON.stringify(proof),...args),
    consume,
  ]);
  return saved.meta.changes?json({ok:true,purpose,at}):error("Desafío vencido o utilizado.",409);
}

async function digest(value:Uint8Array<ArrayBuffer>|string){
  const bytes=typeof value==="string"?new TextEncoder().encode(value):value;
  return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),x=>x.toString(16).padStart(2,"0")).join("");
}

function base64(bytes:Uint8Array) {
  let raw="";
  for(let i=0;i<bytes.length;i+=8192) raw+=String.fromCharCode(...bytes.subarray(i,i+8192));
  return btoa(raw);
}

function recoverExpired(timestamp:string) {
  return env.DB!.batch([
    query(`INSERT OR IGNORE INTO evaluator_reports SELECT lease,id,'infra',NULL,'lease_expired',? FROM submissions WHERE status='running' AND leased_until<=? AND lease IS NOT NULL`,timestamp,timestamp),
    query(`UPDATE submissions SET status='infra',lease=NULL,leased_until=NULL,infra_failures=infra_failures+1,retry_after=${backoff} WHERE status='running' AND (leased_until IS NULL OR leased_until<=?)`,timestamp),
  ]);
}

async function saveReport(jobId:string,lease:string,code:string|null,reportDigest:string,technical:number|null,feedback:string|null,technicalDetail:string|null){
  const timestamp=iso();
  const done=await env.DB!.batch([
    query("INSERT OR IGNORE INTO evaluator_reports SELECT ?,id,?,?,?,? FROM submissions WHERE id=? AND status='running' AND lease=? AND leased_until>?",lease,code?"infra":"technical",reportDigest,code??"completed",timestamp,jobId,lease,timestamp),
    query(`UPDATE submissions SET status=?,technical=?,feedback=?,technical_detail=?,lease=NULL,leased_until=NULL,
      infra_failures=infra_failures+?,retry_after=CASE WHEN ?=1 THEN ${backoff} ELSE NULL END
      WHERE id=? AND status='running' AND lease=? AND leased_until>? AND EXISTS
      (SELECT 1 FROM evaluator_reports WHERE id=? AND submission=? AND digest=?)`,
      code?"infra":"evaluated",technical,feedback,technicalDetail,code?1:0,code?1:0,jobId,lease,timestamp,lease,jobId,reportDigest),
  ]);
  if(done[1].meta.changes) return true;
  return Boolean(await query("SELECT 1 FROM evaluator_reports WHERE id=? AND submission=? AND digest=?",lease,jobId,reportDigest).first());
}

async function next(credentialFingerprint:string){
  await applyJornadaOpening(true);
  const timestamp=iso();
  const max=await query("SELECT value FROM settings WHERE key='attempts'").first<{value:string}>();
  await recoverExpired(timestamp);
  const lease=crypto.randomUUID(), expires=iso(leaseMs);
  const row=await query(`UPDATE submissions SET status='running',lease=?,leased_until=?,retry_after=NULL
    WHERE id=(SELECT s.id FROM submissions s WHERE
      (s.status='pending' OR (s.status='infra' AND (s.retry_after IS NULL OR s.retry_after<=?)
        AND (SELECT count(*) FROM submissions a WHERE a.assignment=s.assignment AND ${attemptCharged})<?))
      AND ((s.assignment IN (${demo}) AND s.id IN (${pilotFolios}))
        OR (${studentsEnabled} AND s.assignment IN (${studentAssignments})))
      AND NOT EXISTS (SELECT 1 FROM submissions WHERE status='running' AND leased_until>?)
      AND EXISTS (SELECT 1 FROM settings WHERE key='arm64.outbound.proof' AND json_extract(value,'$.fingerprint')=?
        AND json_extract(value,'$.state')='ready' AND json_extract(value,'$.at')>?)
      ORDER BY s.received,s.id LIMIT 1) RETURNING id,assignment,attempt,sha,object_key,infra_failures`,
    lease,expires,timestamp,Number(max?.value??limits.attempts),timestamp,credentialFingerprint,iso(-contactMs)).first<Job>();
  if(!row) return none();
  const assignment=await query("SELECT profile,problem,payload,seed FROM assignments WHERE id=?",row.assignment).first<{profile:string;problem:string;payload:string;seed:string}>();
  const object=await env.BUCKET?.get(row.object_key??row.id+"/"+row.sha);
  if(!assignment||!object){
    await saveReport(row.id,lease,"source_unavailable",await digest("source_unavailable"),null,null,null);
    return error(infrastructureReasons.source_unavailable,503);
  }
  let evaluation;
  let challenge;
  try{
    const payload=JSON.parse(assignment.payload) as StoredPayload;
    challenge=payload.challenge;
    evaluation=validateEvaluation(resolveEvaluation(payload,assignment.seed));
  }catch{
    await saveReport(row.id,lease,"contract_invalid",await digest("contract_invalid"),null,null,null);
    return error(infrastructureReasons.contract_invalid,503);
  }
  return json({
    protocol,id:row.id,studentId:assignment.profile,assignmentId:row.assignment,exerciseId:assignment.problem,variantId:row.assignment,
    testVersion:"e"+evaluation.spec.schema+"-"+await digest(canonical(evaluation)),
    lease,expires,attempt:row.attempt,sourceBase64:base64(new Uint8Array(await object.arrayBuffer())),sha:row.sha,
    contract:correctStoredChallenge(challenge),spec:evaluation.spec,tests:evaluation.tests,
  });
}

async function result(req:Request){
  const data=await req.json().catch(()=>null) as Record<string,unknown>|null;
  if(!data||typeof data.id!=="string"||typeof data.lease!=="string"||!idPattern.test(data.id)||!idPattern.test(data.lease)) return error("Resultado inválido.");
  if(!await query(`SELECT 1 FROM submissions s WHERE s.id=? AND (
    s.assignment IN (${demo}) OR (s.status='running' AND s.lease=?) OR
    EXISTS (SELECT 1 FROM evaluator_reports r WHERE r.submission=s.id AND r.id=? AND r.digest IS NOT NULL)
  )`,data.id,data.lease,data.lease).first()) return error("Entrega no encontrada.",404);
  let code:string|null=null, score:number|null=null, feedback:string|null=null, detail:string|null=null;
  if(data.infrastructure===true){
    if(typeof data.code!=="string"||!["source_integrity","contract_invalid","sandbox_unavailable"].includes(data.code)) return error("Código de infraestructura inválido.");
    code=data.code;
  }else{
    const entry=await query("SELECT a.payload,a.seed FROM submissions s JOIN assignments a ON a.id=s.assignment WHERE s.id=?",data.id).first<{payload:string;seed:string}>();
    if(!entry) return error("Entrega no encontrada.",404);
    let evaluation;
    try{evaluation=validateEvaluation(resolveEvaluation(JSON.parse(entry.payload),entry.seed));}
    catch{return error(infrastructureReasons.contract_invalid,409);}
    const expectedVersion="e"+evaluation.spec.schema+"-"+await digest(canonical(evaluation));
    if(data.testVersion!==expectedVersion) return error("La versión de pruebas no coincide.",409);
    const functionalTotal=evaluation.tests.functional.length, edgeTotal=evaluation.tests.edge.length;
    const total=functionalTotal+edgeTotal;
    const assembly=data.assembly;
    const functional=data.functionalPassed,edge=data.edgePassed;
    if(typeof assembly!=="boolean"||typeof functional!=="number"||typeof edge!=="number"||!Number.isInteger(functional)||!Number.isInteger(edge)||
       functional<0||functional>functionalTotal||edge<0||edge>edgeTotal||(!assembly&&(functional!==0||edge!==0))) return error("Conteos de evaluación inválidos.");
    if(!Array.isArray(data.outcomes)||data.outcomes.length!==(assembly?total:0)||
      data.outcomes.some(x=>!["pass","wrong","timeout","runtime_error","resource_limit"].includes(x))) return error("Estados de pruebas inválidos.");
    if(assembly&&(data.outcomes.slice(0,functionalTotal).filter(x=>x==="pass").length!==functional||
      data.outcomes.slice(functionalTotal).filter(x=>x==="pass").length!==edge)) return error("Los estados y conteos de pruebas no coinciden.");
    const buildError=assembly?null:data.buildError;
    if(!assembly&&buildError!=="assembly_error"&&buildError!=="link_error"&&buildError!=="build_timeout") return error("Estado de compilación inválido.");
    const points={assembly:assembly?10:0,functional:functionalTotal?Math.floor(45*functional/functionalTotal):0,edge:edgeTotal?Math.floor(15*edge/edgeTotal):0};
    score=points.assembly+points.functional+points.edge;
    const timeouts=data.outcomes.filter(x=>x==="timeout").length;
    const runtimeErrors=data.outcomes.filter(x=>x==="runtime_error"||x==="resource_limit").length;
    const buildLabels={assembly_error:"Error de ensamblado",link_error:"Error de enlazado",build_timeout:"Tiempo límite de compilación"};
    feedback=assembly?`Compilación ${points.assembly}/10 · Funcionales ${functional}/${functionalTotal} (${points.functional}/45) · Límite ${edge}/${edgeTotal} (${points.edge}/15)`+
      (timeouts?` · Tiempo límite en ${timeouts} prueba(s)`:"")+(runtimeErrors?` · Error de ejecución en ${runtimeErrors} prueba(s)`:""):
      buildLabels[buildError as keyof typeof buildLabels];
    detail=JSON.stringify({points,functionalTotal,edgeTotal,functional,edge,buildError,outcomes:data.outcomes});
  }
  const reportDigest=await digest(JSON.stringify({code,detail}));
  return await saveReport(data.id,data.lease,code,reportDigest,score,feedback,detail)?json({ok:true}):error("Reserva expirada o resultado distinto al ya registrado.",409);
}

async function authorized(req:Request){
  const supplied=req.headers.get("authorization");
  if(!hasToken()||!supplied?.startsWith("Bearer ")||supplied.length>512) return false;
  const expected=await fingerprint(), presented=await digest(supplied.slice(7));
  let diff=0;
  for(let i=0;i<expected.length;i++) diff|=expected.charCodeAt(i)^presented.charCodeAt(i);
  return diff===0?expected:false;
}


async function inspect(req:Request){
  const data=await req.json().catch(()=>null) as {id?:unknown}|null;
  if(typeof data?.id!=="string"||!idPattern.test(data.id)) return error("Folio inválido.");
  const row=await query(`SELECT id,status,sha,attempt,technical,technical_detail AS detail,infra_failures AS infraFailures
    FROM submissions WHERE id=? AND assignment IN (${demo})
    AND id IN (SELECT j.value FROM settings cfg, json_each(cfg.value) j WHERE cfg.key='arm64.outbound.pilot')`,data.id).first();
  return row?json(row):error("Folio piloto no habilitado.",404);
}

export async function evaluatorRoute(req:Request,action:string){
  const credentialFingerprint=await authorized(req);
  if(!credentialFingerprint) return error("Evaluador no autorizado.",401);
  if(action==="heartbeat") return heartbeat(req,credentialFingerprint);
  if(action==="result") return result(req);
  if(action==="inspect") return inspect(req);
  if(action==="next"){
    const proof=await readProof(credentialFingerprint);
    return fresh(proof)&&proof?.state==="ready"?next(credentialFingerprint):error("Se requiere un heartbeat ARM64 confirmado.",409);
  }
  return error("Ruta desconocida.",404);
}
