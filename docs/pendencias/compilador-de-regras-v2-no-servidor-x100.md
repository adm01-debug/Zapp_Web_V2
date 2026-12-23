# X100 — Compilador de regras v2 no servidor

- **Estado**: ENTREGUE — ✅ IMPLEMENTADO (05/12/2026)
- **Prioridade**: P1
- **Anexo**: 01 · **Seção**: 3.10 Talk X — Fase 9 · Segmentos (X099–X117: 1 concluído, 18 pendentes)

## Descrição e origem

Compilador de regras v2 no servidor.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.10 Talk X — Fase 9 · Segmentos (X099–X117: 1 concluído, 18 pendentes)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: talkx_segment_fields + talkx_compile_segment_rules
- **Existe hoje** (evidência da auditoria): Ambos = 0; compilador legado
- **Falta**: Migration
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Filtros comerciais do mock não existem

## Dependências

X037–X040

## Critério de aceite

- talkx_segment_fields + talkx_compile_segment_rules
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Entregue (05/12/2026)

**Achado da Fase 2:** `talkx_segment_fields` e `talkx_compile_segment_rules` já existiam
(`supabase/migrations/20261011003001_talkx_segment_fields.sql`, seed de 18 campos), mas ninguém
consumia a tabela: o motor `talkx_audience_query` mantinha a whitelist **copiada inline** (CASE de
20 campos) em `20261205182000_x126_estagio_funil_e_rfm_no_motor.sql`. O compilador
`talkx_compile_segment_rules` também não era chamado pelo front. Ou seja: a fonte oficial existia e
era ignorada — qualquer ajuste de campo/operador na tabela não tinha efeito na audiência real.

**O que foi feito**

- `supabase/migrations/20261205220000_x100_motor_le_whitelist.sql` — `talkx_audience_query` passa a
  ler `talkx_segment_fields` em tempo de execução:
  - campo presente na tabela: `kind`, `ops` e `source` (alias `c.` para `contacts`, `a.` para
    `talkx_contact_attributes`) vêm da tabela;
  - `enabled = false` na tabela: recusa com `22023` (falha fechada — nada é liberado por estar na
    tabela);
  - campo **ausente** da tabela: cai no fallback com a lista inline histórica, para nenhum filtro
    que funciona hoje deixar de funcionar.
- `scripts/db-audit/x100-motor-whitelist.test.sh` — PostgreSQL 17 descartável, aplica as migrations
  reais 2× e prova pelo SQL que o motor **executa de fato** (captura via `auto_explain` com plano
  aninhado): (a) idempotência, (b) campo da tabela filtra, (c) desabilitado recusa, (d) fallback
  inline preservado, (e) `kind` da tabela manda, (f) `source` decide o alias (`a.`/`c.`). 6/6 verdes.
- `.github/workflows/db-guard.yml` — step "Simular motor de audiencia lendo a whitelist oficial (X100)";
  `scripts/automation.config.json` — registro `legacy-d215252a39715919` (`doctor --static` = ok).

**Critério de aceite:** ✅ `talkx_segment_fields` + `talkx_compile_segment_rules` existem e o motor
consome a tabela; sem regressão nos filtros atuais (fallback provado no bloco (d)).

## Conferencia de 13/12/2026

Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: ✅ IMPLEMENTADO (05/12/2026)
