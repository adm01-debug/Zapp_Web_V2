# L-17 — Atalhos do app instalado / widget home screen

- **Estado**: ENTREGUE — ✅ IMPLEMENTADO
- **Prioridade**: P3
- **Anexo**: 08 · **Seção**: 3.4 Notificações, PWA e idioma

## Descrição e origem

Atalhos do app instalado / widget home screen.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/08-legado-e-codigo.md` (3.4 Notificações, PWA e idioma).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: IMPROVEMENT P3.10, FORGOTTEN 3.14
- **Existe hoje** (evidência da auditoria): public/manifest.json com 4 shortcuts (Chat, Teams, Email, Contatos); depende de PWA (L-15)
- **Falta**: —
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

integrações

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Baixo

## Dependências

L-15

## Critério de aceite

- IMPROVEMENT P3.10, FORGOTTEN 3.14
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Evidência da entrega

- `public/manifest.json`: `start_url: "/"`, `scope: "/"`, ícones 192/512 `any` e 192/512 `maskable` (+ favicon) e **4
  shortcuts** — `Chat /?view=inbox`, `Teams /?view=team-chat`, `Email /?view=email-chat`, `Contatos /?view=contacts`,
  cada um com `name`, `short_name`, `description`, `url` e `icons` 192/512. Os arquivos existem em `public/icons/`.
- Os `?view=` são rotas reais: `src/hooks/system/useNavigationHistory.ts:142-159` (`getViewFromUrl`) lê `?view=`, e
  `setViewParam` (L.170-190) é a única fonte que escreve a URL; o estado inicial da navegação nasce em
  `getViewFromUrl(defaultView)` (L.249) — o atalho abre direto na view pedida.
- Teste do manifest: `src/__tests__/pwa-manifest-shortcuts.test.ts` → **4/4 verdes** (valida os atalhos e os ícones).
- Nenhuma lacuna residual: o único "Falta" da auditoria já era `—`.

## Conferencia de 13/12/2026
Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.
<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: ✅ IMPLEMENTADO
<!-- origem 4062 -->   shortcuts** — `Chat /éview=inbox`, `Teams /éview=team-chat`, `Email /éview=email-chat`, `Contatos /éview=contacts`,
<!-- origem 4062 --> - Os `éview=` são rotas reais: `src/hooks/system/useNavigationHistory.ts:142-159` (`getViewFromUrl`) lê `éview=`, e
