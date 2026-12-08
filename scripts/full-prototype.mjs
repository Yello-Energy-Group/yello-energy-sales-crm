import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdtemp, open, readFile, rm, unlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { copyStagedDependencies } from "./staged-dependencies.mjs";
import { copyVersionedFiles, pilotTypecheckInputs } from "./staged-files.mjs";
import { verifyHostedPublicAssets } from "./hosted-public-assets.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const [profile, action, ...args] = process.argv.slice(2);
const configFor = (name) => `tsconfig.full-${name}.json`;
const lockPath = join(root, ".sales-full-writer.lock");
let child;
let interrupted = false;

function run(cwd, profileName, binary, nextArgs, typeConfig = "") {
  const env = { ...process.env, YELLO_FULL_BUILD_PROFILE: profileName, YELLO_FULL_NEXT_TYPESCRIPT_CONFIG: typeConfig };
  delete env.NODE_OPTIONS;
  delete env.NODE_PATH;
  delete env.NEXT_PUBLIC_YELLO_HOSTED_REVIEW;
  return new Promise((resolve, reject) => {
    const command = spawn(process.execPath, [join(cwd, "node_modules", binary), ...nextArgs], { cwd, env, stdio: "inherit" });
    child = command;
    command.once("error", reject);
    command.once("exit", (code) => {
      child = undefined;
      if (code === 0 && !interrupted) resolve();
      else reject(new Error(`${nextArgs.join(" ")} exited with ${code ?? "a signal"}.`));
    });
  });
}

function interrupt() {
  interrupted = true;
  if (!child || child.exitCode !== null || !child.pid) return;
  if (process.platform === "win32") {
    // On Windows TerminateProcess alone leaves Next's development worker running.
    spawn("taskkill.exe", ["/pid", String(child.pid), "/t", "/f"], { windowsHide: true, stdio: "ignore" });
  } else child.kill("SIGTERM");
}

async function withDeclarationWriter(work) {
  let lock;
  try {
    lock = await open(lockPath, "wx");
  } catch (error) {
    if (error.code === "EEXIST") throw new Error("A full Sales build, typecheck or development server already owns the declaration lock.");
    throw error;
  }
  const declaration = join(root, "next-env.d.ts");
  const readDeclaration = () => readFile(declaration).catch((error) => {
    if (error.code === "ENOENT") return null;
    throw error;
  });
  try {
    const before = await readDeclaration();
    try {
      await work();
    } finally {
      const after = await readDeclaration();
      if (after && !after.equals(before ?? Buffer.alloc(0)) && isNextDeclaration(after)) {
        if (before) await writeFile(declaration, before);
        else await unlink(declaration);
      }
    }
  } finally {
    await lock.close();
    await unlink(lockPath);
  }
}

function isNextDeclaration(bytes) {
  const contents = bytes.toString("utf8").replaceAll("\r\n", "\n");
  return [".next", ".next/dev", ".next-hosted"].some((dist) => contents === [
    '/// <reference types="next" />',
    '/// <reference types="next/image-types/global" />',
    'import "./' + dist + '/types/routes.d.ts";',
    'import "./' + dist + '/types/root-params.d.ts";',
    "",
    "// NOTE: This file should not be edited",
    "// see https://nextjs.org/docs/app/api-reference/config/typescript for more information.",
    "",
  ].join("\n"));
}

async function withNextTypeConfig(profile, use) {
  const file = ".sales-next-types-" + randomUUID() + ".json";
  const path = join(root, file);
  await writeFile(path, await readFile(join(root, configFor(profile))), { flag: "wx" });
  try {
    await use(file);
  } finally {
    await unlink(path);
  }
}

const next = "next/dist/bin/next";
const tsc = "typescript/bin/tsc";

async function checkPilot() {
  const stage = await mkdtemp(join(tmpdir(), "yello-sales-pilot-types-"));
  try {
    await copyVersionedFiles(root, stage, pilotTypecheckInputs);
    await copyStagedDependencies(root, stage);
    await run(stage, "", next, ["typegen", "rep-app"]);
    await run(stage, "", tsc, ["--noEmit", "--project", "rep-app/tsconfig.json"]);
  } finally {
    if (dirname(stage) === tmpdir()) await rm(stage, { recursive: true, force: true });
  }
}

try {
  if (profile === "all" && action === "typecheck" && !args.length) {
    process.on("SIGINT", interrupt).on("SIGTERM", interrupt).on("disconnect", interrupt);
    await withDeclarationWriter(async () => {
      for (const name of ["local", "hosted"]) {
        await withNextTypeConfig(name, async (config) => {
          await run(root, name, next, ["typegen"], config);
          await run(root, name, tsc, ["--noEmit", "--project", config]);
        });
      }
    });
    await checkPilot();
  } else if (["local", "hosted"].includes(profile) && ["build", "start", ...(profile === "local" ? ["dev"] : [])].includes(action)) {
    if (profile === "hosted") await verifyHostedPublicAssets(root);
    if (action === "start") {
      process.env.YELLO_FULL_BUILD_PROFILE = profile;
      delete process.env.NEXT_PUBLIC_YELLO_HOSTED_REVIEW;
      delete process.env.YELLO_FULL_NEXT_TYPESCRIPT_CONFIG;
      const entry = join(root, "node_modules", next);
      process.argv = [process.execPath, entry, action, "--hostname", "127.0.0.1", ...args];
      await import(pathToFileURL(entry).href);
    } else {
      process.on("SIGINT", interrupt).on("SIGTERM", interrupt).on("disconnect", interrupt);
      const nextArgs = action === "dev" ? [action, "--hostname", "127.0.0.1", ...args] : [action, ...args];
      await withDeclarationWriter(() => withNextTypeConfig(profile, (config) => run(root, profile, next, nextArgs, config)));
    }
  } else {
    throw new Error("Use local dev/build/start, hosted build/start or all typecheck.");
  }
} catch (error) {
  if (!interrupted) console.error(error.message);
  process.exitCode = interrupted ? 130 : 1;
}
