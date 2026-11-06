const { chromium } = require("C:/Users/vick/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright");
const path = require("path");

(async () => {
  const outputPath = path.resolve(__dirname, "../../output/pdf/Yello-Residential-Proposal-Deep-Teal-Copper.pdf");
  const browser = await chromium.launch({ headless: true, channel: "msedge" });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));

  await page.goto("http://127.0.0.1:3113/?palette=copper&hero=teal#home", { waitUntil: "networkidle" });
  await page.selectOption("#palette", "copper");
  await page.selectOption("#heroPicker", "teal");
  if ((await page.locator("body").getAttribute("data-palette")) !== "copper") throw new Error("Copper palette was not applied");
  if ((await page.locator("#heroPicker").inputValue()) !== "teal") throw new Error("Copper Twilight hero was not applied");

  await page.emulateMedia({ media: "print" });
  await page.pdf({
    path: outputPath,
    format: "A4",
    printBackground: true,
    preferCSSPageSize: true,
    margin: { top: "0mm", right: "0mm", bottom: "0mm", left: "0mm" },
  });

  if (errors.length) throw new Error(errors.join("\n"));
  await browser.close();
  console.log(outputPath);
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
