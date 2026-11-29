import { chromium } from "playwright";
import { mockTalkXVisual, fixtureDaTela } from "../e2e/fixtures/talkx-demo.ts";
(async () => {
  const base = process.argv[2] || "http://127.0.0.1:5241";
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1672, height: 941 }, colorScheme: "dark" });
  const hits = [];
  page.on("request", (r) => { if (r.url().includes("/rest/v1/")) hits.push(r.method() + " " + r.url().split("/rest/v1/")[1].slice(0, 60)); });
  page.on("response", (r) => { if (r.url().includes("talkx_resolve_audience")) hits.push("RESP " + r.status() + " " + r.url().split("/rest/v1/")[1].slice(0, 60)); });
  await mockTalkXVisual(page, fixtureDaTela("09"));
  const conexoes = [{ id: "c1", name: "WhatsApp Comercial", status: "connected", instance_id: "i1" }];
  await page.route(/\/rest\/v1\/whatsapp_connections/, (route) =>
    route.request().method() === "GET" ? route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(conexoes) }) : route.fallback());
  await page.route(/\/rest\/v1\/rpc\/talkx_resolve_audience/, (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ eligible: 184, rows: [], has_more: false }) }));
  await page.goto(base + "/?view=talkx&wizard=new");
  await page.waitForTimeout(6000);
  const sonda = await page.evaluate(async () => {
    try {
      const m = await import("/src/hooks/integrations/useTalkXSegments.ts");
      return "countAudience devolveu " + await m.countAudience(null, ["seg-vip"]);
    } catch (e) { return "countAudience lancou: " + e.message + " | stack: " + (e.stack || "").split("\n").slice(0, 4).join(" < "); }
  });
  console.log("SONDA " + sonda);
  console.log("HITS " + JSON.stringify(hits.slice(0, 20), null, 0));
  await browser.close();
})();
