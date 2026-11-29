export async function api<T>(path:string,body?:unknown):Promise<T> {
  const response=await fetch("/api/"+path,body===undefined?{cache:"no-store"}:{
    method:"POST",
    headers:body instanceof FormData?undefined:{"Content-Type":"application/json"},
    body:body instanceof FormData?body:JSON.stringify(body),
  });
  const result=await response.json().catch(()=>null) as (T & {error?:string}) | null;
  if(!response.ok||!result) throw new Error(result?.error || (response.redirected||response.status===401 ? "La sesión requiere iniciar sesión nuevamente." : "Ocurrió un error en el portal."));
  return result;
}

export function textDownload(name:string,body:string) {
  const url=URL.createObjectURL(new Blob([body],{type:"text/plain;charset=utf-8"}));
  const link=document.createElement("a");
  link.href=url; link.download=name; link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}

