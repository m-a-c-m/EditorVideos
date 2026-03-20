import VideoEditor from "@/components/VideoEditor";
import { MdMovie } from "react-icons/md";

const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL || "https://miguelacm.es/tools/video-editor";
const EMBED_URL =
  process.env.NEXT_PUBLIC_EMBED_URL || "https://miguelacm.es/embed/video-editor";

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "Editor de Vídeo Online Gratis",
  url: SITE_URL,
  description:
    "Edita vídeos directamente en el navegador con FFmpeg.wasm. Recorta, rota, comprime, convierte, extrae audio, crea GIF, marca de agua, subtítulos y más.",
  applicationCategory: "MultimediaApplication",
  operatingSystem: "Web",
  inLanguage: "es-ES",
  offers: { "@type": "Offer", price: "0", priceCurrency: "EUR" },
  author: { "@type": "Person", name: "Miguel Ángel Colorado Marin", url: "https://miguelacm.es" },
  featureList: [
    "Recortar vídeo con corte preciso o rápido",
    "Rotar y voltear vídeo",
    "Cambiar velocidad y FPS",
    "Recorte de área con presets de ratio",
    "Ajustar volumen, extraer audio MP3/WAV",
    "Fade in/out de audio, normalización EBU R128",
    "Comprimir con CRF y resolución configurable",
    "Convertir a MP4, WebM, MKV, AVI, GIF",
    "GIF animado alta calidad (paleta 2-pass)",
    "Extraer fotograma PNG/JPG",
    "Unir/concatenar múltiples vídeos",
    "Marca de agua con posición y opacidad",
    "Fade de vídeo y audio",
    "Loop — repetir vídeo N veces",
    "Eliminar metadatos",
    "Quemar subtítulos SRT",
    "Sin registro, sin servidor, 100% en el navegador",
  ],
};

export default function Home() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <main className="min-h-screen px-4 py-12">
        <div className="mx-auto max-w-5xl">
          {/* Header */}
          <div className="mb-10 text-center">
            <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/10 px-4 py-1.5 text-sm text-primary">
              <MdMovie className="text-base" />
              Herramienta gratuita · FFmpeg.wasm · Código abierto
            </div>
            <h1 className="mb-3 text-4xl font-bold text-white md:text-5xl">
              Editor de Vídeo Online Gratis
            </h1>
            <p className="mb-2 text-lg text-text-muted">
              Recorta, rota, comprime, convierte y edita vídeos directamente en el navegador.
            </p>
            <p className="text-sm text-text-muted/60">
              Sin registro · Sin servidor · 100% privado · FFmpeg.wasm
            </p>
          </div>

          {/* Tool */}
          <div className="glass rounded-2xl border border-border/20 p-6 md:p-8">
            <VideoEditor locale="es" />
          </div>

          {/* How to use */}
          <div className="mt-12 glass rounded-2xl border border-border/20 p-8">
            <h2 className="mb-6 text-2xl font-bold text-white">¿Cómo usar el editor de vídeo?</h2>
            <ol className="space-y-5">
              {[
                {
                  n: "1",
                  t: "Sube tu vídeo",
                  d: "Arrastra el archivo de vídeo sobre la zona de carga o haz clic en «Seleccionar vídeo». Se aceptan MP4, WebM, MOV, AVI, MKV y FLV (máx. 500 MB). El vídeo nunca sale de tu navegador.",
                },
                {
                  n: "2",
                  t: "Elige la operación en las 6 pestañas",
                  d: "Recortar (trim con inicio y fin), Transformar (rotar, voltear, velocidad, FPS, crop, letterbox, reverse), Audio (silenciar, volumen, extraer, fade, normalizar, reemplazar), Comprimir (CRF y resolución), Convertir (MP4/WebM/MKV/AVI/GIF) y Extras (fotograma, GIF de segmento, unir vídeos, marca de agua, fade, loop, metadatos, subtítulos SRT).",
                },
                {
                  n: "3",
                  t: "Pulsa «Procesar vídeo»",
                  d: "La primera vez se descarga el motor FFmpeg.wasm (~32 MB). Esto sólo ocurre una vez por sesión. Después el procesamiento es completamente local. Verás la barra de progreso durante la operación.",
                },
                {
                  n: "4",
                  t: "Descarga el resultado",
                  d: "Aparece el panel de resultado con el nombre, tamaño y reducción respecto al original. Puedes previsualizar el vídeo, GIF o audio. Haz clic en «Descargar» para guardar el archivo.",
                },
              ].map((step) => (
                <li key={step.n} className="flex gap-4">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-bold text-primary">
                    {step.n}
                  </span>
                  <div>
                    <h3 className="mb-1 font-semibold text-white">{step.t}</h3>
                    <p className="text-sm leading-relaxed text-text-muted">{step.d}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>

          {/* Features */}
          <div className="mt-8 glass rounded-2xl border border-border/20 p-8">
            <h2 className="mb-6 text-2xl font-bold text-white">Características</h2>
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
              {[
                {
                  icon: "✂️",
                  t: "Recorte preciso — 2 modos",
                  d: "Modo Copia rápida: sin re-encode, instantáneo, corte en keyframe. Modo Preciso: re-encode H.264 para corte exacto al fotograma. Sliders y campos numéricos para control total del inicio y fin.",
                },
                {
                  icon: "🔄",
                  t: "Transformaciones completas",
                  d: "Rota (90°/180°/270°), voltea horizontal/vertical, cambia velocidad (×0.25 a ×4), ajusta FPS, recorta al ratio deseado (16:9, 9:16, 4:3, 1:1), añade letterbox y puede invertir el vídeo.",
                },
                {
                  icon: "🎵",
                  t: "Control total de audio",
                  d: "Silencia, ajusta volumen 0-200%, extrae MP3/WAV, aplica fade in/out, normaliza EBU R128 o reemplaza el audio con un archivo externo.",
                },
                {
                  icon: "🗜️",
                  t: "Compresión H.264 con CRF",
                  d: "Controla la calidad (CRF 18-35), el preset de velocidad (ultrafast → slow) y la resolución de salida (360p → 2160p o personalizada).",
                },
                {
                  icon: "🎞️",
                  t: "GIF alta calidad — 2-pass",
                  d: "Genera paleta de 256 colores optimizada para el contenido (palettegen) y luego la aplica (paletteuse). Calidad muy superior a GIF de un solo paso. Configura FPS y ancho.",
                },
                {
                  icon: "⚡",
                  t: "FFmpeg.wasm — sin servidor",
                  d: "Motor FFmpeg compilado a WebAssembly. Se descarga una vez (~32 MB) y procesa localmente en tu navegador. Ningún archivo sale de tu dispositivo. Compatible con Chrome, Firefox, Edge y Safari.",
                },
                {
                  icon: "🔗",
                  t: "Unir vídeos (concat)",
                  d: "Añade múltiples vídeos para concatenarlos en un solo archivo de salida. El vídeo principal va primero y los adicionales se añaden en el orden que elijas.",
                },
                {
                  icon: "💧",
                  t: "Marca de agua con opacidad",
                  d: "Sube una imagen PNG como marca de agua, elige la posición (4 esquinas o centro) y ajusta la opacidad del 10% al 100%. Se superpone con compositing RGBA.",
                },
              ].map((f) => (
                <div key={f.t}>
                  <h3 className="mb-2 flex items-center gap-2 font-semibold text-white">
                    <span>{f.icon}</span> {f.t}
                  </h3>
                  <p className="text-sm leading-relaxed text-text-muted">{f.d}</p>
                </div>
              ))}
            </div>
          </div>

          {/* FAQ */}
          <div className="mt-8 glass rounded-2xl border border-border/20 p-8">
            <h2 className="mb-6 text-2xl font-bold text-white">Preguntas frecuentes</h2>
            <div className="space-y-6">
              {[
                {
                  q: "¿Qué formatos de vídeo acepta?",
                  a: "Acepta los formatos más comunes: MP4 (H.264, H.265), WebM (VP8, VP9), MOV, AVI, MKV y FLV. El límite de tamaño es 500 MB por archivo.",
                },
                {
                  q: "¿Por qué tarda en empezar a procesar la primera vez?",
                  a: "El motor FFmpeg.wasm (~32 MB) se descarga desde una CDN la primera vez que pulsas «Procesar vídeo». Sólo ocurre una vez por sesión; las siguientes operaciones son inmediatas.",
                },
                {
                  q: "¿Se envían mis vídeos a algún servidor?",
                  a: "No. Todo el procesamiento ocurre en tu navegador usando WebAssembly. Puedes desconectar el WiFi después de que FFmpeg cargue y el editor seguirá funcionando.",
                },
                {
                  q: "¿Por qué el recorte «Copia rápida» no es exacto?",
                  a: "La copia rápida usa -c copy de FFmpeg, que no re-codifica el vídeo. El corte se produce en el keyframe más cercano al punto indicado, lo que puede variar ±1s. Para corte exacto usa el modo «Preciso (re-encode)».",
                },
                {
                  q: "¿Cómo incrustarlo en mi web?",
                  a: `Usa el iframe embed: <iframe src="${EMBED_URL}" width="100%" height="750" frameborder="0" loading="lazy" title="Video Editor"></iframe>`,
                },
              ].map((item) => (
                <div key={item.q}>
                  <h3 className="mb-2 font-semibold text-white">{item.q}</h3>
                  <p className="text-sm leading-relaxed text-text-muted">{item.a}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Embed */}
          <div className="mt-8 glass rounded-2xl border border-border/20 p-8">
            <h2 className="mb-4 text-xl font-bold text-white">Incrusta el editor en tu web</h2>
            <p className="mb-4 text-sm text-text-muted">
              Integra este editor de vídeo en cualquier página con un simple iframe:
            </p>
            <pre className="overflow-x-auto rounded-lg bg-surface/80 p-4 text-xs text-text-muted">
              <code>{`<iframe\n  src="${EMBED_URL}"\n  width="100%"\n  height="750"\n  frameborder="0"\n  loading="lazy"\n  title="Video Editor"\n></iframe>`}</code>
            </pre>
          </div>
        </div>
      </main>
    </>
  );
}
