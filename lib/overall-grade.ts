import type { Jornada, Submission } from "./contracts";

export const challengeSize=40;
export type ExerciseGrade={
  day:number; position:number; best:number|null;
  state:"graded"|"overdue"|"pending"|"to-deliver";
};
export type OverallGrade={
  average:number; total:number; graded:number; overdue:number; pending:number;
  status:"Provisional"|"Final"; calculatedAt:string; exercises:ExerciseGrade[];
};
type GradeSubmission=Pick<Submission,"day"|"position"|"status"|"technical"|"documentation">;
export type StudentOverall={id:string;control:string;name:string;overall:OverallGrade};

export function overallGrade(days:Jornada[],submissions:GradeSubmission[],at:string):OverallGrade {
  const timestamp=Date.parse(at);
  if(!Number.isFinite(timestamp))throw new Error("Invalid grade calculation time");
  const calendar=new Map(days.map(day=>[day.number,day]));
  const deliveries=new Map<string,GradeSubmission[]>();
  for(const submission of submissions){
    const key=submission.day+"/"+submission.position;
    const attempts=deliveries.get(key)??[];
    attempts.push(submission);
    deliveries.set(key,attempts);
  }
  const exercises:ExerciseGrade[]=[];
  let total=0,graded=0,overdue=0,pending=0;
  let provisional=false;
  for(let day=1;day<=8;day++){
    const deadline=Date.parse(calendar.get(day)?.closes??"");
    const expired=Number.isFinite(deadline)&&timestamp>deadline;
    if(!expired)provisional=true;
    for(let position=1;position<=5;position++){
      // Stored submissions were accepted by the server's upload-window validation.
      // Later calendar edits must preserve those accepted deliveries.
      const attempts=deliveries.get(day+"/"+position)??[];
      const completed=attempts.filter(attempt=>attempt.status==="evaluated"&&
        attempt.technical!==null&&attempt.documentation!==null);
      const best=completed.length?Math.max(...completed.map(attempt=>attempt.technical!+attempt.documentation!)):null;
      const awaiting=attempts.length>completed.length;
      if(best!==null){graded++;total+=best;}
      if(awaiting){pending++;provisional=true;}
      const state=awaiting?"pending":best!==null?"graded":expired?"overdue":"to-deliver";
      if(state==="overdue")overdue++;
      exercises.push({day,position,best,state});
    }
  }
  return {average:total/challengeSize,total,graded,overdue,pending,
    status:provisional?"Provisional":"Final",calculatedAt:at,exercises};
}
