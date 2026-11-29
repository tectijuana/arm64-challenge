import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ARM64 Challenge — TecNM",
  description: "Portal de evaluación de Lenguajes de Interfaz · TecNM Campus Tijuana",
  icons: { icon: "/favicon.svg" },
};

export default function RootLayout({children}: {children: React.ReactNode}) {
  return <html lang="es-MX"><body>{children}</body></html>;
}
