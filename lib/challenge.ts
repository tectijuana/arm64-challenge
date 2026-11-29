import bank from "../data/bank.json";

export const sourceRepo = "https://github.com/tectijuana/problemasresolverporcomputadora";
export const catalog = bank.records;
export const bankCommit = bank.commit;
export const limits = { attempts:3, bytes:1_048_576, students:40 };
export function sourceLink(entry: {chapter:number; line:number}) {
  return sourceRepo + "/blob/" + bankCommit + "/capitulo" + String(entry.chapter).padStart(2,"0") + ".md#L" + entry.line;
}

export const curated = [
  { id:"C01-P009", level:"L1", title:"Paridad de un entero", symbol:"paridad", summary:"Determina si un entero con signo es par o impar.", input:"x0 contiene un entero de 64 bits con signo.", output:"x0 = 0 si es par y x0 = 1 si es impar.", constraints:"Admite todo int64, incluido 0 y los enteros negativos." },
  { id:"C01-P038", level:"L1", title:"De pulgadas a centímetros", symbol:"pulgadas", summary:"Convierte pulgadas enteras a centímetros con precisión exacta.", input:"x0 contiene la cantidad entera de pulgadas.", output:"x0 contiene el resultado en centésimas de centímetro. Una pulgada equivale a 254 centésimas.", constraints:"0 ≤ x0 ≤ 1,000,000. Usa un resultado entero sin redondear." },
  { id:"C01-P066", level:"L2", title:"Tres valores en orden", symbol:"ordenar_tres", summary:"Ordena tres enteros de mayor a menor.", input:"x0, x1 y x2 contienen tres enteros int64 con signo. x3 apunta a un arreglo de salida de tres int64.", output:"Escribe los tres valores ordenados en el arreglo de salida. No se evalúa el registro de retorno.", constraints:"Los valores pueden repetirse. El arreglo de salida está alineado a 8 bytes." },
  { id:"C01-P060", level:"L2", title:"Factorial", symbol:"factorial", summary:"Calcula el producto de los enteros de 1 a n.", input:"x0 contiene el entero n.", output:"Devuelve n! en x0.", constraints:"0 ≤ n ≤ 20. Por definición 0! = 1." },
  { id:"C12-P001", level:"L3", title:"Búsqueda lineal", symbol:"buscar", summary:"Encuentra la primera aparición de un objetivo dentro de un arreglo.", input:"x0 apunta a un arreglo de int64, x1 contiene la longitud y x2 contiene el objetivo con signo.", output:"x0 contiene el primer índice, desde cero, o −1 si el valor no está presente.", constraints:"0 ≤ longitud ≤ 1,024. Con longitud 0 el puntero puede ser nulo. El arreglo es de solo lectura." },
] as const;

export function makeChallenge(index:number, seed:string) {
  const p = curated[index];
  const entry = catalog.find(e=>e.id===p.id)!;
  const v = parseInt(seed.slice(0,8),16);
  const a = 10 + v % 790;
  const b = 5 + v % 13;
  const x = BigInt(v) * BigInt(23456789) + BigInt(1);
  let examples: string[][] = [];
  let hidden: {inputs:string[];expected:string|string[]}[] = [];
  switch (index) {
    case 0:
      examples = [[String(a),String(a % 2)],["−7","1"],["0","0"]];
      hidden = [{inputs:[String(x)],expected:String(x & BigInt(1))},{inputs:["-9223372036854775808"],expected:"0"},{inputs:["9223372036854775807"],expected:"1"}];
      break;
    case 1:
      examples = [[String(a),String(a * 254)],["32","8128"],["0","0"]];
      hidden = [{inputs:[String(a * b)],expected:String(a*b*254)},{inputs:["1000000"],expected:"254000000"}];
      break;
    case 2:
      examples = [[a + ", −7, " + b,[a,-7,b].sort((x,y)=>y-x).join(", ")],["4, 4, −2","4, 4, −2"]];
      hidden = [{inputs:[String(-a),String(b),String(a)],expected:[-a,b,a].sort((x,y)=>y-x).map(String)},{inputs:["-9223372036854775808","9223372036854775807","0"],expected:["9223372036854775807","0","-9223372036854775808"]}];
      break;
    case 3: {
      const fact = (n:number) => String(Array.from({length:n},(_,i)=>BigInt(i+1)).reduce((acc,val)=>acc*val,BigInt(1)));
      examples = [[String(b),fact(b)],["4","24"],["0","1"]];
      hidden = [{inputs:[String(2+v%18)],expected:fact(2+v%18)},{inputs:["1"],expected:"1"},{inputs:["20"],expected:fact(20)}];
      break;
    }
    case 4:
      examples = [["[" + b + ", " + a + ", " + a + "], objetivo " + a,b===a?"0":"1"],["[4, 8], objetivo 5","−1"],["[], objetivo 3","−1"]];
      hidden = [{inputs:[JSON.stringify([a+1,-a,-a,0]),"4",String(-a)],expected:"1"},{inputs:["[]","0","0"],expected:"-1"},{inputs:[JSON.stringify(Array.from({length:1024},(_,i)=>i)),"1024","1023"],expected:"1023"}];
      break;
  }
  return { payload:{...p, source:sourceLink(entry), commit:bankCommit, examples, revision:1}, hidden };
}
export type Challenge = {
  id:string; level:string; title:string; symbol:string; summary:string; input:string; output:string;
  constraints:string; source:string; commit:string; examples:string[][]; revision:number;
};


export function correctStoredChallenge(challenge: Challenge): Challenge {
  if (challenge.id !== "C12-P001") return challenge;
  const [first, ...rest] = challenge.examples;
  const example = first?.[0].match(/^\[(\d+), \d+, \d+\], objetivo (\d+)$/);
  if (example && example[1] === example[2] && first[1] === "1") {
    return {...challenge, examples: [[first[0], "0"], ...rest]};
  }
  return challenge;
}
