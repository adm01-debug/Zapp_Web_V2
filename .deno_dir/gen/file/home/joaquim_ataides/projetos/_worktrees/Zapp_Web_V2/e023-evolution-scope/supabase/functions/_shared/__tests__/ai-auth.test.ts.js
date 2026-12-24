// IA-011 / IA-012 — identidade dos endpoints de IA.
//
// O que estes testes travam: (1) a comparação da service role key é em tempo
// constante e não aceita prefixo/variação; (2) `requireAiIdentity` recusa
// requisição sem identidade de usuário verificada (o buraco original: qualquer
// portador da anon key pública passava pelo gateway com verify_jwt=true) e
// recusa explicitamente a identidade de serviço.
//
// Run with: deno test --config scripts/ci/deno.json supabase/functions/_shared/__tests__/ai-auth.test.ts
import { assert, assertEquals } from "https://deno.land/std@0.224.0/testing/asserts.ts";
import { isServiceRoleRequest, requireAiIdentity } from "../ai-auth.ts";
const SERVICE_KEY = "service-role-key-com-tamanho-realista-1234567890";
const request = (headers = {})=>new Request("https://example.supabase.co/functions/v1/classify-emoji", {
    headers
  });
// ---------------------------------------------------------------------------
// isServiceRoleRequest — comparação em tempo constante
// ---------------------------------------------------------------------------
Deno.test("isServiceRoleRequest: só aceita a chave exata", ()=>{
  assert(isServiceRoleRequest(request({
    authorization: `Bearer ${SERVICE_KEY}`
  }), SERVICE_KEY));
});
Deno.test("isServiceRoleRequest: recusa chave errada, prefixo, sufixo e case trocado", ()=>{
  const cases = [
    SERVICE_KEY + "x",
    SERVICE_KEY.slice(0, -1),
    SERVICE_KEY.toUpperCase(),
    "outra-chave-qualquer"
  ];
  for (const candidate of cases){
    assertEquals(isServiceRoleRequest(request({
      authorization: `Bearer ${candidate}`
    }), SERVICE_KEY), false, `aceitou indevidamente: ${candidate}`);
  }
});
Deno.test("isServiceRoleRequest: sem header, sem Bearer ou sem chave configurada -> false", ()=>{
  assertEquals(isServiceRoleRequest(request(), SERVICE_KEY), false);
  assertEquals(isServiceRoleRequest(request({
    authorization: SERVICE_KEY
  }), SERVICE_KEY), false);
  assertEquals(isServiceRoleRequest(request({
    authorization: `Bearer ${SERVICE_KEY}`
  }), ""), false);
  assertEquals(isServiceRoleRequest(request({
    authorization: `Bearer ${SERVICE_KEY}`
  }), undefined), false);
});
Deno.test("isServiceRoleRequest: header em minúsculas (authorization) também é lido", ()=>{
  assert(isServiceRoleRequest(request({
    authorization: `bearer ${SERVICE_KEY}`
  }), SERVICE_KEY));
});
// ---------------------------------------------------------------------------
// requireAiIdentity — sem identidade de usuário não há processamento
// ---------------------------------------------------------------------------
Deno.test("requireAiIdentity: sem Authorization -> 401 e nenhum processamento", async ()=>{
  const result = await requireAiIdentity(request(), "classify-emoji");
  assert(result instanceof Response);
  assertEquals(result.status, 401);
});
Deno.test("requireAiIdentity: Bearer sem sessão válida -> 401", async ()=>{
  const result = await requireAiIdentity(request({
    authorization: "Bearer nao-e-um-jwt-valido"
  }), "classify-emoji");
  assert(result instanceof Response);
  assertEquals(result.status, 401);
});
Deno.test("requireAiIdentity: identidade de serviço é recusada (403), não tratada como usuário", async ()=>{
  const previous = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", SERVICE_KEY);
  try {
    const result = await requireAiIdentity(request({
      authorization: `Bearer ${SERVICE_KEY}`
    }), "classify-emoji");
    assert(result instanceof Response);
    assertEquals(result.status, 403);
  } finally{
    if (previous === undefined) Deno.env.delete("SUPABASE_SERVICE_ROLE_KEY");
    else Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", previous);
  }
});
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJzb3VyY2VzIjpbImZpbGU6Ly8vaG9tZS9qb2FxdWltX2F0YWlkZXMvcHJvamV0b3MvX3dvcmt0cmVlcy9aYXBwX1dlYl9WMi9lMDIzLWV2b2x1dGlvbi1zY29wZS9zdXBhYmFzZS9mdW5jdGlvbnMvX3NoYXJlZC9fX3Rlc3RzX18vYWktYXV0aC50ZXN0LnRzIl0sInNvdXJjZXNDb250ZW50IjpbIi8vIElBLTAxMSAvIElBLTAxMiDigJQgaWRlbnRpZGFkZSBkb3MgZW5kcG9pbnRzIGRlIElBLlxuLy9cbi8vIE8gcXVlIGVzdGVzIHRlc3RlcyB0cmF2YW06ICgxKSBhIGNvbXBhcmHDp8OjbyBkYSBzZXJ2aWNlIHJvbGUga2V5IMOpIGVtIHRlbXBvXG4vLyBjb25zdGFudGUgZSBuw6NvIGFjZWl0YSBwcmVmaXhvL3Zhcmlhw6fDo287ICgyKSBgcmVxdWlyZUFpSWRlbnRpdHlgIHJlY3VzYVxuLy8gcmVxdWlzacOnw6NvIHNlbSBpZGVudGlkYWRlIGRlIHVzdcOhcmlvIHZlcmlmaWNhZGEgKG8gYnVyYWNvIG9yaWdpbmFsOiBxdWFscXVlclxuLy8gcG9ydGFkb3IgZGEgYW5vbiBrZXkgcMO6YmxpY2EgcGFzc2F2YSBwZWxvIGdhdGV3YXkgY29tIHZlcmlmeV9qd3Q9dHJ1ZSkgZVxuLy8gcmVjdXNhIGV4cGxpY2l0YW1lbnRlIGEgaWRlbnRpZGFkZSBkZSBzZXJ2acOnby5cbi8vXG4vLyBSdW4gd2l0aDogZGVubyB0ZXN0IC0tY29uZmlnIHNjcmlwdHMvY2kvZGVuby5qc29uIHN1cGFiYXNlL2Z1bmN0aW9ucy9fc2hhcmVkL19fdGVzdHNfXy9haS1hdXRoLnRlc3QudHNcblxuaW1wb3J0IHsgYXNzZXJ0LCBhc3NlcnRFcXVhbHMgfSBmcm9tIFwiaHR0cHM6Ly9kZW5vLmxhbmQvc3RkQDAuMjI0LjAvdGVzdGluZy9hc3NlcnRzLnRzXCI7XG5pbXBvcnQgeyBpc1NlcnZpY2VSb2xlUmVxdWVzdCwgcmVxdWlyZUFpSWRlbnRpdHkgfSBmcm9tIFwiLi4vYWktYXV0aC50c1wiO1xuXG5jb25zdCBTRVJWSUNFX0tFWSA9IFwic2VydmljZS1yb2xlLWtleS1jb20tdGFtYW5oby1yZWFsaXN0YS0xMjM0NTY3ODkwXCI7XG5cbmNvbnN0IHJlcXVlc3QgPSAoaGVhZGVyczogUmVjb3JkPHN0cmluZywgc3RyaW5nPiA9IHt9KSA9PlxuICBuZXcgUmVxdWVzdChcImh0dHBzOi8vZXhhbXBsZS5zdXBhYmFzZS5jby9mdW5jdGlvbnMvdjEvY2xhc3NpZnktZW1vamlcIiwgeyBoZWFkZXJzIH0pO1xuXG4vLyAtLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS1cbi8vIGlzU2VydmljZVJvbGVSZXF1ZXN0IOKAlCBjb21wYXJhw6fDo28gZW0gdGVtcG8gY29uc3RhbnRlXG4vLyAtLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS1cblxuRGVuby50ZXN0KFwiaXNTZXJ2aWNlUm9sZVJlcXVlc3Q6IHPDsyBhY2VpdGEgYSBjaGF2ZSBleGF0YVwiLCAoKSA9PiB7XG4gIGFzc2VydChpc1NlcnZpY2VSb2xlUmVxdWVzdChyZXF1ZXN0KHsgYXV0aG9yaXphdGlvbjogYEJlYXJlciAke1NFUlZJQ0VfS0VZfWAgfSksIFNFUlZJQ0VfS0VZKSk7XG59KTtcblxuRGVuby50ZXN0KFwiaXNTZXJ2aWNlUm9sZVJlcXVlc3Q6IHJlY3VzYSBjaGF2ZSBlcnJhZGEsIHByZWZpeG8sIHN1Zml4byBlIGNhc2UgdHJvY2Fkb1wiLCAoKSA9PiB7XG4gIGNvbnN0IGNhc2VzID0gW1xuICAgIFNFUlZJQ0VfS0VZICsgXCJ4XCIsXG4gICAgU0VSVklDRV9LRVkuc2xpY2UoMCwgLTEpLFxuICAgIFNFUlZJQ0VfS0VZLnRvVXBwZXJDYXNlKCksXG4gICAgXCJvdXRyYS1jaGF2ZS1xdWFscXVlclwiLFxuICBdO1xuICBmb3IgKGNvbnN0IGNhbmRpZGF0ZSBvZiBjYXNlcykge1xuICAgIGFzc2VydEVxdWFscyhcbiAgICAgIGlzU2VydmljZVJvbGVSZXF1ZXN0KHJlcXVlc3QoeyBhdXRob3JpemF0aW9uOiBgQmVhcmVyICR7Y2FuZGlkYXRlfWAgfSksIFNFUlZJQ0VfS0VZKSxcbiAgICAgIGZhbHNlLFxuICAgICAgYGFjZWl0b3UgaW5kZXZpZGFtZW50ZTogJHtjYW5kaWRhdGV9YCxcbiAgICApO1xuICB9XG59KTtcblxuRGVuby50ZXN0KFwiaXNTZXJ2aWNlUm9sZVJlcXVlc3Q6IHNlbSBoZWFkZXIsIHNlbSBCZWFyZXIgb3Ugc2VtIGNoYXZlIGNvbmZpZ3VyYWRhIC0+IGZhbHNlXCIsICgpID0+IHtcbiAgYXNzZXJ0RXF1YWxzKGlzU2VydmljZVJvbGVSZXF1ZXN0KHJlcXVlc3QoKSwgU0VSVklDRV9LRVkpLCBmYWxzZSk7XG4gIGFzc2VydEVxdWFscyhpc1NlcnZpY2VSb2xlUmVxdWVzdChyZXF1ZXN0KHsgYXV0aG9yaXphdGlvbjogU0VSVklDRV9LRVkgfSksIFNFUlZJQ0VfS0VZKSwgZmFsc2UpO1xuICBhc3NlcnRFcXVhbHMoaXNTZXJ2aWNlUm9sZVJlcXVlc3QocmVxdWVzdCh7IGF1dGhvcml6YXRpb246IGBCZWFyZXIgJHtTRVJWSUNFX0tFWX1gIH0pLCBcIlwiKSwgZmFsc2UpO1xuICBhc3NlcnRFcXVhbHMoaXNTZXJ2aWNlUm9sZVJlcXVlc3QocmVxdWVzdCh7IGF1dGhvcml6YXRpb246IGBCZWFyZXIgJHtTRVJWSUNFX0tFWX1gIH0pLCB1bmRlZmluZWQpLCBmYWxzZSk7XG59KTtcblxuRGVuby50ZXN0KFwiaXNTZXJ2aWNlUm9sZVJlcXVlc3Q6IGhlYWRlciBlbSBtaW7DunNjdWxhcyAoYXV0aG9yaXphdGlvbikgdGFtYsOpbSDDqSBsaWRvXCIsICgpID0+IHtcbiAgYXNzZXJ0KGlzU2VydmljZVJvbGVSZXF1ZXN0KHJlcXVlc3QoeyBhdXRob3JpemF0aW9uOiBgYmVhcmVyICR7U0VSVklDRV9LRVl9YCB9KSwgU0VSVklDRV9LRVkpKTtcbn0pO1xuXG4vLyAtLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS1cbi8vIHJlcXVpcmVBaUlkZW50aXR5IOKAlCBzZW0gaWRlbnRpZGFkZSBkZSB1c3XDoXJpbyBuw6NvIGjDoSBwcm9jZXNzYW1lbnRvXG4vLyAtLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS1cblxuRGVuby50ZXN0KFwicmVxdWlyZUFpSWRlbnRpdHk6IHNlbSBBdXRob3JpemF0aW9uIC0+IDQwMSBlIG5lbmh1bSBwcm9jZXNzYW1lbnRvXCIsIGFzeW5jICgpID0+IHtcbiAgY29uc3QgcmVzdWx0ID0gYXdhaXQgcmVxdWlyZUFpSWRlbnRpdHkocmVxdWVzdCgpLCBcImNsYXNzaWZ5LWVtb2ppXCIpO1xuICBhc3NlcnQocmVzdWx0IGluc3RhbmNlb2YgUmVzcG9uc2UpO1xuICBhc3NlcnRFcXVhbHMoKHJlc3VsdCBhcyBSZXNwb25zZSkuc3RhdHVzLCA0MDEpO1xufSk7XG5cbkRlbm8udGVzdChcInJlcXVpcmVBaUlkZW50aXR5OiBCZWFyZXIgc2VtIHNlc3PDo28gdsOhbGlkYSAtPiA0MDFcIiwgYXN5bmMgKCkgPT4ge1xuICBjb25zdCByZXN1bHQgPSBhd2FpdCByZXF1aXJlQWlJZGVudGl0eShcbiAgICByZXF1ZXN0KHsgYXV0aG9yaXphdGlvbjogXCJCZWFyZXIgbmFvLWUtdW0tand0LXZhbGlkb1wiIH0pLFxuICAgIFwiY2xhc3NpZnktZW1vamlcIixcbiAgKTtcbiAgYXNzZXJ0KHJlc3VsdCBpbnN0YW5jZW9mIFJlc3BvbnNlKTtcbiAgYXNzZXJ0RXF1YWxzKChyZXN1bHQgYXMgUmVzcG9uc2UpLnN0YXR1cywgNDAxKTtcbn0pO1xuXG5EZW5vLnRlc3QoXCJyZXF1aXJlQWlJZGVudGl0eTogaWRlbnRpZGFkZSBkZSBzZXJ2acOnbyDDqSByZWN1c2FkYSAoNDAzKSwgbsOjbyB0cmF0YWRhIGNvbW8gdXN1w6FyaW9cIiwgYXN5bmMgKCkgPT4ge1xuICBjb25zdCBwcmV2aW91cyA9IERlbm8uZW52LmdldChcIlNVUEFCQVNFX1NFUlZJQ0VfUk9MRV9LRVlcIik7XG4gIERlbm8uZW52LnNldChcIlNVUEFCQVNFX1NFUlZJQ0VfUk9MRV9LRVlcIiwgU0VSVklDRV9LRVkpO1xuICB0cnkge1xuICAgIGNvbnN0IHJlc3VsdCA9IGF3YWl0IHJlcXVpcmVBaUlkZW50aXR5KFxuICAgICAgcmVxdWVzdCh7IGF1dGhvcml6YXRpb246IGBCZWFyZXIgJHtTRVJWSUNFX0tFWX1gIH0pLFxuICAgICAgXCJjbGFzc2lmeS1lbW9qaVwiLFxuICAgICk7XG4gICAgYXNzZXJ0KHJlc3VsdCBpbnN0YW5jZW9mIFJlc3BvbnNlKTtcbiAgICBhc3NlcnRFcXVhbHMoKHJlc3VsdCBhcyBSZXNwb25zZSkuc3RhdHVzLCA0MDMpO1xuICB9IGZpbmFsbHkge1xuICAgIGlmIChwcmV2aW91cyA9PT0gdW5kZWZpbmVkKSBEZW5vLmVudi5kZWxldGUoXCJTVVBBQkFTRV9TRVJWSUNFX1JPTEVfS0VZXCIpO1xuICAgIGVsc2UgRGVuby5lbnYuc2V0KFwiU1VQQUJBU0VfU0VSVklDRV9ST0xFX0tFWVwiLCBwcmV2aW91cyk7XG4gIH1cbn0pO1xuIl0sIm5hbWVzIjpbXSwibWFwcGluZ3MiOiJBQUFBLG9EQUFvRDtBQUNwRCxFQUFFO0FBQ0YsNkVBQTZFO0FBQzdFLDBFQUEwRTtBQUMxRSwrRUFBK0U7QUFDL0UsMkVBQTJFO0FBQzNFLGlEQUFpRDtBQUNqRCxFQUFFO0FBQ0YseUdBQXlHO0FBRXpHLFNBQVMsTUFBTSxFQUFFLFlBQVksUUFBUSxtREFBbUQ7QUFDeEYsU0FBUyxvQkFBb0IsRUFBRSxpQkFBaUIsUUFBUSxnQkFBZ0I7QUFFeEUsTUFBTSxjQUFjO0FBRXBCLE1BQU0sVUFBVSxDQUFDLFVBQWtDLENBQUMsQ0FBQyxHQUNuRCxJQUFJLFFBQVEsMkRBQTJEO0lBQUU7RUFBUTtBQUVuRiw4RUFBOEU7QUFDOUUsdURBQXVEO0FBQ3ZELDhFQUE4RTtBQUU5RSxLQUFLLElBQUksQ0FBQyxpREFBaUQ7RUFDekQsT0FBTyxxQkFBcUIsUUFBUTtJQUFFLGVBQWUsQ0FBQyxPQUFPLEVBQUUsYUFBYTtFQUFDLElBQUk7QUFDbkY7QUFFQSxLQUFLLElBQUksQ0FBQyw2RUFBNkU7RUFDckYsTUFBTSxRQUFRO0lBQ1osY0FBYztJQUNkLFlBQVksS0FBSyxDQUFDLEdBQUcsQ0FBQztJQUN0QixZQUFZLFdBQVc7SUFDdkI7R0FDRDtFQUNELEtBQUssTUFBTSxhQUFhLE1BQU87SUFDN0IsYUFDRSxxQkFBcUIsUUFBUTtNQUFFLGVBQWUsQ0FBQyxPQUFPLEVBQUUsV0FBVztJQUFDLElBQUksY0FDeEUsT0FDQSxDQUFDLHVCQUF1QixFQUFFLFdBQVc7RUFFekM7QUFDRjtBQUVBLEtBQUssSUFBSSxDQUFDLGtGQUFrRjtFQUMxRixhQUFhLHFCQUFxQixXQUFXLGNBQWM7RUFDM0QsYUFBYSxxQkFBcUIsUUFBUTtJQUFFLGVBQWU7RUFBWSxJQUFJLGNBQWM7RUFDekYsYUFBYSxxQkFBcUIsUUFBUTtJQUFFLGVBQWUsQ0FBQyxPQUFPLEVBQUUsYUFBYTtFQUFDLElBQUksS0FBSztFQUM1RixhQUFhLHFCQUFxQixRQUFRO0lBQUUsZUFBZSxDQUFDLE9BQU8sRUFBRSxhQUFhO0VBQUMsSUFBSSxZQUFZO0FBQ3JHO0FBRUEsS0FBSyxJQUFJLENBQUMsNEVBQTRFO0VBQ3BGLE9BQU8scUJBQXFCLFFBQVE7SUFBRSxlQUFlLENBQUMsT0FBTyxFQUFFLGFBQWE7RUFBQyxJQUFJO0FBQ25GO0FBRUEsOEVBQThFO0FBQzlFLHFFQUFxRTtBQUNyRSw4RUFBOEU7QUFFOUUsS0FBSyxJQUFJLENBQUMsc0VBQXNFO0VBQzlFLE1BQU0sU0FBUyxNQUFNLGtCQUFrQixXQUFXO0VBQ2xELE9BQU8sa0JBQWtCO0VBQ3pCLGFBQWEsQUFBQyxPQUFvQixNQUFNLEVBQUU7QUFDNUM7QUFFQSxLQUFLLElBQUksQ0FBQyxzREFBc0Q7RUFDOUQsTUFBTSxTQUFTLE1BQU0sa0JBQ25CLFFBQVE7SUFBRSxlQUFlO0VBQTZCLElBQ3REO0VBRUYsT0FBTyxrQkFBa0I7RUFDekIsYUFBYSxBQUFDLE9BQW9CLE1BQU0sRUFBRTtBQUM1QztBQUVBLEtBQUssSUFBSSxDQUFDLHVGQUF1RjtFQUMvRixNQUFNLFdBQVcsS0FBSyxHQUFHLENBQUMsR0FBRyxDQUFDO0VBQzlCLEtBQUssR0FBRyxDQUFDLEdBQUcsQ0FBQyw2QkFBNkI7RUFDMUMsSUFBSTtJQUNGLE1BQU0sU0FBUyxNQUFNLGtCQUNuQixRQUFRO01BQUUsZUFBZSxDQUFDLE9BQU8sRUFBRSxhQUFhO0lBQUMsSUFDakQ7SUFFRixPQUFPLGtCQUFrQjtJQUN6QixhQUFhLEFBQUMsT0FBb0IsTUFBTSxFQUFFO0VBQzVDLFNBQVU7SUFDUixJQUFJLGFBQWEsV0FBVyxLQUFLLEdBQUcsQ0FBQyxNQUFNLENBQUM7U0FDdkMsS0FBSyxHQUFHLENBQUMsR0FBRyxDQUFDLDZCQUE2QjtFQUNqRDtBQUNGIn0=
// denoCacheMetadata=11174901722912866094,9865794634183937706