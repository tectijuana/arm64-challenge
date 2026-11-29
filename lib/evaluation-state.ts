export const sqlNow = "strftime('%Y-%m-%dT%H:%M:%fZ','now')";
export const attemptCharged = "status<>'infra' AND (status<>'running' OR leased_until>"+sqlNow+")";

const labels: Record<string,string> = {
  received:"Recibido",pending:"En cola",running:"Evaluando",evaluated:"Evaluación técnica terminada",infra:"Error de infraestructura",
};

export function evaluationLabel(row:{status:string;technical:number|null;documentation:number|null}) {
  if(row.status==="evaluated"&&row.technical!==null&&row.documentation!==null) return "Calificado";
  return labels[row.status]??row.status;
}

export const infrastructureReasons: Record<string,string> = {
  source_unavailable:"No se pudo recuperar el archivo original.",
  source_integrity:"El archivo no coincide con su SHA-256.",
  contract_invalid:"El contrato de pruebas no es compatible.",
  sandbox_unavailable:"El sandbox no respondió o no pasó sus controles.",
  lease_expired:"La reserva expiró sin recibir un resultado.",
  worker_self_test_failed:"El evaluador informó que sus autopruebas locales fallaron.",
  health_failed:"La prueba HTTPS no confirmó al evaluador ARM64.",
};

export type ConnectionInfo = {
  state:"disconnected"|"connected"|"busy"|"error"; credentials:boolean; concurrency:number; pilotFolios:string[]; studentEvaluation:boolean;
  compiler:string|null; linker:string|null; gcc:string|null; lastContact:string|null;
  version:string|null; profile:"binutils"|"gcc"|null; pending:number; running:number;
  errors:{submission:string|null;detail:string;at:string}[];
};
