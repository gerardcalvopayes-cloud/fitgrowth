"use client";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useApp } from "@/components/providers/app-provider";
import { Button } from "@/components/ui/button";
import { DialogClose } from "@/components/ui/dialog";
import { Field, inputClass, textareaClass } from "@/components/ui/field";
import type { Gym } from "@/lib/types";
import { uid } from "@/lib/utils";

const schema = z.object({
  fee: z.number().min(0, "La cuota debe ser positiva o cero"),
  opens: z.string().regex(/^\d{2}:\d{2}$/, "Indica la hora de apertura"),
  closes: z.string().regex(/^\d{2}:\d{2}$/, "Indica la hora de cierre"),
  name: z.string().trim().min(2, "Introduce al menos 2 caracteres"), type: z.string().trim().min(2, "Indica el tipo de centro"), email: z.email("Correo no válido"), phone: z.string().trim().min(9, "Teléfono no válido"), address: z.string().trim().min(5, "Indica una dirección"), website: z.string().trim().min(3, "Indica la web"), instagram: z.string().optional(), description: z.string().trim().min(20, "Describe el negocio en al menos 20 caracteres"), services: z.string().trim().refine(value => value.split(",").some(item => item.trim().length >= 2), "Añade al menos un servicio"), monthlyLeadGoal: z.number().min(1), adBudget: z.number().min(0), capacity: z.number().min(1), color: z.string(), status: z.enum(["activo", "pausado", "archivado"]) }).refine(values => values.opens < values.closes, { path: ["closes"], message: "El cierre debe ser posterior a la apertura" });
type Values = z.infer<typeof schema>;
const defaults: Values = { fee: 99, opens: "07:00", closes: "21:00", name: "", type: "", email: "", phone: "", address: "", website: "", instagram: "", description: "", services: "", monthlyLeadGoal: 60, adBudget: 1500, capacity: 10, color: "#176BFF", status: "activo" };

export function GymForm({ gym, onDone }: { gym?: Gym; onDone?: () => void }) {
  const { addGym, updateGym } = useApp(); const { register, handleSubmit, formState: { errors, isSubmitting }, reset } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: defaults });
  useEffect(() => { if (gym) reset({ ...defaults, ...gym, services: gym.services.join(", ") }); else reset(defaults); }, [gym, reset]);
  const submit = async (values: Values) => { const entity: Gym = { id: gym?.id ?? uid("gym"), organizationId: gym?.organizationId ?? "org_fitgrowth", name: values.name, initials: values.name.split(" ").map(w=>w[0]).join("").slice(0,2).toUpperCase(), color: values.color, address: values.address, phone: values.phone, email: values.email, website: values.website, instagram: values.instagram ?? "", description: values.description, type: values.type, services: values.services.split(",").map(v=>v.trim()).filter(Boolean), rates: gym?.rates ?? [{id:uid("rate"), name:"Cuota mensual", price:values.fee, cadence:"mes"}], promotions: gym?.promotions ?? [], schedules: gym?.schedules ?? [{day:"L–V",open:values.opens,close:values.closes}], capacity: values.capacity, monthlyLeadGoal: values.monthlyLeadGoal, adBudget: values.adBudget, status: values.status, createdAt: gym?.createdAt ?? new Date().toISOString() }; const saved = await (gym ? updateGym(entity) : addGym(entity)); if (saved) onDone?.(); };
  return <form onSubmit={handleSubmit(submit)} className="mt-6 grid gap-4 sm:grid-cols-2">
    <Field label="Nombre comercial" error={errors.name?.message}><input {...register("name")} className={inputClass} placeholder="Nombre del centro" /></Field>
    <Field label="Tipo de gimnasio" error={errors.type?.message}><input {...register("type")} className={inputClass} placeholder="Ej. Entrenamiento funcional" /></Field>
    <Field label="Correo electrónico" error={errors.email?.message}><input {...register("email")} className={inputClass} type="email" placeholder="hola@centro.demo" /></Field>
    <Field label="Teléfono" error={errors.phone?.message}><input {...register("phone")} className={inputClass} placeholder="+34 600 000 000" /></Field>
    <Field label="Dirección" error={errors.address?.message} className="sm:col-span-2"><input {...register("address")} className={inputClass} placeholder="Calle, número · Ciudad" /></Field>
    <Field label="Página web" error={errors.website?.message}><input {...register("website")} className={inputClass} placeholder="centro.demo" /></Field>
    <Field label="Instagram"><input {...register("instagram")} className={inputClass} placeholder="@centro.demo" /></Field>
    <Field label="Servicios (separados por comas)" error={errors.services?.message} className="sm:col-span-2"><input {...register("services")} className={inputClass} placeholder="Funcional, Movilidad, Personal" /></Field>
    <Field label="Descripción" error={errors.description?.message} className="sm:col-span-2"><textarea {...register("description")} className={textareaClass} placeholder="Propuesta y especialidad del centro" /></Field>
    <Field label="Objetivo mensual de contactos"><input {...register("monthlyLeadGoal", { valueAsNumber: true })} className={inputClass} type="number" /></Field>
    <Field label="Presupuesto publicitario (€)"><input {...register("adBudget", { valueAsNumber: true })} className={inputClass} type="number" /></Field>
    <Field label="Capacidad por sesión"><input {...register("capacity", { valueAsNumber: true })} className={inputClass} type="number" /></Field>
    {!gym && <>
      <Field label="Cuota mensual (€)" error={errors.fee?.message}><input type="number" step="0.01" min="0" {...register("fee", { valueAsNumber: true })} className={inputClass} /></Field>
      <Field label="Apertura de lunes a viernes" error={errors.opens?.message}><input type="time" {...register("opens")} className={inputClass} /></Field>
      <Field label="Cierre de lunes a viernes" error={errors.closes?.message}><input type="time" {...register("closes")} className={inputClass} /></Field>
    </>}
    <Field label="Color corporativo"><input {...register("color")} className={`${inputClass} p-1`} type="color" /></Field>
    <Field label="Estado"><select {...register("status")} className={inputClass}><option value="activo">Activo</option><option value="pausado">Pausado</option><option value="archivado">Archivado</option></select></Field>
    <div className="flex justify-end gap-2 sm:col-span-2"><DialogClose asChild><Button type="button" variant="ghost">Cancelar</Button></DialogClose><Button type="submit" disabled={isSubmitting}>{gym ? "Guardar cambios" : "Crear gimnasio"}</Button></div>
  </form>;
}
