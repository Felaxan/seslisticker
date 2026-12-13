// Build an isolated Vercel test project from an explicit list of files.
import { mkdirSync, copyFileSync, writeFileSync, readFileSync } from "node:fs";
import path from "node:path";
const dir = "temp/stickerpop-test";
for (const sub of ["api", "platform/web", "src"])
  mkdirSync(path.join(dir, sub), { recursive: true });
for (const file of [
  "platform/server.js",
  "platform/media.js",
  "platform/google.js",
  ...[
    "app.js",
    "cosmos.css",
    "cosmos.js",
    "mark.svg",
    "motion.css",
    "motion.js",
    "style.css",
    "trim.js",
  ].map((f) => "platform/web/" + f),
  "src/webp.js",
  "src/converter.js",
  "src/sticker-package.js",
  "src/exec.js",
])
  copyFileSync(file, path.join(dir, file));
copyFileSync("deploy/handler.js", dir + "/api/index.js");
const { dependencies } = JSON.parse(readFileSync("package.json"));
const save = (file, obj) =>
  writeFileSync(dir + "/" + file, JSON.stringify(obj, null, 2));
save("package.json", {
  name: "stickerpop-test",
  private: true,
  type: "module",
  engines: { node: "24.x" },
  dependencies: {
    express: dependencies.express,
    multer: dependencies.multer,
    "qrcode-generator": dependencies["qrcode-generator"],
    "ffmpeg-static": "5.3.0",
    "@ffprobe-installer/linux-x64": "5.2.0",
  },
});
save("vercel.json", {
  framework: null,
  functions: {
    "api/index.js": {
      maxDuration: 120,
      includeFiles:
        "{platform/**,src/**,node_modules/ffmpeg-static/ffmpeg,node_modules/@ffprobe-installer/linux-x64/ffprobe,node_modules/qrcode-generator/dist/qrcode.js}",
    },
  },
  rewrites: [{ source: "/(.*)", destination: "/api/index" }],
});
