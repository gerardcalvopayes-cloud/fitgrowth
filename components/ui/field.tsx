import { cn } from "@/lib/utils";
export function Field({ label, error, children, className }: { label: string; error?: string; children: React.ReactNode; className?: string }) { return <label className={cn("grid gap-1.5 text-sm font-medium", className)}><span>{label}</span>{children}{error && <span className="text-xs font-medium text-red-600">{error}</span>}</label>; }
export const inputClass = "h-10 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-sm outline-none transition focus:border-[var(--brand)] focus:ring-2 focus:ring-[var(--brand-soft)] placeholder:text-[var(--muted-foreground)]";
export const textareaClass = `${inputClass} min-h-24 resize-y py-2.5`;
