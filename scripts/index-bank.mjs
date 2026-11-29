import fs from 'node:fs';
import { execFileSync } from 'node:child_process';

const directory = process.argv[2];
if (!directory) throw new Error('Uso: node scripts/index-bank.mjs /ruta/al/repositorio');
const commit = execFileSync('git', ['-C', directory, 'rev-parse', 'HEAD'], {encoding:'utf8'}).trim();
const records = [];
for (let chapter = 1; chapter <= 22; chapter++) {
  const label = String(chapter).padStart(2, '0');
  const file = 'capitulo' + label + '.md';
  const raw = execFileSync('git', ['-C', directory, 'show', commit + ':' + file], {encoding:'utf8', maxBuffer:2e6});
  const headings = [...raw.matchAll(/^\*\*(\d+)\.\*\*\s+[^\n]+/gm)];
  if (!headings.length) throw new Error('No se encontraron problemas en ' + file);
  for (const [i, match] of headings.entries()) {
    const body = raw.slice(match.index, headings[i+1]?.index).toLowerCase();
    let level = 'L1';
    if (/\b(api|mqtt|llms?|oauth|postgresql|sql|redis|kubernetes|docker|http|iot|gpt)\b|ensayo|ética|debate|reporte cualitativo|entrenar (un|una)/u.test(body)) level = 'EX';
    else if (/red neuronal|aprendizaje|distribuid|criptogra|concurren|10 millones|tarjan|transformada rápida|árbol avl/u.test(body)) level = 'L5';
    else if (/grafo|recursi|programación dinámica|autómata|árbol|matriz|optimiza|[ée]stadíst|probabilidad|ecuaci[oó]n|punto flotante|logaritmo|trigonom/u.test(body)) level = 'L4';
    else if (/lista|arreglo|cadena|texto|memoria|vector|palabra|conjunto|ordenar|ordenamiento|búsqueda/u.test(body)) level = 'L3';
    else if (/secuencia|serie|tabla|rango|factorial|ciclo|cantidad de|determinar|impares|pares|entre \d+ y \d+/u.test(body)) level = 'L2';
    records.push({id:'C' + label + '-P' + match[1].padStart(3,'0'),chapter,number:Number(match[1]),line:raw.slice(0,match.index).split('\n').length,level});
  }
}
if (new Set(records.map(x=>x.id)).size !== records.length) throw new Error('Hay números duplicados');
fs.writeFileSync(new URL('../data/bank.json', import.meta.url), JSON.stringify({commit,records}) + '\n');
console.log(records.length + ' referencias indexadas en ' + commit);
