import { env } from "cloudflare:workers";
import { getChatGPTUser } from "../../chatgpt-auth";
import { bankCommit,catalog,correctStoredChallenge,curated,limits,makeChallenge,sourceLink } from "../../../lib/challenge";
import type { Assignment, Dashboard, Jornada, Profile, Submission } from "../../../lib/contracts";
import { overallGrade } from "../../../lib/overall-grade";
import { documentation, tijuana } from "../../../lib/display";
import { pdf } from "../../../lib/receipts";
import { attemptCharged, evaluationLabel, sqlNow } from "../../../lib/evaluation-state";
import { evaluatorAdmin, evaluatorConnected, evaluatorRoute } from "../../../lib/evaluator";
import { sourceFileError } from "../../../lib/uploads";
import { jornadaFour,makeJornadaFour } from "../../../lib/jornada-four";
import { jornadaThree,makeJornadaThree } from "../../../lib/jornada-three";
import { jornadaTwo,makeJornadaTwo } from "../../../lib/jornada-two";
import { applyJornadaOpening } from "../../../lib/jornada-opening";
import { academicIntegration } from "../../../lib/academic";
import { parseRosterCsv, studentFields } from "../../../lib/roster-import";

export const dynamic = "force-dynamic";
type Context = {params:Promise<{path:string[]}>};
type Row = Submission & { student:string; control:string; object_key:string|null };
type StoredUpload = { id:string; assignment:string; batch:string; name:string; sha:string };
const idPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const evaluatedProblems = [...curated,...jornadaTwo,...jornadaThree,...jornadaFour];
const levels = new Set(["L1","L2","L3","L4","L5","EX"]);
const headers = {"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"};
const json = (data:unknown,status=200) => Response.json(data,{status,headers});
const error = (message:string,status=400) => json({error:message},status);
const db = () => {
  if (!env.DB) throw new Error("Falta el almacenamiento D1");
  return env.DB;
};
const query = (sql:string,...args:(string|number|null)[]) => db().prepare(sql).bind(...args);
const all = async <T,>(sql:string,...args:(string|number|null)[]) => (await query(sql,...args).all<T>()).results;
const now = () => new Date().toISOString();
const uuid = () => crypto.randomUUID();
const audit = (actor:string,action:string,target:string) => query("INSERT INTO audit VALUES (?,?,?,?,?)",uuid(),now(),actor,action,target);
const objectKey = (row:{id:string;sha:string;object_key:string|null}) => row.object_key ?? row.id+"/"+row.sha;
const effectiveTechnical = "COALESCE(s.technical_override,s.technical)";
const submissionFields = `s.id,s.assignment,s.batch,s.attempt,s.name,s.sha,s.size,s.received,
  CASE WHEN s.status='running' AND (s.leased_until IS NULL OR s.leased_until<=${sqlNow}) THEN 'infra' ELSE s.status END AS status,
  ${effectiveTechnical} AS technical,s.documentation,s.rubric,s.feedback,a.day,a.position,a.problem`;
const joined = " FROM submissions s JOIN assignments a ON a.id=s.assignment JOIN profiles p ON p.id=a.profile ";

async function settings() {
  const values = await all<{key:string;value:string}>("SELECT key,value FROM settings WHERE key IN ('attempts','bytes','students')");
  return {...limits,...Object.fromEntries(values.map(x=>[x.key,Number(x.value)]))};
}

async function dashboard(profile:Profile, viewer:Profile, admin:boolean):Promise<Dashboard> {
  const demo = profile.role==="demo";
  const days = await all<Jornada>("SELECT * FROM jornadas ORDER BY number");
  const openDays = demo ? days.filter(day=>day.number===1) : days;
  const raw = await all<{id:string;day:number;position:number;payload:string;attempts:number;best:number|null}>(
    `SELECT a.id,a.day,a.position,a.payload,(SELECT count(*) FROM submissions s WHERE s.assignment=a.id AND ${attemptCharged}) AS attempts,(SELECT max(${effectiveTechnical}+s.documentation) FROM submissions s WHERE s.assignment=a.id AND s.status='evaluated') AS best FROM assignments a JOIN jornadas j ON j.number=a.day WHERE a.profile=? AND (?=1 OR j.opens<=?) ORDER BY a.day,a.position`,profile.id,demo?1:0,now());
  const assignments:Assignment[] = raw.map(x=>{
    const {challenge}=JSON.parse(x.payload);
    return {...correctStoredChallenge(challenge),assignmentId:x.id,day:x.day,position:x.position,attempts:x.attempts,best:x.best};
  });
  const submissions = await all<Submission>("SELECT "+submissionFields+joined+" WHERE a.profile=? ORDER BY s.received DESC",profile.id);
  return { profile,viewer:viewer.name,admin,ownerDemo:demo,days:openDays,assignments,submissions,overall:overallGrade(days,submissions,now()),settings:await settings(),evaluator:await evaluatorConnected(profile.id) };
}

async function getProfile(userId:string,email:string) {
  return query("SELECT * FROM profiles WHERE active=1 AND ((id=? AND role='admin') OR (email=? AND role='student')) ORDER BY role LIMIT 1",userId,email).first<Profile>();
}

async function activate(id:string,email:string,name:string) {
  const batch = [
    query("INSERT INTO settings (key,value) VALUES ('owner',?)",id),
    query("INSERT INTO profiles VALUES (?,?,?,?, 'admin',1)",id,email,name,"DOCENTE"),
    query("INSERT INTO profiles VALUES (?,?,?,?, 'demo',1)","demo:"+id,email,"Estudiante de demostración","DEMO-001"),
  ];
  const start = Date.now();
  for(let n=1;n<=8;n++){
    const opens = new Date(start+(n-1)*86_400_000).toISOString();
    const closes = new Date(start+n*86_400_000).toISOString();
    batch.push(query("INSERT INTO jornadas VALUES (?,?,?)",n,opens,closes));
  }
  await db().batch(batch);
}

async function assign(req:Request,profile:Profile) {
  const body=await req.json().catch(()=>null) as {day?:unknown}|null;
  const number=body?.day??1;
  if((number!==1&&number!==2&&number!==3&&number!==4)||(profile.role==="demo"&&number!==1)) return error("Esta jornada aún no tiene ejercicios disponibles.",409);
  const date=await query("SELECT * FROM jornadas WHERE number=?",number).first<Jornada>();
  const requestedAt=now();
  if(!date||(profile.role!=="demo"&&(date.opens>requestedAt||date.closes<requestedAt)))
    return error("La jornada está fuera de su ventana de entrega.",409);
  const problems=number===1?curated:number===2?jornadaTwo:number===3?jornadaThree:jornadaFour;
  const excluded=await all<{id:string}>("SELECT id FROM classifications WHERE eligible=0 OR level IN ('L5','EX')");
  if(problems.some(problem=>excluded.some(entry=>entry.id===problem.id)))
    return error("La jornada requiere cinco problemas habilitados por el docente.",409);
  const levels=await all<{id:string;level:string}>("SELECT id,level FROM classifications");
  await db().batch(problems.map((_,i)=>{
    const seed=uuid().replaceAll("-","");
    const {payload,...privateCases}=number===1?makeChallenge(i,seed):number===2?makeJornadaTwo(i,seed):number===3?makeJornadaThree(i,seed):makeJornadaFour(i,seed);
    const level=levels.find(x=>x.id===payload.id)?.level??payload.level;
    return query("INSERT OR IGNORE INTO assignments VALUES (?,?,?,?,?,?,?)",uuid(),profile.id,number,i+1,
      payload.id,JSON.stringify({challenge:{...payload,level},...privateCases}),seed);
  }));
  return json({ok:true});
}

async function upload(req:Request,profile:Profile) {
  if(!env.BUCKET) return error("Almacenamiento de archivos fuera de servicio.",503);
  const cap=await settings();
  if(Number(req.headers.get("content-length")||0)>cap.bytes+8192) return error("El archivo supera el límite configurado.",413);
  if(!/^multipart\/form-data(?:;|$)/i.test(req.headers.get("content-type")??"")) return error("Envía el archivo como formulario multipart.",415);
  const form=await req.formData().catch(()=>null);
  if(!form) return error("No se pudo leer el formulario de entrega.");
  const file=form.get("file");
  const assignment=String(form.get("assignment")||"");
  const id=String(form.get("id")||"");
  const batch=String(form.get("batch")||"");
  if(![assignment,id,batch].every(x=>idPattern.test(x))) return error("Identificadores de entrega inválidos.");
  if(!(file instanceof File)) return error("Selecciona un archivo .s.");
  const invalidFile=sourceFileError(file,cap.bytes);
  if(invalidFile) return error(invalidFile);
  const access=await query("SELECT j.opens,j.closes FROM assignments a JOIN jornadas j ON j.number=a.day WHERE a.id=? AND a.profile=?",assignment,profile.id).first<Jornada>();
  if(!access) return error("Ejercicio no disponible.",404);
  const bytes=await file.arrayBuffer();
  try {
    const source=new TextDecoder("utf-8",{fatal:true}).decode(bytes);
    if(source.includes("\0")||!source.trim()) return error("El archivo debe contener código fuente en texto UTF-8.");
  } catch { return error("El archivo debe estar codificado en UTF-8."); }
  const sha=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),x=>x.toString(16).padStart(2,"0")).join("");
  const name=file.name.replace(/[\u0000-\u001f/\\]/g,"_");
  const findUpload=()=>query("SELECT id,assignment,batch,name,sha FROM submissions WHERE id=?",id).first<StoredUpload>();
  const matches=(row:StoredUpload)=>row.sha===sha&&row.assignment===assignment&&row.batch===batch&&row.name===name;
  const existing=await findUpload();
  if(existing) return matches(existing) ? json({id}) : error("El folio pertenece a otra operación.",409);
  if(profile.role!=="demo" && (access.opens>now()||access.closes<now())) return error("La jornada está cerrada para entregas.",409);
  // Each request owns its upload object. A losing retry cannot delete the winner's file.
  const key=id+"/"+uuid()+"/"+sha;
  await env.BUCKET.put(key,bytes,{httpMetadata:{contentType:"text/plain; charset=utf-8"}});
  const received=now();
  const insertion=await query(
    `INSERT OR IGNORE INTO submissions (id,assignment,batch,attempt,name,sha,size,received,object_key)
     SELECT ?,a.id,?,1+coalesce((SELECT max(attempt) FROM submissions WHERE assignment=a.id),0),?,?,?,?,?
     FROM assignments a JOIN jornadas j ON j.number=a.day
     WHERE a.id=? AND a.profile=? AND (?=1 OR (j.opens<=? AND j.closes>=?))
     AND (SELECT count(*) FROM submissions WHERE assignment=a.id AND ${attemptCharged}) < ?
     AND (SELECT count(*) FROM submissions bs JOIN assignments ba ON ba.id=bs.assignment WHERE ba.profile=a.profile AND bs.batch=?) < 5
     AND NOT EXISTS (SELECT 1 FROM submissions WHERE assignment=a.id AND batch=?)`,
    id,batch,name,sha,file.size,received,key,assignment,profile.id,profile.role==="demo"?1:0,received,received,cap.attempts,batch,batch).run();
  if(insertion.meta.changes) return json({id},201);
  await env.BUCKET.delete(key).catch(e=>console.error("No se pudo retirar el archivo de un intento rechazado.",e));
  const duplicate=await findUpload();
  if(duplicate) return matches(duplicate) ? json({id}) : error("El folio pertenece a otra operación.",409);
  const sameExercise=await query("SELECT 1 FROM submissions WHERE assignment=? AND batch=?",assignment,batch).first();
  if(sameExercise) return error("Ya hay un archivo para este ejercicio en el lote.",409);
  return error("La jornada cerró, se agotaron los intentos o el lote alcanzó cinco archivos.",409);
}

async function files(kind:string,id:string,profile:Profile,admin:boolean) {
  if(!idPattern.test(id)) return error("Folio inválido.");
  const records=await all<Row>("SELECT "+submissionFields+",p.name AS student,p.control,s.object_key "+joined+
    " WHERE "+(kind==="batch"?"s.batch":"s.id")+"=? AND (?=1 OR a.profile=?) ORDER BY s.received",id,admin?1:0,profile.id);
  if(!records.length) return error("Folio no encontrado.",404);
  if(kind==="source"){
    const row=records[0];
    const object=await env.BUCKET?.get(objectKey(row));
    if(!object) return error("Archivo no encontrado.",404);
    return new Response(object.body,{headers:{...headers,"Content-Type":"text/plain; charset=utf-8","Content-Disposition":"attachment; filename*=UTF-8''"+encodeURIComponent(row.name)}});
  }
  const heading=["ARM64 Challenge - TecNM Campus Tijuana","Lenguajes de Interfaz  |  Comprobante "+(kind==="batch"?"de lote":"individual"),"","Folio: "+id,"Hora oficial: America/Tijuana",""];
  const entries=records.map(item=>[
    item.student+" / "+item.control,
    "Jornada "+item.day+" / Ejercicio "+item.position+" ("+item.problem+") / Intento "+item.attempt,
    "Archivo: "+item.name,"Recepción: "+tijuana.format(new Date(item.received))+" (Tijuana)","Folio: "+item.id,
    "SHA-256: "+item.sha,"Estado: "+evaluationLabel(item),"",
  ]);
  return new Response(pdf(heading,entries),{headers:{...headers,"Content-Type":"application/pdf","Content-Disposition":'inline; filename="ARM64-'+id+'.pdf"'}});
}

async function adminRoute(req:Request,path:string[],actor:Profile) {
  const [_,action]=path;
  if(action==="connection") return evaluatorAdmin(req,actor.id);
  if(req.method==="GET"){
    if(action==="academic-integration") return json(academicIntegration);
    if(action==="bank"){
      const custom=new Map((await all<{id:string;level:string;eligible:number}>("SELECT * FROM classifications")).map(x=>[x.id,x]));
      return json({commit:bankCommit,items:catalog.map(x=>{
        const v=custom.get(x.id),p=evaluatedProblems.find(p=>p.id===x.id);
        return {...x,level:v?.level??p?.level??x.level,title:p?.title,source:sourceLink(x),curated:!!p,eligible:v?Boolean(v.eligible&&p):!!p,reviewed:!!v||!!p};
      })});
    }
    if(action==="data") return json({
      roster:await all<Profile>("SELECT * FROM profiles WHERE role='student' ORDER BY control"),
      submissions:await all<Submission>("SELECT "+submissionFields+",s.technical AS technicalOriginal,s.technical_override AS technicalOverride,p.name AS student,p.control"+joined+" ORDER BY s.received DESC"),
      audit:await all("SELECT at,action,target FROM audit ORDER BY at DESC LIMIT 30"),
      days:await all<Jornada>("SELECT * FROM jornadas ORDER BY number"),
      settings:await settings(), evaluator:await evaluatorConnected()
    });
    if(action==="export"){
      const quote=(v:unknown)=>{
        let s=String(v??"");
        if(/^[=+\-@\t\r]/.test(s)) s="'"+s;
        return '"'+s.replaceAll('"','""')+'"';
      };
      const rows=await all<{control:string;name:string;day:number;position:number;problem:string;grade:number}>(
        `SELECT p.control,p.name,a.day,a.position,a.problem,max(CASE WHEN s.status='evaluated' THEN ${effectiveTechnical}+s.documentation END) grade FROM assignments a JOIN profiles p ON p.id=a.profile LEFT JOIN submissions s ON s.assignment=a.id WHERE p.role='student' GROUP BY a.id ORDER BY p.control,a.day,a.position`);
      const csv=[["Número de control","Estudiante","Jornada","Ejercicio","Referencia","Mejor calificación"],...rows.map(r=>[r.control,r.name,r.day,r.position,r.problem,r.grade])].map(r=>r.map(quote).join(",")).join("\r\n");
      return new Response("\ufeff"+csv,{headers:{...headers,"Content-Type":"text/csv; charset=utf-8","Content-Disposition":'attachment; filename="calificaciones-arm64.csv"'}});
    }
    return error("Ruta desconocida.",404);
  }
  const data=await req.json() as Record<string,unknown>;
  if(action==="students-import"){
    let students;
    try{students=parseRosterCsv(data.csv);}
    catch(err){return error((err as Error).message);}
    const records=JSON.stringify(students.map(student=>({...student,id:uuid()})));
    const newStudents=`SELECT j.value FROM json_each(?) j WHERE NOT EXISTS (
      SELECT 1 FROM profiles p WHERE p.role='student' AND p.control=json_extract(j.value,'$.control')
        AND p.email=json_extract(j.value,'$.email') AND p.name=json_extract(j.value,'$.name')
    )`;
    const activeCount="SELECT count(*) FROM profiles WHERE role='student' AND active=1";
    try{
      const [inserted]=await db().batch([
        query(`WITH incoming(value) AS (${newStudents})
          INSERT INTO profiles (id,email,name,control,role,active)
          SELECT json_extract(value,'$.id'),json_extract(value,'$.email'),json_extract(value,'$.name'),
            json_extract(value,'$.control'),'student',1 FROM incoming
          WHERE (${activeCount})+(SELECT count(*) FROM incoming)<=500`,records),
        query("INSERT INTO audit SELECT ?,?,?,?,? WHERE changes()>0",
          uuid(),now(),actor.id,"Importar padrón CSV","Estudiantes"),
        query(`INSERT INTO settings (key,value)
          SELECT 'students',CAST(max(coalesce((SELECT CAST(value AS INTEGER) FROM settings WHERE key='students'),?),(${activeCount})) AS TEXT)
          ON CONFLICT(key) DO UPDATE SET value=excluded.value`,limits.students),
      ]);
      if(!inserted.meta.changes&&await query(`SELECT 1 FROM (${newStudents}) LIMIT 1`,records).first()) return error("El padrón supera el cupo máximo de 500. Recarga y revisa los registros.",409);
      return json({ok:true,imported:inserted.meta.changes??0});
    }catch{return error("Un correo o número de control ya pertenece a un registro distinto. Revisa el padrón.",409);}
  }else if(action==="student"){
    const student=studentFields(data);
    if(!student) return error("Verifica el nombre, correo y número de control.");
    const {name,email,control}=student;
    const old=await query("SELECT * FROM profiles WHERE control=? AND role='student'",control).first<Profile>();
    const config=await settings();
    try{
      const results=await db().batch([
        old ? query("UPDATE profiles SET name=?,email=?,active=? WHERE id=?",name,email,data.active===false?0:1,old.id)
          : query("INSERT INTO profiles SELECT ?,?,?,?,'student',1 WHERE (SELECT count(*) FROM profiles WHERE role='student' AND active=1)<?",uuid(),email,name,control,config.students),
        query("INSERT INTO audit SELECT ?,?,?,?,? WHERE changes()>0",uuid(),now(),actor.id,"Actualizar estudiante",control)
      ]);
      if(!results[0].meta.changes) return error("Se alcanzó el cupo de estudiantes.",409);
    } catch { return error("El correo o número de control ya está registrado.",409); }
  }else if(action==="day"){
    const number=Number(data.number), opens=new Date(String(data.opens)), closes=new Date(String(data.closes));
    if(!Number.isInteger(number)||number<1||number>8||!Number.isFinite(opens.valueOf())||!Number.isFinite(closes.valueOf())||opens>=closes) return error("La fecha de cierre debe ser posterior a la de apertura.");
    await db().batch([query("UPDATE jornadas SET opens=?,closes=? WHERE number=?",opens.toISOString(),closes.toISOString(),number),audit(actor.id,"Cambiar fechas","Jornada "+number)]);
  }else if(action==="settings"){
    const {attempts,bytes,students}=Object.fromEntries(["attempts","bytes","students"].map(key=>[key,Number(data[key])]));
    if(![attempts,bytes,students].every(Number.isInteger)||attempts<1||attempts>10||bytes<1024||bytes>1_048_576||students<1||students>500) return error("Usa de 1 a 10 intentos, 1 KB a 1 MB y de 1 a 500 estudiantes.");
    await db().batch([...Object.entries({attempts,bytes,students}).map(([k,v])=>query("INSERT OR REPLACE INTO settings VALUES (?,?)",k,String(v))),audit(actor.id,"Cambiar parámetros","Convocatoria piloto")]);
  }else if(action==="classify"){
    const id=String(data.id),level=String(data.level);
    if(!catalog.some(x=>x.id===id)||!levels.has(level)) return error("Referencia o nivel inválidos.");
    const eligible=data.eligible===true&&evaluatedProblems.some(x=>x.id===id)&&!["L5","EX"].includes(level)?1:0;
    await db().batch([query("INSERT OR REPLACE INTO classifications VALUES (?,?,?)",id,level,eligible),audit(actor.id,"Clasificar problema",id)]);
  }else if(action==="technical-override"){
    const {id,override,expectedOverride}=data;
    const validScore=(value:unknown):value is number|null=>
      value===null||(typeof value==="number"&&Number.isInteger(value)&&value>=0&&value<=70);
    if(typeof id!=="string"||!idPattern.test(id)||!validScore(override)||!validScore(expectedOverride))
      return error("El puntaje técnico debe ser un entero de 0 a 70.");
    const readScore=()=>query("SELECT technical,technical_override FROM submissions WHERE id=?",id)
      .first<{technical:number|null;technical_override:number|null}>();
    const row=await readScore();
    if(!row) return error("Entrega no encontrada.",404);
    if(row.technical===null) return error("La entrega aún no tiene un resultado técnico del evaluador.",409);
    const desired=override===row.technical?null:override;
    const previous=expectedOverride??row.technical;
    const applied=desired??row.technical;
    const detail=id+" · "+previous+" → "+applied+" / 70";
    const [saved]=await db().batch([
      query("UPDATE submissions SET technical_override=? WHERE id=? AND technical=? AND technical_override IS ? AND technical_override IS NOT ?",desired,id,row.technical,expectedOverride,desired),
      query("INSERT INTO audit SELECT ?,?,?,?,? WHERE changes()>0",uuid(),now(),actor.id,desired===null?"Restaurar evaluación técnica":"Ajustar evaluación técnica",detail),
    ]);
    if(!saved.meta.changes){
      const current=await readScore();
      if(current?.technical!==row.technical||current?.technical_override!==desired)
        return error("El puntaje técnico cambió en otra sesión. Vuelve a abrir la revisión.",409);
    }
    return json({ok:true,technical:applied,technicalOverride:desired});
  }else if(action==="review"){
    const id=String(data.id), points=data.points;
    if(!Array.isArray(points)||points.length!==documentation.length||points.some((x,i)=>!Number.isInteger(x)||x<0||x>documentation[i][1])) return error("Revisa los puntos de cada criterio.");
    const row=await query("SELECT id FROM submissions WHERE id=?",id).first();
    if(!row) return error("Entrega no encontrada.",404);
    const total=points.reduce((a,b)=>a+b,0);
    const rubric=JSON.stringify(points);
    if("expectedRubric" in data){
      const expected=data.expectedRubric;
      if(data.confirmed!==true||(expected!==null&&(typeof expected!=="string"||expected.length>100))) return error("Confirma la aprobación docente del borrador.");
      const [saved]=await db().batch([
        query("UPDATE submissions SET documentation=?,rubric=? WHERE id=? AND rubric IS ? AND rubric IS NOT ?",total,rubric,id,expected,rubric),
        query("INSERT INTO audit SELECT ?,?,?,?,? WHERE changes()>0",uuid(),now(),actor.id,"Aprobar borrador documental",id),
      ]);
      if(!saved.meta.changes){
        const current=await query("SELECT rubric FROM submissions WHERE id=?",id).first<{rubric:string|null}>();
        if(current?.rubric!==rubric) return error("La revisión cambió en otra sesión. Vuelve a cargar el borrador antes de aprobar.",409);
      }
    }else{
      await db().batch([query("UPDATE submissions SET documentation=?,rubric=? WHERE id=?",total,rubric,id),audit(actor.id,"Revisar documentación",id)]);
    }
  }else return error("Ruta desconocida.",404);
  return json({ok:true});
}

async function route(req:Request,{params}:Context) {
  const path=(await params).path;
  const action=path[0];
  if(req.method==="POST"&&action==="judge") return evaluatorRoute(req,path[1]);
  if(req.method==="POST"&&req.headers.get("sec-fetch-site")==="cross-site") return error("Solicitud no autorizada.",403);
  await applyJornadaOpening();
  const user=await getChatGPTUser();
  if(!user) return error("Inicia sesión con ChatGPT para acceder al portal.",401);
  const email=user.email.toLowerCase();
  const viewer=await getProfile(user.userId,email);
  if(!viewer){
    const owner=await query("SELECT value FROM settings WHERE key='owner'").first();
    if(owner || !env.ARM64_OWNER_EMAIL || email!==env.ARM64_OWNER_EMAIL.toLowerCase()) return error("Tu correo no figura en la lista de la convocatoria.",403);
    if(req.method==="GET"&&action==="state") return json({setup:true,viewer:user.displayName});
    if(req.method==="POST"&&action==="activate"){
      await activate(user.userId,email,user.displayName);
      return json({ok:true});
    }
    return error("La convocatoria requiere activación del propietario.",403);
  }
  const admin=viewer.role==="admin";
  const profile=admin?await query("SELECT * FROM profiles WHERE id=?","demo:"+viewer.id).first<Profile>():viewer;
  if(!profile) return error("Perfil no encontrado.",404);
  if(action==="admin") return admin ? adminRoute(req,path,viewer) : error("Acceso docente requerido.",403);
  if(req.method==="GET"&&action==="state") return json(await dashboard(profile,viewer,admin));
  if(req.method==="GET"&&["receipt","batch","source"].includes(action)) return files(action,path[1]??"",profile,admin);
  if(req.method==="POST"&&action==="assign") return assign(req,profile);
  if(req.method==="POST"&&action==="upload") return upload(req,profile);
  return error("Ruta desconocida.",404);
}

export async function GET(req:Request,ctx:Context) {
  try { return await route(req,ctx); }
  catch(e){ console.error(e); return error("No se pudo consultar el portal. Intenta de nuevo.",503); }
}
export async function POST(req:Request,ctx:Context) {
  try { return await route(req,ctx); }
  catch(e){ console.error(e); return error("No se pudo completar la operación. Intenta de nuevo.",503); }
}
