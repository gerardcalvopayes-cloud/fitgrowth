import type { Metadata } from "next";
import { Toaster } from "sonner";
import "./globals.css";
import { ThemeProvider } from "@/components/providers/theme-provider";
import { AppProvider } from "@/components/providers/app-provider";
import { AppShell } from "@/components/layout/app-shell";

export const metadata: Metadata = { title: "FitGrowth · Agencia", description: "Captación y conversión para centros deportivos" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="es" suppressHydrationWarning><body><ThemeProvider><AppProvider><AppShell>{children}</AppShell><Toaster richColors closeButton position="bottom-right" /></AppProvider></ThemeProvider></body></html>;
}
