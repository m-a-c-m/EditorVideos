import type { Metadata } from "next";
import "./globals.css";

const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL || "https://miguelacm.es/tools/video-editor";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "Editor de Vídeo Online Gratis — Recortar, Comprimir, Convertir",
    template: "%s | Video Editor",
  },
  description:
    "Edita vídeos en el navegador. Recorta, rota, comprime, convierte a GIF, extrae audio, marca de agua y subtítulos. Sin registro, sin servidor. Por MACM.",
  keywords: [
    "editor video online",
    "recortar video online gratis",
    "comprimir video online",
    "convertir video online",
    "rotar video online",
    "video to gif",
    "extraer audio de video",
    "video editor online free",
    "ffmpeg online",
    "editar video sin registro",
  ],
  authors: [{ name: "Miguel Ángel Colorado Marin", url: "https://miguelacm.es" }],
  creator: "Miguel Ángel Colorado Marin",
  openGraph: {
    title: "Editor de Vídeo Online Gratis",
    description:
      "Recorta, comprime, convierte y edita vídeos en el navegador. Sin registro. Por MACM.",
    url: SITE_URL,
    siteName: "Video Editor — MACM",
    type: "website",
    locale: "es_ES",
  },
  twitter: {
    card: "summary_large_image",
    title: "Editor de Vídeo Online Gratis",
    description: "Recorta, comprime, convierte, GIF, marca de agua, subtítulos. Por MACM · miguelacm.es",
  },
  robots: { index: true, follow: true },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <head>
        <link rel="author" href="https://miguelacm.es" />
        <meta name="author" content="Miguel Ángel Colorado Marin" />
        <meta name="copyright" content="Miguel Ángel Colorado Marin — miguelacm.es" />
      </head>
      <body className="antialiased">
        {children}
        <footer className="pb-8 text-center text-xs text-text-muted/40">
          ⚡ por{" "}
          <a
            href="https://miguelacm.es"
            target="_blank"
            rel="noopener noreferrer"
            className="text-text-muted/60 transition-colors hover:text-text-muted underline-offset-2 hover:underline"
          >
            MACM · miguelacm.es
          </a>
          {" · "}
          <a
            href="https://github.com/m-a-c-m/VideoEditor"
            target="_blank"
            rel="noopener noreferrer"
            className="text-text-muted/60 transition-colors hover:text-text-muted underline-offset-2 hover:underline"
          >
            Código abierto
          </a>
        </footer>
      </body>
    </html>
  );
}
