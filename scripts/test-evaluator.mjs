// Local transport and persistence fixture. The native Pi test is evaluator/demo_integration.py.
import assert from "node:assert/strict";
import { createHash, createHmac, randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { Miniflare } from "miniflare";

const root="dist/server";
const modules=["index.js",...readdirSync(root,{recursive:true}).filter(p=>p!=="index.js"&&/\.m?js$/.test(p))]
  .map(path=>({type:"ESModule",path,contents:readFileSync(root+"/"+path,"utf8")}));
const token="local-protocol-test-token-never-for-production";
const digest=value=>createHash("sha256").update(value).digest("hex");
const owner={"oai-authenticated-user-id":"owner-test","oai-authenticated-user-email":"owner@example.test"};
const student={"oai-authenticated-user-id":"student-test","oai-authenticated-user-email":"student@example.test"};
const runner={Authorization:"Bearer "+token};
const runtime=new Miniflare({modules,compatibilityDate:"2026-05-15",compatibilityFlags:["nodejs_compat"],
  d1Databases:["DB"],r2Buckets:["BUCKET"],bindings:{ARM64_OWNER_EMAIL:"owner@example.test",ARM64_EVALUATOR_TOKEN:token},
});
const protocol=3;
const engine={version:"3.3",architecture:"aarch64",sandbox:"gvisor-runsc",isolationSuite:"u3-native-v1",profile:"gcc",state:"ready",
  compiler:"GNU assembler (protocol fixture)",linker:"GNU ld (protocol fixture)",gcc:"gcc (protocol fixture)"};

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
const api=async (...args)=>{const response=await request(...args);return response.status===204?null:response.json();};

async function challenge(purpose,fields){
  const {challenge}=await api("judge/heartbeat",200,{purpose,phase:"challenge"},runner);
  const proof=createHmac("sha256",token).update(JSON.stringify([purpose,challenge,protocol,...Object.values(fields)])).digest("hex");
  return {purpose,challenge,protocol,proof,phase:"confirm",...fields};
}

function submission(assignment,name){
  const bytes=readFileSync("evaluator/fixtures/"+name);
  const id=randomUUID(), form=new FormData();
  form.set("id",id);form.set("assignment",assignment);form.set("batch",randomUUID());
  form.set("file",new File([bytes],name));
  return {id,form,bytes,name};
}

try{
  const db=await runtime.getD1Database("DB");
  for(const file of readdirSync("drizzle").filter(p=>p.endsWith(".sql")).sort()){
    for(const sql of readFileSync("drizzle/"+file,"utf8").split("--> statement-breakpoint"))await db.prepare(sql.trim()).run();
  }
  await api("activate",200,{});
  await api("assign",200,{});
  await api("admin/settings",200,{attempts:4,bytes:1048576,students:40});
  await api("admin/student",200,{control:"A001",email:"student@example.test",name:"Estudiante de prueba"});
  const state=await api("state");
  assert.equal(state.profile.control,"DEMO-001");
  const exercise=state.assignments.find(x=>x.id==="C01-P009")??state.assignments[0];
  const fixtures=["01-correcto.s","02-sintaxis.s","03-incorrecto.s","04-ciclo.s"];
  const jobs=fixtures.map(name=>submission(exercise.assignmentId,name));
  for(const job of jobs) await api("upload",201,job.form);
  const profile=await db.prepare("SELECT id FROM profiles WHERE control='A001'").first();
  const outsideAssignment=randomUUID();
  await db.prepare("INSERT INTO assignments (id,profile,day,position,problem,seed,payload) SELECT ?,?,day,position,problem,seed,payload FROM assignments WHERE id=?")
    .bind(outsideAssignment,profile.id,exercise.assignmentId).run();
  const outside=submission(outsideAssignment,"01-correcto.s");
  await api("upload",201,outside.form,student);
  assert.equal((await api("admin/connection")).pending,5);
  assert.equal((await api("admin/connection")).state,"disconnected");
  for(const endpoint of ["heartbeat","next","result","inspect"]) await api("judge/"+endpoint,401,{},owner);
  await api("admin/connection",403,{action:"pilot",folios:[jobs[0].id]},student);
  await api("admin/connection",400,{action:"pilot",folios:[outside.id]});
  await api("admin/connection",403,{action:"students",enabled:true},student);
  await api("admin/connection",409,{action:"students",enabled:true});
  await api("judge/next",409,{},runner);
  const diagnostic=await challenge("diagnostic",Object.fromEntries(Object.keys(engine).map(key=>[key,null])));
  await api("judge/heartbeat",401,{...diagnostic,proof:"0".repeat(64)},runner);
  await api("judge/heartbeat",200,diagnostic,runner);
  await api("judge/heartbeat",409,diagnostic,runner);
  assert.equal((await api("admin/connection")).state,"disconnected");
  await api("judge/next",409,{},runner);
  const errorEngine={...engine,state:"error",compiler:null,linker:null,gcc:null};
  await api("judge/heartbeat",200,await challenge("worker",errorEngine),runner);
  assert.equal((await api("admin/connection")).state,"error");
  await api("judge/next",409,{},runner);
  const heartbeat=await challenge("worker",engine);
  await api("judge/heartbeat",200,heartbeat,runner);
  assert.equal((await api("admin/connection")).state,"connected");
  assert.equal((await api("admin/connection")).profile,"gcc");
  await api("judge/next",204,{},runner);
  await api("admin/connection",200,{action:"pilot",folios:jobs.map(x=>x.id)});
  await api("judge/inspect",404,{id:outside.id},runner);
  await api("judge/result",404,{id:outside.id,lease:randomUUID(),infrastructure:true,code:"sandbox_unavailable"},runner);
  const claimRequest=()=>runtime.dispatchFetch("http://portal.test/api/judge/next",{method:"POST",headers:runner,body:"{}"});
  const claims=await Promise.all([claimRequest(),claimRequest()]);
  assert.deepEqual(claims.map(response=>response.status).sort(),[200,204]);
  const first=await claims.find(response=>response.status===200).json();
  assert.equal((await api("admin/connection")).state,"busy");
  assert.equal(first.exerciseId,"C01-P009");
  assert(first.studentId&&first.assignmentId===first.variantId&&first.attempt>=1&&first.testVersion.startsWith("e1-"));
  assert(!JSON.stringify(await api("state")).includes(first.lease));
  await db.prepare("UPDATE submissions SET leased_until=? WHERE id=?").bind(new Date(Date.now()-1000).toISOString(),first.id).run();
  const beforeRecovery=await api("state");
  assert.equal(beforeRecovery.assignments.find(x=>x.assignmentId===first.assignmentId).attempts,3);
  const fault={id:first.id,lease:first.lease,infrastructure:true,code:"sandbox_unavailable"};
  await api("judge/result",409,fault,runner);
  await api("judge/next",200,{},runner).then(async job=>{
    const infra={...fault,id:job.id,lease:job.lease};
    await api("judge/result",200,infra,runner);
    await api("judge/result",200,infra,runner);
    assert.equal((await api("judge/inspect",200,{id:job.id},runner)).infraFailures,1);
  });
  await db.prepare("UPDATE submissions SET retry_after=NULL WHERE status='infra'").run();
  const scores=[70,0,10,10];
  let recovered=false;
  for(let i=0;i<jobs.length;i++){
    const job=await api("judge/next",200,{},runner);
    const index=jobs.findIndex(x=>x.id===job.id);
    assert(index>=0);
    assert.deepEqual(Buffer.from(job.sourceBase64,"base64"),jobs[index].bytes);
    assert.equal(job.sha,digest(jobs[index].bytes));
    if(job.id===first.id){assert.notEqual(job.lease,first.lease);assert.equal(job.attempt,first.attempt);recovered=true;}
    const functional=job.tests.functional.length, edge=job.tests.edge.length;
    assert(functional>1&&edge>0);
    const label=["pass",null,"wrong","timeout"][index];
    const payload={id:job.id,lease:job.lease,testVersion:job.testVersion,assembly:!!label,
      functionalPassed:index===0?functional:0,edgePassed:index===0?edge:0,
      buildError:label?null:"assembly_error",outcomes:label?Array(functional+edge).fill(label):[]};
    await api("judge/result",409,{...payload,testVersion:"invalid"},runner);
    await api("judge/result",200,payload,runner);
    await api("judge/result",200,payload,runner);
    const saved=await api("judge/inspect",200,{id:job.id},runner);
    assert.equal(saved.technical,scores[index]);
    assert.equal(saved.status,"evaluated");
    assert.equal(saved.sha,job.sha);
    assert.equal(saved.attempt,job.attempt);
    assert.deepEqual(Buffer.from(await (await request("source/"+job.id)).arrayBuffer()),jobs[index].bytes);
    const pdf=await request("receipt/"+job.id);
    assert.equal(pdf.headers.get("content-type"),"application/pdf");
    assert((await pdf.text()).includes(job.id));
  }
  assert(recovered);
  assert.equal((await api("admin/connection")).pending,1);
  await api("judge/next",204,{},runner);
  assert.equal((await api("state",200,undefined,student)).submissions.find(x=>x.id===outside.id).technical,null);
  assert.equal((await api("admin/connection")).studentEvaluation,false);
  assert.equal((await api("admin/connection",200,{action:"students",enabled:true})).studentEvaluation,true);
  assert.equal((await api("state",200,undefined,student)).evaluator,true);
  await db.prepare("UPDATE profiles SET active=0 WHERE id=?").bind(profile.id).run();
  await api("judge/next",204,{},runner);
  await db.prepare("UPDATE profiles SET active=1 WHERE id=?").bind(profile.id).run();
  await db.prepare("UPDATE assignments SET day=5 WHERE id=?").bind(outsideAssignment).run();
  await api("judge/next",204,{},runner);
  await db.prepare("UPDATE assignments SET day=1 WHERE id=?").bind(outsideAssignment).run();
  const studentJob=await api("judge/next",200,{},runner);
  assert.equal(studentJob.id,outside.id);
  await api("judge/next",204,{},runner);
  assert.equal((await api("admin/connection",200,{action:"students",enabled:false})).studentEvaluation,false);
  const functional=studentJob.tests.functional.length, edge=studentJob.tests.edge.length;
  const result={id:studentJob.id,lease:studentJob.lease,testVersion:studentJob.testVersion,assembly:true,
    functionalPassed:functional,edgePassed:edge,outcomes:Array(functional+edge).fill("pass")};
  await api("judge/result",200,result,runner);
  await api("judge/result",200,result,runner);
  const studentState=await api("state",200,undefined,student);
  assert.equal(studentState.evaluator,false);
  assert.equal(studentState.submissions.find(x=>x.id===outside.id).technical,70);
  assert.equal((await request("receipt/"+outside.id,200,undefined,student)).headers.get("content-type"),"application/pdf");
  await api("judge/next",204,{},runner);

  await api("assign",409,{day:2});
  await api("assign",409,{day:5},student);
  await api("assign",409,{day:2},student);
  await api("admin/day",200,{number:2,opens:new Date(Date.now()-1000).toISOString(),closes:new Date(Date.now()+60000).toISOString()});
  await api("assign",200,{day:1},student);
  await Promise.all([api("assign",200,{day:2},student),api("assign",200,{day:2},student)]);
  const expanded=await api("state",200,undefined,student);
  const dayTwo=expanded.assignments.filter(a=>a.day===2);
  assert.deepEqual(dayTwo.map(a=>a.id),["C01-P013","C01-P016","C01-P028","C01-P041","C01-P055"]);
  assert.equal(expanded.assignments.length,10);
  assert.equal(new Set(expanded.assignments.map(a=>a.id)).size,10);
  assert(expanded.assignments.some(a=>a.assignmentId===outsideAssignment));
  assert(!dayTwo.some(a=>"evaluation" in a||"hidden" in a||"seed" in a));
  await api("assign",200,{day:2},student);
  assert.deepEqual((await api("state",200,undefined,student)).assignments.filter(a=>a.day===2),dayTwo);
  const secondDayFiles=dayTwo.map(a=>submission(a.assignmentId,"01-correcto.s"));
  for(const file of secondDayFiles)await api("upload",201,file.form,student);
  await api("judge/next",204,{},runner);
  await api("admin/connection",200,{action:"students",enabled:true});
  for(const exercise of dayTwo){
    const job=await api("judge/next",200,{},runner);
    assert.equal(job.exerciseId,exercise.id);
    const functionalPassed=job.tests.functional.length,edgePassed=job.tests.edge.length;
    await api("judge/result",200,{id:job.id,lease:job.lease,testVersion:job.testVersion,assembly:true,
      functionalPassed,edgePassed,outcomes:Array(functionalPassed+edgePassed).fill("pass")},runner);
    await api("admin/review",200,{id:job.id,points:[5,10,5,5,5]});
  }
  await api("judge/next",204,{},runner);
  const completed=(await api("state",200,undefined,student)).assignments.filter(a=>a.day===2);
  assert(completed.every(a=>a.best===100));
  const grades=await (await request("admin/export")).text();
  for(const exercise of dayTwo)assert(grades.includes('"2","'+exercise.position+'","'+exercise.id+'","100"'));
  await api("admin/day",200,{number:3,opens:new Date(Date.now()-1000).toISOString(),closes:new Date(Date.now()+60000).toISOString()});
  await api("assign",200,{day:3},student);
  const third=(await api("state",200,undefined,student)).assignments.filter(x=>x.day===3);
  assert.equal(third.length,5);
  assert.equal(new Set([...expanded.assignments,...third].map(x=>x.id)).size,15);
  await api("assign",200,{day:3},student);
  assert.deepEqual((await api("state",200,undefined,student)).assignments.filter(x=>x.day===3),third);
  await api("admin/connection",200,{action:"students",enabled:true});
  for(const item of third){
    const file=submission(item.assignmentId,"01-correcto.s");
    await api("upload",201,file.form,student);
    const job=await api("judge/next",200,{},runner);
    assert.equal(job.exerciseId,item.id);
    const functionalPassed=job.tests.functional.length,edgePassed=job.tests.edge.length;
    const cases=[...job.tests.functional,...job.tests.edge];
    assert.equal(new Set(cases.map(x=>JSON.stringify(x.inputs))).size,cases.length);
    await api("judge/result",200,{id:job.id,lease:job.lease,testVersion:job.testVersion,assembly:true,
      functionalPassed,edgePassed,outcomes:Array(cases.length).fill("pass")},runner);
  }
  await api("assign",409,{day:4},student);
  await api("admin/day",200,{number:4,opens:new Date(Date.now()-1000).toISOString(),closes:new Date(Date.now()+60000).toISOString()});
  await Promise.all([api("assign",200,{day:4},student),api("assign",200,{day:4},student)]);
  const fourth=(await api("state",200,undefined,student)).assignments.filter(x=>x.day===4);
  assert.deepEqual(fourth.map(x=>x.id),["C01-P007","C01-P021","C01-P036","C01-P054","C01-P057"]);
  assert.equal(new Set([...expanded.assignments,...third,...fourth].map(x=>x.id)).size,20);
  await api("assign",200,{day:4},student);
  assert.deepEqual((await api("state",200,undefined,student)).assignments.filter(x=>x.day===4),fourth);
  for(const item of fourth){
    const file=submission(item.assignmentId,"01-correcto.s");
    await api("upload",201,file.form,student);
    const job=await api("judge/next",200,{},runner);
    assert.equal(job.exerciseId,item.id);
    const functionalPassed=job.tests.functional.length,edgePassed=job.tests.edge.length;
    assert.equal(new Set([...job.tests.functional,...job.tests.edge].map(x=>JSON.stringify(x.inputs))).size,functionalPassed+edgePassed);
    await api("judge/result",200,{id:job.id,lease:job.lease,testVersion:job.testVersion,assembly:true,
      functionalPassed,edgePassed,outcomes:Array(functionalPassed+edgePassed).fill("pass")},runner);
    await api("admin/review",200,{id:job.id,points:[5,10,5,5,5]});
    assert.equal((await request("receipt/"+job.id)).headers.get("content-type"),"application/pdf");
  }
  assert((await api("state",200,undefined,student)).assignments.filter(x=>x.day===4).every(x=>x.best===100));
  const finalGrades=await (await request("admin/export")).text();
  for(const item of fourth)assert(finalGrades.includes('"4","'+item.position+'","'+item.id+'","100"'));
  console.log("PASS: jornada 04 sin repetición, contrato y CSV,  jornada 03 sin repetición, persistencia y cola,  DEMO, habilitación exclusiva docente, filtro activo y jornadas 01–02, asignación sin repetición, exportación CSV, reserva única, pausa, resultado persistido e idempotente, PDF del estudiante.");
}finally{
  await runtime.dispose();
}
