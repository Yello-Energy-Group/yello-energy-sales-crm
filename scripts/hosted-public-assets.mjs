import { lstat, readdir, realpath } from "node:fs/promises";
import { join, resolve } from "node:path";

export const hostedPublicAssets = [
  "company-deals-peacock.png",
  "company-leads-seven-horses.png",
  "company-sales-won-tiger.png",
  "proposal/default-battery-install.png",
  "proposal/default-home-solar.png",
  "proposal/future-energy-cover-v2.png",
  "proposal/panel-layout-v2.png",
  "proposal/product-lineup-v1.png",
  "proposal/site-legend-v2.png",
  "proposal/string-mppt-v2.png",
  "proposal/technology-hero-v3.png",
  "proposal/why-yello-hero-v2.png",
  "proposal/yello-logo-dark-v2.png",
  "yello-energy-group-logo.jpg",
];

export async function verifyHostedPublicAssets(workspace) {
  const approved = new Set(hostedPublicAssets);
  const root = join(await realpath(workspace), "public");
  async function verify(path, relative) {
    const info = await lstat(path);
    if (info.isSymbolicLink() || resolve(await realpath(path)) !== resolve(path)) {
      throw new Error(`Hosted public asset cannot be a link: ${relative || "public"}`);
    }
    if (info.isDirectory()) {
      if (relative && !hostedPublicAssets.some((asset) => asset.startsWith(relative + "/"))) {
        throw new Error(`Unapproved hosted public directory: ${relative}`);
      }
      for (const entry of await readdir(path)) await verify(join(path, entry), relative ? relative + "/" + entry : entry);
    } else if (!info.isFile() || !approved.delete(relative)) {
      throw new Error(`Unapproved hosted public asset: ${relative}`);
    }
  }
  await verify(root, "");
  if (approved.size) throw new Error("The approved hosted public asset inventory is incomplete.");
}
