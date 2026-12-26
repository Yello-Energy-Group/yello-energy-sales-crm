import { copyFile, lstat, mkdir, realpath } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";

export const pilotTypecheckInputs = [
  "tsconfig.json",
  "components/crm-scroll-area.tsx",
  "rep-app/next.config.ts",
  "rep-app/tsconfig.json",
  "rep-app/app/api/lead-management/assign/correction-form.ts",
  "rep-app/app/api/lead-management/assign/route.ts",
  "rep-app/app/api/session/sign-in/route.ts",
  "rep-app/app/api/session/sign-out/route.ts",
  "rep-app/app/layout.tsx",
  "rep-app/app/lead-management/allocation-form.tsx",
  "rep-app/app/lead-management/page.tsx",
  "rep-app/app/not-found.tsx",
  "rep-app/app/page.tsx",
  "rep-app/app/rep-leads/[id]/page.tsx",
  "rep-app/app/rep-leads/load-leads.ts",
  "rep-app/app/rep-leads/page.tsx",
  "rep-app/app/sales-shell.tsx",
  "rep-app/app/styles.css",
  "rep-app/lib/session.ts",
  "rep-app/lib/supabase.ts",
  "rep-app/lib/sydney-time.ts",
];

// Check every ancestor before copying any file. Refuse links even when they
// point into the workspace, so a staging path cannot silently change its source.
export async function copyVersionedFiles(source, target, files) {
  const root = await realpath(source);
  const stage = await realpath(target);
  for (const file of files) {
    const parts = file.split("/");
    if (parts.some((part) => !part || part === "." || part === ".." || /[\\:\0]/.test(part))) {
      throw new Error(`Invalid staging input: ${file}`);
    }
    let path = root;
    for (const [index, part] of parts.entries()) {
      path = join(path, part);
      const info = await lstat(path);
      const validKind = index === parts.length - 1 ? info.isFile() : info.isDirectory();
      if (!validKind || info.isSymbolicLink() || resolve(await realpath(path)) !== path) {
        throw new Error(`Staging input is not a regular workspace path: ${file}`);
      }
    }
  }
  for (const file of files) {
    const destination = join(stage, file);
    await mkdir(dirname(destination), { recursive: true });
    await copyFile(join(root, file), destination);
  }
}
