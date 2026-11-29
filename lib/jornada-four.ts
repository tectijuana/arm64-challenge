import { bankCommit,catalog,sourceLink,type Challenge } from "./challenge";
import type { Case,Evaluation,Spec } from "./exercise-evaluation";

type Definition=Omit<Challenge,"source"|"commit"|"examples"|"revision">;
export const jornadaFour:readonly Definition[]=[
  {id:"C01-P007",title:"Divisibilidad entre 14",symbol:"divisible14",level:"L2",
   summary:"Determina si un entero con signo es divisible entre 14.",
   input:"x0 contiene un entero int64 con signo.",
   output:"Devuelve 1 en x0 si es divisible entre 14; en otro caso devuelve 0.",
   constraints:"Admite todo int64. El cero y los múltiplos negativos son divisibles entre 14."},
  {id:"C01-P021",title:"Suma de los primeros enteros",symbol:"suma_n",level:"L2",
   summary:"Calcula la suma de los enteros del 1 al n. En esta adaptación se devuelve únicamente la suma.",
   input:"x0 contiene n.",
   output:"Devuelve la suma en x0. Para n = 0 devuelve 0.",
   constraints:"0 ≤ n ≤ 1 000 000. Usa un resultado entero de 64 bits."},
  {id:"C01-P036",title:"Mayor antes del cero",symbol:"mayor_hasta_cero",level:"L3",
   summary:"Encuentra el mayor valor de una secuencia de enteros no nulos terminada en cero.",
   input:"x0 apunta a un arreglo int64; x1 indica su longitud total, incluyendo el cero final.",
   output:"Devuelve en x0 el mayor de los elementos anteriores al primer cero.",
   constraints:"2 ≤ longitud ≤ 65. Hay al menos un elemento antes del primer cero. Los enteros pueden ser negativos. El arreglo termina en cero y es de solo lectura."},
  {id:"C01-P054",title:"Calificaciones menores que 65",symbol:"contar_reprobados",level:"L3",
   summary:"Cuenta cuántas calificaciones de una lista son menores que 65.",
   input:"x0 apunta al arreglo int64 y x1 contiene la cantidad de calificaciones.",
   output:"Devuelve el conteo en x0. Una calificación de 65 queda fuera del conteo.",
   constraints:"0 ≤ cantidad ≤ 20. Cada calificación está entre 0 y 100. Con longitud cero el puntero puede ser nulo. No modifiques el arreglo."},
  {id:"C01-P057",title:"Valor absoluto",symbol:"valor_absoluto",level:"L1",
   summary:"Calcula el valor absoluto de un entero. En esta adaptación la entrada cero devuelve el entero 0.",
   input:"x0 contiene el entero con signo.",
   output:"Devuelve su valor absoluto en x0.",
   constraints:"−9223372036854775807 ≤ entrada ≤ 9223372036854775807. Se excluye INT64_MIN porque su valor absoluto no cabe en int64."},
];

type Input=string|string[];
function test(index:number,input:Input):Case{
  let answer:string;
  if(index===0) answer=BigInt(input as string)%BigInt(14)===BigInt(0)?"1":"0";
  else if(index===1){const n=BigInt(input as string);answer=String(n*(n+BigInt(1))/BigInt(2));}
  else if(index===2){
    const sequence=(input as string[]).slice(0,(input as string[]).indexOf("0")).map(BigInt);
    answer=String(sequence.reduce((a,b)=>a>b?a:b));
  }else if(index===3) answer=String((input as string[]).filter(x=>Number(x)<65).length);
  else {const n=BigInt(input as string);answer=String(n<BigInt(0)?-n:n);}
  return {inputs:[input],expected:[answer]};
}

export function makeJornadaFour(index:number,seed:string):{payload:Challenge;evaluation:Evaluation}{
  const definition=jornadaFour[index];
  const variant=parseInt(seed.slice(0,8),16)%997;
  const cases:Input[][]=[
    [String((variant+1)*14),String(-(variant+2)*14),String((variant+3)*14+1),"0","-9223372036854775808","9223372036854775807"],
    [String(variant+2),"4500","12001","0","1","1000000"],
    [[String(variant+2),"-4","9","0"],["-8","-3","-90","0"],["5","11","7","0","999","0"],["-9223372036854775808","0"],["9223372036854775807","-1","0"],Array.from({length:64},(_,i)=>String(i+1)).concat("0")],
    [[String(variant%101),"65","64"],["100","90","80"],["0","64","65","66"],[],Array(20).fill("64"),Array(20).fill("65")],
    [String(-(variant+2)),"49876","-90071","0","-9223372036854775807","9223372036854775807"],
  ];
  const isArray=index===2||index===3;
  const int={type:"i64"} as const;
  const spec:Spec={schema:1,modes:["function","program"],symbol:definition.symbol,
    inputs:isArray?[{type:"i64_array",max:index===2?65:20}]:[int],outputs:[int],
    args:isArray?["x0/x1"]:["x0"],result:["x0"],limits:{functional:6,edge:6,timeoutMs:1500,stdout:1024}};
  const all=cases[index].map(input=>test(index,input));
  const sample:Input=index===2?[String(variant+100),"-1","0"]:index===3?[String(variant%101),"62","77"]:index===0?String((variant+100)*14):index===1?String(variant+100):String(-variant-100);
  const example=test(index,sample);
  const format=(items:(string|string[])[])=>items.map(x=>Array.isArray(x)?"["+x.join(", ")+"]":x).join(", ");
  return {payload:{...definition,source:sourceLink(catalog.find(x=>x.id===definition.id)!),commit:bankCommit,revision:1,
    examples:[[format(example.inputs),format(example.expected)]]},evaluation:{spec,tests:{functional:all.slice(0,3),edge:all.slice(3)}}};
}
