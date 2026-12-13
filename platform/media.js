import { runFile } from "../src/exec.js";
import { readFile, rm } from "node:fs/promises";
import { createHash } from "node:crypto";
import { DEFAULT_MAX_DURATION_SEC } from "../src/converter.js";
const run = runFile;
const FFMPEG = process.env.FFMPEG_BIN || "ffmpeg";
const FFPROBE = process.env.FFPROBE_BIN || "ffprobe";
const flags = [
  "-v",
  "error",
  "-protocol_whitelist",
  "file",
  "-format_whitelist",
  "mov,matroska,webm",
];
let busy = 0;
export async function convert(file, target, mode = "archive", selection = {}) {
  if (busy >= 2) throw Error("İşlem sırası dolu. Biraz sonra tekrar deneyin.");
  busy++;
  try {
    const bytes = await readFile(file.path);
    if (bytes.length < 16) throw Error();
    const brand = bytes.toString("ascii", 4, 8);
    const webm =
      bytes.readUInt32BE(0) === 0x1a45dfa3 &&
      bytes.subarray(0, 128).includes("webm");
    if (!webm && !["ftyp", "moov", "mdat", "wide"].includes(brand))
      throw Error();
    const { stdout } = await run(
      FFPROBE,
      [...flags, "-show_streams", "-show_format", "-of", "json", file.path],
      { timeout: 10000 },
    );
    const { streams, format } = JSON.parse(stdout);
    const video = streams.find(
      (s) => s.codec_type === "video" && !s.disposition?.attached_pic,
    );
    const sourceDuration = Number(format.duration);
    // Arşivde uzun videodan en fazla 10 saniyelik bölüm seçilir; kaynak 3 dakikaya kadar olabilir.
    const limit = mode === "archive" ? 180 : 60;
    if (
      !video ||
      !format.format_name.split(",").includes(webm ? "webm" : "mov") ||
      !(sourceDuration > 0 && sourceDuration <= limit) ||
      !(video.width * video.height <= 9000000)
    )
      throw Error();
    let start = 0;
    let duration = sourceDuration;
    const digest = createHash("sha256").update(bytes);
    if (mode === "archive") {
      start = Number(selection.startSec ?? 0);
      const end = Number(
        selection.endSec ??
          Math.min(start + DEFAULT_MAX_DURATION_SEC, sourceDuration),
      );
      duration = Math.min(end, sourceDuration) - start;
      if (
        !Number.isFinite(start) ||
        start < 0 ||
        !Number.isFinite(end) ||
        end > sourceDuration + 0.05 ||
        duration < Math.min(0.5, sourceDuration) - 1e-6 ||
        duration > DEFAULT_MAX_DURATION_SEC + 1e-6
      ) {
        throw Object.assign(
          new Error("Geçerli bir aralık seçin (0,5–10 saniye)."),
          { status: 400 },
        );
      }
      if (start || duration < sourceDuration)
        digest.update(`|${start.toFixed(3)}|${duration.toFixed(3)}`);
    }
    const gif = mode === "gif";
    const width = gif ? 360 : mode === "compress" ? 480 : 720;
    const filter = `scale='min(iw,${width})':'min(ih,${width})':force_original_aspect_ratio=decrease:force_divisible_by=2,fps=${gif ? 12 : 30}`;
    const codec = gif
      ? ["-an"]
      : mode === "webm"
        ? [
            "-c:v",
            "libvpx-vp9",
            "-deadline",
            "realtime",
            "-cpu-used",
            "6",
            "-c:a",
            "libopus",
          ]
        : [
            "-c:v",
            "libx264",
            "-preset",
            "veryfast",
            "-crf",
            mode === "compress" ? "32" : "24",
            "-pix_fmt",
            "yuv420p",
            "-movflags",
            "+faststart",
            "-c:a",
            "aac",
            "-b:a",
            "96k",
          ];
    await run(
      FFMPEG,
      [
        ...flags,
        "-xerror",
        "-i",
        file.path,
        "-ss",
        String(start),
        "-map",
        "0:" + video.index,
        "-map",
        "0:a:0?",
        "-map_metadata",
        "-1",
        "-t",
        String(duration),
        "-vf",
        filter,
        ...codec,
        "-threads",
        "2",
        target,
      ],
      { timeout: 90000 },
    );
    if (mode === "archive")
      await run(
        FFMPEG,
        [
          "-v",
          "error",
          "-i",
          target,
          "-frames:v",
          "1",
          "-vf",
          "thumbnail=n=30,scale=360:-2",
          "-quality",
          "76",
          target + ".webp",
        ],
        { timeout: 10000 },
      );
    return {
      duration,
      hash: digest.digest("hex"),
      hasAudio: streams.some((s) => s.codec_type === "audio"),
    };
  } catch (err) {
    await rm(target, { force: true });
    if (err.status === 400) throw err;
    // Sunucu kaydında asıl FFmpeg/FFprobe hatası görünsün; kullanıcıya genel mesaj gider.
    if (err.message && process.env.NODE_ENV !== "test") {
      console.error("media_convert_failed", mode, String(err.stderr || err.message).slice(0, 600));
    }
    throw Error(
      "Video işlenemedi. MP4, MOV veya WebM biçimini ve süre sınırını kontrol edin.",
    );
  } finally {
    busy--;
  }
}
