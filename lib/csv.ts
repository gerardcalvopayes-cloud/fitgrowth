export function escapeCsvCell(value:string|number|null|undefined) {
  const text = String(value ?? "");
  const safe = typeof value === "number" ? text : text.replace(/^([\s]*[=+\-@]|[\t\r])/, "'$&");
  return '"' + safe.replaceAll('"', '""') + '"';
}
export function parseCsvTable(contents:string) {
  const raw=contents.replace(/^\uFEFF/,"");
  if(raw.length>450_000)throw Error("El archivo supera el límite de 450 KB.");
  const separator=raw.split(/\r?\n/,1)[0].includes(";")?";":",";
  const rows:string[][]=[];
  let row:string[]=[], cell="", quoted=false;
  for(let i=0;i<raw.length;i++){
    const ch=raw[i];
    if(ch==='"'&&quoted&&raw[i+1]==='"'){cell+='"';i++;continue;}
    if(ch==='"'){quoted=!quoted;continue;}
    if(!quoted&&(ch===separator||ch==="\r"||ch==="\n")){
      row.push(cell.trim()); cell="";
      if(ch!==separator){
        if(row.some(Boolean))rows.push(row);
        row=[];
        if(ch==="\r"&&raw[i+1]==="\n")i++;
      }
    }else cell+=ch;
  }
  if(quoted)throw Error("Hay una celda entre comillas sin cerrar.");
  row.push(cell.trim());
  if(row.some(Boolean))rows.push(row);
  if(rows.length<2||rows.length>1001)throw Error("Incluye una cabecera y entre 1 y 1000 filas.");
  const headers=rows.shift()!;
  if(new Set(headers).size!==headers.length||headers.some(h=>!h))throw Error("Cada columna debe tener un nombre único.");
  return {headers,rows,separator};
}
