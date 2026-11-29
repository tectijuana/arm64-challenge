"use client";
import type { OverallGrade } from "../lib/overall-grade";

export function OverallGradePanel({overall,onRefresh}:{overall:OverallGrade;onRefresh:()=>void}){
  return <section className="panel prose overall-grade" aria-label="Promedio general sobre 40 ejercicios">
    <div className="section-title"><div><h3>Promedio general sobre 40 ejercicios</h3>
      <p>Suma de las mejores calificaciones completas ÷ 40. Cada ejercicio aporta hasta 2.5 puntos.</p>
    </div><button type="button" className="secondary" onClick={onRefresh}>Actualizar promedio</button></div>
    <p><strong className="overall-value">{overall.average.toFixed(2)}/100</strong> · {overall.status}</p>
    <dl className="overall-counts">
      <div><dt>Ejercicios calificados</dt><dd>{overall.graded}/40</dd></div>
      <div><dt>Vencidos sin entrega</dt><dd>{overall.overdue}/40</dd></div>
      <div><dt>Pendientes de evaluación</dt><dd>{overall.pending}/40</dd></div>
    </dl>
    <p className="muted">Las actividades por entregar aportan cero provisional al acumulado.
      Una entrega pendiente de evaluación conserva ese estado. Un ejercicio calificado puede tener otro intento pendiente.</p>
    <details><summary>Ver los 40 ejercicios</summary>
      <div className="table-wrap"><table><thead><tr><th>Jornada</th>{[1,2,3,4,5].map(position=><th key={position}>Ejercicio {position}</th>)}</tr></thead>
        <tbody>{Array.from({length:8},(_,index)=><tr key={index}><th>{index+1}</th>{
          overall.exercises.filter(exercise=>exercise.day===index+1).map(exercise=><td key={exercise.position}>
            {exercise.best!==null?<strong>{exercise.best}/100</strong>:exercise.state==="overdue"?<strong>0/100</strong>:"—"}
            <small>{exercise.state==="pending"?"Pendiente de evaluación":exercise.state==="overdue"?
              "Vencido sin entrega":exercise.state==="to-deliver"?"Por entregar":"Calificado"}</small>
          </td>)
        }</tr>)}</tbody>
      </table></div>
    </details>
  </section>;
}
