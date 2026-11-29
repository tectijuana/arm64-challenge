// Prueba unitaria del promedio general (lib/overall-grade.ts) con datos sintéticos.
import assert from "node:assert/strict";
import { overallGrade } from "../lib/overall-grade.ts";

const days = Array.from({length:8},(_,i)=>({number:i+1,opens:"2026-01-01T00:00:00Z",closes:`2026-02-0${i+1}T00:00:00Z`}));
const before = "2026-01-15T00:00:00Z", after = "2026-03-01T00:00:00Z";
const sub = (day,position,technical,documentation,status="evaluated") => ({day,position,status,technical,documentation});
const cases = [];
const t = (name,fn)=>cases.push([name,fn]);

t("sin entregas: 0, Provisional, 40 por entregar", ()=>{
  const g=overallGrade(days,[],before);
  assert.equal(g.average,0); assert.equal(g.status,"Provisional");
  assert.equal(g.exercises.length,40); assert.ok(g.exercises.every(e=>e.state==="to-deliver"));
});
t("un ejercicio de 100 → 2.5 (100/40)", ()=>{
  const g=overallGrade(days,[sub(1,1,70,30)],before);
  assert.equal(g.average,2.5); assert.equal(g.graded,1); assert.equal(g.total,100);
});
t("usa el mejor de varios intentos, no el último ni la suma", ()=>{
  const g=overallGrade(days,[sub(1,1,20,10),sub(1,1,70,30),sub(1,1,40,20)],before);
  assert.equal(g.total,100); assert.equal(g.exercises[0].best,100);
});
t("40 ejercicios perfectos → 100 Final", ()=>{
  const all=[];for(let d=1;d<=8;d++)for(let p=1;p<=5;p++)all.push(sub(d,p,70,30));
  const g=overallGrade(days,all,after);
  assert.equal(g.average,100); assert.equal(g.graded,40); assert.equal(g.status,"Final");
});
t("vencido sin entrega cuenta 0 y se marca overdue", ()=>{
  const g=overallGrade(days,[],after);
  assert.equal(g.average,0); assert.equal(g.overdue,40); assert.equal(g.status,"Final");
});
t("sin documentación (null) no es completa → pending, aporta 0", ()=>{
  const g=overallGrade(days,[sub(1,1,70,null)],before);
  assert.equal(g.total,0); assert.equal(g.pending,1); assert.equal(g.exercises[0].state,"pending");
  assert.equal(g.status,"Provisional");
});
t("no evaluado (queued) → pending", ()=>{
  const g=overallGrade(days,[sub(1,2,null,null,"queued")],after);
  assert.equal(g.exercises[1].state,"pending"); assert.equal(g.status,"Provisional");
});
t("ejercicio calificado con nuevo intento pendiente conserva la nota y queda pending", ()=>{
  const g=overallGrade(days,[sub(1,1,70,30),sub(1,1,null,null,"queued")],after);
  assert.equal(g.exercises[0].best,100); assert.equal(g.exercises[0].state,"pending");
  assert.equal(g.graded,1); assert.equal(g.pending,1); assert.equal(g.total,100);
});
t("jornada abierta → Provisional aunque otras estén vencidas", ()=>{
  const mixed=days.map(d=>d.number===8?{...d,closes:"2027-01-01T00:00:00Z"}:d);
  const g=overallGrade(mixed,[],"2026-06-01T00:00:00Z");
  assert.equal(g.status,"Provisional"); assert.equal(g.overdue,35);
});
t("fecha inválida lanza error", ()=>{ assert.throws(()=>overallGrade(days,[],"no-es-fecha")); });
t("promedio con varios ejercicios: (100+50+0)/40 = 3.75", ()=>{
  const g=overallGrade(days,[sub(1,1,70,30),sub(1,2,35,15)],before);
  assert.equal(g.average,3.75);
});

let fail=0;
for(const [name,fn] of cases){try{fn();console.log("PASS",name);}catch(e){fail++;console.log("FAIL",name,"\n  ",e.message.split("\n")[0]);}}
console.log(fail?`${fail} FALLARON`:`OK ${cases.length}/${cases.length}`);
process.exit(fail?1:0);
