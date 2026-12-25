type H=(r:Request)=>Promise<Response>;
const D=Deno as unknown as {serve:(h:H)=>unknown}; let handler!:H; const s0=D.serve; D.serve=(h)=>{handler=h}; await import("./index.ts"); D.serve=s0;
const J=(b:unknown)=>new Response(JSON.stringify(b),{status:200,headers:{"content-type":"application/json"}});
globalThis.fetch=(async(input:any,init?:any)=>{const u=String(input?.url??input); if(u.includes("/auth/v1/user"))return J({id:"11111111-2222-4333-8444-555555555555",aud:"authenticated"}); if(u.includes("resolve_network"))return J([{allowed:true,rate_limit_max_requests:9999,rate_limit_window_seconds:60}]); if(u.includes("profiles"))return J({is_active:true}); if(u.includes("consume_rate"))return J([{allowed:true,remaining:4}]); if(u.includes("/v2/scan")){await new Response(init.body).arrayBuffer(); return J([{Status:"OK"}]);} return new Response("x",{status:599});}) as typeof fetch;
Deno.env.set("SUPABASE_URL","https://s.supabase.co");Deno.env.set("SUPABASE_ANON_KEY","a");Deno.env.set("SUPABASE_SERVICE_ROLE_KEY","s");Deno.env.set("CLAMAV_SCAN_URL","https://av.invalid");Deno.env.set("CLAMAV_SCAN_AUTH","a:b");
Deno.test({name:"mem",sanitizeOps:false,sanitizeResources:false,fn:async()=>{
 const mb=Number(Deno.env.get("MB")); const b64="QUFB".repeat(Math.ceil(mb*1048576/3));
 const body='{"contract":"file-security-scanner@v1","data_base64":"'+b64+'"}';
 const base=Deno.memoryUsage().rss; let peak=base; const t=setInterval(()=>{peak=Math.max(peak,Deno.memoryUsage().rss)},1);
 const c=(await Deno.readTextFile("/proc/self/stat")).split(" "); const cpu0=+c[13]+ +c[14];
 const r=await handler(new Request("https://e.invalid/f",{method:"POST",headers:{authorization:"Bearer j","content-type":"application/json"},body}));
 peak=Math.max(peak,Deno.memoryUsage().rss); clearInterval(t);
 const d=(await Deno.readTextFile("/proc/self/stat")).split(" "); 
 Deno.stdout.writeSync(new TextEncoder().encode(`RES ${mb} MiB: status ${r.status}, memoria extra no pico ${((peak-base)/1048576).toFixed(0)} MB, CPU ${((+d[13]+ +d[14]-cpu0)/100).toFixed(2)} s\n`));
}});
