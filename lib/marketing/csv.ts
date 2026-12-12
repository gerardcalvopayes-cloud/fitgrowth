import { escapeCsvCell, parseCsvTable } from "../csv";
import { validDay } from "./campaigns";
import { metricColumns,metricKey,type MetricColumn } from "./metrics";
import type { CampaignMetric } from "./model";

export const csvColumns=["day",...metricColumns,"revenueKind"] as const;
export type CsvColumn=typeof csvColumns[number];

export const parseCsv=parseCsvTable;

export function validateCsv(input:ReturnType<typeof parseCsv>, mapping:Partial<Record<CsvColumn,string>>,
  scope:{gymId:string;campaignId:string;adSetId:string;adId:string},existing:CampaignMetric[]){
  const errors:string[]=[];
  const payload:CampaignMetric[]=[];
  let duplicates=0;
  if(!scope.gymId||!scope.campaignId||!mapping.day||!metricColumns.some(field=>mapping[field]))return {payload,errors:["Selecciona una campaña, la fecha y al menos una métrica."],duplicates};
  const indexes=new Map(input.headers.map((value,index)=>[value,index]));
  const seen=new Set(existing.map(metricKey));
  for(const [index,line] of input.rows.entries()){
    const read=(key:CsvColumn)=>line[indexes.get(mapping[key]??"")??-1]??"";
    const day=read("day");
    const row:CampaignMetric={...scope,id:"",day,source:"CSV"};
    row.id="csv:"+metricKey(row);
    if(line.length!==input.headers.length||!validDay(day)){errors.push("Fila "+(index+2)+": columnas o fecha incorrectas.");continue;}
    let invalid=false;
    for(const field of metricColumns){
      const value=read(field);
      if(!value)continue;
      const money=field==="spend"||field==="revenue";
      const normalized=input.separator===";"?value.replace(",","."):value;
      if(!(money?/^\d+(?:\.\d{1,2})?$/:/^\d+$/).test(normalized)||Number(normalized)>1_000_000_000){invalid=true;break;}
      row[field]=Number(normalized);
    }
    const kind=read("revenueKind");
    if(row.revenue!==undefined){
      if(kind!=="Registrado"&&kind!=="Estimado")invalid=true;
      else row.revenueKind=kind;
    }
    if(invalid||!metricColumns.some(field=>row[field]!==undefined)){errors.push("Fila "+(index+2)+": revisa los importes, recuentos y tipo de ingresos.");continue;}
    const key=metricKey(row);
    if(seen.has(key)){duplicates++;continue;}
    seen.add(key);payload.push(row);
  }
  return {payload,errors,duplicates};
}

export function metricsCsv(rows:CampaignMetric[], includeScope=true) {
  const scope=includeScope?["gymId","campaignId","adSetId","adId"] as const:[];
  const columns=[...scope,...csvColumns];
  return [columns.join(","),...rows.map(row=>columns.map(c=>escapeCsvCell(row[c])).join(","))].join("\r\n");
}

export const metricLabels:Record<MetricColumn,string>={impressions:"Impresiones",reach:"Alcance",clicks:"Clics",spend:"Inversión publicitaria",
  videoViews:"Vistas de vídeo",visits:"Visitas",forms:"Formularios",contacts:"Contactos",bookings:"Reservas",attendance:"Asistencias",members:"Altas",revenue:"Ingresos"};
