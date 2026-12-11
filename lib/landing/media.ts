const IDB = "fitgrowth-landing-media";
async function store(mode:IDBTransactionMode,run:(table:IDBObjectStore)=>IDBRequest) {
  const request=indexedDB.open(IDB,1);
  const db=await new Promise<IDBDatabase>((resolve,reject)=>{
    request.onupgradeneeded=()=>request.result.createObjectStore("images");
    request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);
  });
  return new Promise<unknown>((resolve,reject)=>{
    const tx=db.transaction("images",mode);
    const action=run(tx.objectStore("images"));
    tx.oncomplete=()=>{db.close();resolve(action.result);};
    tx.onabort=()=>{db.close();reject(tx.error);};
  });
}
export async function uploadImage(gymId:string,id:string,file:File,shared=false) {
  if(file.size>5_000_000)throw Error("La imagen debe pesar menos de 5 MB.");
  if(!["image/jpeg","image/png","image/webp","image/avif"].includes(file.type))throw Error("Selecciona JPG, PNG, WebP o AVIF.");
  const bitmap=await createImageBitmap(file);
  const scale=Math.min(1,1440/Math.max(bitmap.width,bitmap.height));
  const canvas=document.createElement("canvas");
  canvas.width=Math.max(1,Math.round(bitmap.width*scale)); canvas.height=Math.max(1,Math.round(bitmap.height*scale));
  const context=canvas.getContext("2d"); if(!context){bitmap.close();throw Error("El navegador no pudo procesar la imagen.");}
  context.drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();
  const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,"image/webp",0.86));
  if(!blob)throw Error("El navegador no pudo comprimir la imagen.");
  if(shared)return publishImage(gymId,blob);
  await store("readwrite",table=>table.put(blob,gymId+":"+id));
  return "idb:"+id;
}

async function publishImage(gymId:string,blob:Blob) {
  const result=await fetch("/api/shared/media?gym="+encodeURIComponent(gymId),{method:"POST",body:blob});
  if(!result.ok)throw Error("No se pudo guardar la imagen en el espacio compartido.");
  return String((await result.json()).url);
}

export async function makeImageShared(gymId:string,source:string) {
  if(!source.startsWith("idb:"))return source;
  const result=await store("readonly",table=>table.get(gymId+":"+source.slice(4)));
  if(!(result instanceof Blob))throw Error("Abre el editor en el navegador donde guardaste la imagen o sustitúyela.");
  return publishImage(gymId,result);
}
export async function readImage(gymId:string,reference:string) {
  if(!reference.startsWith("idb:"))return;
  const result=await store("readonly",table=>table.get(gymId+":"+reference.slice(4)));
  if(result instanceof Blob)return URL.createObjectURL(result);
}
