"use client";
import { useEffect,useState } from "react";
import { readImage } from "@/lib/landing/media";
import { safeImage } from "@/lib/landing/content";

export function AssetImage({gymId,source,alt,hero=false,className=""}:{gymId:string;source:string;alt:string;hero?:boolean;className?:string}) {
  const safe=safeImage(source);
  const [preview,setPreview]=useState<{key:string;url:string}>();
  useEffect(()=>{
    if(!safe.startsWith("idb:"))return;
    let valid=true;let objectUrl:string|undefined;
    void readImage(gymId,safe).then(url=>{if(!url)return;if(!valid){URL.revokeObjectURL(url);return;}objectUrl=url;setPreview({key:gymId+":"+safe,url});}).catch(()=>undefined);
    return ()=>{valid=false;if(objectUrl)URL.revokeObjectURL(objectUrl);};
  },[safe,gymId]);
  const src=safe.startsWith("/")?safe:preview?.key===gymId+":"+safe?preview.url:"";
  if(!src)return null;
  // Browser-local object URLs and already-sized static photos use native lazy loading.
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={alt} loading={hero?"eager":"lazy"} fetchPriority={hero?"high":undefined} decoding="async" className={className} />;
}
