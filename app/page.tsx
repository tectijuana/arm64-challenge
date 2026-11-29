"use client";

import { useEffect, useRef, useState } from "react";
import { Activity, ArrowDownToLine, ArrowLeft, ArrowRight, BookOpen, CalendarDays, ChevronRight, ClipboardCheck, Code2, Cpu, FileCode2, FileText, GraduationCap, LayoutDashboard, Library, ListChecks, LockKeyhole, Menu, Settings, ShieldCheck, Terminal, Upload, UserRound, X } from "lucide-react";
import { documentation, documentationInstructions, documentationReminder, receiptText, sourceTemplate, tijuana, topics } from "../lib/display";
import { api, textDownload } from "./client";
import { evaluationLabel } from "../lib/evaluation-state";
import { sourceFileError } from "../lib/uploads";
import type { Dashboard, Submission } from "../lib/contracts";
import { TeacherPanel } from "./teacher";

const mainNav=[
  ["dashboard","Inicio",LayoutDashboard],
  ["jornada","Mis jornadas",CalendarDays],
  ["upload","Entregar solución",Upload],
  ["history","Mis entregas",FileText],
  ["guide","Guía y rúbrica",BookOpen],
] as const;
const teacherNav=[
  ["teacher","Panel docente",GraduationCap],["students","Estudiantes",UserRound],
  ["bank","Banco ARM64",Library],["calendar","Calendario",CalendarDays],
  ["review","Revisión y calificaciones",ClipboardCheck],["connection","Conexión ARM64",Activity],
  ["academic","Asistente Académico ARM64",BookOpen],["academic-integrations","Integraciones Académicas",Settings],["settings","Configuración",Settings],
] as const;

function ChipArt(){
  return <svg className="chip-art" viewBox="0 0 340 220" fill="none" aria-hidden="true">
    <defs><pattern id="grid" width="20" height="20" patternUnits="userSpaceOnUse"><path d="M20 0H0V20" stroke="#436e5c" strokeOpacity=".31"/></pattern><radialGradient id="fade"><stop stopColor="white"/><stop offset="1" stopColor="black"/></radialGradient><mask id="mask"><rect width="340" height="220" fill="url(#fade)"/></mask></defs>
    <rect width="340" height="220" fill="url(#grid)" mask="url(#mask)"/>
    <g stroke="#4b9b77" strokeWidth="1" strokeOpacity=".68"><path d="M132 79H98l-24-24H40m92 36H87l-19 18H25m107 0H96l-31 33H37m95-18h-22l-48 48H51m81-36h-11l-19 18v32m104-106h29l24-25h34m-87 37h47l17-18h34m-98 35h48l17 19h41m-106-4h26l34 34h26m-86-22h12l19 19v28M151 70V53l-18-18V19m33 51V33l11-11m4 48V48l18-18h22m-29 40V57l42-42h24m-107 132v18l-15 16v16m30-50v48m15-48v17l18 17v16m-7-50v13l35 35h22"/><circle cx="40" cy="55" r="3"/><circle cx="25" cy="109" r="3"/><circle cx="37" cy="142" r="3"/><circle cx="51" cy="172" r="3"/><circle cx="293" cy="55" r="3"/><circle cx="304" cy="74" r="3"/><circle cx="312" cy="128" r="3"/><circle cx="292" cy="158" r="3"/><circle cx="166" cy="195" r="3"/><circle cx="221" cy="30" r="3"/></g>
    <rect x="128" y="66" width="82" height="84" rx="12" stroke="#68d6a7" strokeOpacity=".5"/>
    <rect x="135" y="73" width="68" height="70" rx="8" fill="#193c32" stroke="#79ebb5"/>
    <path d="m153 98 8 8-8 8m14 1h15" stroke="#8cf0bd" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
    <text x="169" y="130" textAnchor="middle" fill="#77cda2" fontFamily="monospace" fontSize="8" letterSpacing="2">AARCH64</text>
  </svg>
}

function Guide(){
  return <div className="columns">
    <section className="panel prose"><span className="eyebrow">ARM64 ASSEMBLY TUTOR</span><h2>Del código de alto nivel a los registros</h2><p>Usa Raspberry Pi OS de 64 bits o una instancia Ubuntu ARM64 de AWS Academy. También puedes trabajar en un entorno AArch64 compatible.</p>
    <h3>Herramientas GNU del curso</h3>
    <p>Puedes desarrollar tu <code>.s</code> de sintaxis GNU AArch64 con GNU Compiler Collection (<code>gcc</code>) o directamente con GNU Assembler (<code>as</code>) y GNU Linker (<code>ld</code>). GNU <code>objdump</code> permite inspeccionar el código generado.</p>
    <pre>{'uname -m\n# Dos formas de obtener un objeto AArch64\ngcc -g -c solucion.s -o solucion.o\nas -g -o solucion.o solucion.s\nobjdump -dr solucion.o'}</pre>
    <p><code>uname -m</code> debe indicar <code>aarch64</code> en la Raspberry Pi. Respeta la modalidad y el símbolo que indica el enunciado. Cuando el enunciado pida una función AAPCS64, expórtala con <code>.global</code> y retorna con <code>ret</code>. Entrega el fuente <code>.s</code>.</p>
    <h3>Programas autónomos de práctica</h3>
    <p>Si el ejercicio admite un programa autónomo con <code>_start</code>, puedes enlazarlo estáticamente con GCC o con GNU Linker. El ejemplo prescinde de los archivos de arranque y de libc. Sigue las reglas de entrada y salida del ejercicio.</p>
    <pre>{'gcc -g -nostdlib -static -no-pie -Wl,-e,_start autonomo.s -o autonomo\n# Alternativa si ya ensamblaste autonomo.o\nld -static -e _start -o autonomo autonomo.o'}</pre>
    <h3>Prepara tu archivo .s</h3>
    <p>Incluye los cinco criterios documentales en comentarios válidos de GNU Assembler, por ejemplo <code>//</code>. GDB y GEF son herramientas opcionales para depurar.</p>
    <button className="secondary" onClick={()=>textDownload("plantilla.s",sourceTemplate)}><ArrowDownToLine size={16}/> Descargar plantilla .s</button></section>
    <section className="panel prose"><span className="eyebrow">100 PUNTOS POR EJERCICIO</span><h2>Rúbrica oficial</h2><h3>Evaluación técnica · 70 puntos</h3><dl className="rubric">{[["Ensamblado y enlazado",10],["Pruebas funcionales",45],["Casos límite",15]].map(([name,pts])=><div key={name}><dt>{name}</dt><dd>{pts}</dd></div>)}</dl><h3>Documentación · 30 puntos</h3><dl className="rubric documentary-criteria">{documentation.map(([name,pts],i)=><div key={name}><dt><strong>{name}</strong><small>{documentationInstructions[i]}</small></dt><dd>{pts}</dd></div>)}</dl><p>La calificación total combina la revisión documental y las pruebas del evaluador. Se toma la mejor calificación completa de cada ejercicio. El mínimo aprobatorio es 70.</p></section>
  </div>
}

export function History({rows}:{rows:Submission[]}){
  const [detail,setDetail]=useState<string|null>(null);
  return rows.length?<div className="history">{rows.map(s=><div className="panel delivery" key={s.id}>
    <div className="delivery-main"><span className="icon-tile"><FileCode2 size={19}/></span><div><strong>{s.name}</strong><small>{s.student?s.control+" · ":""}Ejercicio {s.position} · Intento {s.attempt} · {tijuana.format(new Date(s.received))}</small></div><span className="status">{evaluationLabel(s)}{s.status==="evaluated"&&s.documentation===null&&<small>Documentación pendiente</small>}</span></div>
    <div className="delivery-actions"><button className="text-button" onClick={()=>setDetail(detail===s.id?null:s.id)}>{detail===s.id?"Ocultar detalle":"Ver detalle"}</button><a className="text-button" href={"/api/receipt/"+s.id} target="_blank" rel="noreferrer">Comprobante PDF</a><a className="text-button" href={"/api/batch/"+s.batch} target="_blank" rel="noreferrer">PDF del lote</a><a className="text-button" href={"/api/source/"+s.id}>Archivo .s</a></div>
    {detail===s.id&&<div className="receipt-detail"><p>Folio <code>{s.id}</code></p><p>SHA-256 <code>{s.sha}</code></p><p>Técnica: {s.technical===null?"pendiente":s.technical+"/70"} · Documentación: {s.documentation===null?"pendiente":s.documentation+"/30"} · Total: {s.technical===null||s.documentation===null?"pendiente":s.technical+s.documentation}</p>{s.feedback&&<p>{s.feedback}</p>}{s.rubric&&<dl className="rubric">{documentation.map(([label,max],i)=><div key={label}><dt>{label}</dt><dd>{JSON.parse(s.rubric!)[i]}/{max}</dd></div>)}</dl>}</div>}
  </div>)}</div>:<section className="panel empty"><FileText size={28}/><h2>Aún no hay entregas</h2><p>Tus archivos, folios y resultados aparecerán en este historial.</p></section>
}

type FileItem={id:string;file:File;assignment:string;fileError:string;status:string;receipt?:string};
function Deliver({data,initial,refresh,go,guide}:{data:Dashboard;initial:string;refresh:()=>Promise<void>;go:()=>void;guide:()=>void}){
  const [items,setItems]=useState<FileItem[]>([]);
  const [batch,setBatch]=useState("");
  const [busy,setBusy]=useState(false);
  const [drag,setDrag]=useState(false);
  const [notice,setNotice]=useState("");
  const input=useRef<HTMLInputElement>(null);
  const sending=useRef(false);
  const open=data.assignments.filter(a=>{
    const day=data.days.find(d=>d.number===a.day);
    return a.attempts<data.settings.attempts && (data.ownerDemo||Boolean(day&&Date.now()>=Date.parse(day.opens)&&Date.now()<=Date.parse(day.closes)));
  });
  function add(files:FileList|null) {
    if(!files?.length||sending.current) return;
    if(!batch) setBatch(crypto.randomUUID());
    const available=5-items.length;
    setNotice(files.length>available?"El lote admite un máximo de cinco archivos.":"");
    setItems([...items,...Array.from(files).slice(0,available).map((file,i)=>({
      id:crypto.randomUUID(),file,assignment:!items.length&&i===0&&open.some(a=>a.assignmentId===initial)?initial:"",
      fileError:sourceFileError(file,data.settings.bytes),status:""
    }))]);
  }
  async function send(){
    if(sending.current) return;
    sending.current=true;
    setBusy(true);
    setNotice("");
    const used=new Set(items.filter(item=>item.receipt).map(item=>item.assignment));
    function update(id:string,result:Partial<FileItem>){
      setItems(current=>current.map(item=>item.id===id?{...item,...result}:item));
    }
    try{
      const results=await Promise.all(items.map(async item=>{
        if(item.receipt) return true;
        if(item.fileError) return false;
        if(!item.assignment){
          update(item.id,{status:"Selecciona un ejercicio."});
          return false;
        }
        if(used.has(item.assignment)){
          update(item.id,{status:"Asocia cada archivo a un ejercicio distinto dentro del lote."});
          return false;
        }
        used.add(item.assignment);
        const form=new FormData();
        form.set("id",item.id);form.set("assignment",item.assignment);form.set("batch",batch);form.set("file",item.file);
        try{
          const {id}=await api<{id:string}>("upload",form);
          update(item.id,{status:"Recibido",receipt:id});
          return true;
        }catch(e){
          update(item.id,{status:(e as Error).message});
          return false;
        }
      }));
      const accepted=results.filter(Boolean).length;
      setNotice(accepted+" de "+items.length+" archivos recibidos."+(accepted===items.length?"":" Revisa el motivo indicado junto a cada archivo pendiente o rechazado."));
      await refresh();
    }finally{
      sending.current=false;
      setBusy(false);
    }
  }

  return <><section className="panel prose upload-panel">
    <div className="section-title"><div><span className="eyebrow">CARGA INDIVIDUAL O MÚLTIPLE</span><h2>Archivos de código fuente</h2></div><span className="badge">.s · UTF-8</span></div>
    <p>Asocia cada archivo a su ejercicio. Puedes enviar hasta cinco por lote. El portal registra cada archivo por separado.</p>
    <div className="notice documentary-reminder">
      <strong>Antes de entregar · Documentación del .s</strong>
      <p>{documentationReminder}</p>
      <button type="button" className="text-button" onClick={()=>textDownload("plantilla.s",sourceTemplate)}>Descargar plantilla .s</button>
      {!items.length&&<button type="button" className="text-button" onClick={guide}>Ver rúbrica completa</button>}
    </div>
    {!open.length?<div className="notice">Por ahora no hay ejercicios con entregas disponibles.</div>:<button type="button" className={"dropzone "+(drag?"drag":"")} onClick={()=>input.current?.click()} onDragOver={e=>{e.preventDefault();setDrag(true);}} onDragLeave={()=>setDrag(false)} onDrop={e=>{e.preventDefault();setDrag(false);add(e.dataTransfer.files);}} disabled={busy||items.length>=5}>
      <span className="icon-tile"><Upload size={22}/></span><strong>Arrastra tus archivos o haz clic para elegirlos</strong><small>Hasta {Math.round(data.settings.bytes/1024)} KB por archivo</small></button>}
    <input ref={input} hidden type="file" accept=".s,.S" multiple onChange={e=>{add(e.target.files);e.target.value="";}}/>
    {notice&&<p className="notice" role="status">{notice}</p>}
    {items.length>0&&<div className="upload-items">{items.map(item=><div className="file-row" key={item.id}>
      <span><strong>{item.file.name}</strong><small>{Math.max(1,Math.round(item.file.size/1024))} KB</small></span>
      <select aria-label={"Ejercicio para "+item.file.name} value={item.assignment} disabled={busy||!!item.receipt||!!item.fileError} onChange={e=>setItems(items.map(x=>x.id===item.id?{...x,assignment:e.target.value,status:""}:x))}><option value="">Asociar ejercicio</option>{data.assignments.filter(a=>open.some(x=>x.assignmentId===a.assignmentId)||item.assignment===a.assignmentId).map(a=><option value={a.assignmentId} key={a.assignmentId}>{a.position}. {a.title}{!item.receipt?" · "+Math.max(0,data.settings.attempts-a.attempts)+" disponibles":""}</option>)}</select>
      <div aria-live="polite" className={item.receipt?"green":item.fileError||item.status?"form-error":"muted"}>{item.fileError||item.status||(item.assignment?"Listo para confirmar":"Por asociar")}{item.receipt&&<small><a className="text-button" href={"/api/receipt/"+item.receipt} target="_blank" rel="noreferrer">Comprobante PDF individual</a></small>}</div>
      {!item.receipt&&<button className="icon-button" disabled={busy} aria-label={"Quitar "+item.file.name} onClick={()=>setItems(items.filter(x=>x.id!==item.id))}><X size={16}/></button>}
    </div>)}</div>}
    <div className="actions">
      <button className="primary" disabled={busy||!items.some(x=>!x.receipt&&!x.fileError&&x.assignment)} onClick={()=>void send()}><Upload size={17}/>{busy?"Registrando archivos…":"Confirmar entrega"}</button>
      {items.some(x=>x.receipt)&&<><a className="secondary" href={"/api/batch/"+batch} target="_blank" rel="noreferrer"><FileText size={17}/> PDF del lote</a><button className="secondary" onClick={go}>Ver historial <ArrowRight size={16}/></button></>}
      {items.length>0&&items.every(x=>x.receipt||x.fileError)&&<button className="text-button" onClick={()=>{setItems([]);setBatch("");setNotice("");}}>Iniciar otro lote</button>}
    </div>
  </section><section className="notice evaluator"><Activity size={18}/><div><strong>{data.evaluator?"Evaluador ARM64 conectado":"Evaluador ARM64 pendiente de conexión"}</strong><p>La recepción genera un folio con fecha oficial. La calificación aparecerá después de la evaluación técnica y documental.</p></div></section></>;
}

function Challenges({data,day,onUpload,onAssign,busy}:{data:Dashboard;day:number;onUpload:(id:string)=>void;onAssign:()=>void;busy:boolean}){
  const [expanded,setExpanded]=useState<string|null>(null);
  const visible=data.assignments.filter(a=>a.day===day);
  const current=data.days.find(d=>d.number===day);
  const canAssign=(day===1&&data.ownerDemo)||Boolean(current&&(day===1||day===2||day===3||day===4)&&Date.now()>=Date.parse(current.opens)&&Date.now()<=Date.parse(current.closes));
  return <section className="challenges">
    <div className="section-title"><div><span className="eyebrow">TU RUTA DE APRENDIZAJE</span><h2>Jornada {String(day).padStart(2,"0")}</h2><p>{day===1?"Fundamentos AArch64 · 5 ejercicios":"Algoritmos AArch64 · 5 ejercicios"}</p></div>{visible.length>0&&<button className="secondary" onClick={()=>textDownload("jornada-"+day+"-ARM64.txt",visible.map(receiptText).join("\n\n────────────────────────\n\n"))}><ArrowDownToLine size={16}/> Descargar enunciados</button>}</div>
    {!visible.length?<div className="panel empty"><span className="icon-tile large"><Code2 size={25}/></span><h3>{canAssign?"Tus cinco desafíos":"Asignación cerrada"}</h3><p>{canAssign?"Solicita tus ejercicios para consultar los enunciados, los ejemplos y el contrato de cada función.":"Consulta las fechas de esta jornada."}</p>{canAssign&&<button className="primary" onClick={onAssign} disabled={busy}><Terminal size={17}/>{busy?"Asignando desafíos…":"Solicitar mis 5 ejercicios"}</button>}</div>:
    <div className="challenge-list">{visible.map(a=>{
      const isOpen=expanded===a.assignmentId;
      const canUpload=a.attempts<data.settings.attempts&&(data.ownerDemo||Boolean(current&&Date.now()>=Date.parse(current.opens)&&Date.now()<=Date.parse(current.closes)));
      return <article className="panel challenge" key={a.assignmentId}>
        <button className="challenge-head" onClick={()=>setExpanded(isOpen?null:a.assignmentId)} aria-expanded={isOpen}>
          <span className="challenge-no">{String(a.position).padStart(2,"0")}</span><span className="challenge-name"><strong>{a.title}</strong><small>{a.id} · {topics[a.level]}</small></span><span className={"level "+a.level}>{a.level}</span><span className="challenge-state">{a.best!==null?a.best+"/100":a.attempts?"Entregado":"Pendiente"}</span><ChevronRight className={isOpen?"turned":""} size={17}/>
        </button>
        {isOpen&&<div className="challenge-body"><p>{a.summary}</p><div className="contract"><span>FUNCIÓN AAPCS64</span><code>{".global "+a.symbol}</code><code>{a.symbol+":"}</code></div><dl className="spec"><div><dt>Entrada</dt><dd>{a.input}</dd></div><div><dt>Salida</dt><dd>{a.output}</dd></div><div><dt>Restricciones</dt><dd>{a.constraints}</dd></div></dl>
          <h4>Pruebas públicas</h4><table><thead><tr><th>Entrada</th><th>Salida esperada</th></tr></thead><tbody>{a.examples.map(([i,o])=><tr key={i}><td><code>{i}</code></td><td><code>{o}</code></td></tr>)}</tbody></table><p className="muted">Intentos disponibles: {Math.max(0,data.settings.attempts-a.attempts)}{current&&!data.ownerDemo?" · Cierre: "+tijuana.format(new Date(current.closes))+" (Tijuana)":""}</p>
          <p className="muted">{documentationReminder}</p><div className="actions"><button className="primary" disabled={!canUpload} onClick={()=>onUpload(a.assignmentId)}><Upload size={16}/> Entregar solución</button><button className="secondary" onClick={()=>textDownload(a.id+".txt",receiptText(a))}><ArrowDownToLine size={16}/> Descargar</button><a className="text-button" href={a.source} target="_blank" rel="noreferrer">Ver problema original ↗</a></div></div>}
      </article>;
    })}</div>}
  </section>
}

export default function Page(){
  const [data,setData]=useState<Dashboard|null>(null);
  const [setup,setSetup]=useState(false);
  const [loading,setLoading]=useState(true);
  const [message,setMessage]=useState("");
  const [busy,setBusy]=useState(false);
  const [view,setView]=useState("dashboard");
  const [day,setDay]=useState(1);
  const [initial,setInitial]=useState("");
  const [navOpen,setNavOpen]=useState(false);
  async function refresh(){
    try {
      const state=await api<Dashboard|{setup:true}>("state");
      if("setup" in state) setSetup(true);
      else {setData(state);setSetup(false);}
    } catch(e){setMessage((e as Error).message);}
    finally{setLoading(false);}
  }
  useEffect(()=>{void refresh();},[]);
  function navigate(next:string) {
    if(next==="upload")setInitial("");
    setView(next);setNavOpen(false);setMessage("");window.scrollTo({top:0});
  }
  function upload(id:string) {navigate("upload");setInitial(id);}
  async function mutate(action:string,body:unknown={}) {
    setBusy(true);setMessage("");
    try{await api(action,body);await refresh();}
    catch(e){setMessage((e as Error).message);}
    finally{setBusy(false);}
  }
  const adminView=teacherNav.some(([id])=>id===view);
  const activeLabel=[...mainNav,...teacherNav].find(([id])=>id===view)?.[1]||"Inicio";
  const count=data?.assignments.length??0;
  const delivered=new Set(data?.submissions.map(s=>s.assignment)).size;
  const scored=data?.assignments.filter(x=>x.best!==null)??[];
  const grade=scored.length?Math.round(scored.reduce((sum,x)=>sum+(x.best??0),0)/scored.length):null;
  const deadline=data?.days.find(d=>d.number===day)?.closes;
  return <div className="shell">
    {navOpen&&<button className="overlay" onClick={()=>setNavOpen(false)} aria-label="Cerrar navegación"/>}
    <aside className={"sidebar "+(navOpen?"shown":"")}>
      <button className="brand" onClick={()=>navigate("dashboard")}><span className="brand-mark"><Terminal size={22}/></span><span><strong>ARM64 Challenge</strong><small>TECNM · CAMPUS TIJUANA</small></span></button>
      <div className="nav-group"><span className="nav-heading">ESPACIO ESTUDIANTIL</span>{mainNav.map(([id,label,Icon])=><button key={id} className={view===id?"selected":""} onClick={()=>navigate(id)}><Icon size={18}/>{label}</button>)}</div>
      {data?.admin&&<div className="nav-group teacher-nav"><span className="nav-heading">ADMINISTRACIÓN</span>{teacherNav.map(([id,label,Icon])=><button key={id} className={view===id?"selected":""} onClick={()=>navigate(id)}><Icon size={17}/>{label}</button>)}</div>}
      <div className="side-bottom"><span className="runtime"><i/> Linux AArch64</span><div className="side-profile"><span className="avatar"><UserRound size={17}/></span><div><strong>{data?.profile.control||"Acceso académico"}</strong><small>{data?.ownerDemo?"Perfil de demostración":data?"Estudiante":"Lenguajes de Interfaz"}</small></div></div></div>
    </aside>
    <div className="workspace">
      <header className="topbar"><div><button className="icon-button mobile-menu" aria-label="Abrir navegación" onClick={()=>setNavOpen(true)}><Menu size={21}/></button><span className="crumb">Portal académico</span><ChevronRight size={14}/><strong>{activeLabel}</strong></div><div>{data?.ownerDemo&&<span className="badge demo"><span/> Modo demostración</span>}{data&&<a className="signout" href="/signout-with-chatgpt?return_to=%2F" target="_top">Salir</a>}</div></header>
      <main>
      {view==="dashboard"&&<section className="hero">
        <div className="hero-copy"><span className="eyebrow"><Terminal size={14}/> EVALUACIÓN FINAL · LENGUAJES DE INTERFAZ</span><h1>ARM64 Challenge<span>.</span></h1><p>40 desafíos, 8 jornadas, un objetivo: resolver.</p><div className="hero-meta"><span><Cpu size={15}/> AArch64</span><span><GraduationCap size={15}/> TecNM Campus Tijuana</span></div></div><ChipArt/>
      </section>}
      {view!=="dashboard"&&<section className="page-heading"><button className="text-button" onClick={()=>navigate("dashboard")}><ArrowLeft size={16}/> Inicio</button><h1>{activeLabel}</h1></section>}
      {message&&data&&<div className="notice form-error" role="alert">{message}</div>}
      {view==="guide"?<Guide/>:!data?<>
        <section className="panel access"><span className="icon-tile large"><ShieldCheck size={25}/></span><div><span className="eyebrow">ACCESO A LA CONVOCATORIA</span><h2>{setup?"Activa el portal académico":"Ingresa a tu espacio de trabajo"}</h2><p>{setup?"La activación privada habilita el panel docente y el perfil DEMO-001 para probar el flujo de la primera jornada.":"Consulta tus ejercicios, entrega tus programas y conserva tus comprobantes."}</p>{message&&<p className="muted" role="status">{message}</p>}</div>{setup?<button className="primary" onClick={()=>void mutate("activate")} disabled={busy}>{busy?"Activando…":"Activar portal"} <ArrowRight size={16}/></button>:<a className="primary" href="/signin-with-chatgpt?return_to=%2F" target="_top">{loading?"Conectar cuenta":"Iniciar sesión"}<ArrowRight size={16}/></a>}</section>
        <section className="quicklinks"><button className="panel quicklink" onClick={()=>navigate("guide")}><BookOpen size={21}/><span><strong>Guía y rúbrica</strong><small>Entorno, entregas y criterios de evaluación</small></span><ChevronRight size={17}/></button><a className="panel quicklink" href="https://github.com/tectijuana/problemasresolverporcomputadora" target="_blank" rel="noreferrer"><Library size={21}/><span><strong>Banco de problemas</strong><small>Repositorio académico del TecNM</small></span><ChevronRight size={17}/></a></section>
      </>:<>
        {view==="dashboard"&&<>
          <section className="welcome"><div><span className="eyebrow">PANEL DEL ESTUDIANTE</span><h2>Bienvenido, {data.profile.name}</h2><p>{data.profile.control} · {data.ownerDemo?"Prueba privada de la jornada 01":"Convocatoria de Lenguajes de Interfaz"}</p></div><button className="secondary" onClick={()=>navigate("guide")}><BookOpen size={16}/> Ver guía y rúbrica</button></section>
          <section className="metrics" aria-label="Resumen de tu avance">
            {[[ListChecks,"Desafíos asignados",count+"/40"],[FileCode2,"Ejercicios entregados",delivered],[Activity,"Pendientes",Math.max(0,count-delivered)],[GraduationCap,"Promedio disponible",grade===null?"—":grade+"/100"]].map(([Metric,label,value])=>{const Icon=Metric as typeof Activity;return <div className="panel metric" key={String(label)}><span className="icon-tile"><Icon size={18}/></span><div><span>{String(label)}</span><strong>{String(value)}</strong></div></div>;})}
          </section>
        </>}
        {(view==="dashboard"||view==="jornada")&&<>
          <div className="panel journey"><div className="section-title"><div><h3>Jornadas</h3><p>{data.ownerDemo?"Jornada 01 disponible en el piloto":deadline?"Cierre: "+tijuana.format(new Date(deadline))+" · Tijuana":"Horario oficial de Tijuana"}</p></div><span className="badge green"><span/> {delivered}/40 entregados</span></div><div className="day-list">{Array.from({length:8},(_,i)=>{
            const n=i+1;const open=n===1||((n===2||n===3||n===4)&&!data.ownerDemo&&data.days.some(d=>d.number===n&&Date.parse(d.opens)<=Date.now()));
            return <button key={n} className={n===day?"active":""} disabled={!open} onClick={()=>setDay(n)} aria-pressed={n===day}><span>{String(n).padStart(2,"0")}</span>{!open?<LockKeyhole size={12}/>:n===day?<i/>:null}</button>;
          })}</div></div>
          <Challenges data={data} day={day} onUpload={upload} onAssign={()=>void mutate("assign",{day})} busy={busy}/>
        </>}
        {view==="upload"&&<Deliver data={data} initial={initial} refresh={refresh} go={()=>navigate("history")} guide={()=>navigate("guide")}/>}
        {view==="history"&&<History rows={data.submissions}/>}
        {data.admin&&adminView&&<TeacherPanel view={view} key={view}/>}
      </>}
      <footer><span><Terminal size={15}/> ARM64 Challenge · TecNM Campus Tijuana</span><span>Diferentes caminos, un mismo resultado.</span></footer>
      </main>
    </div>
  </div>;
}
