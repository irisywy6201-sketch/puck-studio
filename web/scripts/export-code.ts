// Exports a project as a Next.js + Ant Design app into a folder (same generator as the studio's
// "匯出程式碼" button).
//
//   npm run export:code -- <projectId | file.puck.json> [outDir]
//
// projectId is read from the running API (STUDIO_API_URL, default http://127.0.0.1:8000).
// Existing files in outDir are overwritten; files that are no longer generated are left alone.
import fs from "node:fs";
import path from "node:path";
import { generateProject, type ExportBundle } from "../src/codegen/generate.ts";
import { RUNTIME } from "../src/codegen/runtime.gen.ts";

const [source, outArg] = process.argv.slice(2);
if (!source) {
  console.error("usage: npm run export:code -- <projectId | file.puck.json> [outDir]");
  process.exit(1);
}

let bundle: ExportBundle;
if (fs.existsSync(source)) bundle = JSON.parse(fs.readFileSync(source, "utf8"));
else {
  const api = (process.env.STUDIO_API_URL || "http://127.0.0.1:8000").replace(/\/$/, "");
  const res = await fetch(`${api}/api/projects/${encodeURIComponent(source)}/export`);
  if (!res.ok) {
    console.error(`Could not read project ${source}: HTTP ${res.status} ${await res.text()}`);
    process.exit(1);
  }
  bundle = await res.json();
}

const { files, pages, warnings } = generateProject(bundle, RUNTIME);
const out = path.resolve(outArg || `${bundle.project.name.replace(/[\\/:*?"<>|\s]+/g, "-")}-nextjs`);
for (const [rel, text] of Object.entries(files)) {
  const file = path.join(out, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
}
console.log(`Wrote ${Object.keys(files).length} files to ${out}`);
for (const p of pages) console.log(`  ${p.route.padEnd(24)} ${p.name}`);
for (const w of warnings) console.warn(`  ! ${w}`);
