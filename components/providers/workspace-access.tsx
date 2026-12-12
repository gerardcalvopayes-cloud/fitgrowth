"use client";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";

export function WorkspaceAccess({ onSuccess, failed = false }: { onSuccess: () => void; failed?: boolean }) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return <main className="mx-auto grid min-h-[75vh] max-w-md content-center gap-5 p-6">
    <h1 className="text-2xl font-bold">FitGrowth · Espacio de equipo</h1>
    {failed ? <><p>No se pudo cargar el espacio compartido.</p><Button onClick={onSuccess}>Reintentar</Button></> :
      <form className="grid gap-3" onSubmit={async event => {
        event.preventDefault();
        if (busy) return;
        setBusy(true);
        setError("");
        try {
          const result = await fetch("/api/shared/session", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code }) });
          if (result.ok) { setCode(""); onSuccess(); }
          else setError((await result.json()).error ?? "No se pudo iniciar sesión.");
        } catch { setError("No se pudo iniciar sesión."); }
        finally { setBusy(false); }
      }}>
        <label htmlFor="workspace-code">Código de acceso del equipo</label>
        <input id="workspace-code" className="rounded-lg border bg-[var(--surface)] p-2" value={code}
          type="password" autoComplete="current-password" maxLength={512} required onChange={event => setCode(event.target.value)} />
        {error && <p role="alert">{error}</p>}
        <Button type="submit" disabled={busy}>{busy ? "Verificando…" : "Entrar"}</Button>
      </form>}
    <Link href="/demo" className="font-semibold text-[var(--brand)]">Ver demostraciones de FitGrowth</Link>
  </main>;
}
