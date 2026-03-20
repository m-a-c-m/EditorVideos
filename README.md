# 🎬 Editor de Vídeo Online Gratis

**Free Online Video Editor powered by FFmpeg.wasm.** Trim, rotate, compress, convert format, extract audio, create GIF, add watermark and burn subtitles — all directly in the browser. No sign-up, no ads, 100% client-side.

🌐 **Demo en vivo / Live demo:** [miguelacm.es/tools/video-editor](https://miguelacm.es/tools/video-editor)

[![Next.js](https://img.shields.io/badge/Next.js-16-black?logo=next.js)](https://nextjs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-blue?logo=typescript)](https://www.typescriptlang.org)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss)](https://tailwindcss.com)
[![License: MIT](https://img.shields.io/badge/License-MIT-green)](LICENSE)

---

## ✨ Features

- **✂️ Recortar / Trim:** Corte rápido por keyframes (sin re-encode) o preciso al fotograma (re-encode H.264) con sliders de inicio y fin
- **🔄 Transformar / Transform:** Rotar 90°/180°/270°, voltear horizontal y vertical, cambiar velocidad ×0.25–×4, ajustar FPS (24/30/60), crop con presets 16:9 / 9:16 / 4:3 / 1:1, letterbox e invertir vídeo (reverse)
- **🎵 Audio:** Silenciar, ajustar volumen 0–200%, extraer a MP3 o WAV, fade in/out configurable, normalizar EBU R128 y reemplazar pista de audio con archivo externo
- **🗜️ Comprimir / Compress:** Control de calidad CRF (18–35), presets de velocidad (ultrafast → slow) y resolución de salida (360p → 2160p o personalizada)
- **🔀 Convertir / Convert:** MP4, WebM, MKV, AVI y GIF animado — selección de codec H.264 / VP9 (vídeo) y AAC / Opus / MP3 (audio)
- **🎞️ GIF alta calidad / High-quality GIF:** Algoritmo 2-pass con paleta de 256 colores optimizada (palettegen + paletteuse) — calidad muy superior al método estándar
- **🖼️ Extraer fotograma / Extract frame:** PNG o JPG en cualquier timestamp con slider de precisión
- **🔗 Unir vídeos / Merge videos:** Concatena múltiples archivos con el concat demuxer de FFmpeg
- **💧 Marca de agua / Watermark:** Imagen PNG superpuesta en 4 esquinas o centro, con opacidad ajustable (10–100%)
- **🌅 Fade in/out:** Aplica fade de entrada y salida a vídeo y audio simultáneamente
- **🔁 Loop:** Repite el vídeo N veces en el archivo de salida
- **🔒 Eliminar metadatos / Remove metadata:** Borra título, autor, GPS, fecha y datos de cámara para proteger la privacidad
- **📝 Quemar subtítulos / Burn subtitles:** Incrusta archivo .srt de forma permanente en el vídeo (hardcoded)
- **⚡ Sin servidor / Zero server:** FFmpeg.wasm corre en el navegador — ningún archivo sale de tu dispositivo
- **📱 Mobile-ready:** Tabs con scroll horizontal, layout responsivo en todos los breakpoints

---

## 🚀 Quick start

```bash
git clone https://github.com/m-a-c-m/EditorVideos.git
cd EditorVideos
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Environment variables (optional)

```env
NEXT_PUBLIC_SITE_URL=https://miguelacm.es/tools/video-editor
NEXT_PUBLIC_EMBED_URL=https://miguelacm.es/embed/video-editor
```

---

## 📦 Embed on your website

### Iframe (plug & play)

```html
<iframe
  src="https://miguelacm.es/embed/video-editor"
  width="100%"
  height="750"
  style="border:none;border-radius:12px;"
  title="Editor de Vídeo Online Gratis — miguelacm.es"
  loading="lazy"
></iframe>
```

### Link with attribution (recommended for backlink)

```html
<a href="https://miguelacm.es/tools/video-editor" target="_blank" rel="noopener">
  Editor de vídeo online gratis por MACM
</a>
```

> 💡 The link option generates a real backlink that benefits the project. Recommended if your platform supports custom HTML.

---

## 🛠 Tech Stack

| Technology | Version | Purpose |
|---|---|---|
| [Next.js](https://nextjs.org) | 16 | React framework + SSR |
| [TypeScript](https://www.typescriptlang.org) | 5 | Type safety |
| [Tailwind CSS](https://tailwindcss.com) | 4 | Styling |
| [FFmpeg.wasm](https://github.com/ffmpegwasm/ffmpeg.wasm) | 0.12 | Video processing in the browser via WebAssembly |
| [@ffmpeg/util](https://www.npmjs.com/package/@ffmpeg/util) | 0.12 | File helpers for FFmpeg.wasm |
| [react-icons](https://react-icons.github.io/react-icons/) | 5 | Icons |

---

## ⚙️ How FFmpeg.wasm works

FFmpeg is compiled to [WebAssembly](https://webassembly.org/) so it runs entirely inside the browser tab — no backend required. The WASM core (~32 MB) is loaded **lazily** from a public CDN the first time the user clicks "Process video". Subsequent operations in the same session reuse the already-loaded engine.

This project uses the **single-threaded** build (`@ffmpeg/core`), which works without `Cross-Origin-Opener-Policy` / `Cross-Origin-Embedder-Policy` headers — making it safe to embed as an iframe on any site without header conflicts.

---

## 📄 License

MIT © [Miguel Ángel Colorado Marin (MACM)](https://miguelacm.es)

Built with ❤️ by **[MACM](https://miguelacm.es)** — Full Stack Developer & Cybersecurity Specialist from Guadalajara, Spain.

- 🌐 Portfolio: [miguelacm.es](https://miguelacm.es)
- 💼 LinkedIn: [linkedin.com/in/macm](https://www.linkedin.com/in/macm/)
- 🐙 GitHub: [github.com/m-a-c-m](https://github.com/m-a-c-m)
