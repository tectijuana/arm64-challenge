import { bankCommit, catalog, sourceLink, type Challenge } from "./challenge";
import type { Case, Evaluation, Spec, Value } from "./exercise-evaluation";

type Definition=Omit<Challenge,"source"|"commit"|"examples"|"revision">;
export const jornadaTwo:readonly Definition[]=[
  {id:"C01-P013",level:"L3",title:"Segundo mayor",symbol:"segundo_mayor",
    summary:"Encuentra el segundo mayor de quince enteros positivos distintos.",
    input:"x0 apunta a un arreglo de quince enteros int64 con signo y x1 contiene su longitud, 15.",
    output:"Devuelve el segundo mayor en x0.",
    constraints:"Todos los elementos son distintos y mayores que cero. El arreglo es de solo lectura."},
  {id:"C01-P016",level:"L3",title:"Tabla de multiplicar",symbol:"tabla_multiplicar",
    summary:"Genera una tabla cuadrada de multiplicar del 1 al n; usa n = 12 para la tabla completa.",
    input:"x0 contiene n y x1 apunta al búfer de salida alineado a 8 bytes.",
    output:"Escribe la longitud n×n como un int64 inicial, seguida de los n×n productos int64 por filas, comenzando con 1×1.",
    constraints:"1 ≤ n ≤ 12. El búfer tiene espacio para el prefijo de longitud y 144 productos."},
  {id:"C01-P028",level:"L3",title:"Cambio en billetes y monedas",symbol:"cambio",
    summary:"Desglosa un monto en el menor número de billetes y monedas de las denominaciones indicadas.",
    input:"x0 contiene el monto en centavos. x1 apunta al búfer de salida alineado a 8 bytes.",
    output:"Escribe un int64 inicial con valor 11, seguido de once conteos int64 en este orden: $1000, $500, $200, $100, $50, $20, $10, $5, $2, $1 y $0.50.",
    constraints:"Monto de 0 a 100 000 000 centavos, múltiplo de 50. Incluye los conteos en cero."},
  {id:"C01-P041",level:"L2",title:"Velocidad de descarga",symbol:"velocidad",
    summary:"Convierte una velocidad entera en Mbps a MB/s y GB por hora, con unidades decimales.",
    input:"x0 contiene la velocidad en megabits por segundo.",
    output:"Devuelve en x0 las milésimas de MB/s y en x1 las milésimas de GB/h. Por ejemplo, 8 Mbps da 1000 y 3600.",
    constraints:"0 ≤ Mbps ≤ 1 000 000. Usa 8 bits por byte, 1000 MB por GB y resultados enteros sin redondeo."},
  {id:"C01-P055",level:"L3",title:"Promedio de una lista",symbol:"promedio",
    summary:"Calcula la media aritmética de una lista de enteros.",
    input:"x0 apunta al arreglo de enteros int64 con signo y x1 contiene su longitud.",
    output:"Devuelve el promedio como un número de doble precisión en d0.",
    constraints:"1 ≤ longitud ≤ 64. Cada entero está entre −1 000 000 y 1 000 000. El arreglo es de solo lectura; tolerancia absoluta de 0.000000001."},
];

const int={type:"i64"} as const;
const list=(max:number)=>({type:"i64_array",max} as const);
const limits={functional:6,edge:6,timeoutMs:1500,stdout:2048};
const scalar=(n:number)=>String(n);
const values=(nums:number[])=>nums.map(scalar);
const caseOf=(inputs:Value[],...expected:Value[]):Case=>({inputs,expected});

function second(valuesIn:number[]):Case {
  return caseOf([values(valuesIn)],scalar(valuesIn.slice().sort((a,b)=>b-a)[1]));
}
function table(n:number):Case {
  return caseOf([scalar(n)],values(Array.from({length:n*n},(_,i)=>(1+Math.floor(i/n))*(1+i%n))));
}
function change(cents:number):Case {
  let remaining=cents;
  const counts=[100000,50000,20000,10000,5000,2000,1000,500,200,100,50].map(unit=>{
    const count=Math.floor(remaining/unit);
    remaining%=unit;
    return count;
  });
  return caseOf([scalar(cents)],values(counts));
}
function speed(n:number):Case {
  return caseOf([scalar(n)],scalar(n*125),scalar(n*450));
}
function average(nums:number[]):Case {
  return caseOf([values(nums)],String(nums.reduce((sum,n)=>sum+n,0)/nums.length));
}

export function makeJornadaTwo(index:number,seed:string):{payload:Challenge;evaluation:Evaluation} {
  const definition=jornadaTwo[index];
  const entry=catalog.find(item=>item.id===definition.id)!;
  const variant=parseInt(seed.slice(0,8),16)%997;
  const sequence=Array.from({length:15},(_,i)=>i+1);
  const sample=[
    {inputs:[list(15)],outputs:[int],args:["x0/x1"],result:["x0"],
      publicCases:[second(sequence.map(i=>2000+variant+((i*11)%15)))],functional:[
        second(sequence.map(i=>variant+((i*7)%15)+1)),second(sequence.map(i=>i*11)),second(sequence.map(i=>400-i*4))],
      edge:[second(sequence.map(i=>Number.MAX_SAFE_INTEGER-i)),second([1000,...sequence.slice(0,14)])]},
    {inputs:[int],outputs:[list(144)],args:["x0"],result:"buffer:x1",
      publicCases:[table(2+variant%2)],functional:[table(4+variant%6),table(10),table(11)],edge:[table(1),table(12)]},
    {inputs:[int],outputs:[list(11)],args:["x0"],result:"buffer:x1",
      publicCases:[change(200+variant*50),change(0)],functional:[change(313450+variant*50),change(188750),change(8650)],
      edge:[change(0),change(50),change(100000000)]},
    {inputs:[int],outputs:[int,int],args:["x0"],result:["x0","x1"],
      publicCases:[speed(8),speed(2000+variant)],functional:[speed(21+variant),speed(1300),speed(3)],edge:[speed(0),speed(1000000)]},
    {inputs:[list(64)],outputs:[{type:"f64" as const,absTol:"0.000000001",relTol:"0"}],args:["x0/x1"],result:["d0"],
      publicCases:[average([2000+variant,2001+variant]),average([-3,-2])],functional:[
        average([variant,-7,4]),average([6,5,3]),average([-30,-12,-5,-1])],
      edge:[average([0]),average([-1000000]),average(Array.from({length:64},(_,i)=>1000000-i))]},
  ][index];
  const spec:Spec={schema:1,modes:["function","program"],symbol:definition.symbol,
    inputs:sample.inputs,outputs:sample.outputs,args:sample.args,result:sample.result,limits};
  const display=(args:Value[])=>args.map(value=>Array.isArray(value)?"["+value.join(", ")+"]":value).join(", ");
  const examples=sample.publicCases.map(({inputs,expected})=>[display(inputs),display(expected)]);
  return {payload:{...definition,source:sourceLink(entry),commit:bankCommit,examples,revision:1},
    evaluation:{spec,tests:{functional:sample.functional,edge:sample.edge}}};
}
