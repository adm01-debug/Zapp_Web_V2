import { chromium } from "playwright";
const browser = await chromium.launch();
const page = await browser.newPage();
await page.addInitScript(() => { localStorage.setItem("probe-marker", "SIM"); });
const errs = [];
page.on("pageerror", (e) => errs.push(String(e).slice(0, 120)));
await page.goto(process.argv[2] + "/?view=talkx");
await page.waitForTimeout(8000);
const st = await page.evaluate(() => ({
  url: location.href,
  marker: localStorage.getItem("probe-marker"),
  keys: Object.keys(localStorage).slice(0, 12),
  title: document.title,
}));
console.log("MINI " + JSON.stringify(st));
console.log("PAGEERRORS " + JSON.stringify(errs.slice(0, 3)));
await browser.close();
