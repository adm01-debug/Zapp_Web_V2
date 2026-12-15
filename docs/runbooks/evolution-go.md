# Runbook — Evolution GO: rotação de credenciais e restart da VPS

> Issue #380. Cobre o que faltava em `docs/runbooks/secret-rotation.md` (que não lista
> `EVOLUTION_API_KEY`/`EVOLUTION_INSTANCE_TOKEN`) e em `docs/runbooks/deploy.md` §3.2
> (que só diz "reiniciar o container se `Exited`", sem checklist pós-restart).
> Referência de arquitetura: `docs/agentes/evolution-go.md`.

## Rotação de `EVOLUTION_API_KEY` (chave global)

### O que é

Chave global de autenticação da Evolution GO (`AUTHENTICATION_API_KEY` no container
`evolution-go-rxj2-api-1`), usada pelas edges em endpoints `/instance/*` (admin). Vive em
**dois lugares** sem suporte a dual-key — igual ao padrão de
`PREVIEW_EGRESS_SHARED_SECRET` em `secret-rotation.md`:
1. Secret `EVOLUTION_API_KEY` nas Edge Functions (Supabase Dashboard → Edge Functions →
   Manage secrets);
2. Variável de ambiente `AUTHENTICATION_API_KEY` do container `evolution-go-rxj2-api-1`
   (Hostinger → projeto `evolution-go-rxj2`, via MCP `HOSTINGER`).

### Quando rotar

- **Cadência recomendada: trimestral** (mesmo intervalo do `DESTINO_URL`).
- Imediatamente se: a chave aparecer em log/commit (ver achado F-01 de
  `docs/security/secret-surface-inventory.md`), membro com acesso ao painel Hostinger ou
  aos secrets do Supabase sair da equipe, ou suspeita de comprometimento da VPS.

### Procedimento (janela de indisponibilidade breve — sem dual-key)

**Tempo estimado:** 5–10 min. Durante a janela entre os passos 2 e 3, toda chamada
admin (`/instance/*`) às edges falha com 401 — não há como evitar sem dual-key na GO.

1. Gerar novo valor forte (ex.: `openssl rand -hex 32`).
2. Atualizar `AUTHENTICATION_API_KEY` no container `evolution-go-rxj2-api-1` via MCP
   `HOSTINGER` e reiniciar o container (mesma ação do runbook de restart abaixo).
3. **Imediatamente após** o container voltar: atualizar o secret `EVOLUTION_API_KEY` nas
   Edge Functions (Dashboard → Manage secrets — nunca `supabase secrets set` em texto
   puro no shell, que expõe o valor em `argv`).
4. Verificar: invocar a edge `connection-health-check` e confirmar `healthy` para a
   instância `PRINCIPAL`.
5. Registrar data, operador e motivo (comentário na issue #380 ou nova issue de
   segurança).

### Rollback

Se o passo 3 não puder ser feito logo após o 2 (ex.: falha no Dashboard), reverta o
`AUTHENTICATION_API_KEY` do container para o valor antigo e reinicie de novo — não deixe
a GO e a edge com valores diferentes por mais que alguns minutos.

## Rotação de `EVOLUTION_INSTANCE_TOKEN` (token da instância `PRINCIPAL`)

Já existe sincronização automática: se o token guardado (Vault/`EVOLUTION_INSTANCE_TOKEN`)
divergir do da GO, a tela de Conexões oferece "Sincronizar credencial"
(`lookupGoInstanceToken` em `supabase/functions/_shared/evolution-go-token-sync.ts`), que
busca o token atual via `GET /instance/all` (chave global) e grava no Vault. **Não** é
preciso runbook manual para este token — só para o global (`EVOLUTION_API_KEY`) acima,
porque a sincronização automática depende dele estar correto primeiro.

## Runbook: restart dos containers (incidente ou pós-rotação)

Containers do projeto `evolution-go-rxj2` (Hostinger, MCP `HOSTINGER`):
`evolution-go-rxj2-api-1`, `evolution-go-rxj2-postgres-1`, `evolution-go-rxj2-pg-backup-1`.

1. MCP `HOSTINGER` → VPS `srv1481814` → projeto `evolution-go-rxj2` → localizar o
   container (`Exited` ou que precisa da nova env var).
2. Reiniciar **primeiro** `-postgres-1` (se também precisar reiniciar), aguardar healthy,
   depois `-api-1`. Nunca reiniciar `-pg-backup-1` fora de uma rotação de credencial —
   ele só faz backup periódico, não serve tráfego.
3. **Checklist pós-restart** (nenhum passo aqui toca o Postgres da GO à mão — ver
   `docs/agentes/evolution-go.md` linha 16-18):
   - [ ] `GET /instance/all` (ou a tela de Conexões) mostra a instância `PRINCIPAL` com
     `connected:true`;
   - [ ] Invocar `connection-health-check` → `healthy` para `PRINCIPAL`;
   - [ ] Webhook ativo: `SELECT max(created_at) FROM messages WHERE sender = 'contact'`
     avança após enviar uma mensagem de teste (mesma query de `deploy.md` §3.2);
   - [ ] Se o restart foi por rotação de `EVOLUTION_API_KEY`: confirmar que o secret das
     Edge Functions já foi atualizado (passo 3 da seção de rotação acima) — caso
     contrário as edges voltam a receber 401.
4. Se `/instance/qr` travar no spinner após o restart, é o cenário de sessão órfã já
   coberto pelo runbook de `docs/agentes/evolution-go.md` §"QR Code não aparece" — a
   própria edge `evolution-api` (ação `connect`) resolve sozinha.

## Checklist de auditoria (somar ao semestral de `secret-rotation.md`)

- [ ] `EVOLUTION_API_KEY` — última rotação registrada? (cadência trimestral)
- [ ] Container `evolution-go-rxj2-api-1` com a mesma `AUTHENTICATION_API_KEY` do secret
  `EVOLUTION_API_KEY` nas Edge Functions? (divergência = 401 silencioso em admin)
