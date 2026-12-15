# A06B — Nome acessível do play com nome do arquivo

- **Estado**: ENTREGUE — IMPLEMENTADO (reverificado 10/12/2026 — falso negativo da auditoria)
- **Prioridade**: P2
- **Anexo**: 06 · **Seção**: 3.3 Miniaturas/figurinhas, filtro de data, janela, play, A06b/A07

## Descrição e origem

Nome acessível do play com nome do arquivo.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/06-inbox-arquivos-design.md` (3.3 Miniaturas/figurinhas, filtro de data, janela, play, A06b/A07).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: aria-label "Tocar áudio audio-a1.wav"
- **Existe hoje** (evidência da auditoria): AudioPlayButton.tsx:212 'Pausar áudio' : 'Tocar áudio'; :234 "Progresso do áudio" genéricos
- **Falta**: ~~Incluir nome + teste~~ — `AudioPlayButton.tsx` já cita o nome do arquivo no `aria-label` ("Tocar áudio recado.ogg"). 20/20 testes passando (`AudioPlayButton.test.tsx`, rodado nesta sessão).
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Leitor de tela não distingue vários áudios

## Dependências

Nenhuma registrada.

## Critério de aceite

- aria-label "Tocar áudio audio-a1.wav"
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (reverificado 10/12/2026 — falso negativo da auditoria)
