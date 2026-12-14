import { copyFile, mkdir } from "node:fs/promises";

for (const locale of ["en", "en-gb"]) {
  const source = new URL(import.meta.resolve("dictionary-" + locale));
  const target = new URL("../public/dictionaries/" + locale + "/", import.meta.url);
  await mkdir(target, { recursive: true });
  for (const file of ["index.aff", "index.dic", "license"]) {
    await copyFile(new URL(file, source), new URL(file, target));
  }
}
