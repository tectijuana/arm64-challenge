// Local acceptance check. The runtime receives only fixture identities and files.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { Miniflare } from "miniflare";

const root="dist/server";
const modules=["index.js",...readdirSync(root,{recursive:true}).filter(p=>p!=="index.js"&&/\.m?js$/.test(p))]
  .map(path=>({type:"ESModule",path,contents:readFileSync(root+"/"+path,"utf8")}));
const owner={"oai-authenticated-user-id":"owner-test","oai-authenticated-user-email":"owner@example.test"};
const student={"oai-authenticated-user-id":"student-test","oai-authenticated-user-email":"student@example.test"};
let outbound=0;
const runtime=new Miniflare({modules,compatibilityDate:"2026-05-15",compatibilityFlags:["nodejs_compat"],
  d1Databases:["DB"],r2Buckets:["BUCKET"],bindings:{ARM64_OWNER_EMAIL:"owner@example.test"},
  outboundService:()=>{outbound++;return new Response(null,{status:503});},
});

async function request(endpoint,status=200,body,headers=owner){
  const req=new Request("http://portal.test/api/"+endpoint,{
    method:body===undefined?"GET":"POST",
    headers:body===undefined||body instanceof FormData?headers:{...headers,"Content-Type":"application/json"},
    body:body===undefined?undefined:body instanceof FormData?body:JSON.stringify(body),
  });
  const res=await runtime.dispatchFetch(req.url,{method:req.method,headers:Object.fromEntries(req.headers),body:body===undefined?undefined:await req.arrayBuffer()});
  assert.equal(res.status,status,endpoint+": "+(res.status===status?"":await res.text()));
  return res;
}
const api=async (...args)=>(await request(...args)).json();

try{
  const db=await runtime.getD1Database("DB");
  for(const file of readdirSync("drizzle").filter(p=>p.endsWith(".sql")).sort()){
    for(const sql of readFileSync("drizzle/"+file,"utf8").split("--> statement-breakpoint"))await db.prepare(sql.trim()).run();
  }
  await api("activate",200,{});
  await api("admin/student",200,{control:"A001",email:"student@example.test",name:"Estudiante de prueba"});
  const rosterHeader="nombre_completo,numero_de_control,correo";
  const rosterLines=Array.from({length:78},(_,i)=>`"Alumno, prueba ${i}",T${1000+i},alumno${i}@example.test`);
  const csv="\uFEFF"+[rosterHeader,...rosterLines].join("\r\n");
  await api("admin/students-import",403,{csv},student);
  assert.equal((await api("admin/students-import",200,{csv})).imported,78);
  assert.equal((await api("admin/students-import",200,{csv})).imported,0);
  await api("admin/students-import",400,{csv:[rosterHeader,rosterLines[0],rosterLines[0]].join("\n")});
  await api("admin/students-import",409,{csv:[rosterHeader,"Otro Nombre,A001,student@example.test","Alta válida,B001,nuevo@example.test"].join("\n")});
  const importedRoster=await api("admin/data");
  assert.equal(importedRoster.roster.length,79);
  assert.equal(importedRoster.settings.students,79);
  assert.equal(importedRoster.roster.find(x=>x.control==="T1000").name,"Alumno, prueba 0");
  const info=await api("admin/academic-integration");
  assert.equal(info.author,"Rene Solis Reyes");
  assert.equal(info.status,"Plugin no conectado");
  assert.equal(info.automaticRequests,false);
  assert.equal(info.lastConnectionTest,null);
  assert.deepEqual(info.errors,[]);
  await api("admin/academic-integration",401,undefined,{});
  await api("admin/academic-integration",403,undefined,student);
  await api("admin/academic-integration",404,{action:"connect"});
  await api("assign",200,{});
  const state=await api("state");
  assert.equal(state.profile.control,"DEMO-001");
  assert.equal(state.assignments.length,5);
  const id=randomUUID();
  const source=".text\n.global paridad\nparidad: ret\n";
  const upload=new FormData();
  upload.set("id",id);upload.set("assignment",state.assignments[0].assignmentId);upload.set("batch",randomUUID());
  upload.set("file",new File([source],"paridad.s"));
  await api("upload",201,upload);
  const points=[5,8,4,3,2];
  const adjust=(override,expectedOverride=null)=>({id,override,expectedOverride});
  await api("admin/technical-override",403,adjust(70),student);
  await api("admin/technical-override",409,adjust(70));
  await api("admin/review",403,{id,points,expectedRubric:null,confirmed:true},student);
  await api("admin/review",400,{id,points,expectedRubric:null});
  await api("admin/review",400,{id,points:[5,11,5,5,5],expectedRubric:null,confirmed:true});
  let delivery=(await api("state")).submissions.find(x=>x.id===id);
  assert.equal(delivery.technical,null);
  assert.equal(delivery.documentation,null);
  assert.equal(delivery.status,"pending");
  await api("admin/review",200,{id,points,expectedRubric:null,confirmed:true,technical:70});
  await api("admin/review",200,{id,points,expectedRubric:null,confirmed:true});
  await api("admin/review",409,{id,points:[5,10,5,5,5],expectedRubric:null,confirmed:true});
  delivery=(await api("state")).submissions.find(x=>x.id===id);
  assert.equal(delivery.documentation,22);
  assert.equal(delivery.technical,null);
  assert.equal(delivery.status,"pending");
  assert.deepEqual(JSON.parse(delivery.rubric),points);
  const audit=await db.prepare("SELECT action FROM audit WHERE target=? AND action='Aprobar borrador documental'").bind(id).all();
  assert.equal(audit.results.length,1);
  // A completed technical result is a fixture. Documentation approval must not alter it.
  await db.prepare("UPDATE submissions SET technical=41,status='evaluated' WHERE id=?").bind(id).run();
  await api("admin/review",200,{id,points:[5,10,5,5,5],expectedRubric:JSON.stringify(points),confirmed:true});
  delivery=(await api("state")).submissions.find(x=>x.id===id);
  assert.equal(delivery.documentation,30);
  assert.equal(delivery.technical,41);
  assert.equal(delivery.status,"evaluated");
  for(const invalid of [-1,71,0.5,"70"]) await api("admin/technical-override",400,adjust(invalid));
  await api("admin/technical-override",200,adjust(0));
  const reviewed=()=>api("admin/data").then(data=>data.submissions.find(x=>x.id===id));
  let technical=await reviewed();
  assert.equal(technical.technicalOriginal,41);
  assert.equal(technical.technicalOverride,0);
  assert.equal(technical.technical,0);
  assert.equal(technical.documentation,30);
  const adjusted=await api("state");
  assert.equal(adjusted.submissions.find(x=>x.id===id).technical,0);
  assert.equal(adjusted.assignments[0].best,30);
  await api("admin/technical-override",409,adjust(70));
  await api("admin/technical-override",200,adjust(70,0));
  await api("admin/technical-override",200,adjust(70,0));
  technical=await reviewed();
  assert.equal(technical.technicalOriginal,41);
  assert.equal(technical.technical,70);
  assert.equal((await api("state")).assignments[0].best,100);
  await api("admin/technical-override",200,adjust(null,70));
  technical=await reviewed();
  assert.equal(technical.technical,41);
  assert.equal(technical.technicalOverride,null);
  assert.equal(technical.documentation,30);
  const gradeAudit=await db.prepare("SELECT action,target FROM audit WHERE target LIKE ? ORDER BY rowid").bind(id+" · %").all();
  assert.deepEqual(gradeAudit.results.map(row=>row.target),[
    id+" · 41 → 0 / 70",id+" · 0 → 70 / 70",id+" · 70 → 41 / 70",
  ]);
  const original=await request("source/"+id);
  assert.match(original.headers.get("content-type"),/^text\/plain/);
  assert.equal(await original.text(),source);
  await request("source/"+id,401,undefined,{});
  await request("source/"+id,404,undefined,student);
  const pdf=await request("receipt/"+id);
  assert.equal(pdf.headers.get("content-type"),"application/pdf");
  assert((await pdf.text()).includes(id));
  assert.equal(outbound,0);
  console.log("PASS: rol docente, estado desconectado, cero tráfico externo, generación de ejercicios, aprobación explícita e idempotente, conflicto de borradores, rúbrica 70/30, ajuste técnico persistente y reversible, folio y archivo original.");
}finally{
  await runtime.dispose();
}
