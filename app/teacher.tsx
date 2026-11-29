"use client";
import { useEffect, useState } from "react";
import { Activity, ArrowDownToLine, ChevronLeft, ChevronRight, ClipboardCheck, FileText, Library, Save, Users } from "lucide-react";
import { tijuana, topics } from "../lib/display";
import type { Dashboard, Jornada, Profile, Submission } from "../lib/contracts";
import { api } from "./client";
import { AcademicPanel } from "./academic";
import { SubmissionReview } from "./submission-review";
import { evaluationLabel, type ConnectionInfo } from "../lib/evaluation-state";

type AdminData={roster:Profile[];submissions:Submission[];audit:{at:string;action:string;target:string}[];days:Jornada[];settings:Dashboard["settings"];evaluator:boolean};
type BankItem={id:string;chapter:number;number:number;level:string;title?:string;source:string;curated:boolean;eligible:boolean;reviewed:boolean};
type Bank={commit:string;items:BankItem[]};
type TechnicalSave=(id:string,override:number|null,expectedOverride:number|null)=>Promise<void>;
type SaveAction=(path:string,body:unknown)=>Promise<boolean>;

const dateLocal=new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Tijuana",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
const local=(value:string)=>dateLocal.format(new Date(value)).replace(" ","T");
function iso(input:string){
  const nominal=Date.parse(input+"Z");
  let utc=nominal;
  for(let i=0;i<3;i++)utc+=nominal-Date.parse(local(new Date(utc).toISOString())+"Z");
  const value=new Date(utc).toISOString();
  if(local(value)!==input)throw new Error("Esa hora local no existe en Tijuana.");
  return value;
}

function BankPanel(){
  const [bank,setBank]=useState<Bank|null>(null);
  const [filter,setFilter]=useState("");
  const [level,setLevel]=useState("");
  const [eligible,setEligible]=useState("");
  const [page,setPage]=useState(0);
  const [note,setNote]=useState("");
  async function fetchBank(){try{setBank(await api<Bank>("admin/bank"));}catch(e){setNote((e as Error).message);}}
  useEffect(()=>{void fetchBank();},[]);
  const items=bank?.items.filter(item=>(!filter||(item.id+" "+(item.title??"")).toLowerCase().includes(filter.toLowerCase()))&&(!level||item.level===level)&&(!eligible||item.curated))??[];
  async function change(id:string,next:string,enabled:boolean){setNote("");try{await api("admin/classify",{id,level:next,eligible:enabled});await fetchBank();setNote("Clasificación guardada.");}catch(e){setNote((e as Error).message);}}
  return <section className="panel prose">
    <div className="section-title"><div><span className="eyebrow">FUENTE ACADÉMICA · GITHUB</span><h2>{bank?.items.length.toLocaleString("es-MX")??"…"} problemas indexados</h2><p>22 capítulos. El nivel sugerido se puede editar. Los cinco contratos del piloto se pueden habilitar para asignación.</p></div><span className="icon-tile large"><Library size={22}/></span></div>
    {bank&&<p className="muted">Commit de origen <code>{bank.commit.slice(0,12)}</code> · Los enunciados editoriales se consultan en su fuente.</p>}
    {note&&<p className="notice" role="status">{note}</p>}
    <div className="filters"><label>Buscar referencia <input placeholder="Ej. C01-P009" value={filter} onChange={e=>{setFilter(e.target.value);setPage(0);}}/></label><label>Nivel <select value={level} onChange={e=>{setLevel(e.target.value);setPage(0);}}><option value="">Todos</option>{Object.entries(topics).map(([l,name])=><option value={l} key={l}>{l} · {name}</option>)}</select></label><label>Contratos <select value={eligible} onChange={e=>{setEligible(e.target.value);setPage(0);}}><option value="">Todas las referencias</option><option value="pilot">Solo el piloto</option></select></label></div>
    <div className="table-wrap"><table><thead><tr><th>Problema original</th><th>Nivel ARM64</th><th>Revisión</th><th>Asignable</th></tr></thead><tbody>{items.slice(page*20,page*20+20).map(item=><tr key={item.id}><td><a className="text-button" href={item.source} target="_blank" rel="noreferrer">{item.id} ↗</a>{item.title&&<small>{item.title}</small>}</td><td><select aria-label={"Nivel de "+item.id} value={item.level} onChange={e=>void change(item.id,e.target.value,item.eligible)}>{Object.keys(topics).map(l=><option key={l}>{l}</option>)}</select></td><td>{item.reviewed?"Revisado":"Sugerido"}</td><td>{item.curated?<input type="checkbox" aria-label={"Habilitar "+item.id} checked={item.eligible} disabled={["EX","L5"].includes(item.level)} onChange={e=>void change(item.id,item.level,e.target.checked)}/>:"Sin contrato"}</td></tr>)}</tbody></table></div>
    <div className="actions"><button className="secondary" disabled={!page} onClick={()=>setPage(page-1)}><ChevronLeft size={16}/> Anterior</button><span className="muted">{items.length?page*20+1:0}–{Math.min((page+1)*20,items.length)} de {items.length}</span><button className="secondary" disabled={(page+1)*20>=items.length} onClick={()=>setPage(page+1)}>Siguiente <ChevronRight size={16}/></button></div>
  </section>;
}

function Roster({data,save}:{data:AdminData;save:SaveAction}){
  const [editing,setEditing]=useState<Profile|null>(null);
  const [importing,setImporting]=useState(false);
  const [fileError,setFileError]=useState("");
  return <><form key={editing?.id||"new"} className="panel prose" onSubmit={e=>{
    e.preventDefault();const body=Object.fromEntries(new FormData(e.currentTarget));
    void save("student",{...body,active:!editing||body.active==="on"});
  }}><span className="eyebrow">LISTA DE LA CONVOCATORIA</span><h2>{editing?"Editar estudiante":"Registrar estudiante"}</h2><p>El correo debe coincidir con la cuenta usada para ingresar a Sites.</p><div className="filters"><label>Nombre completo <input name="name" required defaultValue={editing?.name}/></label><label>Número de control <input name="control" required readOnly={!!editing} defaultValue={editing?.control}/></label><label>Correo <input type="email" name="email" required defaultValue={editing?.email}/></label></div>{editing&&<label className="check"><input type="checkbox" name="active" defaultChecked={Boolean(editing.active)}/> Estudiante activo</label>}<div className="actions"><button className="primary"><Save size={16}/> Guardar estudiante</button>{editing&&<button type="button" className="secondary" onClick={()=>setEditing(null)}>Nuevo registro</button>}</div></form>
  <form className="panel prose" onSubmit={async e=>{
    e.preventDefault();
    const form=e.currentTarget;
    const file=new FormData(form).get("csv");
    setFileError("");
    if(!(file instanceof File)||!file.size||file.size>800_000){
      setFileError("Selecciona un archivo CSV válido de hasta 800 KB.");
      return;
    }
    setImporting(true);
    try{await save("students-import",{csv:await file.text()});}
    catch{setFileError("No se pudo leer el archivo CSV.");}
    finally{setImporting(false);}
  }}>
    <h2>Importar estudiantes desde CSV</h2>
    <p>Encabezados <code>nombre_completo,numero_de_control,correo</code>. El cupo aumenta si es necesario para los registros nuevos.</p>
    <label>Archivo CSV <input name="csv" type="file" accept=".csv,text/csv" required/></label>
    {fileError&&<p className="notice" role="alert">{fileError}</p>}
    <div className="actions"><button className="secondary" type="submit" disabled={importing}>{importing?"Importando…":"Importar padrón"}</button></div>
  </form>
  <section className="panel prose"><h2>Estudiantes registrados</h2><p>{data.roster.filter(x=>x.active).length} activos de {data.settings.students} lugares</p><div className="table-wrap"><table><thead><tr><th>Control</th><th>Nombre</th><th>Correo</th><th>Estado</th><th>Acción</th></tr></thead><tbody>{data.roster.map(s=><tr key={s.id}><td>{s.control}</td><td>{s.name}</td><td>{s.email}</td><td>{s.active?"Activo":"Inactivo"}</td><td><button className="text-button" onClick={()=>setEditing(s)}>Editar</button></td></tr>)}</tbody></table></div></section></>;
}

function Review({data,save,saveTechnical}:{data:AdminData;save:SaveAction;saveTechnical:TechnicalSave}){
  const [filter,setFilter]=useState("");
  const [status,setStatus]=useState("");
  const [documentary,setDocumentary]=useState("");
  const [selection,setSelection]=useState<{ids:string[];index:number}|null>(null);
  const filtered=data.submissions.filter(s=>(!status||s.status===status)&&
    (!documentary||s.documentation===null)&&
    (s.student+" "+s.control+" "+s.problem+" "+s.name).toLowerCase().includes(filter.toLowerCase()));
  const current=selection?data.submissions.find(s=>s.id===selection.ids[selection.index]):null;
  return <section className="panel prose"><div className="section-title"><div><span className="eyebrow">70 PUNTOS TÉCNICOS · 30 DOCUMENTALES</span><h2>Entregas y revisión</h2></div><a className="secondary" href="/api/admin/export"><ArrowDownToLine size={16}/> Exportar CSV</a></div>
    <div className="filters"><label>Estudiante, control o ejercicio <input placeholder="Buscar…" value={filter} onChange={e=>setFilter(e.target.value)}/></label><label>Estado <select value={status} onChange={e=>setStatus(e.target.value)}><option value="">Todos</option><option value="pending">En cola</option><option value="running">Evaluando</option><option value="evaluated">Evaluación técnica terminada</option><option value="infra">Error de infraestructura</option></select></label><label>Documentación <select value={documentary} onChange={e=>setDocumentary(e.target.value)}><option value="">Todas</option><option value="pending">Pendiente</option></select></label></div>
    {current&&selection&&<SubmissionReview key={current.id} submission={current} index={selection.index} count={selection.ids.length}
      onClose={()=>setSelection(null)} onNavigate={step=>setSelection(previous=>previous?
        {...previous,index:previous.index+step}:null)}
      onSave={points=>save("review",{id:current.id,points})}
      onTechnicalSave={saveTechnical}/>}
    {!data.submissions.length?<p className="muted">La convocatoria todavía no tiene entregas registradas.</p>:<div className="table-wrap"><table><thead><tr><th>Estudiante</th><th>Ejercicio</th><th>Estado técnico</th><th>Documentación</th><th>Total</th><th>Acción</th></tr></thead><tbody>{filtered.map((s,index)=><tr key={s.id}><td>{s.control}<small>{s.student}</small></td><td>{s.problem}<small>J{s.day} · Intento {s.attempt}</small></td><td>{evaluationLabel(s)}{s.technical!==null&&<small>{s.technical}/70</small>}</td><td>{s.documentation===null?"Documentación pendiente":s.documentation+"/30"}</td><td>{s.technical!==null&&s.documentation!==null?s.technical+s.documentation:"—"}</td><td><button className="text-button" onClick={()=>setSelection({ids:filtered.map(row=>row.id),index})}>Revisar</button></td></tr>)}</tbody></table></div>}
  </section>;
}

export function TeacherPanel({view}:{view:string}){
  const [data,setData]=useState<AdminData|null>(null);
  const [notice,setNotice]=useState("");
  useEffect(()=>{if(!["bank","connection","academic","academic-integrations"].includes(view))void api<AdminData>("admin/data").then(setData).catch(e=>setNotice(e.message));},[view]);
  if(view==="bank")return <BankPanel/>;
  if(view==="connection")return <ConnectionPanel/>;
  if(view==="academic"||view==="academic-integrations")return <AcademicPanel view={view}/>;
  async function save(path:string,body:unknown){
    setNotice("");
    try{
      const result=await api<{imported?:number}>("admin/"+path,body);
      setData(await api<AdminData>("admin/data"));
      setNotice(typeof result.imported==="number"?`Estudiantes nuevos importados: ${result.imported}.`:"Cambios guardados.");
      return true;
    }
    catch(e){setNotice((e as Error).message);return false;}
  }
  async function saveTechnical(id:string,override:number|null,expectedOverride:number|null){
    const result=await api<{technical:number;technicalOverride:number|null}>("admin/technical-override",{id,override,expectedOverride});
    setData(previous=>previous&&({...previous,submissions:previous.submissions.map(submission=>
      submission.id===id?{...submission,technical:result.technical,technicalOverride:result.technicalOverride}:submission
    )}));
  }
  if(!data)return <div className="notice">{notice||"Cargando panel docente…"}</div>;
  return <div className="admin-content">{notice&&<div className="notice" role="status">{notice}</div>}
  {view==="students"&&<Roster data={data} save={save}/>}
  {view==="review"&&<Review data={data} save={save} saveTechnical={saveTechnical}/>}
  {view==="teacher"&&<>
    <div className="metrics admin-metrics">
      <div className="panel metric"><span className="icon-tile"><Users size={19}/></span><div><span>Estudiantes activos</span><strong>{data.roster.filter(x=>x.active).length}</strong></div></div>
      <div className="panel metric"><span className="icon-tile"><FileText size={19}/></span><div><span>Entregas registradas</span><strong>{data.submissions.length}</strong></div></div>
      <div className="panel metric"><span className="icon-tile"><Activity size={19}/></span><div><span>En cola o reintento</span><strong>{data.submissions.filter(x=>["pending","infra"].includes(x.status)).length}</strong></div></div>
      <div className="panel metric"><span className="icon-tile"><ClipboardCheck size={19}/></span><div><span>Evaluaciones completas</span><strong>{data.submissions.filter(x=>x.technical!==null&&x.documentation!==null).length}</strong></div></div>
    </div>
    <section className="panel prose"><span className="eyebrow">ESTADO DEL PILOTO</span><h2>Primera jornada · cinco contratos ARM64</h2><p>DEMO-001 permite practicar todo el flujo de recepción. Las jornadas 01 a 04 tienen cinco ejercicios cada una. Las jornadas 05–08 requieren contratos antes de abrir sus ejercicios.</p><div className="notice evaluator"><Activity size={18}/><div><strong>{data.evaluator?"Evaluador ARM64 conectado":"Evaluador externo pendiente de conexión"}</strong><p>La cola conserva las entregas mientras se conecta un evaluador GNU para Linux AArch64 con aislamiento.</p></div></div></section>
    <section className="panel prose"><h2>Bitácora docente</h2><div className="table-wrap"><table><thead><tr><th>Fecha · Tijuana</th><th>Acción</th><th>Registro</th></tr></thead><tbody>{data.audit.map((r,i)=><tr key={r.at+i}><td>{tijuana.format(new Date(r.at))}</td><td>{r.action}</td><td>{r.target}</td></tr>)}</tbody></table></div>{!data.audit.length&&<p className="muted">Aún no se registran cambios administrativos.</p>}</section>
  </>}
  {view==="calendar"&&<section className="panel prose"><span className="eyebrow">AMERICA/TIJUANA</span><h2>Calendario oficial</h2><p>El servidor valida las ventanas de entrega. DEMO-001 usa una jornada de práctica sin vencimiento.</p>{data.days.map(d=><form key={d.number+":"+d.opens+d.closes} className="calendar-row" onSubmit={e=>{
    e.preventDefault();const body=new FormData(e.currentTarget);
    try{void save("day",{number:d.number,opens:iso(String(body.get("opens"))),closes:iso(String(body.get("closes")))});}catch(e){setNotice((e as Error).message);}
  }}><strong>Jornada {String(d.number).padStart(2,"0")}</strong><label>Apertura <input type="datetime-local" name="opens" defaultValue={local(d.opens)} required/></label><label>Cierre <input type="datetime-local" name="closes" defaultValue={local(d.closes)} required/></label><button className="secondary"><Save size={15}/> Guardar</button></form>)}</section>}
  {view==="settings"&&<form className="panel prose" onSubmit={e=>{e.preventDefault();void save("settings",Object.fromEntries(new FormData(e.currentTarget)));}}><span className="eyebrow">CONVOCATORIA PILOTO</span><h2>Parámetros generales</h2><p>La asignación usa semillas individuales en el servidor y funciona sin créditos de IA.</p><div className="filters"><label>Intentos por ejercicio <input name="attempts" type="number" min="1" max="10" required defaultValue={data.settings.attempts}/></label><label>Límite por archivo (bytes) <input name="bytes" type="number" min="1024" max="1048576" required defaultValue={data.settings.bytes}/></label><label>Cupo estudiantil <input name="students" type="number" min="1" max="500" required defaultValue={data.settings.students}/></label></div><div className="actions"><button className="primary"><Save size={16}/> Guardar parámetros</button></div></form>}
  </div>;
}

function ConnectionPanel(){
  const [info,setInfo]=useState<ConnectionInfo|null>(null);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  const [revision,setRevision]=useState(0);
  async function load(){
    try{setInfo(await api<ConnectionInfo>("admin/connection"));}
    catch(e){setMessage((e as Error).message);}
  }
  useEffect(()=>{
    void load();
    const interval=setInterval(()=>void load(),15_000);
    return ()=>clearInterval(interval);
  },[]);
  async function run(body:Record<string,unknown>){
    setBusy(true);
    setMessage("");
    try{
      setInfo(await api<ConnectionInfo>("admin/connection",body));
      setRevision(x=>x+1);
      setMessage(body.action==="students"?(body.enabled?"Evaluación estudiantil habilitada.":"Evaluación estudiantil en pausa."):"Selección piloto guardada.");
    }catch(e){setMessage((e as Error).message);await load();}
    finally{setBusy(false);}
  }
  return <section className="panel prose"><div className="section-title"><div><span className="eyebrow">LINUX AARCH64 · COLA PERSISTENTE</span><h2>Conexión ARM64</h2></div><Activity size={24}/></div>
    {message&&<p className="notice" role="status">{message}</p>}
    {info&&<>
      <dl className="spec">
        <div><dt>Infraestructura</dt><dd>Validada localmente con Update 3 en Raspberry Pi 5</dd></div>
        <div><dt>Conexión HTTPS</dt><dd role="status">{{connected:"Evaluador conectado",busy:"Evaluador ocupado",error:"Evaluador con error",disconnected:"Evaluador desconectado"}[info.state]}</dd></div>
        <div><dt>Último heartbeat confirmado</dt><dd>{info.lastContact?tijuana.format(new Date(info.lastContact))+" (Tijuana)":"—"}</dd></div>
        <div><dt>Versión</dt><dd>{info.version??"—"}</dd></div>
        <div><dt>Perfil GNU</dt><dd>{info.profile==="gcc"?"GCC":info.profile==="binutils"?"Binutils":"—"}</dd></div>
        <div><dt>Ensamblador y enlazador</dt><dd>{[info.compiler,info.linker,info.gcc].filter(Boolean).join(" · ")||"—"}</dd></div>
        <div><dt>Cola</dt><dd>{info.pending} pendientes · {info.running} evaluando · límite {info.concurrency}</dd></div>
        <div><dt>Evaluación de estudiantes</dt><dd>{info.studentEvaluation?"Habilitada · Jornadas 01 a 04":"Deshabilitada"}</dd></div>
        <div><dt>Token del evaluador</dt><dd>{info.credentials?"Configurado":"Pendiente"}</dd></div>
      </dl>
      <div className="actions">
        <button className="secondary" type="button" disabled={busy||(!info.studentEvaluation&&!["connected","busy"].includes(info.state))}
          onClick={()=>void run({action:"students",enabled:!info.studentEvaluation})}>
          {info.studentEvaluation?"Pausar evaluación estudiantil":"Habilitar evaluación estudiantil"}
        </button>
      </div>
      <p>La evaluación estudiantil toma entregas de las jornadas 01 a 04 de estudiantes activos. Pausar conserva la cola y permite terminar el trabajo ya reservado.</p>
      <form className="review-form" key={revision} onSubmit={e=>{
        e.preventDefault();const data=new FormData(e.currentTarget);
        void run({action:"pilot",folios:String(data.get("folios")??"").split(/[\s,]+/).filter(Boolean)});
      }}>
        <label>Folios autorizados de DEMO-001 <textarea name="folios" rows={4} defaultValue={info.pilotFolios.join("\n")}/></label>
        <p>Hasta cinco folios completos, uno por línea. Guarda el campo vacío para pausar las nuevas reservas.</p>
        <div className="actions"><button className="primary" disabled={busy}><Save size={16}/> Guardar piloto</button></div>
      </form>
      <h3>Historial de errores de infraestructura</h3>
      {info.errors.length?<div className="table-wrap"><table><thead><tr><th>Fecha · Tijuana</th><th>Entrega</th><th>Detalle</th></tr></thead><tbody>{info.errors.map((row,index)=><tr key={row.at+index}><td>{tijuana.format(new Date(row.at))}</td><td><code>{row.submission??"Conexión"}</code></td><td>{row.detail}</td></tr>)}</tbody></table></div>:<p>Sin errores registrados.</p>}
    </>}
  </section>;
}
