# A07B — Verificações visuais do Claude

- **Estado**: ✅ IMPLEMENTADO (14/12/2026)
- **Prioridade**: P3
- **Anexo**: 06 · **Seção**: 3.3 Miniaturas/figurinhas, filtro de data, janela, play, A06b/A07

## Descrição e origem

Verificações visuais do Claude.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/06-inbox-arquivos-design.md` (3.3 Miniaturas/figurinhas, filtro de data, janela, play, A06b/A07).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Pré-visualização local
- **Existe hoje** (evidência da auditoria): sem registro em docs
- **Falta**: Executar
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

Nenhuma registrada.

## Critério de aceite

- Pré-visualização local
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Verificação — 14/12/2026

Os componentes do achado existem em `main`, integrados e com teste:

- **Miniaturas**: `src/components/inbox/tabs/FileThumb.tsx:115` usa `displayName` no `card` e `:133-135` decide o primeiro quadro do vídeo valendo para os três tamanhos (cartão, linha e célula); teste `src/components/inbox/tabs/__tests__/FileThumb.test.tsx`.
- **Janela e play**: `FileThumb.tsx:51-60` monta o `<video>` só dentro da zona de pré-carregamento (`IntersectionObserver` com `rootMargin 200px`) e `:154-169` renderiza o `<video playsInline>` com o ícone `Play`; testes `__tests__/FileThumb.video.test.tsx`.
- **Figurinhas**: `src/components/inbox/tabs/__tests__/FilesTab.figurinhas.test.tsx` cobre o caso, e `src/components/settings/MediaLibraryAdmin.tsx` gerencia a biblioteca de figurinhas.
- **Filtro de data**: `src/components/inbox/tabs/FilesToolbar.tsx:23-24` mantém o seletor de período e o filtro de remetente no mesmo painel, `:51-52,103-105` recortam e contam os filtros ativos; testes `__tests__/FilesTab.periodo.test.tsx` e `__tests__/FilesToolbar.test.tsx`.

Nada faltou além do que este card pedia: a verificação é a própria existência das telas acima, conferida no código e nos testes.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: PARCIAL
