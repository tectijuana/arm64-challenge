import type { Challenge } from "./challenge";

export const documentation = [
  ["Encabezado profesional",5],
  ["Solución comentada en alto nivel",10],
  ["Comentarios técnicos ARM64",5],
  ["Reflexión final",5],
  ["Evidencia Asciinema o equivalente",5],
] as const;

export const documentationInstructions = [
  "Incluye al inicio del archivo tu nombre, número de control, asignatura, ejercicio y fecha.",
  "Explica la solución en comentarios con pseudocódigo o un lenguaje de alto nivel. Describe cómo obtienes el resultado a partir de la entrada.",
  "Comenta las decisiones relevantes del código AArch64, como el uso de registros, saltos o memoria.",
  "Al final del .s, escribe una reflexión personal y específica. Explica qué decisión tomaste, qué dificultad o caso límite encontraste y cómo lo resolviste o comprobaste.",
  "En el encabezado del .s, pega el enlace a una grabación de Asciinema o equivalente. Muestra cómo ensamblas y enlazas el programa o su arnés, cómo lo ejecutas con un caso de prueba y qué resultado obtienes. Comprueba que el docente pueda abrir el enlace.",
] as const;

export const documentationReminder = "Incluye una reflexión personal al final y un enlace accesible a Asciinema o una grabación equivalente en el encabezado. Cada criterio vale 5 puntos.";

export const sourceTemplate = `// Nombre:
// Número de control:
// Asignatura: Lenguajes de Interfaz
// Ejercicio:
// Fecha:
// Evidencia (Asciinema o grabación equivalente, enlace accesible al docente):
// En la grabación muestra la construcción, una prueba y su resultado.

// Solución en alto nivel (pseudocódigo o lenguaje de tu elección):

.text
// Exporta aquí el símbolo indicado por el enunciado.
// Comenta el uso de registros y las decisiones relevantes.

// Reflexión final:
// ¿Qué decisión tomé?
// ¿Qué dificultad o caso límite encontré?
// ¿Cómo lo resolví o comprobé?
`;

export const topics: Record<string,string> = {
  L1:"Registros y operaciones",L2:"Condiciones y ciclos",L3:"Memoria y subrutinas",
  L4:"Algoritmos avanzados",L5:"Experto",EX:"Fuera del alcance",
};

export const tijuana = new Intl.DateTimeFormat("es-MX",{
  timeZone:"America/Tijuana", dateStyle:"medium",timeStyle:"short",
});

export function receiptText(assignment:Challenge) {
  return [assignment.title, assignment.id+" • "+assignment.level, assignment.summary,
    "Contrato GNU Assembler AArch64/Linux · AAPCS64",
    "Exporta la función " + assignment.symbol + " con .global. No declares main ni _start.",
    "Entrada: " + assignment.input,"Salida: " + assignment.output,
    "Restricciones: " + assignment.constraints,"Pruebas públicas:",
    ...assignment.examples.map(([i,o])=>i+" → "+o),"Referencia: "+assignment.source,
    "", "Documentación en el archivo .s (30 puntos):",
    ...documentation.map(([name,points],i)=>name+" ("+points+" puntos): "+documentationInstructions[i])].join("\n");
}
