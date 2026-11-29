import { bankCommit,catalog,sourceLink,type Challenge } from "./challenge";
import type { Case,Evaluation,Spec } from "./exercise-evaluation";

type Definition=Omit<Challenge,"source"|"commit"|"examples"|"revision">;
export const jornadaThree:readonly Definition[]=[
  {id:"C01-P011",title:"Conteo de positivos y negativos",symbol:"contar_signos",level:"L3",
   summary:"Cuenta los valores positivos y negativos de un arreglo; los ceros quedan fuera de ambos conteos.",
   input:"x0 apunta a un arreglo de int64 y x1 contiene su longitud.",
   output:"Devuelve la cantidad de positivos en x0 y de negativos en x1.",
   constraints:"0 ≤ longitud ≤ 25. Con longitud cero el puntero puede ser nulo. No modifiques el arreglo."},
  {id:"C01-P022",title:"Producto de los números pares",symbol:"producto_pares",level:"L2",
   summary:"Calcula el producto de los elementos pares de un arreglo de enteros.",
   input:"x0 apunta al arreglo int64 y x1 contiene su longitud.",
   output:"Devuelve el producto en x0. Si no hay elementos pares devuelve 1.",
   constraints:"0 ≤ longitud ≤ 8. Cada valor está entre −20 y 20. El cero es par. No modifiques el arreglo."},
  {id:"C01-P026",title:"Suma de cuadrados",symbol:"suma_cuadrados",level:"L2",
   summary:"Calcula 1² + 2² + … + n².",
   input:"x0 contiene n.",
   output:"Devuelve la suma en x0.",
   constraints:"0 ≤ n ≤ 1 000 000. Para n = 0 devuelve 0. Usa enteros de 64 bits."},
  {id:"C01-P050",title:"Tiempo total en segundos",symbol:"segundos",level:"L1",
   summary:"Convierte días, horas, minutos y segundos a una cantidad total de segundos.",
   input:"x0 contiene días, x1 horas, x2 minutos y x3 segundos.",
   output:"Devuelve el total en x0.",
   constraints:"0 ≤ días ≤ 1 000 000; 0 ≤ horas ≤ 23; 0 ≤ minutos y segundos ≤ 59. Todas las cantidades son enteras."},
  {id:"C01-P056",title:"Inversión de seis dígitos",symbol:"invertir_seis",level:"L2",
   summary:"Invierte las seis cifras de un número entero positivo.",
   input:"x0 contiene un número de seis cifras.",
   output:"Devuelve en x0 el entero formado al invertir sus cifras. Los ceros iniciales del resultado se omiten.",
   constraints:"100000 ≤ entrada ≤ 999999. Por ejemplo, 120000 produce 21."},
];

const scalar=(n:number)=>String(n);
function test(index:number,input:number|number[]):Case {
  const args=Array.isArray(input)?input:[input];
  let expected:string[];
  if(index===0)expected=[scalar(args.filter(x=>x>0).length),scalar(args.filter(x=>x<0).length)];
  else if(index===1)expected=[scalar(args.filter(x=>x%2===0).reduce((a,b)=>a*b,1))];
  else if(index===2){const n=BigInt(args[0]);expected=[String(n*(n+BigInt(1))*(BigInt(2)*n+BigInt(1))/BigInt(6))];}
  else if(index===3)expected=[scalar(args[0]*86400+args[1]*3600+args[2]*60+args[3])];
  else expected=[String(Number(scalar(args[0]).split("").reverse().join("")))];
  return {inputs:index<2?[args.map(scalar)]:args.map(scalar),expected};
}

export function makeJornadaThree(index:number,seed:string):{payload:Challenge;evaluation:Evaluation}{
  const definition=jornadaThree[index];
  const variant=parseInt(seed.slice(0,8),16)%997;
  const cases:(number|number[])[][]=[
    [[variant+1,-4,0],[5,-1,-2,0,8],[-9,-4,7],[],Array(25).fill(-1)],
    [[2+variant%9*2,3,-2],[3,5,7],[2,4,6],[],[0,2,4],Array(8).fill(-20)],
    [2+variant,1500,3333,0,1000000],
    [[variant+1,2,3,4],[4,6,24,11],[0,1,2,3],[0,0,0,0],[1000000,23,59,59]],
    [200001+variant,123456,909090,100000,999999],
  ];
  const int={type:"i64"} as const;
  const spec:Spec={schema:1,modes:["function","program"],symbol:definition.symbol,
    inputs:index<2?[{type:"i64_array",max:index===0?25:8}]:Array(index===3?4:1).fill(int),
    outputs:Array(index===0?2:1).fill(int),args:index<2?["x0/x1"]:index===3?["x0","x1","x2","x3"]:["x0"],
    result:index===0?["x0","x1"]:["x0"],limits:{functional:6,edge:6,timeoutMs:1500,stdout:1024}};
  const all=cases[index].map(input=>test(index,input));
  const example=test(index,index<2?[variant+1,-2,0,4]:index===3?[variant,1,2,3]:index===4?300001+variant:variant+1);
  const format=(items:(string|string[])[])=>items.map(x=>Array.isArray(x)?"["+x.join(", ")+"]":x).join(", ");
  return {payload:{...definition,source:sourceLink(catalog.find(x=>x.id===definition.id)!),commit:bankCommit,revision:1,
    examples:[[format(example.inputs),format(example.expected)]]},evaluation:{spec,tests:{functional:all.slice(0,3),edge:all.slice(3)}}};
}
