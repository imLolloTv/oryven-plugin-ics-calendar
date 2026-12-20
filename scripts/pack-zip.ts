import { readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { createZipArchive } from "../src/zip.ts";

async function collectFiles(
  dir: string,
  prefix: string,
  out: Record<string, Uint8Array>,
): Promise<void> {
  const entries = await readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.name.endsWith(".test.ts") || entry.name.startsWith(".")) continue;
    const fullPath = join(dir, entry.name);
    const zipPath = `${prefix}/${entry.name}`;
    if (entry.isDirectory()) {
      await collectFiles(fullPath, zipPath, out);
    } else if (entry.isFile()) {
      out[zipPath] = new Uint8Array(await readFile(fullPath));
    }
  }
}

async function main(): Promise<void> {
  const files: Record<string, Uint8Array> = {
    "oryven-plugin.json": new Uint8Array(await readFile("oryven-plugin.json")),
    "package.json": new Uint8Array(await readFile("package.json")),
    "tsconfig.json": new Uint8Array(await readFile("tsconfig.json")),
    "README.md": new Uint8Array(await readFile("README.md")),
    "CHANGELOG.md": new Uint8Array(await readFile("CHANGELOG.md")),
  };
  await collectFiles("src", "src", files);
  await collectFiles("server", "server", files);
  await collectFiles("ui", "ui", files);
  const zip = createZipArchive(files);
  const outPath = "oryven-plugin-ics-calendar.zip";
  await writeFile(outPath, zip);
  console.log(`Created ${outPath} (${zip.byteLength} bytes, ${Object.keys(files).length} files)`);
}

void main();
