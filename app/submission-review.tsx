"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Copy, Download, Save, X } from "lucide-react";
import { documentation } from "../lib/display";
import type { Submission } from "../lib/contracts";

type Source = {text:string; error?:never} | {error:string; text?:never};

export function SubmissionReview({submission,index,count,onNavigate,onClose,onSave,onTechnicalSave}:{
  submission:Submission;
  index:number;
  count:number;
  onNavigate:(step:number)=>void;
  onClose:()=>void;
  onSave:(points:number[])=>Promise<boolean>;
  onTechnicalSave:(id:string,override:number|null,expectedOverride:number|null)=>Promise<void>;
}){
  const dialog=useRef<HTMLDialogElement>(null);
  const [source,setSource]=useState<Source|null>(null);
  const [retry,setRetry]=useState(0);
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState("");
  const [copyNotice,setCopyNotice]=useState("");
  const [dirty,setDirty]=useState(false);
  const [technicalDraft,setTechnicalDraft]=useState<string|null>(null);
  const [technicalNotice,setTechnicalNotice]=useState("");
  const original=submission.technicalOriginal??null;
  const technicalOverride=submission.technicalOverride??null;
  const technicalDirty=technicalDraft!==null&&technicalDraft!==String(submission.technical);
  const [points,setPoints]=useState<string[]>(()=>{
    const saved=submission.rubric?JSON.parse(submission.rubric):null;
    return documentation.map(([,max],i)=>String(saved?.[i]??max));
  });

  useEffect(()=>{
    const element=dialog.current;
    if(element&&!element.open) element.showModal();
  },[]);

  useEffect(()=>{
    const controller=new AbortController();
    async function readSource(){
      try{
        const response=await fetch("/api/source/"+submission.id,{cache:"no-store",signal:controller.signal});
        if(response.redirected||response.status===401) throw new Error("Vuelve a iniciar sesión para ver el archivo.");
        if(!response.ok||!response.headers.get("content-type")?.startsWith("text/plain"))
          throw new Error("No se pudo abrir el archivo de esta entrega.");
        const text=await response.text();
        if(!controller.signal.aborted) setSource({text});
      }catch(e){
        if(!controller.signal.aborted) setSource({error:(e as Error).message});
      }
    }
    void readSource();
    return ()=>controller.abort();
  },[submission.id,retry]);

  const total=points.reduce((sum,value)=>sum+Number(value),0);
  const complete=points.every(value=>value!=="");
  const lines=source?.text?.split(/\r\n?|\n/)??[];

  async function copySource(){
    if(source?.text===undefined) return;
    try{
      await navigator.clipboard.writeText(source.text);
      setCopyNotice("Código copiado.");
    }catch{
      setCopyNotice("No se pudo copiar. Puedes seleccionar el código o descargar el .s.");
    }
  }

  function leave(action:()=>void){
    if((!dirty&&!technicalDirty)||window.confirm("¿Salir de esta entrega sin guardar los cambios?")) action();
  }

  async function save(next:boolean){
    if(!complete||busy||(next&&technicalDirty)) return;
    setBusy(true);
    setNotice("");
    try{
      if(!await onSave(points.map(Number))){
        setNotice("No se pudo guardar. Tus puntos siguen en el formulario.");
      }else{
        setDirty(false);
        if(next) onNavigate(1);
        else setNotice("Revisión guardada.");
      }
    }finally{setBusy(false);}
  }

  async function saveTechnical(value:number|null){
    if(busy) return;
    setBusy(true);
    setTechnicalNotice("");
    try{
      await onTechnicalSave(submission.id,value,technicalOverride);
      setTechnicalDraft(null);
      setTechnicalNotice(value===null||value===original?"Puntaje original aplicado.":"Ajuste técnico guardado.");
    }catch(error){
      setTechnicalNotice((error as Error).message);
    }finally{setBusy(false);}
  }

  return <dialog ref={dialog} className="submission-dialog" aria-labelledby="submission-review-title"
    onCancel={event=>{event.preventDefault();if(!busy)leave(onClose);}}>
    <header className="submission-dialog-header">
      <div>
        <h2 id="submission-review-title">{submission.name}</h2>
        <p>{submission.student??submission.control} · {submission.problem} · Intento {submission.attempt}</p>
      </div>
      <div className="actions">
        <button type="button" className="secondary" disabled={busy||index<=0} onClick={()=>leave(()=>onNavigate(-1))} aria-label="Entrega anterior"><ChevronLeft size={16}/></button>
        <span className="muted">{index+1} / {count}</span>
        <button type="button" className="secondary" disabled={busy||index>=count-1} onClick={()=>leave(()=>onNavigate(1))} aria-label="Siguiente entrega"><ChevronRight size={16}/></button>
        <button type="button" className="secondary" disabled={busy} onClick={()=>leave(onClose)}><X size={16}/> Cerrar</button>
      </div>
    </header>
    <div className="submission-dialog-body">
      <section className="submission-source" aria-label="Código entregado">
        <div className="submission-source-tools">
          <strong>Código fuente</strong>
          <div className="actions">
            <button type="button" className="secondary" disabled={source?.text===undefined}
              onClick={()=>void copySource()}><Copy size={15}/> Copiar código</button>
            <a className="text-button" href={"/api/source/"+submission.id}><Download size={15}/> Descargar .s</a>
            <a className="text-button" href={"/api/receipt/"+submission.id} target="_blank" rel="noreferrer">Comprobante PDF</a>
          </div>
        </div>
        {copyNotice&&<p className="submission-copy-status" role="status">{copyNotice}</p>}
        {source?.error?<div className="submission-source-message">
          <p role="alert">{source.error}</p>
          <button type="button" className="secondary" onClick={()=>{setSource(null);setRetry(value=>value+1);}}>Reintentar</button>
        </div>:source===null?<p className="submission-source-message" role="status">Abriendo archivo…</p>:
        <pre tabIndex={0} aria-label="Código original de la entrega"><code>{lines.map((line,i)=>
          <span key={i} className={/^\s*(?:\/\/|\/\*|\*|[@;])/.test(line)?"source-line source-comment":"source-line"}>
            <span className="source-line-number" aria-hidden="true">{i+1}</span>
            <span>{line||" "}</span>
          </span>)}</code></pre>}
      </section>
      <aside className="submission-rubric">
        <section className="technical-review" aria-label="Evaluación técnica">
          <h3>Evaluación técnica</h3>
          <p className="muted">Original del evaluador <strong>{original===null?"Pendiente":original+"/70"}</strong></p>
          {technicalOverride!==null&&<p>Puntaje aplicado por el docente <strong>{technicalOverride}/70</strong></p>}
          {original!==null&&(technicalDraft===null?
            <button type="button" className="secondary" disabled={busy} onClick={()=>{
              setTechnicalDraft(String(submission.technical));
              setTechnicalNotice("");
            }}>Ajustar puntaje</button>:
            <form className="technical-review" onSubmit={event=>{
              event.preventDefault();
              if(technicalDraft!==""&&technicalDirty) void saveTechnical(Number(technicalDraft));
            }}>
              <label>
                <span>Puntaje técnico docente</span>
                <span className="rubric-score"><input type="number" required min={0} max={70} step={1}
                  disabled={busy} value={technicalDraft} onChange={event=>setTechnicalDraft(event.target.value)}/> / 70</span>
              </label>
              <div className="actions">
                <button className="primary" disabled={busy||!technicalDirty||technicalDraft===""}>Guardar ajuste</button>
                <button type="button" className="secondary" disabled={busy} onClick={()=>{setTechnicalDraft(null);setTechnicalNotice("");}}>Cancelar</button>
                {technicalOverride!==null&&<button type="button" className="text-button" disabled={busy}
                  onClick={()=>void saveTechnical(null)}>Restaurar original</button>}
              </div>
            </form>)}
          {technicalNotice&&<p role="status">{technicalNotice}</p>}
        </section>
        <form className="documentary-review" onSubmit={event=>{
          event.preventDefault();
          void save((event.nativeEvent as SubmitEvent).submitter?.getAttribute("value")==="next");
        }}>
        <h3>Rúbrica documental</h3>
        {submission.documentation===null&&<p className="muted">Puntajes máximos sugeridos. Revisa la documentación y ajusta antes de guardar.</p>}
        {documentation.map(([label,max],i)=><label key={label}>
          <span>{label}</span>
          <span className="rubric-score"><input type="number" required min={0} max={max} step={1} disabled={busy}
            value={points[i]} onChange={event=>{
              const value=event.target.value;
              setPoints(previous=>previous.map((point,k)=>k===i?value:point));
              setDirty(true);
              setNotice("");
            }}/> / {max}</span>
        </label>)}
        <div className="submission-score"><span>{submission.documentation===null||dirty?"Documentación propuesta":"Documentación"}</span><strong>{complete?total+"/30":"Pendiente"}</strong></div>
        <div className="submission-score"><span>{submission.documentation===null||dirty?"Total propuesto":"Total"}</span><strong>{complete&&submission.technical!==null?(submission.technical+total)+"/100":"Pendiente"}</strong></div>
        <div className="actions">
          <button className="primary" disabled={busy||!complete}><Save size={16}/> Guardar</button>
          <button className="secondary" value="next" disabled={busy||!complete||technicalDirty||index>=count-1}>Guardar y siguiente</button>
        </div>
        {notice&&<p className="notice" role="status">{notice}</p>}
        </form>
      </aside>
    </div>
  </dialog>;
}
