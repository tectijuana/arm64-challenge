import registry from "../evaluator/contracts-v1.json";
import type { Challenge } from "./challenge";

export type Value = string | string[];
export type Case = { inputs:Value[]; expected:Value[] };
type Field = {type:"i64"|"i64_array"|"utf8"|"f64"|"scaled"; max?:number; scale?:number; text?:"integer"|"decimal"; absTol?:string; relTol?:string};
export type Spec = {
  schema:number; modes:string[]; symbol?:string; inputs:Field[]; outputs:Field[];
  args?:string[]; result?:string|string[]; limits:{functional:number;edge:number;timeoutMs:number;stdout:number};
};
export type Evaluation = { spec:Spec; tests:{functional:Case[];edge:Case[]} };
export type StoredPayload = {
  challenge:Challenge; evaluation?:Evaluation;
  hidden?:{inputs:string[];expected:Value}[];
};

const contracts=registry as Record<string,Spec>;
const one = (inputs:Value[], ...expected:Value[]):Case => ({inputs,expected});
const sort = (...values:number[]) => one(values.map(String),...values.slice().sort((a,b)=>b-a).map(String));
const factorial = (n:number) => {
  let value=BigInt(1);
  for(let i=2;i<=n;i++)value*=BigInt(i);
  return String(value);
};

export function resolveEvaluation(payload:StoredPayload,seed:string):Evaluation {
  if(payload.evaluation) return payload.evaluation;
  const spec=contracts[payload.challenge.id];
  if(!spec||payload.challenge.revision!==1||!payload.hidden?.length) throw new Error("Missing evaluator contract");
  const v=parseInt(seed.slice(0,8),16)%50;
  if(!Number.isInteger(v)) throw new Error("Invalid variant seed");
  const legacy=payload.hidden.map<Case>(c=>{
    const inputs:Value[]=c.inputs.slice();
    if(payload.challenge.id==="C12-P001"){
      const values=JSON.parse(c.inputs[0]) as number[];
      if(values.length!==Number(c.inputs[1])) throw new Error("Invalid array length");
      inputs.splice(0,2,values.map(String));
    }
    return {inputs,expected:Array.isArray(c.expected)?c.expected:[c.expected]};
  });
  const [first,...edge]=legacy;
  const functional=[first];
  switch(payload.challenge.id){
    case "C01-P009":
      functional.push(one([String(-100-v*2)],"0"),one([String(101+v*2)],"1"));
      break;
    case "C01-P038":
      functional.push(one([String(20000+v)],String((20000+v)*254)),one([String(30000+v)],String((30000+v)*254)));
      break;
    case "C01-P066":
      functional.push(sort(-100-v,80+v,80+v),sort(100+v,-70-v,1));
      break;
    case "C01-P060":
      functional.splice(0,1,...[2,3,19].map(n=>one([String(n)],factorial(n))));
      break;
    case "C12-P001":
      functional.push(one([[String(100+v),"-7",String(100+v)],String(100+v)],"0"),one([["-90","5","8"],"20"],"-1"));
      break;
  }
  return {spec,tests:{functional,edge}};
}

export function canonical(value:unknown):string {
  if(Array.isArray(value))return "["+value.map(canonical).join(",")+"]";
  if(value!==null&&typeof value==="object"){
    const record=value as Record<string,unknown>;
    return "{"+Object.keys(record).sort().map(key=>JSON.stringify(key)+":"+canonical(record[key])).join(",")+"}";
  }
  return JSON.stringify(value);
}

export function validateEvaluation(value:Evaluation) {
  const {spec,tests}=value;
  if(spec.schema!==1||!Array.isArray(spec.modes)||!spec.modes.length||spec.modes.length>2||
    new Set(spec.modes).size!==spec.modes.length||spec.modes.some(mode=>mode!=="function"&&mode!=="program")) throw new Error("Invalid modes");
  const {functional,edge,timeoutMs,stdout}=spec.limits;
  if(![functional,edge,timeoutMs,stdout].every(Number.isInteger)||functional<1||functional>12||edge<1||edge>12||
    timeoutMs<100||timeoutMs>2000||stdout<8||stdout>4096) throw new Error("Invalid limits");
  if(!Array.isArray(tests.functional)||!Array.isArray(tests.edge)||!tests.functional.length||!tests.edge.length||
    tests.functional.length>functional||tests.edge.length>edge) throw new Error("Invalid test groups");
  for(const entry of [...tests.functional,...tests.edge]){
    if(!Array.isArray(entry.inputs)||entry.inputs.length!==spec.inputs.length||
      !Array.isArray(entry.expected)||entry.expected.length!==spec.outputs.length) throw new Error("Invalid test shape");
  }
  return value;
}
