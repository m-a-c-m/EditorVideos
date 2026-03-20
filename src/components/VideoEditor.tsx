"use client";

import type { FFmpeg } from "@ffmpeg/ffmpeg";
import { useState, useRef, useCallback, useEffect } from "react";
import {
  FiUpload, FiDownload, FiX, FiRefreshCw,
  FiAlertTriangle, FiCheckCircle, FiLoader, FiPlus, FiTrash2,
} from "react-icons/fi";
import {
  MdMovie, MdContentCut, MdTransform, MdAudiotrack,
  MdCompress, MdSwapHoriz, MdStar,
} from "react-icons/md";

// ── Types ─────────────────────────────────────────────────────────────────────
interface Props { locale?: string; }

type Tab = "trim" | "transform" | "audio" | "compress" | "convert" | "extras";
type CropPreset = "free" | "16:9" | "9:16" | "4:3" | "1:1";
type ExtraOp =
  | "extract-frame"
  | "gif-segment"
  | "merge"
  | "watermark"
  | "fade"
  | "loop"
  | "metadata"
  | "subtitles";

interface VideoInfo {
  name: string;
  size: number;
  width: number;
  height: number;
  duration: number;
}

interface BuildState {
  tab: Tab;
  extraOp: ExtraOp;
  trimEnabled: boolean;
  duration: number;
  trimStart: number; trimEnd: number; trimMode: "copy" | "reencode";
  rotation: 0 | 90 | 180 | 270; flipH: boolean; flipV: boolean;
  speed: number; fps: number | null;
  cropPreset: CropPreset | null; padding: boolean; reverse: boolean;
  mute: boolean; volume: number;
  extractAudioFormat: "mp3" | "wav" | null;
  audioFadeIn: number; audioFadeOut: number;
  normalizeAudio: boolean; replaceAudioFile: File | null;
  crf: number; preset: string;
  resolution: "original" | "2160p" | "1080p" | "720p" | "480p" | "360p" | "custom";
  customWidth: number; customHeight: number;
  outputFormat: "mp4" | "webm" | "mkv" | "avi" | "gif";
  gifFps: number; gifWidth: number;
  videoCodec: "libx264" | "libvpx-vp9";
  audioCodec: "aac" | "libopus" | "libmp3lame";
  extractFrameTime: number; extractFrameFormat: "jpg" | "png";
  gifStart: number; gifEnd: number;
  mergeFiles: File[];
  watermarkFile: File | null;
  watermarkPosition: "top-left" | "top-right" | "bottom-left" | "bottom-right" | "center";
  watermarkOpacity: number;
  fadeInDuration: number; fadeOutDuration: number;
  loopCount: number;
  removeMetadata: boolean;
  subtitleFile: File | null;
  videoWidth: number; videoHeight: number;
}

interface BuildResult {
  args: string[];
  outputFile: string;
  extraInputs: Array<{ name: string; data: File | Blob }>;
  gifMode?: boolean;
  mergeMode?: boolean;
  gifTrimStart?: number;
  gifTrimDuration?: number;
}

// ── Helpers ───────────────────────────────────────────────────────────────────
function formatBytes(bytes: number): string {
  if (bytes === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

function formatDuration(secs: number): string {
  if (!isFinite(secs) || secs < 0) return "0:00";
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = Math.floor(secs % 60);
  if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  return `${m}:${String(s).padStart(2, "0")}`;
}

// ── buildFFmpegArgs ───────────────────────────────────────────────────────────
function buildFFmpegArgs(s: BuildState): BuildResult {
  const extraInputs: Array<{ name: string; data: File | Blob }> = [];

  // ── Trim ──────────────────────────────────────────────────────────────────
  if (s.tab === "trim") {
    const outputFile = "output.mp4";
    if (s.trimMode === "copy") {
      return {
        args: ["-i", "input", "-ss", String(s.trimStart), "-to", String(s.trimEnd), "-c", "copy", outputFile],
        outputFile, extraInputs,
      };
    }
    return {
      args: ["-i", "input", "-ss", String(s.trimStart), "-to", String(s.trimEnd), "-c:v", "libx264", "-c:a", "aac", outputFile],
      outputFile, extraInputs,
    };
  }

  // ── Transform ─────────────────────────────────────────────────────────────
  if (s.tab === "transform") {
    const outputFile = "output.mp4";
    const vFilters: string[] = [];
    const aFilters: string[] = [];

    if (s.rotation === 90) vFilters.push("transpose=1");
    else if (s.rotation === 180) vFilters.push("transpose=1,transpose=1");
    else if (s.rotation === 270) vFilters.push("transpose=2");

    if (s.flipH) vFilters.push("hflip");
    if (s.flipV) vFilters.push("vflip");

    if (s.reverse) {
      vFilters.push("reverse");
      aFilters.push("areverse");
    }

    if (s.speed !== 1) {
      const pts = 1 / s.speed;
      vFilters.push(`setpts=${pts.toFixed(6)}*PTS`);
      if (s.speed === 0.25) aFilters.push("atempo=0.5,atempo=0.5");
      else if (s.speed === 0.5) aFilters.push("atempo=0.5");
      else if (s.speed === 0.75) aFilters.push("atempo=0.75");
      else if (s.speed === 1.5) aFilters.push("atempo=1.5");
      else if (s.speed === 2) aFilters.push("atempo=2.0");
      else if (s.speed === 4) aFilters.push("atempo=2.0,atempo=2.0");
    }

    if (s.cropPreset && s.cropPreset !== "free") {
      const [wr, hr] = s.cropPreset.split(":").map(Number);
      const iw = s.videoWidth, ih = s.videoHeight;
      let cw = iw, ch = ih;
      if (iw / ih > wr / hr) {
        ch = ih; cw = Math.floor(ch * wr / hr); if (cw % 2 !== 0) cw -= 1;
      } else {
        cw = iw; ch = Math.floor(cw * hr / wr); if (ch % 2 !== 0) ch -= 1;
      }
      const cx = Math.floor((iw - cw) / 2);
      const cy = Math.floor((ih - ch) / 2);
      vFilters.push(`crop=${cw}:${ch}:${cx}:${cy}`);
    }

    if (s.padding) {
      const tw = s.videoWidth % 2 === 0 ? s.videoWidth : s.videoWidth - 1;
      const th = Math.round(tw * 9 / 16) % 2 === 0
        ? Math.round(tw * 9 / 16)
        : Math.round(tw * 9 / 16) - 1;
      vFilters.push(`pad=${tw}:${th}:(ow-iw)/2:(oh-ih)/2:black`);
    }

    const args: string[] = ["-i", "input"];
    if (vFilters.length > 0) args.push("-vf", vFilters.join(","));
    if (aFilters.length > 0) args.push("-af", aFilters.join(","));
    if (s.fps !== null) args.push("-r", String(s.fps));
    args.push(outputFile);

    return { args, outputFile, extraInputs };
  }

  // ── Audio ─────────────────────────────────────────────────────────────────
  if (s.tab === "audio") {
    if (s.extractAudioFormat) {
      const outputFile = `output.${s.extractAudioFormat}`;
      if (s.extractAudioFormat === "mp3") {
        return { args: ["-i", "input", "-vn", "-acodec", "libmp3lame", "-q:a", "2", outputFile], outputFile, extraInputs };
      }
      return { args: ["-i", "input", "-vn", "-acodec", "pcm_s16le", outputFile], outputFile, extraInputs };
    }

    if (s.mute) {
      return { args: ["-i", "input", "-an", "-c:v", "copy", "output.mp4"], outputFile: "output.mp4", extraInputs };
    }

    if (s.replaceAudioFile) {
      extraInputs.push({ name: "audio_new", data: s.replaceAudioFile });
      return {
        args: ["-i", "input", "-i", "audio_new", "-map", "0:v:0", "-map", "1:a:0", "-c:v", "copy", "-shortest", "output.mp4"],
        outputFile: "output.mp4", extraInputs,
      };
    }

    const aFilters: string[] = [];
    if (s.volume !== 100) aFilters.push(`volume=${(s.volume / 100).toFixed(2)}`);
    if (s.audioFadeIn > 0) aFilters.push(`afade=t=in:d=${s.audioFadeIn}`);
    if (s.audioFadeOut > 0) {
      const st = Math.max(0, s.duration - s.audioFadeOut);
      aFilters.push(`afade=t=out:st=${st.toFixed(2)}:d=${s.audioFadeOut}`);
    }
    if (s.normalizeAudio) aFilters.push("loudnorm");

    const args: string[] = ["-i", "input"];
    if (aFilters.length > 0) args.push("-af", aFilters.join(","));
    args.push("-c:v", "copy", "output.mp4");
    return { args, outputFile: "output.mp4", extraInputs };
  }

  // ── Compress ──────────────────────────────────────────────────────────────
  if (s.tab === "compress") {
    const args: string[] = ["-i", "input", "-c:v", "libx264", "-crf", String(s.crf), "-preset", s.preset];
    const resMap: Record<string, number> = { "2160p": 3840, "1080p": 1920, "720p": 1280, "480p": 854, "360p": 640 };

    if (s.resolution !== "original" && s.resolution !== "custom" && resMap[s.resolution]) {
      args.push("-vf", `scale=${resMap[s.resolution]}:-2`);
    } else if (s.resolution === "custom") {
      args.push("-vf", `scale=${s.customWidth}:${s.customHeight}`);
    }

    args.push("-c:a", "aac", "output.mp4");
    return { args, outputFile: "output.mp4", extraInputs };
  }

  // ── Convert ───────────────────────────────────────────────────────────────
  if (s.tab === "convert") {
    if (s.outputFormat === "gif") {
      return { args: [], outputFile: "output.gif", extraInputs, gifMode: true };
    }

    const extMap: Record<string, string> = { mp4: "mp4", webm: "webm", mkv: "mkv", avi: "avi" };
    const outputFile = `output.${extMap[s.outputFormat] ?? "mp4"}`;
    const args: string[] = ["-i", "input"];

    if (s.outputFormat === "webm") {
      args.push("-c:v", "libvpx-vp9", "-crf", "30", "-b:v", "0", "-c:a", "libopus");
    } else {
      args.push("-c:v", s.videoCodec, "-c:a", s.audioCodec);
      if (s.videoCodec === "libx264") args.push("-crf", "23");
      else if (s.videoCodec === "libvpx-vp9") args.push("-crf", "30", "-b:v", "0");
    }
    args.push(outputFile);
    return { args, outputFile, extraInputs };
  }

  // ── Extras ────────────────────────────────────────────────────────────────
  if (s.tab === "extras") {
    if (s.extraOp === "extract-frame") {
      const outputFile = `frame.${s.extractFrameFormat}`;
      return {
        args: ["-i", "input", "-ss", String(s.extractFrameTime), "-frames:v", "1", outputFile],
        outputFile, extraInputs,
      };
    }

    if (s.extraOp === "gif-segment") {
      return { args: [], outputFile: "output.gif", extraInputs, gifMode: true };
    }

    if (s.extraOp === "merge") {
      return { args: [], outputFile: "output.mp4", extraInputs, mergeMode: true };
    }

    if (s.extraOp === "watermark" && s.watermarkFile) {
      extraInputs.push({ name: "watermark.png", data: s.watermarkFile });
      const overlayMap: Record<string, string> = {
        "top-left": "10:10",
        "top-right": "W-w-10:10",
        "bottom-left": "10:H-h-10",
        "bottom-right": "W-w-10:H-h-10",
        "center": "(W-w)/2:(H-h)/2",
      };
      const pos = overlayMap[s.watermarkPosition] ?? "W-w-10:H-h-10";
      const alpha = (s.watermarkOpacity / 100).toFixed(2);
      const fc = `[1:v]format=rgba,colorchannelmixer=aa=${alpha}[wm];[0:v][wm]overlay=${pos}`;
      return {
        args: ["-i", "input", "-i", "watermark.png", "-filter_complex", fc, "-c:a", "copy", "output.mp4"],
        outputFile: "output.mp4", extraInputs,
      };
    }

    if (s.extraOp === "fade") {
      const vFilters: string[] = [];
      const aFilters: string[] = [];
      if (s.fadeInDuration > 0) {
        vFilters.push(`fade=t=in:d=${s.fadeInDuration}`);
        aFilters.push(`afade=t=in:d=${s.fadeInDuration}`);
      }
      if (s.fadeOutDuration > 0) {
        const st = Math.max(0, s.duration - s.fadeOutDuration);
        vFilters.push(`fade=t=out:st=${st.toFixed(2)}:d=${s.fadeOutDuration}`);
        aFilters.push(`afade=t=out:st=${st.toFixed(2)}:d=${s.fadeOutDuration}`);
      }
      const args: string[] = ["-i", "input"];
      if (vFilters.length > 0) args.push("-vf", vFilters.join(","));
      if (aFilters.length > 0) args.push("-af", aFilters.join(","));
      args.push("output.mp4");
      return { args, outputFile: "output.mp4", extraInputs };
    }

    if (s.extraOp === "loop") {
      return {
        args: ["-stream_loop", String(s.loopCount - 1), "-i", "input", "-c", "copy", "output.mp4"],
        outputFile: "output.mp4", extraInputs,
      };
    }

    if (s.extraOp === "metadata") {
      return {
        args: ["-i", "input", "-map_metadata", "-1", "-c", "copy", "output.mp4"],
        outputFile: "output.mp4", extraInputs,
      };
    }

    if (s.extraOp === "subtitles" && s.subtitleFile) {
      extraInputs.push({ name: "subs.srt", data: s.subtitleFile });
      return {
        args: ["-i", "input", "-vf", "subtitles=subs.srt", "-c:a", "copy", "output.mp4"],
        outputFile: "output.mp4", extraInputs,
      };
    }

    // Fallback: extract frame
    return {
      args: ["-i", "input", "-ss", String(s.extractFrameTime), "-frames:v", "1", `frame.${s.extractFrameFormat}`],
      outputFile: `frame.${s.extractFrameFormat}`, extraInputs,
    };
  }

  return { args: [], outputFile: "output.mp4", extraInputs };
}

// ── buildCombinedArgs — combines ALL tabs into one FFmpeg pass ────────────────
function buildCombinedArgs(s: BuildState): BuildResult {
  const extraInputs: Array<{ name: string; data: File | Blob }> = [];

  // GIF needs 2-pass handling
  if (s.outputFormat === "gif") {
    return {
      args: [], outputFile: "output.gif", extraInputs, gifMode: true,
      gifTrimStart: s.trimEnabled ? s.trimStart : undefined,
      gifTrimDuration: s.trimEnabled ? (s.trimEnd - s.trimStart) : undefined,
    };
  }

  const extMap: Record<string, string> = { mp4: "mp4", webm: "webm", mkv: "mkv", avi: "avi" };
  const outputFile = `output.${extMap[s.outputFormat] ?? "mp4"}`;
  const vFilters: string[] = [];
  const aFilters: string[] = [];
  const preArgs: string[] = [];

  // Loop (must precede -i)
  if (s.loopCount > 1) preArgs.push("-stream_loop", String(s.loopCount - 1));
  // Fast seek before -i
  if (s.trimEnabled) preArgs.push("-ss", String(s.trimStart));

  const args = [...preArgs, "-i", "input"];

  // Trim duration
  if (s.trimEnabled) args.push("-t", String(s.trimEnd - s.trimStart));
  // Remove metadata
  if (s.removeMetadata) args.push("-map_metadata", "-1");

  // ── Transform ─────────────────────────────────────────────────────────────
  if (s.rotation === 90) vFilters.push("transpose=1");
  else if (s.rotation === 180) vFilters.push("transpose=1,transpose=1");
  else if (s.rotation === 270) vFilters.push("transpose=2");
  if (s.flipH) vFilters.push("hflip");
  if (s.flipV) vFilters.push("vflip");
  if (s.reverse) { vFilters.push("reverse"); aFilters.push("areverse"); }
  if (s.speed !== 1) {
    vFilters.push(`setpts=${(1 / s.speed).toFixed(6)}*PTS`);
    const atempoMap: Record<number, string> = {
      0.25: "atempo=0.5,atempo=0.5", 0.5: "atempo=0.5", 0.75: "atempo=0.75",
      1.5: "atempo=1.5", 2: "atempo=2.0", 4: "atempo=2.0,atempo=2.0",
    };
    if (atempoMap[s.speed]) aFilters.push(atempoMap[s.speed]);
  }
  if (s.cropPreset && s.cropPreset !== "free") {
    const [wr, hr] = s.cropPreset.split(":").map(Number);
    const iw = s.videoWidth, ih = s.videoHeight;
    let cw = iw, ch = ih;
    if (iw / ih > wr / hr) { ch = ih; cw = Math.floor(ch * wr / hr); if (cw % 2 !== 0) cw -= 1; }
    else { cw = iw; ch = Math.floor(cw * hr / wr); if (ch % 2 !== 0) ch -= 1; }
    vFilters.push(`crop=${cw}:${ch}:${Math.floor((iw - cw) / 2)}:${Math.floor((ih - ch) / 2)}`);
  }
  if (s.padding) {
    const tw = s.videoWidth % 2 === 0 ? s.videoWidth : s.videoWidth - 1;
    const th = Math.round(tw * 9 / 16) % 2 === 0 ? Math.round(tw * 9 / 16) : Math.round(tw * 9 / 16) - 1;
    vFilters.push(`pad=${tw}:${th}:(ow-iw)/2:(oh-ih)/2:black`);
  }

  // ── Compress: resolution ──────────────────────────────────────────────────
  const resMap: Record<string, number> = { "2160p": 3840, "1080p": 1920, "720p": 1280, "480p": 854, "360p": 640 };
  if (s.resolution !== "original" && s.resolution !== "custom" && resMap[s.resolution]) {
    vFilters.push(`scale=${resMap[s.resolution]}:-2`);
  } else if (s.resolution === "custom") {
    vFilters.push(`scale=${s.customWidth}:${s.customHeight}`);
  }

  // ── Extras: video fade ────────────────────────────────────────────────────
  if (s.fadeInDuration > 0) vFilters.push(`fade=t=in:d=${s.fadeInDuration}`);
  if (s.fadeOutDuration > 0) {
    const st = Math.max(0, s.duration - s.fadeOutDuration);
    vFilters.push(`fade=t=out:st=${st.toFixed(2)}:d=${s.fadeOutDuration}`);
  }

  // ── Subtitles (must be last vFilter) ─────────────────────────────────────
  if (s.subtitleFile) {
    extraInputs.push({ name: "subs.srt", data: s.subtitleFile });
    vFilters.push("subtitles=subs.srt");
  }

  // ── Audio filters ─────────────────────────────────────────────────────────
  if (!s.mute) {
    if (s.volume !== 100) aFilters.push(`volume=${(s.volume / 100).toFixed(2)}`);
    if (s.audioFadeIn > 0) aFilters.push(`afade=t=in:d=${s.audioFadeIn}`);
    if (s.audioFadeOut > 0) {
      const st = Math.max(0, s.duration - s.audioFadeOut);
      aFilters.push(`afade=t=out:st=${st.toFixed(2)}:d=${s.audioFadeOut}`);
    }
    if (s.normalizeAudio) aFilters.push("loudnorm");
    // Audio fade from extras (if different from audio tab values)
    if (s.fadeInDuration > 0 && s.fadeInDuration !== s.audioFadeIn) {
      aFilters.push(`afade=t=in:d=${s.fadeInDuration}`);
    }
    if (s.fadeOutDuration > 0 && s.fadeOutDuration !== s.audioFadeOut) {
      const st = Math.max(0, s.duration - s.fadeOutDuration);
      aFilters.push(`afade=t=out:st=${st.toFixed(2)}:d=${s.fadeOutDuration}`);
    }
  }

  // ── Replace audio (needs second input) ───────────────────────────────────
  if (s.replaceAudioFile && !s.mute) {
    extraInputs.push({ name: "audio_new", data: s.replaceAudioFile });
    args.push("-i", "audio_new", "-map", "0:v:0", "-map", "1:a:0");
    if (vFilters.length > 0) args.push("-vf", vFilters.join(","));
    if (s.outputFormat === "webm") {
      args.push("-c:v", "libvpx-vp9", "-crf", "30", "-b:v", "0", "-c:a", "libopus");
    } else {
      args.push("-c:v", s.videoCodec, "-crf", String(s.crf), "-preset", s.preset, "-c:a", "aac");
    }
    args.push("-shortest", outputFile);
    return { args, outputFile, extraInputs };
  }

  // ── Watermark (needs filter_complex — incompatible with -vf) ─────────────
  if (s.watermarkFile) {
    extraInputs.push({ name: "watermark.png", data: s.watermarkFile });
    args.push("-i", "watermark.png");
    const alpha = (s.watermarkOpacity / 100).toFixed(2);
    const overlayPos: Record<string, string> = {
      "top-left": "10:10", "top-right": "W-w-10:10",
      "bottom-left": "10:H-h-10", "bottom-right": "W-w-10:H-h-10",
      "center": "(W-w)/2:(H-h)/2",
    };
    const pos = overlayPos[s.watermarkPosition] ?? "W-w-10:H-h-10";
    const wmFilter = `[1:v]format=rgba,colorchannelmixer=aa=${alpha}[wm]`;
    if (vFilters.length > 0) {
      args.push("-filter_complex", `[0:v]${vFilters.join(",")}[base];${wmFilter};[base][wm]overlay=${pos}[out]`, "-map", "[out]");
    } else {
      args.push("-filter_complex", `${wmFilter};[0:v][wm]overlay=${pos}[out]`, "-map", "[out]");
    }
    if (!s.mute) {
      args.push("-map", "0:a");
      if (aFilters.length > 0) args.push("-af", aFilters.join(","));
    } else {
      args.push("-an");
    }
  } else {
    if (vFilters.length > 0) args.push("-vf", vFilters.join(","));
    if (!s.mute && aFilters.length > 0) args.push("-af", aFilters.join(","));
    if (s.mute) args.push("-an");
  }

  if (s.fps !== null) args.push("-r", String(s.fps));

  // ── Codec ─────────────────────────────────────────────────────────────────
  const hasFilters = vFilters.length > 0 || aFilters.length > 0 || s.mute || !!s.watermarkFile;
  const pureStreamCopy = !hasFilters && s.outputFormat === "mp4" && s.trimEnabled
    && s.trimMode === "copy" && !s.removeMetadata && s.loopCount <= 1;

  if (pureStreamCopy) {
    args.push("-c", "copy");
  } else if (s.outputFormat === "webm") {
    args.push("-c:v", "libvpx-vp9", "-crf", "30", "-b:v", "0");
    if (!s.mute) args.push("-c:a", "libopus");
  } else {
    args.push("-c:v", s.videoCodec, "-crf", String(s.crf), "-preset", s.preset);
    if (!s.mute) args.push("-c:a", s.audioCodec);
  }

  args.push(outputFile);
  return { args, outputFile, extraInputs };
}

// ── VideoEditor component ─────────────────────────────────────────────────────
export default function VideoEditor({ locale = "es" }: Props) {
  const isEs = locale === "es";

  // ── Core ──────────────────────────────────────────────────────────────────
  const [file, setFile] = useState<File | null>(null);
  const [videoUrl, setVideoUrl] = useState<string>("");
  const [videoInfo, setVideoInfo] = useState<VideoInfo | null>(null);
  const videoUrlRef = useRef<string>("");

  // ── FFmpeg ────────────────────────────────────────────────────────────────
  const ffmpegRef = useRef<FFmpeg | null>(null);
  const [ffmpegLoaded, setFfmpegLoaded] = useState(false);
  const [ffmpegLoading, setFfmpegLoading] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);

  // ── Tabs ──────────────────────────────────────────────────────────────────
  const [activeTab, setActiveTab] = useState<Tab>("trim");

  // ── Tab 1: Trim ───────────────────────────────────────────────────────────
  const [trimEnabled, setTrimEnabled] = useState(false);
  const [trimStart, setTrimStart] = useState(0);
  const [trimEnd, setTrimEnd] = useState(0);
  const [trimMode, setTrimMode] = useState<"copy" | "reencode">("copy");

  // ── Tab 2: Transform ──────────────────────────────────────────────────────
  const [rotation, setRotation] = useState<0 | 90 | 180 | 270>(0);
  const [flipH, setFlipH] = useState(false);
  const [flipV, setFlipV] = useState(false);
  const [speed, setSpeed] = useState<number>(1);
  const [fps, setFps] = useState<number | null>(null);
  const [cropPreset, setCropPreset] = useState<CropPreset | null>(null);
  const [padding, setPadding] = useState(false);
  const [reverse, setReverse] = useState(false);

  // ── Tab 3: Audio ──────────────────────────────────────────────────────────
  const [mute, setMute] = useState(false);
  const [volume, setVolume] = useState(100);
  const [extractAudioFormat, setExtractAudioFormat] = useState<"mp3" | "wav" | null>(null);
  const [audioFadeIn, setAudioFadeIn] = useState(0);
  const [audioFadeOut, setAudioFadeOut] = useState(0);
  const [normalizeAudio, setNormalizeAudio] = useState(false);
  const [replaceAudioFile, setReplaceAudioFile] = useState<File | null>(null);
  const audioInputRef = useRef<HTMLInputElement>(null);

  // ── Tab 4: Compress ───────────────────────────────────────────────────────
  const [crf, setCrf] = useState(28);
  const [preset, setPreset] = useState("fast");
  const [resolution, setResolution] = useState<"original" | "2160p" | "1080p" | "720p" | "480p" | "360p" | "custom">("original");
  const [customWidth, setCustomWidth] = useState(1280);
  const [customHeight, setCustomHeight] = useState(720);

  // ── Tab 5: Convert ────────────────────────────────────────────────────────
  const [outputFormat, setOutputFormat] = useState<"mp4" | "webm" | "mkv" | "avi" | "gif">("mp4");
  const [gifFps, setGifFps] = useState(10);
  const [gifWidth, setGifWidth] = useState(480);
  const [videoCodec, setVideoCodec] = useState<"libx264" | "libvpx-vp9">("libx264");
  const [audioCodec, setAudioCodec] = useState<"aac" | "libopus" | "libmp3lame">("aac");

  // ── Tab 6: Extras ─────────────────────────────────────────────────────────
  const [extraOp, setExtraOp] = useState<ExtraOp>("extract-frame");
  const [extractFrameTime, setExtractFrameTime] = useState(0);
  const [extractFrameFormat, setExtractFrameFormat] = useState<"jpg" | "png">("jpg");
  const [gifStart, setGifStart] = useState(0);
  const [gifEnd, setGifEnd] = useState(5);
  const [mergeFiles, setMergeFiles] = useState<File[]>([]);
  const [watermarkFile, setWatermarkFile] = useState<File | null>(null);
  const [watermarkPosition, setWatermarkPosition] = useState<"top-left" | "top-right" | "bottom-left" | "bottom-right" | "center">("bottom-right");
  const [watermarkOpacity, setWatermarkOpacity] = useState(80);
  const [fadeInDuration, setFadeInDuration] = useState(1);
  const [fadeOutDuration, setFadeOutDuration] = useState(1);
  const [loopCount, setLoopCount] = useState(3);
  const [removeMetadata, setRemoveMetadata] = useState(false);
  const [subtitleFile, setSubtitleFile] = useState<File | null>(null);
  const mergeInputRef = useRef<HTMLInputElement>(null);
  const watermarkInputRef = useRef<HTMLInputElement>(null);
  const subtitleInputRef = useRef<HTMLInputElement>(null);

  // ── Result ────────────────────────────────────────────────────────────────
  const [resultUrl, setResultUrl] = useState<string | null>(null);
  const resultUrlRef = useRef<string | null>(null);
  const [resultSize, setResultSize] = useState(0);
  const [resultName, setResultName] = useState("");

  // ── Cleanup ───────────────────────────────────────────────────────────────
  useEffect(() => {
    return () => {
      if (videoUrlRef.current) URL.revokeObjectURL(videoUrlRef.current);
      if (resultUrlRef.current) URL.revokeObjectURL(resultUrlRef.current);
      if (ffmpegRef.current) {
        try { ffmpegRef.current.terminate(); } catch { /* ignore */ }
      }
    };
  }, []);

  const setVideoUrlSafe = (url: string) => {
    if (videoUrlRef.current) URL.revokeObjectURL(videoUrlRef.current);
    videoUrlRef.current = url;
    setVideoUrl(url);
  };

  const setResultUrlSafe = (url: string | null) => {
    if (resultUrlRef.current) URL.revokeObjectURL(resultUrlRef.current);
    resultUrlRef.current = url;
    setResultUrl(url);
  };

  // ── File loading ──────────────────────────────────────────────────────────
  const loadFile = useCallback((f: File) => {
    if (f.size > 500 * 1024 * 1024) {
      setError(isEs ? "El archivo supera el límite de 500 MB." : "File exceeds the 500 MB limit.");
      return;
    }
    setError(null);
    setResultUrlSafe(null);
    setResultSize(0);
    setResultName("");

    const url = URL.createObjectURL(f);
    setVideoUrlSafe(url);
    setFile(f);

    const vid = document.createElement("video");
    vid.preload = "metadata";
    vid.onloadedmetadata = () => {
      const info: VideoInfo = {
        name: f.name,
        size: f.size,
        width: vid.videoWidth,
        height: vid.videoHeight,
        duration: vid.duration,
      };
      setVideoInfo(info);
      setTrimEnd(Math.floor(vid.duration));
      setGifEnd(Math.min(5, Math.floor(vid.duration)));
      URL.revokeObjectURL(vid.src);
    };
    vid.src = url;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isEs]);

  const handleFileInput = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (f) loadFile(f);
    e.target.value = "";
  }, [loadFile]);

  const handleDrop = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const f = e.dataTransfer.files[0];
    if (f) loadFile(f);
  }, [loadFile]);

  const resetFile = useCallback(() => {
    setFile(null);
    setVideoUrlSafe("");
    setVideoInfo(null);
    setResultUrlSafe(null);
    setError(null);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── FFmpeg loader ─────────────────────────────────────────────────────────
  const loadFFmpeg = useCallback(async () => {
    if (ffmpegLoaded) return;
    setFfmpegLoading(true);
    try {
      const { FFmpeg: FFmpegClass } = await import("@ffmpeg/ffmpeg");
      const { toBlobURL } = await import("@ffmpeg/util");
      const ff = new FFmpegClass();
      ff.on("progress", ({ progress: p }: { progress: number }) => {
        setProgress(Math.round(Math.min(p, 1) * 100));
      });
      const base = "https://unpkg.com/@ffmpeg/core@0.12.10/dist/umd";
      await ff.load({
        coreURL: await toBlobURL(`${base}/ffmpeg-core.js`, "text/javascript"),
        wasmURL: await toBlobURL(`${base}/ffmpeg-core.wasm`, "application/wasm"),
      });
      ffmpegRef.current = ff;
      setFfmpegLoaded(true);
    } catch {
      setError(isEs ? "Error al cargar FFmpeg. Comprueba tu conexión a internet." : "Error loading FFmpeg. Check your internet connection.");
      throw new Error("FFmpeg load failed");
    } finally {
      setFfmpegLoading(false);
    }
  }, [ffmpegLoaded, isEs]);

  // ── processVideo ──────────────────────────────────────────────────────────
  const processVideo = useCallback(async () => {
    if (!file || !videoInfo) return;

    if (reverse && file.size > 50 * 1024 * 1024) {
      if (!window.confirm(
        isEs
          ? "El vídeo supera 50 MB. La inversión cargará todo en memoria y puede ser lenta. ¿Continuar?"
          : "Video exceeds 50 MB. Reversing loads everything into memory and may be slow. Continue?"
      )) return;
    }

    setError(null);
    setResultUrlSafe(null);
    setProcessing(true);
    setProgress(0);

    try {
      if (!ffmpegLoaded) await loadFFmpeg();

      const ff = ffmpegRef.current!;
      const { fetchFile } = await import("@ffmpeg/util");

      // Write main input
      await ff.writeFile("input", await fetchFile(file));

      const state: BuildState = {
        tab: activeTab, extraOp,
        trimEnabled,
        duration: videoInfo.duration,
        trimStart, trimEnd, trimMode,
        rotation, flipH, flipV, speed, fps,
        cropPreset, padding, reverse,
        mute, volume, extractAudioFormat,
        audioFadeIn, audioFadeOut, normalizeAudio, replaceAudioFile,
        crf, preset, resolution, customWidth, customHeight,
        outputFormat, gifFps, gifWidth, videoCodec, audioCodec,
        extractFrameTime, extractFrameFormat,
        gifStart, gifEnd, mergeFiles,
        watermarkFile, watermarkPosition, watermarkOpacity,
        fadeInDuration, fadeOutDuration,
        loopCount, removeMetadata, subtitleFile,
        videoWidth: videoInfo.width, videoHeight: videoInfo.height,
      };

      // Standalone ops: extract audio, extract frame, gif-segment, merge
      const isStandaloneOp = !!extractAudioFormat
        || (activeTab === "extras" && (extraOp === "extract-frame" || extraOp === "gif-segment" || extraOp === "merge"));

      const result = isStandaloneOp ? buildFFmpegArgs(state) : buildCombinedArgs(state);

      // Write extra inputs
      for (const ei of result.extraInputs) {
        await ff.writeFile(ei.name, await fetchFile(ei.data));
      }

      // ── GIF 2-pass ─────────────────────────────────────────────────────
      if (result.gifMode) {
        const isSegment = isStandaloneOp && activeTab === "extras" && extraOp === "gif-segment";
        // Trim args: from gif-segment op OR from combined trim
        let ssArgs: string[] = [];
        let tArgs: string[] = [];
        if (isSegment) {
          ssArgs = ["-ss", String(gifStart)];
          tArgs = ["-t", String(gifEnd - gifStart)];
        } else if (result.gifTrimStart !== undefined && result.gifTrimDuration !== undefined) {
          ssArgs = ["-ss", String(result.gifTrimStart)];
          tArgs = ["-t", String(result.gifTrimDuration)];
        }
        const fw = gifFps;
        const gw = gifWidth;

        // Pass 1: palette
        await ff.exec([
          ...ssArgs, "-i", "input", ...tArgs,
          "-vf", `fps=${fw},scale=${gw}:-1:flags=lanczos,palettegen`,
          "palette.png",
        ]);
        // Pass 2: apply palette
        await ff.exec([
          ...ssArgs, "-i", "input", "-i", "palette.png", ...tArgs,
          "-filter_complex", `fps=${fw},scale=${gw}:-1:flags=lanczos[x];[x][1:v]paletteuse`,
          "output.gif",
        ]);

        const data = await ff.readFile("output.gif") as unknown as Uint8Array<ArrayBuffer>;
        const blob = new Blob([data], { type: "image/gif" });
        const url = URL.createObjectURL(blob);
        setResultUrlSafe(url);
        setResultSize(data.byteLength);
        setResultName(`output_${Date.now()}.gif`);

        try { await ff.deleteFile("input"); } catch { /* ignore */ }
        try { await ff.deleteFile("palette.png"); } catch { /* ignore */ }
        try { await ff.deleteFile("output.gif"); } catch { /* ignore */ }

      // ── Merge ──────────────────────────────────────────────────────────
      } else if (result.mergeMode) {
        if (mergeFiles.length === 0) {
          setError(isEs ? "Añade al menos un vídeo adicional para concatenar." : "Add at least one additional video to concatenate.");
          return;
        }
        const names: string[] = ["input"];
        for (let i = 0; i < mergeFiles.length; i++) {
          const n = `merge_${i}`;
          await ff.writeFile(n, await fetchFile(mergeFiles[i]));
          names.push(n);
        }
        const listContent = names.map(n => `file '${n}'`).join("\n");
        await ff.writeFile("list.txt", new TextEncoder().encode(listContent));

        await ff.exec(["-f", "concat", "-safe", "0", "-i", "list.txt", "-c", "copy", "output.mp4"]);

        const data = await ff.readFile("output.mp4") as unknown as Uint8Array<ArrayBuffer>;
        const blob = new Blob([data], { type: "video/mp4" });
        const url = URL.createObjectURL(blob);
        setResultUrlSafe(url);
        setResultSize(data.byteLength);
        setResultName(`merged_${Date.now()}.mp4`);

        for (const n of names) { try { await ff.deleteFile(n); } catch { /* ignore */ } }
        try { await ff.deleteFile("list.txt"); } catch { /* ignore */ }
        try { await ff.deleteFile("output.mp4"); } catch { /* ignore */ }

      // ── Normal ─────────────────────────────────────────────────────────
      } else {
        await ff.exec(result.args);

        const data = await ff.readFile(result.outputFile) as unknown as Uint8Array<ArrayBuffer>;
        const ext = result.outputFile.split(".").pop() ?? "mp4";
        const mimeMap: Record<string, string> = {
          mp4: "video/mp4", webm: "video/webm", mkv: "video/x-matroska",
          avi: "video/x-msvideo", gif: "image/gif",
          mp3: "audio/mpeg", wav: "audio/wav",
          jpg: "image/jpeg", png: "image/png",
        };
        const blob = new Blob([data], { type: mimeMap[ext] ?? "video/mp4" });
        const url = URL.createObjectURL(blob);
        setResultUrlSafe(url);
        setResultSize(data.byteLength);
        setResultName(`output_${Date.now()}.${ext}`);

        try { await ff.deleteFile("input"); } catch { /* ignore */ }
        for (const ei of result.extraInputs) { try { await ff.deleteFile(ei.name); } catch { /* ignore */ } }
        try { await ff.deleteFile(result.outputFile); } catch { /* ignore */ }
      }

    } catch (e) {
      if (e instanceof Error && e.message === "FFmpeg load failed") return;
      console.error("FFmpeg processing error:", e);
      setError(
        isEs
          ? "Error durante el procesamiento. Comprueba que el formato es compatible o reduce el tamaño del archivo."
          : "Processing error. Check the format is supported or reduce the file size."
      );
    } finally {
      setProcessing(false);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    file, videoInfo, activeTab, extraOp, ffmpegLoaded, loadFFmpeg, isEs,
    trimEnabled, trimStart, trimEnd, trimMode,
    rotation, flipH, flipV, speed, fps, cropPreset, padding, reverse,
    mute, volume, extractAudioFormat, audioFadeIn, audioFadeOut, normalizeAudio, replaceAudioFile,
    crf, preset, resolution, customWidth, customHeight,
    outputFormat, gifFps, gifWidth, videoCodec, audioCodec,
    extractFrameTime, extractFrameFormat, gifStart, gifEnd,
    mergeFiles, watermarkFile, watermarkPosition, watermarkOpacity,
    fadeInDuration, fadeOutDuration, loopCount, removeMetadata, subtitleFile,
  ]);

  // ── UI constants ──────────────────────────────────────────────────────────
  const TABS: { id: Tab; icon: React.ReactNode; labelEs: string; labelEn: string }[] = [
    { id: "trim", icon: <MdContentCut />, labelEs: "Recortar", labelEn: "Trim" },
    { id: "transform", icon: <MdTransform />, labelEs: "Transformar", labelEn: "Transform" },
    { id: "audio", icon: <MdAudiotrack />, labelEs: "Audio", labelEn: "Audio" },
    { id: "compress", icon: <MdCompress />, labelEs: "Comprimir", labelEn: "Compress" },
    { id: "convert", icon: <MdSwapHoriz />, labelEs: "Convertir", labelEn: "Convert" },
    { id: "extras", icon: <MdStar />, labelEs: "Extras", labelEn: "Extras" },
  ];

  const EXTRA_OPS: { id: ExtraOp; labelEs: string; labelEn: string }[] = [
    { id: "extract-frame", labelEs: "Extraer fotograma", labelEn: "Extract frame" },
    { id: "gif-segment", labelEs: "GIF desde segmento", labelEn: "GIF from segment" },
    { id: "merge", labelEs: "Unir vídeos", labelEn: "Merge videos" },
    { id: "watermark", labelEs: "Marca de agua", labelEn: "Watermark" },
    { id: "fade", labelEs: "Fade entrada/salida", labelEn: "Fade in/out" },
    { id: "loop", labelEs: "Loop (repetir)", labelEn: "Loop (repeat)" },
    { id: "metadata", labelEs: "Eliminar metadatos", labelEn: "Remove metadata" },
    { id: "subtitles", labelEs: "Quemar subtítulos", labelEn: "Burn subtitles" },
  ];

  const btnToggle = (active: boolean) =>
    `rounded-lg border px-3 py-2 text-sm font-medium transition-colors ${
      active
        ? "border-primary/50 bg-primary/10 text-primary"
        : "border-border/30 bg-surface/60 text-text-muted hover:text-text"
    }`;

  // ── Upload zone ───────────────────────────────────────────────────────────
  if (!file) {
    return (
      <div className="space-y-4">
        <div
          className="flex min-h-[220px] cursor-pointer flex-col items-center justify-center gap-4 rounded-2xl border-2 border-dashed border-border/40 bg-surface/40 p-10 transition-colors hover:border-primary/50 hover:bg-primary/5"
          onDrop={handleDrop}
          onDragOver={(e) => e.preventDefault()}
          onClick={() => document.getElementById("ve-file-input")?.click()}
        >
          <MdMovie className="text-6xl text-primary/40" />
          <div className="text-center">
            <p className="text-base font-medium text-text-muted">
              {isEs
                ? "Arrastra tu vídeo aquí o haz clic para seleccionar"
                : "Drag your video here or click to select"}
            </p>
            <p className="mt-1.5 text-sm text-text-muted/50">
              MP4, WebM, MOV, AVI, MKV, FLV
              {" · "}
              {isEs ? "Máx 500 MB" : "Max 500 MB"}
            </p>
          </div>
          <div className="flex items-center gap-2 rounded-xl border border-primary/30 bg-primary/10 px-5 py-2.5 text-sm font-semibold text-primary">
            <FiUpload className="text-base" />
            {isEs ? "Seleccionar vídeo" : "Select video"}
          </div>
          <input
            id="ve-file-input"
            type="file"
            accept="video/*"
            className="hidden"
            onChange={handleFileInput}
          />
        </div>
        {error && (
          <div className="flex items-center gap-2 rounded-xl bg-red-500/10 px-4 py-3 text-sm text-red-400">
            <FiAlertTriangle className="shrink-0" />
            {error}
          </div>
        )}
      </div>
    );
  }

  // ── Main editor ───────────────────────────────────────────────────────────
  return (
    <div className="space-y-5">
      {/* Video preview + info */}
      <div className="flex flex-col gap-4 rounded-xl border border-border/20 bg-surface/30 p-4 sm:flex-row sm:items-start sm:gap-5">
        <video
          src={videoUrl}
          controls
          className="max-h-[180px] w-full rounded-lg bg-black sm:w-[260px] sm:shrink-0"
        />
        <div className="flex flex-1 flex-col justify-between gap-3 min-w-0">
          {videoInfo && (
            <div>
              <p className="truncate font-semibold text-white">{videoInfo.name}</p>
              <p className="mt-1 text-sm text-text-muted">
                {videoInfo.width}×{videoInfo.height} · {formatDuration(videoInfo.duration)} · {formatBytes(videoInfo.size)}
              </p>
            </div>
          )}
          {file.size > 100 * 1024 * 1024 && (
            <p className="flex items-center gap-1.5 text-xs text-yellow-400">
              <FiAlertTriangle className="shrink-0" />
              {isEs
                ? "Archivo grande: el procesamiento puede tardar varios minutos."
                : "Large file: processing may take several minutes."}
            </p>
          )}
          <button
            onClick={resetFile}
            className="inline-flex w-fit items-center gap-2 rounded-xl border border-border/30 bg-surface/60 px-4 py-2 text-sm text-text-muted transition-colors hover:border-border/60 hover:text-text"
          >
            <FiRefreshCw className="text-sm" />
            {isEs ? "Cambiar vídeo" : "Change video"}
          </button>
        </div>
      </div>

      {/* Tabs */}
      {(() => {
        const tabActive: Record<Tab, boolean> = {
          trim: trimEnabled,
          transform: rotation !== 0 || flipH || flipV || speed !== 1 || fps !== null || cropPreset !== null || padding || reverse,
          audio: mute || volume !== 100 || !!extractAudioFormat || audioFadeIn > 0 || audioFadeOut > 0 || normalizeAudio || !!replaceAudioFile,
          compress: crf !== 28 || preset !== "fast" || resolution !== "original",
          convert: outputFormat !== "mp4" || videoCodec !== "libx264" || audioCodec !== "aac",
          extras: !!watermarkFile || fadeInDuration > 0 || fadeOutDuration > 0 || loopCount > 1 || removeMetadata || !!subtitleFile,
        };
        return (
          <div className="overflow-x-auto">
            <div className="flex min-w-max gap-0.5 border-b border-border/20">
              {TABS.map((t) => (
                <button
                  key={t.id}
                  onClick={() => { setActiveTab(t.id); setResultUrlSafe(null); setError(null); }}
                  className={`relative flex items-center gap-1.5 rounded-t-lg px-4 py-2.5 text-sm font-medium transition-colors ${
                    activeTab === t.id
                      ? "border border-b-background border-border/20 bg-surface/60 text-primary"
                      : "text-text-muted hover:text-text"
                  }`}
                >
                  <span className="text-base">{t.icon}</span>
                  {isEs ? t.labelEs : t.labelEn}
                  {tabActive[t.id] && (
                    <span className="ml-0.5 h-1.5 w-1.5 rounded-full bg-primary" />
                  )}
                </button>
              ))}
            </div>
          </div>
        );
      })()}

      {/* Tab content */}
      <div className="rounded-xl border border-border/20 bg-surface/30 p-5">

        {/* ── Trim ─────────────────────────────────────────────────────── */}
        {activeTab === "trim" && (
          <div className="space-y-5">
            <div className="flex items-center justify-between">
              <button onClick={() => setTrimEnabled(!trimEnabled)} className={btnToggle(trimEnabled)}>
                ✂️ {isEs ? (trimEnabled ? "Recorte activado" : "Activar recorte") : (trimEnabled ? "Trim enabled" : "Enable trim")}
              </button>
              {!trimEnabled && (
                <p className="text-xs text-text-muted/50">
                  {isEs ? "Activa el recorte para seleccionar el segmento a conservar." : "Enable trim to select which segment to keep."}
                </p>
              )}
            </div>
            {videoInfo && trimEnabled && (
              <>
                <div className="space-y-2">
                  <div className="flex justify-between text-xs text-text-muted">
                    <span>{isEs ? "Inicio" : "Start"}: {formatDuration(trimStart)}</span>
                    <span>{isEs ? "Fin" : "End"}: {formatDuration(trimEnd)}</span>
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs text-text-muted/70">{isEs ? "Posición de inicio" : "Start position"}</label>
                    <input
                      type="range" min="0" max={videoInfo.duration} step="0.1" value={trimStart}
                      onChange={(e) => setTrimStart(Math.min(parseFloat(e.target.value), trimEnd - 0.1))}
                      className="w-full accent-primary"
                    />
                    <label className="text-xs text-text-muted/70">{isEs ? "Posición de fin" : "End position"}</label>
                    <input
                      type="range" min="0" max={videoInfo.duration} step="0.1" value={trimEnd}
                      onChange={(e) => setTrimEnd(Math.max(parseFloat(e.target.value), trimStart + 0.1))}
                      className="w-full accent-primary"
                    />
                  </div>
                  <div className="flex gap-4">
                    <div className="flex-1">
                      <label className="mb-1 block text-xs text-text-muted">{isEs ? "Inicio (s)" : "Start (s)"}</label>
                      <input
                        type="number" min="0" max={videoInfo.duration} step="0.1" value={trimStart}
                        onChange={(e) => setTrimStart(parseFloat(e.target.value) || 0)}
                        className="w-full rounded-lg border border-border/30 bg-surface/60 px-3 py-2 text-sm text-text"
                      />
                    </div>
                    <div className="flex-1">
                      <label className="mb-1 block text-xs text-text-muted">{isEs ? "Fin (s)" : "End (s)"}</label>
                      <input
                        type="number" min="0" max={videoInfo.duration} step="0.1" value={trimEnd}
                        onChange={(e) => setTrimEnd(parseFloat(e.target.value) || 0)}
                        className="w-full rounded-lg border border-border/30 bg-surface/60 px-3 py-2 text-sm text-text"
                      />
                    </div>
                  </div>
                  <p className="text-xs text-text-muted/60">
                    {isEs ? "Duración del segmento:" : "Segment duration:"}{" "}
                    <span className="text-primary">{formatDuration(Math.max(0, trimEnd - trimStart))}</span>
                  </p>
                </div>
              </>
            )}
            {trimEnabled && <div>
              <label className="mb-2 block text-sm font-medium text-text-muted">
                {isEs ? "Modo de corte" : "Cut mode"}
              </label>
              <div className="flex flex-wrap gap-2">
                {(["copy", "reencode"] as const).map((m) => (
                  <button key={m} onClick={() => setTrimMode(m)} className={btnToggle(trimMode === m)}>
                    {m === "copy"
                      ? (isEs ? "Copia rápida (keyframes)" : "Fast copy (keyframes)")
                      : (isEs ? "Preciso (re-encode)" : "Precise (re-encode)")}
                  </button>
                ))}
              </div>
              <p className="mt-2 text-xs text-text-muted/50">
                {trimMode === "copy"
                  ? (isEs ? "Sin re-encode: más rápido, corte puede variar ±1s" : "No re-encode: faster, cut may vary ±1s")
                  : (isEs ? "Re-encode: corte exacto al fotograma, más lento" : "Re-encode: frame-accurate cut, slower")}
              </p>
            </div>}
          </div>
        )}

        {/* ── Transform ────────────────────────────────────────────────── */}
        {activeTab === "transform" && (
          <div className="space-y-5">
            <div>
              <label className="mb-2 block text-sm font-medium text-text-muted">{isEs ? "Rotar" : "Rotate"}</label>
              <div className="flex flex-wrap gap-2">
                {([0, 90, 180, 270] as const).map((r) => (
                  <button key={r} onClick={() => setRotation(r)} className={btnToggle(rotation === r)}>
                    {r}°{r === 90 ? " CW" : r === 270 ? " CCW" : ""}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="mb-2 block text-sm font-medium text-text-muted">{isEs ? "Voltear" : "Flip"}</label>
              <div className="flex gap-2">
                <button onClick={() => setFlipH(!flipH)} className={btnToggle(flipH)}>↔ {isEs ? "Horizontal" : "Horizontal"}</button>
                <button onClick={() => setFlipV(!flipV)} className={btnToggle(flipV)}>↕ {isEs ? "Vertical" : "Vertical"}</button>
              </div>
            </div>
            <div>
              <label className="mb-2 block text-sm font-medium text-text-muted">{isEs ? "Velocidad" : "Speed"}</label>
              <div className="flex flex-wrap gap-2">
                {[0.25, 0.5, 0.75, 1, 1.5, 2, 4].map((s) => (
                  <button key={s} onClick={() => setSpeed(s)} className={btnToggle(speed === s)}>
                    ×{s}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="mb-2 block text-sm font-medium text-text-muted">FPS</label>
              <div className="flex flex-wrap gap-2">
                <button onClick={() => setFps(null)} className={btnToggle(fps === null)}>
                  {isEs ? "Original" : "Original"}
                </button>
                {[24, 30, 60].map((f) => (
                  <button key={f} onClick={() => setFps(f)} className={btnToggle(fps === f)}>{f} fps</button>
                ))}
              </div>
            </div>
            <div>
              <label className="mb-2 block text-sm font-medium text-text-muted">{isEs ? "Recorte de área (crop)" : "Crop area"}</label>
              <div className="flex flex-wrap gap-2">
                <button onClick={() => setCropPreset(null)} className={btnToggle(cropPreset === null)}>
                  {isEs ? "Sin recorte" : "No crop"}
                </button>
                {(["16:9", "9:16", "4:3", "1:1"] as CropPreset[]).map((p) => (
                  <button key={p} onClick={() => setCropPreset(p)} className={btnToggle(cropPreset === p)}>{p}</button>
                ))}
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button onClick={() => setPadding(!padding)} className={btnToggle(padding)}>
                {isEs ? "Añadir letterbox (16:9)" : "Add letterbox (16:9)"}
              </button>
              <button onClick={() => setReverse(!reverse)} className={btnToggle(reverse)}>
                {isEs ? "⟵ Invertir vídeo (reverse)" : "⟵ Reverse video"}
              </button>
            </div>
            {reverse && (
              <p className="text-xs text-yellow-400/80">
                {isEs
                  ? "Aviso: el reverse carga el vídeo entero en memoria. Archivos grandes (>50 MB) pueden ser lentos."
                  : "Warning: reverse loads the full video into memory. Large files (>50 MB) may be slow."}
              </p>
            )}
          </div>
        )}

        {/* ── Audio ────────────────────────────────────────────────────── */}
        {activeTab === "audio" && (
          <div className="space-y-5">
            <button onClick={() => { setMute(!mute); if (!mute) setExtractAudioFormat(null); }} className={btnToggle(mute)}>
              {isEs ? "🔇 Silenciar (quitar audio)" : "🔇 Mute (remove audio)"}
            </button>
            {!mute && (
              <>
                <div>
                  <label className="mb-1.5 flex items-center justify-between text-sm font-medium text-text-muted">
                    <span>{isEs ? "Volumen" : "Volume"}</span>
                    <span className="text-primary">{volume}%</span>
                  </label>
                  <input
                    type="range" min="0" max="200" value={volume}
                    onChange={(e) => setVolume(parseInt(e.target.value))}
                    className="w-full accent-primary"
                  />
                  <div className="mt-1 flex justify-between text-xs text-text-muted/40">
                    <span>0%</span><span>100%</span><span>200%</span>
                  </div>
                </div>
                <div>
                  <label className="mb-2 block text-sm font-medium text-text-muted">
                    {isEs ? "Extraer audio como" : "Extract audio as"}
                  </label>
                  <div className="flex gap-2">
                    <button onClick={() => setExtractAudioFormat(null)} className={btnToggle(extractAudioFormat === null)}>
                      {isEs ? "No extraer" : "Keep in video"}
                    </button>
                    {(["mp3", "wav"] as const).map((f) => (
                      <button key={f} onClick={() => setExtractAudioFormat(f)} className={btnToggle(extractAudioFormat === f)}>
                        → {f.toUpperCase()}
                      </button>
                    ))}
                  </div>
                </div>
                {!extractAudioFormat && (
                  <>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="mb-1 flex justify-between text-sm text-text-muted">
                          <span>{isEs ? "Fade in audio" : "Audio fade in"}</span>
                          <span>{audioFadeIn}s</span>
                        </label>
                        <input type="range" min="0" max="10" step="0.5" value={audioFadeIn}
                          onChange={(e) => setAudioFadeIn(parseFloat(e.target.value))} className="w-full accent-primary" />
                      </div>
                      <div>
                        <label className="mb-1 flex justify-between text-sm text-text-muted">
                          <span>{isEs ? "Fade out audio" : "Audio fade out"}</span>
                          <span>{audioFadeOut}s</span>
                        </label>
                        <input type="range" min="0" max="10" step="0.5" value={audioFadeOut}
                          onChange={(e) => setAudioFadeOut(parseFloat(e.target.value))} className="w-full accent-primary" />
                      </div>
                    </div>
                    <button onClick={() => setNormalizeAudio(!normalizeAudio)} className={btnToggle(normalizeAudio)}>
                      {isEs ? "Normalizar audio (EBU R128)" : "Normalize audio (EBU R128)"}
                    </button>
                    <div>
                      <label className="mb-2 block text-sm font-medium text-text-muted">
                        {isEs ? "Reemplazar audio" : "Replace audio"}
                      </label>
                      <div className="flex items-center gap-3">
                        <button
                          onClick={() => audioInputRef.current?.click()}
                          className="rounded-lg border border-border/30 bg-surface/60 px-3 py-2 text-sm text-text-muted hover:text-text"
                        >
                          {replaceAudioFile ? replaceAudioFile.name : (isEs ? "Seleccionar archivo de audio" : "Select audio file")}
                        </button>
                        {replaceAudioFile && (
                          <button onClick={() => setReplaceAudioFile(null)} className="text-text-muted/50 hover:text-red-400">
                            <FiX />
                          </button>
                        )}
                        <input ref={audioInputRef} type="file" accept="audio/*" className="hidden"
                          onChange={(e) => { const f = e.target.files?.[0]; if (f) setReplaceAudioFile(f); e.target.value = ""; }} />
                      </div>
                    </div>
                  </>
                )}
              </>
            )}
          </div>
        )}

        {/* ── Compress ─────────────────────────────────────────────────── */}
        {activeTab === "compress" && (
          <div className="space-y-5">
            <div>
              <label className="mb-1.5 flex items-center justify-between text-sm font-medium text-text-muted">
                <span>{isEs ? "Calidad CRF" : "CRF Quality"}</span>
                <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs text-primary">
                  {crf <= 22 ? (isEs ? "Alta" : "High") : crf <= 28 ? (isEs ? "Media" : "Medium") : (isEs ? "Baja" : "Low")} — CRF {crf}
                </span>
              </label>
              <input
                type="range" min="18" max="35" value={crf}
                onChange={(e) => setCrf(parseInt(e.target.value))}
                className="w-full accent-primary"
              />
              <div className="mt-1 flex justify-between text-xs text-text-muted/40">
                <span>18 ({isEs ? "mejor calidad" : "best quality"})</span>
                <span>35 ({isEs ? "más compresión" : "more compression"})</span>
              </div>
            </div>
            <div>
              <label className="mb-2 block text-sm font-medium text-text-muted">
                {isEs ? "Velocidad de codificación" : "Encoding speed"}
              </label>
              <div className="flex flex-wrap gap-2">
                {["ultrafast", "superfast", "fast", "medium", "slow"].map((p) => (
                  <button key={p} onClick={() => setPreset(p)} className={btnToggle(preset === p)}>{p}</button>
                ))}
              </div>
              <p className="mt-1.5 text-xs text-text-muted/50">
                {isEs
                  ? "Más lento = mejor compresión (mismo CRF)"
                  : "Slower = better compression (same CRF)"}
              </p>
            </div>
            <div>
              <label className="mb-2 block text-sm font-medium text-text-muted">
                {isEs ? "Resolución de salida" : "Output resolution"}
              </label>
              <div className="flex flex-wrap gap-2">
                {(["original", "2160p", "1080p", "720p", "480p", "360p", "custom"] as const).map((r) => (
                  <button key={r} onClick={() => setResolution(r)} className={btnToggle(resolution === r)}>
                    {r === "original" ? (isEs ? "Original" : "Original") : r}
                  </button>
                ))}
              </div>
            </div>
            {resolution === "custom" && (
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="mb-1 block text-xs text-text-muted">{isEs ? "Ancho (px)" : "Width (px)"}</label>
                  <input type="number" min="2" step="2" value={customWidth}
                    onChange={(e) => setCustomWidth(parseInt(e.target.value) || 2)}
                    className="w-full rounded-lg border border-border/30 bg-surface/60 px-3 py-2 text-sm text-text" />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-text-muted">{isEs ? "Alto (px)" : "Height (px)"}</label>
                  <input type="number" min="2" step="2" value={customHeight}
                    onChange={(e) => setCustomHeight(parseInt(e.target.value) || 2)}
                    className="w-full rounded-lg border border-border/30 bg-surface/60 px-3 py-2 text-sm text-text" />
                </div>
              </div>
            )}
            {videoInfo && (
              <p className="text-xs text-text-muted/60">
                {isEs ? "Tamaño original:" : "Original size:"} {formatBytes(videoInfo.size)}
              </p>
            )}
          </div>
        )}

        {/* ── Convert ──────────────────────────────────────────────────── */}
        {activeTab === "convert" && (
          <div className="space-y-5">
            <div>
              <label className="mb-2 block text-sm font-medium text-text-muted">
                {isEs ? "Formato de salida" : "Output format"}
              </label>
              <div className="flex flex-wrap gap-2">
                {(["mp4", "webm", "mkv", "avi", "gif"] as const).map((f) => (
                  <button key={f} onClick={() => setOutputFormat(f)} className={btnToggle(outputFormat === f)}>
                    {f.toUpperCase()}
                  </button>
                ))}
              </div>
            </div>
            {outputFormat === "gif" && (
              <div className="space-y-4 rounded-xl border border-border/20 bg-surface/20 p-4">
                <p className="text-sm font-medium text-text-muted">GIF {isEs ? "opciones" : "options"}</p>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="mb-1 flex justify-between text-xs text-text-muted">
                      <span>FPS</span><span className="text-primary">{gifFps}</span>
                    </label>
                    <input type="range" min="5" max="30" value={gifFps}
                      onChange={(e) => setGifFps(parseInt(e.target.value))} className="w-full accent-primary" />
                  </div>
                  <div>
                    <label className="mb-1 flex justify-between text-xs text-text-muted">
                      <span>{isEs ? "Ancho" : "Width"}</span><span className="text-primary">{gifWidth}px</span>
                    </label>
                    <input type="range" min="120" max="1280" step="40" value={gifWidth}
                      onChange={(e) => setGifWidth(parseInt(e.target.value))} className="w-full accent-primary" />
                  </div>
                </div>
                <p className="text-xs text-text-muted/50">
                  {isEs ? "2-pass con paleta optimizada — máxima calidad" : "2-pass with optimised palette — maximum quality"}
                </p>
              </div>
            )}
            {outputFormat !== "gif" && outputFormat !== "webm" && (
              <>
                <div>
                  <label className="mb-2 block text-sm font-medium text-text-muted">
                    {isEs ? "Codec de vídeo" : "Video codec"}
                  </label>
                  <div className="flex gap-2">
                    {(["libx264", "libvpx-vp9"] as const).map((c) => (
                      <button key={c} onClick={() => setVideoCodec(c)} className={btnToggle(videoCodec === c)}>
                        {c === "libx264" ? "H.264" : "VP9"}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="mb-2 block text-sm font-medium text-text-muted">
                    {isEs ? "Codec de audio" : "Audio codec"}
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {(["aac", "libopus", "libmp3lame"] as const).map((c) => (
                      <button key={c} onClick={() => setAudioCodec(c)} className={btnToggle(audioCodec === c)}>
                        {c === "aac" ? "AAC" : c === "libopus" ? "Opus" : "MP3"}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}
            {outputFormat === "webm" && (
              <p className="text-xs text-text-muted/60">
                {isEs ? "WebM usa VP9 + Opus automáticamente." : "WebM uses VP9 + Opus automatically."}
              </p>
            )}
          </div>
        )}

        {/* ── Extras ───────────────────────────────────────────────────── */}
        {activeTab === "extras" && (
          <div className="space-y-5">
            {/* Sub-op selector */}
            <div>
              <label className="mb-2 block text-sm font-medium text-text-muted">
                {isEs ? "Operación" : "Operation"}
              </label>
              <div className="flex flex-wrap gap-2">
                {EXTRA_OPS.map((op) => (
                  <button key={op.id} onClick={() => setExtraOp(op.id)} className={btnToggle(extraOp === op.id)}>
                    {isEs ? op.labelEs : op.labelEn}
                  </button>
                ))}
              </div>
            </div>

            {/* Extract frame */}
            {extraOp === "extract-frame" && (
              <div className="space-y-3 rounded-xl border border-border/20 bg-surface/20 p-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="mb-1 flex justify-between text-sm text-text-muted">
                      <span>{isEs ? "Tiempo (s)" : "Time (s)"}</span>
                      <span className="text-primary">{extractFrameTime.toFixed(1)}s</span>
                    </label>
                    <input type="range" min="0" max={videoInfo?.duration ?? 0} step="0.1" value={extractFrameTime}
                      onChange={(e) => setExtractFrameTime(parseFloat(e.target.value))} className="w-full accent-primary" />
                  </div>
                  <div>
                    <label className="mb-1 block text-sm text-text-muted">{isEs ? "Formato" : "Format"}</label>
                    <div className="flex gap-2">
                      {(["jpg", "png"] as const).map((f) => (
                        <button key={f} onClick={() => setExtractFrameFormat(f)} className={`${btnToggle(extractFrameFormat === f)} flex-1`}>
                          {f.toUpperCase()}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* GIF from segment */}
            {extraOp === "gif-segment" && (
              <div className="space-y-4 rounded-xl border border-border/20 bg-surface/20 p-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="mb-1 flex justify-between text-sm text-text-muted">
                      <span>{isEs ? "Inicio (s)" : "Start (s)"}</span>
                      <span className="text-primary">{gifStart.toFixed(1)}s</span>
                    </label>
                    <input type="range" min="0" max={videoInfo?.duration ?? 0} step="0.1" value={gifStart}
                      onChange={(e) => setGifStart(parseFloat(e.target.value))} className="w-full accent-primary" />
                  </div>
                  <div>
                    <label className="mb-1 flex justify-between text-sm text-text-muted">
                      <span>{isEs ? "Fin (s)" : "End (s)"}</span>
                      <span className="text-primary">{gifEnd.toFixed(1)}s</span>
                    </label>
                    <input type="range" min="0" max={videoInfo?.duration ?? 0} step="0.1" value={gifEnd}
                      onChange={(e) => setGifEnd(parseFloat(e.target.value))} className="w-full accent-primary" />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="mb-1 flex justify-between text-xs text-text-muted">
                      <span>FPS</span><span className="text-primary">{gifFps}</span>
                    </label>
                    <input type="range" min="5" max="30" value={gifFps}
                      onChange={(e) => setGifFps(parseInt(e.target.value))} className="w-full accent-primary" />
                  </div>
                  <div>
                    <label className="mb-1 flex justify-between text-xs text-text-muted">
                      <span>{isEs ? "Ancho" : "Width"}</span><span className="text-primary">{gifWidth}px</span>
                    </label>
                    <input type="range" min="120" max="800" step="40" value={gifWidth}
                      onChange={(e) => setGifWidth(parseInt(e.target.value))} className="w-full accent-primary" />
                  </div>
                </div>
                <p className="text-xs text-text-muted/50">
                  {isEs ? "Duración del GIF:" : "GIF duration:"}{" "}
                  <span className="text-primary">{formatDuration(Math.max(0, gifEnd - gifStart))}</span>
                </p>
              </div>
            )}

            {/* Merge */}
            {extraOp === "merge" && (
              <div className="space-y-3 rounded-xl border border-border/20 bg-surface/20 p-4">
                <p className="text-xs text-text-muted/70">
                  {isEs
                    ? "El vídeo principal irá primero. Añade más vídeos para concatenar (deben tener el mismo codec)."
                    : "The main video goes first. Add more videos to concatenate (must have the same codec)."}
                </p>
                <div className="flex gap-2">
                  <button onClick={() => mergeInputRef.current?.click()}
                    className="flex items-center gap-2 rounded-lg border border-border/30 bg-surface/60 px-3 py-2 text-sm text-text-muted hover:text-text">
                    <FiPlus className="text-sm" />
                    {isEs ? "Añadir vídeos" : "Add videos"}
                  </button>
                  {mergeFiles.length > 0 && (
                    <button onClick={() => setMergeFiles([])}
                      className="flex items-center gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-400">
                      <FiTrash2 className="text-sm" />
                      {isEs ? "Limpiar" : "Clear"}
                    </button>
                  )}
                  <input ref={mergeInputRef} type="file" accept="video/*" multiple className="hidden"
                    onChange={(e) => { if (e.target.files) setMergeFiles(prev => [...prev, ...Array.from(e.target.files!)]); e.target.value = ""; }} />
                </div>
                {mergeFiles.length > 0 && (
                  <div className="space-y-1">
                    {mergeFiles.map((f, i) => (
                      <div key={i} className="flex items-center justify-between rounded-lg bg-surface/40 px-3 py-1.5">
                        <span className="text-xs text-text-muted/80 truncate">{f.name}</span>
                        <button onClick={() => setMergeFiles(prev => prev.filter((_, j) => j !== i))}
                          className="ml-2 text-text-muted/40 hover:text-red-400 shrink-0"><FiX className="text-xs" /></button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Watermark */}
            {extraOp === "watermark" && (
              <div className="space-y-4 rounded-xl border border-border/20 bg-surface/20 p-4">
                <div className="flex items-center gap-3">
                  <button onClick={() => watermarkInputRef.current?.click()}
                    className="rounded-lg border border-border/30 bg-surface/60 px-3 py-2 text-sm text-text-muted hover:text-text">
                    {watermarkFile ? watermarkFile.name : (isEs ? "Subir imagen PNG" : "Upload PNG image")}
                  </button>
                  {watermarkFile && (
                    <button onClick={() => setWatermarkFile(null)} className="text-text-muted/40 hover:text-red-400"><FiX /></button>
                  )}
                  <input ref={watermarkInputRef} type="file" accept="image/*" className="hidden"
                    onChange={(e) => { const f = e.target.files?.[0]; if (f) setWatermarkFile(f); e.target.value = ""; }} />
                </div>
                {watermarkFile && (
                  <>
                    <div>
                      <label className="mb-2 block text-xs text-text-muted">{isEs ? "Posición" : "Position"}</label>
                      <div className="flex flex-wrap gap-2">
                        {(["top-left", "top-right", "bottom-left", "bottom-right", "center"] as const).map((p) => (
                          <button key={p} onClick={() => setWatermarkPosition(p)} className={btnToggle(watermarkPosition === p)}>
                            {p}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div>
                      <label className="mb-1 flex justify-between text-xs text-text-muted">
                        <span>{isEs ? "Opacidad" : "Opacity"}</span>
                        <span className="text-primary">{watermarkOpacity}%</span>
                      </label>
                      <input type="range" min="10" max="100" value={watermarkOpacity}
                        onChange={(e) => setWatermarkOpacity(parseInt(e.target.value))} className="w-full accent-primary" />
                    </div>
                  </>
                )}
              </div>
            )}

            {/* Fade */}
            {extraOp === "fade" && (
              <div className="space-y-4 rounded-xl border border-border/20 bg-surface/20 p-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="mb-1 flex justify-between text-sm text-text-muted">
                      <span>Fade in</span><span className="text-primary">{fadeInDuration}s</span>
                    </label>
                    <input type="range" min="0" max="10" step="0.5" value={fadeInDuration}
                      onChange={(e) => setFadeInDuration(parseFloat(e.target.value))} className="w-full accent-primary" />
                  </div>
                  <div>
                    <label className="mb-1 flex justify-between text-sm text-text-muted">
                      <span>Fade out</span><span className="text-primary">{fadeOutDuration}s</span>
                    </label>
                    <input type="range" min="0" max="10" step="0.5" value={fadeOutDuration}
                      onChange={(e) => setFadeOutDuration(parseFloat(e.target.value))} className="w-full accent-primary" />
                  </div>
                </div>
                <p className="text-xs text-text-muted/50">
                  {isEs ? "Aplica fade de vídeo y audio simultáneamente." : "Applies video and audio fade simultaneously."}
                </p>
              </div>
            )}

            {/* Loop */}
            {extraOp === "loop" && (
              <div className="space-y-3 rounded-xl border border-border/20 bg-surface/20 p-4">
                <div>
                  <label className="mb-1.5 block text-sm text-text-muted">
                    {isEs ? "Número de repeticiones totales" : "Total number of repetitions"}
                  </label>
                  <input
                    type="number" min="2" max="100" value={loopCount}
                    onChange={(e) => setLoopCount(Math.max(2, parseInt(e.target.value) || 2))}
                    className="w-28 rounded-lg border border-border/30 bg-surface/60 px-3 py-2 text-sm text-text"
                  />
                  <p className="mt-1.5 text-xs text-text-muted/50">
                    {isEs ? `El vídeo se repetirá ${loopCount} veces en el archivo final.` : `The video will loop ${loopCount} times in the output.`}
                  </p>
                </div>
              </div>
            )}

            {/* Remove metadata */}
            {extraOp === "metadata" && (
              <div className="rounded-xl border border-border/20 bg-surface/20 p-4">
                <p className="text-sm text-text-muted">
                  {isEs
                    ? "Elimina todos los metadatos del vídeo (título, autor, GPS, fecha, cámara…) para proteger tu privacidad. El vídeo se copia sin re-encode."
                    : "Removes all metadata from the video (title, author, GPS, date, camera…) to protect your privacy. Video is copied without re-encoding."}
                </p>
                <div className="mt-3">
                  <button onClick={() => setRemoveMetadata(!removeMetadata)} className={btnToggle(removeMetadata)}>
                    {isEs ? "✓ Eliminar metadatos al procesar" : "✓ Remove metadata on process"}
                  </button>
                </div>
              </div>
            )}

            {/* Subtitles */}
            {extraOp === "subtitles" && (
              <div className="space-y-3 rounded-xl border border-border/20 bg-surface/20 p-4">
                <p className="text-xs text-text-muted/70">
                  {isEs
                    ? "Sube un archivo .srt para quemar los subtítulos en el vídeo (hardcoded). Los subtítulos quedarán grabados permanentemente."
                    : "Upload a .srt file to burn subtitles into the video (hardcoded). Subtitles will be permanently embedded."}
                </p>
                <div className="flex items-center gap-3">
                  <button onClick={() => subtitleInputRef.current?.click()}
                    className="rounded-lg border border-border/30 bg-surface/60 px-3 py-2 text-sm text-text-muted hover:text-text">
                    {subtitleFile ? subtitleFile.name : (isEs ? "Subir archivo .srt" : "Upload .srt file")}
                  </button>
                  {subtitleFile && (
                    <button onClick={() => setSubtitleFile(null)} className="text-text-muted/40 hover:text-red-400"><FiX /></button>
                  )}
                  <input ref={subtitleInputRef} type="file" accept=".srt" className="hidden"
                    onChange={(e) => { const f = e.target.files?.[0]; if (f) setSubtitleFile(f); e.target.value = ""; }} />
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Active operations summary */}
      {(() => {
        const ops: string[] = [];
        if (trimEnabled) ops.push(isEs ? `Recortar ${formatDuration(trimStart)}–${formatDuration(trimEnd)}` : `Trim ${formatDuration(trimStart)}–${formatDuration(trimEnd)}`);
        if (rotation !== 0) ops.push(`Rotar ${rotation}°`);
        if (flipH) ops.push(isEs ? "Voltear H" : "Flip H");
        if (flipV) ops.push(isEs ? "Voltear V" : "Flip V");
        if (speed !== 1) ops.push(`×${speed}`);
        if (fps !== null) ops.push(`${fps} fps`);
        if (cropPreset) ops.push(`Crop ${cropPreset}`);
        if (reverse) ops.push("Reverse");
        if (mute) ops.push(isEs ? "Sin audio" : "Mute");
        else if (volume !== 100) ops.push(`Vol ${volume}%`);
        if (normalizeAudio) ops.push("Normalize");
        if (replaceAudioFile) ops.push(isEs ? "Reemplazar audio" : "Replace audio");
        if (resolution !== "original") ops.push(resolution);
        if (crf !== 28 || preset !== "fast") ops.push(`CRF ${crf} ${preset}`);
        if (outputFormat !== "mp4") ops.push(outputFormat.toUpperCase());
        if (watermarkFile) ops.push(isEs ? "Marca agua" : "Watermark");
        if (subtitleFile) ops.push(isEs ? "Subtítulos" : "Subtitles");
        if (fadeInDuration > 0 || fadeOutDuration > 0) ops.push("Fade");
        if (loopCount > 1) ops.push(`Loop ×${loopCount}`);
        if (removeMetadata) ops.push(isEs ? "Sin metadatos" : "No metadata");
        if (activeTab === "extras" && extraOp === "extract-frame") ops.push(isEs ? "Extraer fotograma" : "Extract frame");
        if (activeTab === "extras" && extraOp === "gif-segment") ops.push("GIF segmento");
        if (activeTab === "extras" && extraOp === "merge") ops.push(isEs ? "Unir vídeos" : "Merge");
        if (extractAudioFormat) ops.push(`→ ${extractAudioFormat.toUpperCase()}`);
        if (ops.length === 0) return null;
        return (
          <div className="flex flex-wrap gap-1.5">
            {ops.map((op) => (
              <span key={op} className="rounded-full border border-primary/30 bg-primary/10 px-2.5 py-0.5 text-xs text-primary">{op}</span>
            ))}
          </div>
        );
      })()}

      {/* Error */}
      {error && (
        <div className="flex items-center gap-2 rounded-xl bg-red-500/10 px-4 py-3 text-sm text-red-400">
          <FiAlertTriangle className="shrink-0" />
          {error}
        </div>
      )}

      {/* Process button + progress */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <button
          onClick={processVideo}
          disabled={processing || ffmpegLoading}
          className="flex items-center justify-center gap-2 rounded-xl bg-primary px-8 py-3 text-sm font-semibold text-background transition-all hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {processing || ffmpegLoading ? (
            <>
              <FiLoader className="animate-spin text-base" />
              {ffmpegLoading
                ? (isEs ? "Cargando FFmpeg (~32 MB)…" : "Loading FFmpeg (~32 MB)…")
                : (isEs ? `Procesando… ${progress}%` : `Processing… ${progress}%`)}
            </>
          ) : (
            <>
              <MdMovie className="text-base" />
              {isEs ? "Procesar vídeo" : "Process video"}
            </>
          )}
        </button>

        {(processing || ffmpegLoading) && (
          <div className="flex-1">
            <div className="h-2 w-full overflow-hidden rounded-full bg-border/20">
              <div
                className="h-full rounded-full bg-primary transition-all duration-500"
                style={{ width: `${ffmpegLoading ? 8 : Math.max(5, progress)}%` }}
              />
            </div>
            {processing && (
              <p className="mt-1 text-xs text-text-muted/50">
                {isEs
                  ? "FFmpeg está procesando en el navegador. No cierres la pestaña."
                  : "FFmpeg is processing in the browser. Do not close the tab."}
              </p>
            )}
          </div>
        )}
      </div>

      {/* Result */}
      {resultUrl && (
        <div className="rounded-xl border border-green-500/20 bg-green-500/5 p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-center gap-3">
              <FiCheckCircle className="shrink-0 text-xl text-green-400" />
              <div>
                <p className="font-medium text-white">{resultName}</p>
                <p className="text-sm text-text-muted">
                  {formatBytes(resultSize)}
                  {videoInfo && resultSize < videoInfo.size && (
                    <span className="ml-2 font-semibold text-green-400">
                      (-{Math.round((1 - resultSize / videoInfo.size) * 100)}%)
                    </span>
                  )}
                </p>
              </div>
            </div>
            <a
              href={resultUrl}
              download={resultName}
              className="flex shrink-0 items-center gap-2 rounded-xl border border-green-500/30 bg-green-500/15 px-5 py-2.5 text-sm font-semibold text-green-400 transition-colors hover:bg-green-500/25"
            >
              <FiDownload className="text-base" />
              {isEs ? "Descargar" : "Download"}
            </a>
          </div>

          {/* Output preview */}
          {(resultName.endsWith(".mp4") || resultName.endsWith(".webm") || resultName.endsWith(".mkv") || resultName.endsWith(".avi")) && (
            <video src={resultUrl} controls className="mt-4 w-full rounded-xl bg-black" style={{ maxHeight: "300px" }} />
          )}
          {resultName.endsWith(".gif") && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={resultUrl} alt="Output GIF" className="mt-4 max-h-[200px] rounded-xl" />
          )}
          {(resultName.endsWith(".mp3") || resultName.endsWith(".wav")) && (
            // eslint-disable-next-line jsx-a11y/media-has-caption
            <audio src={resultUrl} controls className="mt-4 w-full" />
          )}
        </div>
      )}
    </div>
  );
}
