import { randomBytes } from "node:crypto";
import path from "node:path";
process.env.FFMPEG_BIN = path.resolve("node_modules/ffmpeg-static/ffmpeg");
process.env.FFPROBE_BIN = path.resolve(
  "node_modules/@ffprobe-installer/linux-x64/ffprobe",
);
process.env.TRUST_PROXY = "1";
process.env.SECURE_COOKIE = "1";
const { createPlatformApp } = await import("../platform/server.js");
const { app } = createPlatformApp({
  archiveDir: "/tmp/stickerpop",
  preview: true,
  adminPassword: randomBytes(32).toString("hex"),
});
export default function handler(req, res) {
  res.setHeader("X-Robots-Tag", "noindex, nofollow");
  return app(req, res);
}
