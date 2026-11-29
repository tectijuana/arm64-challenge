import { env } from "cloudflare:workers";

const dateTime=/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
const scheduleKey="arm64.jornada-01.schedule";
const evaluationKey="arm64.jornada-01.evaluation";
let calendarApplied=false;
let evaluationApplied=false;

export async function applyJornadaOpening(workerReady=false) {
  const raw=env.ARM64_JORNADA_01_WINDOW;
  const db=env.DB;
  if(!raw||!db||(calendarApplied&&(!workerReady||evaluationApplied))) return;
  const parts=raw.split(",");
  if(parts.length!==2) return;
  const [opens,closes]=parts;
  if(!dateTime.test(opens)||!dateTime.test(closes)||!Number.isFinite(Date.parse(opens))||
     !Number.isFinite(Date.parse(closes))||opens>=closes) return;
  const at=new Date().toISOString();
  const guard="NOT EXISTS (SELECT 1 FROM settings WHERE key=? AND value=?)";
  const exists="EXISTS (SELECT 1 FROM jornadas WHERE number=1)";
  if(!calendarApplied){
    const [, , marker]=await db.batch([
      db.prepare(`UPDATE jornadas SET opens=?,closes=? WHERE number=1 AND ${guard}`).bind(opens,closes,scheduleKey,raw),
      db.prepare("INSERT INTO audit SELECT ?,?,value,'Abrir Jornada 01','Calendario oficial' FROM settings WHERE key='owner' AND changes()>0")
        .bind(crypto.randomUUID(),at),
      db.prepare(`INSERT OR REPLACE INTO settings (key,value) SELECT ?,? WHERE ${exists}`).bind(scheduleKey,raw),
    ]);
    calendarApplied=!!marker.meta.changes;
  }
  if(workerReady&&!evaluationApplied&&at>=opens&&at<closes){
    await db.batch([
      db.prepare(`INSERT OR REPLACE INTO settings (key,value) SELECT 'arm64.outbound.students','1' WHERE ${guard} AND ${exists}`).bind(evaluationKey,raw),
      db.prepare("INSERT INTO audit SELECT ?,?,value,'Habilitar evaluación estudiantil','Jornada 01' FROM settings WHERE key='owner' AND changes()>0")
        .bind(crypto.randomUUID(),at),
      db.prepare(`INSERT OR REPLACE INTO settings (key,value) SELECT ?,? WHERE ${exists}`).bind(evaluationKey,raw),
    ]);
    evaluationApplied=true;
  }
}
