import type { OverallGrade } from "./overall-grade";
import type { Challenge } from "./challenge";

export type Profile = { id:string; email:string; name:string; control:string; role:string; active:number };
export type Jornada = { number:number; opens:string; closes:string };
export type Assignment = Challenge & { assignmentId:string; day:number; position:number; attempts:number; best:number|null };
export type Submission = {
  id:string; assignment:string; batch:string; attempt:number; name:string; sha:string; size:number; received:string;
  status:string; technical:number|null; documentation:number|null; rubric:string|null; feedback:string|null;
  technicalOriginal?:number|null; technicalOverride?:number|null;
  day:number; position:number; problem:string; student?:string; control?:string;
};
export type Dashboard = {
  profile:Profile; admin:boolean; viewer:string; ownerDemo:boolean; days:Jornada[]; assignments:Assignment[];
  overall:OverallGrade; submissions:Submission[]; settings:{attempts:number; bytes:number; students:number}; evaluator:boolean;
};
