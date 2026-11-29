export function studentFields(data:Record<string,unknown>) {
  const name=String(data.name||"").trim();
  const email=String(data.email||"").trim().toLowerCase();
  const control=String(data.control||"").trim().toUpperCase();
  if(name.length<3||name.length>100||email.length>150||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||
    !/^[A-Z0-9-]{3,24}$/.test(control)||["DOCENTE","DEMO-001"].includes(control)) return null;
  return {name,email,control};
}

export function parseRosterCsv(input:unknown) {
  if(typeof input!=="string"||input.length>200_000) throw new Error("Selecciona un CSV UTF-8 de hasta 200 000 caracteres.");
  const text=input.replace(/^\uFEFF/,"").replace(/\r\n?/g,"\n").trimEnd();
  const field=/(?:"((?:[^"]|"")*)"|([^",\n]*))(,|\n|$)/y;
  const rows:string[][]=[];
  let row:string[]=[];
  while(field.lastIndex<text.length){
    const match=field.exec(text);
    if(!match) throw new Error("El CSV contiene comillas o separadores inválidos.");
    row.push(match[1]===undefined?match[2]:match[1].replace(/""/g,'"'));
    if(match[3]!==","){
      if(row.some(value=>value.trim())) rows.push(row);
      row=[];
    }
  }
  if(row.length) rows.push([...row,""]);
  const header=rows.shift()?.map(value=>value.trim().toLowerCase());
  if(header?.join(",")!=="nombre_completo,numero_de_control,correo"||!rows.length||rows.length>500)
    throw new Error("Usa las columnas nombre_completo, numero_de_control y correo. Incluye de 1 a 500 filas.");
  const controls=new Set<string>();
  const emails=new Set<string>();
  return rows.map(([name,control,email,...extra],index)=>{
    const student=extra.length?null:studentFields({name,control,email});
    if(!student) throw new Error(`Datos inválidos en el registro ${index+1}.`);
    if(controls.has(student.control)||emails.has(student.email)) throw new Error(`Control o correo repetido en el registro ${index+1}.`);
    controls.add(student.control);
    emails.add(student.email);
    return student;
  });
}
