import { copyFile, lstat, mkdir, readdir, realpath, symlink } from "node:fs/promises";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";

export async function copyStagedDependencies(workspace, stage) {
  const fromRoot = await realpath(join(workspace, "node_modules"));
  const toRoot = join(stage, "node_modules");
  const links = [];
  async function copy(source, target) {
    const info = await lstat(source);
    if (info.isSymbolicLink()) {
      const actual = await realpath(source);
      const suffix = relative(fromRoot, actual);
      if (suffix === ".." || suffix.startsWith(".." + sep) || isAbsolute(suffix)) {
        throw new Error("A dependency link resolves outside the installed package tree.");
      }
      links.push({ target, actual, staged: resolve(toRoot, suffix) });
    } else if (info.isDirectory()) {
      await mkdir(target);
      for (const name of await readdir(source)) await copy(join(source, name), join(target, name));
    } else {
      await copyFile(source, target);
    }
  }
  await copy(fromRoot, toRoot);
  for (const { target, actual, staged } of links) {
    const directory = (await lstat(actual)).isDirectory();
    if (process.platform === "win32" && directory) await symlink(staged, target, "junction");
    else await symlink(relative(dirname(target), staged), target, directory ? "dir" : "file");
  }
}
