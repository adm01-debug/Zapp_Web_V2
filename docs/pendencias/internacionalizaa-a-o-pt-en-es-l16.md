# L-16 — Internacionalização PT/EN/ES

- **Estado**: PARCIAL — dicionários completos nos 3 idiomas e escolha persistida; cobertura das telas em andamento
- **Prioridade**: P3
- **Anexo**: 08 · **Seção**: 3.4 Notificações, PWA e idioma

## Descrição e origem

Internacionalização PT/EN/ES.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/08-legado-e-codigo.md` (3.4 Notificações, PWA e idioma).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): DIVERGENTE.
- **Planejado**: IMPROVEMENT P3.3 ✅; CSF 23.11
- **Existe hoje** (evidência da auditoria): Dicionários (src/i18n/index.ts:6,126,246) e seletor (src/components/settings/LanguageSelector.tsx:13); nenhum componente usa t() (único consumidor de i18n é o seletor)
- **Falta**: migrar string por string das telas para `t()` (PT é o idioma de operação; nenhuma tela usa `t()` ainda)
- **Verificação byte-a-byte**: conferido em 13/12/2026 — `resources` em `src/i18n/index.ts`; `pt` e `en` tinham 93 chaves cada e `es` só 34 (59 chaves caíam no fallback PT). O seletor gravava apenas `localStorage`; `user_settings.language` só era escrito pela aba Aparência.

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Trocar idioma não muda nada — promessa falsa

## Dependências

Nenhuma registrada.

## Critério de aceite

- IMPROVEMENT P3.3 ✅; CSF 23.11
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Entrega (13/12/2026)

**Dicionários completos.** `es` recebeu as 59 chaves que faltavam (dashboard, inbox, contatos,
configurações, auth, erros, sucesso, tempo, gamificação). Os três idiomas agora têm as mesmas 93 chaves —
chave presente em `pt` e `en` está em `es`, sem cair no fallback português.

**A escolha do idioma agora sobrevive ao reload.** O seletor do cabeçalho de Configurações
(`src/components/settings/LanguageSelector.tsx`) chamava só `changeLanguage()`, que grava
`localStorage`; no próximo boot, `useUserSettings` lia `user_settings.language` e repunha o idioma
antigo — a troca "voltava sozinha". Novo caminho único `persistirIdioma(language)` em
`src/hooks/system/useUserSettings.ts`:

- aplica o idioma na hora (`updateSettings` → `changeAppLanguage`);
- grava **só** `{ user_id, language }` no upsert (`onConflict: 'user_id'`), então não zera tema,
  fonte ou TTS da mesma linha;
- grava o código que a coluna já usa (`pt-BR|en-US|es`), não a sigla do i18n;
- sem sessão, aplica o idioma e não escreve no banco.

**Testes**: `src/hooks/__tests__/useUserSettings.tema-idioma.test.tsx` +2 casos (persiste com as chaves
exatas do upsert; sem sessão não escreve) e `src/components/settings/__tests__/LanguageSelector.persistencia.test.tsx`
(pt-BR / en-US / es por item). Suítes `src/components/settings` + `src/hooks/__tests__` = 194 arquivos /
2202 testes verdes.

**Pendente**: migrar as strings das telas para `t()`. PT-BR é o idioma de operação da Promo (93% dos
usuários); traduzir tudo é custo alto sem demanda — fica como decisão de produto, não como bug.

## Histórico

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3917 --> - **Estado**: DIVERGENTE
<!-- origem 3917 --> - **Em andamento**: PR #3917 (trata deste item; conferir o estado antes de refazer)
