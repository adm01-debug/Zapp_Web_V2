import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { getRealClientIp } from "../client-ip.ts";

const req = (headers: Record<string, string>) => new Request("https://edge.test", { headers });

Deno.test("getRealClientIp: mesma pessoa por proxies diferentes dá o mesmo IP", () => {
  const ips = ["99.82.164.10", "13.248.121.20"].map((proxy) =>
    getRealClientIp(req({ "cf-connecting-ip": "203.0.113.9", "x-forwarded-for": `203.0.113.9, ${proxy}` }))
  );
  assertEquals(ips, ["203.0.113.9", "203.0.113.9"]);
});

Deno.test("getRealClientIp: sem cf-connecting-ip usa o primeiro item, nunca o proxy do fim", () => {
  assertEquals(getRealClientIp(req({ "x-forwarded-for": "203.0.113.9, 99.82.164.10" })), "203.0.113.9");
});

Deno.test("getRealClientIp: sem cabeçalho devolve unknown", () => {
  assertEquals(getRealClientIp(req({})), "unknown");
});
