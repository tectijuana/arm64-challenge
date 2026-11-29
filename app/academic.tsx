"use client";

import { useEffect, useState } from "react";
import { BookOpen, ClipboardCheck, ExternalLink, Save } from "lucide-react";
import { academicTasks, decodeDocumentaryProposal, documentaryPrompt, proposalLimit, type AcademicIntegration, type DocumentaryProposal } from "../lib/academic";
import type { Submission } from "../lib/contracts";
import { documentation, tijuana } from "../lib/display";
import { api } from "./client";

export function AcademicPanel({view}:{view:"academic"|"academic-integrations"}){
  const [info,setInfo]=useState<AcademicIntegration|null>(null);
  const [notice,setNotice]=useState("");
  useEffect(()=>{void api<AcademicIntegration>("admin/academic-integration").then(setInfo).catch(e=>setNotice(e.message));},[]);
  if(!info)return <div className="notice" role="status">{notice||"Cargando integración académica…"}</div>;
  if(view==="academic-integrations")return <IntegrationDetails info={info}/>;
  return <div className="admin-content">
    <section className="panel prose">
      <div className="section-title"><div><span className="eyebrow">ACCESO DOCENTE · APOYO ACADÉMICO</span><h2>Asistente Académico ARM64</h2></div><BookOpen size={24}/></div>
      <p className="notice"><strong>{info.status}</strong> · Las consultas automáticas están deshabilitadas.</p>
      <p>Para usar el tutor por separado, selecciona <strong>{info.name}</strong> en tu ChatGPT. Las guías de esta sección son plantillas del sitio.</p>
      <div className="actions"><a className="secondary" href="https://chatgpt.com/" target="_blank" rel="noreferrer"><ExternalLink size={16}/> Abrir ChatGPT por separado</a></div>
    </section>
    <AcademicGuides/>
    <DocumentaryReview/>
  </div>;
}

function IntegrationDetails({info}:{info:AcademicIntegration}){
  return <section className="panel prose">
    <div className="section-title"><div><span className="eyebrow">ACCESO DOCENTE · PLUGIN PRIVADO</span><h2>Integraciones Académicas</h2></div><BookOpen size={24}/></div>
    <h3>{info.name}</h3>
    <dl className="spec">
      <div><dt>Autor</dt><dd>{info.author}</dd></div>
      <div><dt>Tipo</dt><dd>{info.type}</dd></div>
      <div><dt>Estado</dt><dd><strong>{info.status}</strong></dd></div>
      <div><dt>Última prueba</dt><dd>{info.lastConnectionTest?tijuana.format(new Date(info.lastConnectionTest)):"Sin prueba de comunicación. Falta una interfaz invocable y autorizada para Sites."}</dd></div>
      <div><dt>Configuración de acceso</dt><dd>Solo docente. Acceso automático deshabilitado. Cero solicitudes de IA iniciadas por el sitio.</dd></div>
    </dl>
    <h3>Capacidades académicas</h3>
    <p>El tutor está identificado como una Skill especializada en ARM64 Assembly y Raspberry Pi OS Linux. En el sitio están disponibles las guías de consulta y la revisión manual de borradores documentales.</p>
    <ul>{academicTasks.map(([id,label])=><li key={id}>{label}</li>)}<li>Revisar borradores documentales con la rúbrica de 30 puntos.</li></ul>
    <p>La construcción, la ejecución y los 70 puntos técnicos corresponden al evaluador Linux independiente. En el curso puedes usar GCC, Binutils, GDB y GEF según tu flujo de trabajo.</p>
    <h3>Registro de errores</h3>
    {info.errors.length?<ul>{info.errors.map(row=><li key={row.at}>{tijuana.format(new Date(row.at))} · {row.message}</li>)}</ul>:<p>Sin errores de comunicación registrados.</p>}
  </section>;
}

function PromptBox({title,text}:{title:string;text:string}){
  const [message,setMessage]=useState("");
  async function copy(){
    try{await navigator.clipboard.writeText(text);setMessage("Guía copiada.");}
    catch{setMessage("Puedes seleccionar y copiar el texto de la guía.");}
  }
  return <div className="review-form">
    <label>{title}<textarea className="academic-text" rows={5} readOnly value={text}/></label>
    <div className="actions"><button type="button" className="secondary" onClick={()=>void copy()}>Copiar guía</button>{message&&<small role="status">{message}</small>}</div>
  </div>;
}

function AcademicGuides(){
  const [task,setTask]=useState<string>(academicTasks[0][0]);
  const [reference,setReference]=useState("");
  const current=academicTasks.find(item=>item[0]===task)??academicTasks[0];
  const safeRef=/^C\d{2}-P\d{3}$/.test(reference.trim().toUpperCase())?reference.trim().toUpperCase():"[referencia del banco]";
  const prompt=`Evalúa este material como docente de ARM64 Assembly en Linux AArch64. ${current[2]}\nReferencia GitHub: ${safeRef}.\n[Enunciado público o material autorizado]\nIndica qué elementos son propuestas y cuáles se deben comprobar con las herramientas GNU del curso y con ejecución real.`;
  return <section className="panel prose">
    <h3>Guías para el banco GitHub</h3>
    <div className="filters"><label>Tipo de consulta<select value={task} onChange={e=>setTask(e.target.value)}>{academicTasks.map(([id,label])=><option value={id} key={id}>{label}</option>)}</select></label>
      <label>Referencia pública del problema<input maxLength={8} placeholder="C01-P009" value={reference} onChange={e=>setReference(e.target.value)}/></label></div>
    <PromptBox key={task} title="Guía de consulta académica" text={prompt}/>
  </section>;
}

function DocumentaryReview(){
  const [rows,setRows]=useState<Submission[]>([]);
  const [selected,setSelected]=useState("");
  const [raw,setRaw]=useState("");
  const [draft,setDraft]=useState<DocumentaryProposal|null>(null);
  const [points,setPoints]=useState<string[]>([]);
  const [expected,setExpected]=useState<string|null>(null);
  const [confirmed,setConfirmed]=useState(false);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  const current=rows.find(x=>x.id===selected);
  async function load(){
    const result=await api<{submissions:Submission[]}>("admin/data");
    setRows(result.submissions);
  }
  useEffect(()=>{void load().catch(e=>setMessage(e.message));},[]);
  function preview(){
    if(!current)return;
    setMessage("");
    try{
      const proposal=decodeDocumentaryProposal(raw);
      setDraft(proposal);
      setPoints(proposal.map(x=>String(x.points)));
      setExpected(current.rubric);
      setConfirmed(false);
    }catch(e){setMessage((e as Error).message);}
  }
  async function approve(){
    if(!current||!draft||!confirmed||busy)return;
    setBusy(true);
    setMessage("");
    try{
      await api("admin/review",{id:current.id,points:points.map(Number),expectedRubric:expected,confirmed:true});
      setConfirmed(false);setDraft(null);setRaw("");
      setMessage("Revisión documental aprobada y guardada.");
      await load().catch(()=>setMessage("Revisión documental guardada. Recarga la lista para actualizarla."));
    }catch(e){
      setMessage((e as Error).message);
      setConfirmed(false);
      await load().catch(()=>{});
    }finally{setBusy(false);}
  }
  return <section className="panel prose">
    <div className="section-title"><div><h3>Revisión documental asistida</h3><p>30 puntos documentales · aprobación docente</p></div><ClipboardCheck size={22}/></div>
    <p>Usa la guía por separado con material anonimizado y autorizado. El sitio nunca adjunta entregas a la consulta. Pega aquí únicamente la puntuación propuesta y sus razones, sin código ni datos personales.</p>
    <PromptBox title="Guía para solicitar una propuesta documental" text={documentaryPrompt()}/>
    <button className="secondary" disabled>Solicitar al plugin · Sin conexión</button>
    <div className="filters"><label>Entrega a revisar<select value={selected} disabled={busy} onChange={e=>{setSelected(e.target.value);setDraft(null);setRaw("");setConfirmed(false);setMessage("");}}>
      <option value="">Selecciona una entrega</option>{rows.map(row=><option value={row.id} key={row.id}>{row.control} · {row.problem} · intento {row.attempt} · {row.name}</option>)}
    </select></label></div>
    {current&&<>
      <div className="actions"><a className="secondary" href={"/api/source/"+current.id}>Descargar archivo .s</a><span className="muted">Documentación actual {current.documentation===null?"pendiente":current.documentation+"/30"}</span></div>
      <label>Borrador JSON de una revisión externa<textarea className="academic-text" rows={5} maxLength={proposalLimit} placeholder={'{"criteria":[{"points":0,"reason":"…"}, …]}'} value={raw} disabled={busy} onChange={e=>{setRaw(e.target.value);setDraft(null);setConfirmed(false);}}/></label>
      <button className="secondary" disabled={busy||!raw.trim()} onClick={preview}>Cargar borrador para revisar</button>
    </>}
    {draft&&<form className="review-form" onSubmit={e=>{e.preventDefault();void approve();}}>
      <p><strong>Propuesta externa aportada por el docente.</strong> Las razones son temporales. La aprobación guarda solo los puntos documentales definitivos.</p>
      <div className="filters">{documentation.map(([label,max],i)=><label key={label}>{label} · máximo {max}
        <input type="number" min={0} max={max} step={1} required value={points[i]} disabled={busy} onChange={e=>{setPoints(points.map((value,k)=>k===i?e.target.value:value));setConfirmed(false);}}/>
        <small>{draft[i].reason}</small></label>)}</div>
      <p>Total documental propuesto <strong>{points.reduce((sum,value)=>sum+Number(value),0)}/30</strong></p>
      <label className="check"><input type="checkbox" checked={confirmed} disabled={busy} onChange={e=>setConfirmed(e.target.checked)}/> Revisé y apruebo estos puntos documentales.</label>
      <div className="actions"><button className="primary" disabled={!confirmed||busy}><Save size={16}/> Aprobar y guardar puntos documentales</button></div>
    </form>}
    {message&&<p className="notice" role="status">{message}</p>}
  </section>;
}
