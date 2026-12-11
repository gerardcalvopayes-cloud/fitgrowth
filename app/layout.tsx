import type { Metadata } from "next";
import { Toaster } from "sonner";
import "./globals.css";
import { ThemeProvider } from "@/components/providers/theme-provider";
import { AppProvider } from "@/components/providers/app-provider";
import { AppShell } from "@/components/layout/app-shell";
import { sharedEnabled } from "@/lib/shared/config";
import { connection } from "next/server";

export const metadata: Metadata = { title: "FitGrowth · Agencia", description: "Captación y conversión para centros deportivos" };

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  await connection();
  return <html lang="es" suppressHydrationWarning><body><ThemeProvider><AppProvider shared={sharedEnabled()}><AppShell>{children}</AppShell><Toaster richColors closeButton position="bottom-right" /></AppProvider></ThemeProvider></body></html>;
}
