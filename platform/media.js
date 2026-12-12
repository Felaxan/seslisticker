import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { readFile, rm } from "node:fs/promises";
import { createHash } from "node:crypto";
const run = promisify(execFile);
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
export async function convert(file, target, mode = "archive") {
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
    const duration = Number(format.duration);
    const limit = mode === "archive" ? 30 : 60;
    if (
      !video ||
      !format.format_name.split(",").includes(webm ? "webm" : "mov") ||
      !(duration > 0 && duration <= limit) ||
      !(video.width * video.height <= 9000000)
    )
      throw Error();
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
          "scale=360:-2",
          "-quality",
          "76",
          target + ".webp",
        ],
        { timeout: 10000 },
      );
    return { duration, hash: createHash("sha256").update(bytes).digest("hex") };
  } catch {
    await rm(target, { force: true });
    throw Error(
      "Video işlenemedi. MP4, MOV veya WebM biçimini ve süre sınırını kontrol edin.",
    );
  } finally {
    busy--;
  }
}
