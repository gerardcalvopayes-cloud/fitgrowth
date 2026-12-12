"use client";

import { useState } from "react";
import { area, Field, input, Options, type Choice } from "@/components/marketing/shared";
import { Button } from "@/components/ui/button";
import { parseMoney } from "@/lib/finance/money";

export type FormValues = Record<string, string>;
export type FormField = {
  key: string; label: string; type?: "text" | "money" | "number" | "date" | "month" | "long" | "select";
  choices?: readonly Choice[]; optional?: boolean; empty?: string; min?: number; max?: number; step?: number;
};
export const choice = (key: string, label: string, choices: readonly Choice[], optional = false, empty?: string): FormField => ({ key,label,type:"select",choices,optional,empty });
export const money = (key: string, label: string, optional = false): FormField => ({ key,label,type:"money",optional });
export const day = (key: string, label: string, optional = false): FormField => ({ key,label,type:"date",optional });
export const numberField = (key: string, label: string, max = 1000, step = 1, optional = false): FormField => ({ key,label,type:"number",min:0,max,step,optional });
export const note = (key: string, label: string): FormField => ({key,label,type:"long",optional:true});
export const cents = (value: string) => parseMoney(value) ?? 0;
export const optionalCents = (value: string) => value ? cents(value) : undefined;
export const asEuros = (value?: number) => value === undefined ? "" : String(value / 100);
export const recordId = () => globalThis.crypto.randomUUID();

export function RecordForm({ fields, initial = {}, submit, label = "Guardar", onCancel }: {
  fields: FormField[]; initial?: FormValues; submit: (values: FormValues) => Promise<boolean>; label?: string; onCancel?: () => void;
}) {
  const [values,setValues] = useState(initial);
  const [error,setError] = useState("");
  const [saving,setSaving] = useState(false);
  return <form className="space-y-4 p-4 sm:p-5" onSubmit={async event => {
    event.preventDefault();
    if (saving) return;
    const submitted = Object.fromEntries(fields.map(field => [field.key, (values[field.key] ?? "").trim()]));
    const invalid = fields.find(f => !f.optional && !submitted[f.key] || f.type === "money" && submitted[f.key] && parseMoney(submitted[f.key]) === null);
    if (invalid) { setError(`Revisa el campo «${invalid.label}». Los importes admiten hasta dos decimales.`); return; }
    setError(""); setSaving(true);
    try { if (await submit(submitted) && !onCancel) setValues(initial); }
    catch (e) { setError(e instanceof Error ? e.message : "No se pudieron guardar los cambios."); }
    finally { setSaving(false); }
  }}>
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {fields.map(field => {
        const attrs = { name: field.key, required: !field.optional, value: values[field.key] ?? "",
          onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
            const value = event.target.value; setValues(previous => ({...previous,[field.key]:value}));
          } };
        return <Field key={field.key} label={field.label} wide={field.type === "long"}>
          {field.type === "select" ? <select className={input} {...attrs}>
            <Options values={field.choices ?? []} empty={field.empty ?? "Seleccionar"}/></select> :
            field.type === "long" ? <textarea className={area} maxLength={700} {...attrs}/> :
              <input className={input} type={field.type === "money" ? "text" : field.type ?? "text"} inputMode={field.type === "money" ? "decimal" : undefined}
                min={field.type === "date" ? "2000-01-01" : field.type === "month" ? "2000-01" : field.min}
                max={field.type === "date" ? "2100-12-31" : field.type === "month" ? "2100-12" : field.max}
                step={field.step} maxLength={field.type === "money" ? 12 : 150} {...attrs}/>}
        </Field>;
      })}
    </div>
    {error && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{error}</p>}
    <div className="flex flex-wrap gap-2">
      <Button type="submit" disabled={saving}>{saving ? "Guardando…" : label}</Button>
      {onCancel && <Button type="button" variant="outline" onClick={onCancel}>Cancelar</Button>}
    </div>
  </form>;
}
