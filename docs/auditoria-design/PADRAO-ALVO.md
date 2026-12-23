# Padrão-alvo de design — Zapp Web V2

Base: código no commit `e568a975`. Cada decisão parte do valor que já predomina no código, para mudar o mínimo possível.
As etapas que levam o sistema até aqui estão em `PLANO-150.md`; as medições, em `AUDITORIA.md`.

**Como ler:** a parte A vale para qualquer sistema da casa. A parte B é só do Zapp Web V2 e não muda a marca.

## Definição de tela aprovada

Nenhum espaço vazio, nenhuma quebra e nenhum elemento fora de proporção em 375, 1366 e 1920 px, nos temas claro e escuro, com nome de 80 caracteres, valor de 9 dígitos, lista vazia, 1 item e centenas de itens.

---

# Parte A — Regra comum (reaproveitável)

## A1. Texto: 7 papéis

Tamanhos fixos. Nenhum cresce com a largura da tela.

| Papel | Token | Tamanho / linha | Peso | Espaço entre letras | Onde usar |
|---|---|---|---|---|---|
| Apoio | `text-xs` | 12 / 16 px | 400 ou 500 | normal | legenda, hora, etiqueta, contador, cabeçalho de tabela |
| Corpo | `text-sm` | 14 / 20 px | 400 | normal | texto, célula, campo no computador, botão, menu |
| Corpo de vitrine e campo no toque | `text-base` | 16 / 24 px | 400 | normal | campo no celular, login |
| Título de card | `text-base` | 16 / 24 px | 600 | normal | `CardTitle`, nome em cartão |
| Título de seção e de janela | `text-lg` | 18 / 28 px | 600 | normal | seção da página, `DialogTitle` |
| Título de página | `text-2xl` | 24 / 32 px | 700 | -0,025em | um por tela, sempre `h1` |
| Número de destaque | `text-2xl` ou `text-3xl` | 24 / 32 ou 30 / 36 px | 700, `tabular-nums` | normal | 24 px na fileira de indicadores; 30 px só para um número por tela |

- `text-xl` (20 px) fica para o título de subtela aberta dentro de um módulo, como o relatório de uma campanha.
- Nada abaixo de 12 px. Em tela de trabalho nada passa de 30 px. Acima de 36 px, só em vitrine (login, 404, instalação).
- Todo título sem classe herda valor fixo: `h1` 24, `h2` 18, `h3` 16, `h4` 14 px. Parágrafo sem classe herda 14 px.
- Pesos: 400, 500, 600 e 700, iguais nos dois temas.
- Linha de leitura com até 75 caracteres. Com a letra de 14 px do sistema isso dá `max-w-[47ch]`; `max-w-prose` passa de 90.
- Número em coluna: à direita, com `tabular-nums`.

**Por que a linha de 12 px usa 16 (1,33):** é texto de apoio de uma linha. Texto corrido usa 14/20 (1,43).

## A2. Espaço

Grade de 4 px. Escala: **4, 8, 12, 16, 24, 32, 48, 64**. Exceção única: 2 px entre título e subtítulo ou dentro de etiqueta.

| Papel | Valor |
|---|---|
| Margem da página (`--layout-gutter`) | 16 px até 767 · 24 px de 768 a 1279 · 32 px a partir de 1280 |
| Respiro entre seções | 24 px |
| Respiro entre cards da mesma fileira | 16 px |
| Respiro interno do card | 24 px padrão · 16 px compacto (`padding="sm"`) |
| Entre campos do formulário | 16 px |
| Entre rótulo e campo | 8 px |
| Entre ícone e texto | 8 px (o `gap` do componente; sem `mr-*` no ícone) |

A margem da página vem de um lugar só, o `ViewContainer`. A tela não acrescenta margem própria.

## A3. Largura

- Lista, tabela, painel, quadro e conversa: largura útil inteira.
- Formulário e configuração: `--layout-max-content` (1152 px), centralizado, igual em todas as telas.
- Janela (`DialogContent`): só pela propriedade `size` (`sm`, padrão, `lg`, `xl`, `full`).
- Painel lateral (`SheetContent`): `sm` 320, padrão 384 e `lg` 448 px; no celular, no máximo a tela menos 32 px.
- Janela, painel e card têm o tamanho do conteúdo e rolam por dentro quando passam da altura da tela.
- Cards da mesma fileira têm a mesma altura.
- Colunas lado a lado são equilibradas: nenhuma termina com área vazia sem função ao lado de outra cheia.
- Imagem tem proporção travada: nunca estica nem achata; o que sobra é cortado ou recebe fundo.

## A4. Controles

| Altura | Botão | Campo e seletor | Uso |
|---|---|---|---|
| 40 px | `default`, `icon` | padrão | formulário, barra de filtro, ação de página |
| 36 px | `sm` (só ícone: `icon` com `h-9 w-9`) | `sm` | barra densa, dentro de card |
| 32 px | `xs`, `icon-sm` | — | dentro de linha de tabela ou de lista |
| 24 px | `icon-xs` | — | limpar campo, remover etiqueta |
| 44 / 48 px | `lg` / `xl` | — | vitrine e ligação |

- Campo e botão na mesma linha têm a mesma altura.
- Botão de 28 px deixa de existir: com texto vira 32 (`xs`); só ícone vira 32 (`icon-sm`).
- No toque, todo alvo mede 44 × 44 px (`ALVO_TOQUE_GROSSO`). No mouse, o mínimo é 24 × 24 px.
- Um botão primário por tela. Os demais são `outline`, `ghost` ou `destructive`.
- Brilho e faixa animada saem dos botões. O hover muda só a cor.
- Apagado de item desativado: 50%.
- Foco: anel de 2 px na cor `--ring`, com 2 px de afastamento, igual em botão, campo e seletor.

## A5. Ícones

Uma biblioteca, `lucide-react`, com a espessura padrão.

| Tamanho | Uso |
|---|---|
| 14 px | dentro de botão `xs`, `icon-xs` e etiqueta |
| 16 px | ao lado de texto de 12 e 14 px, dentro de botão |
| 20 px | ao lado de título, botão só de ícone de 40 px, menu |
| 24 px | ícone de estado vazio e botão de ligação |

Um ícone por ação: editar `Pencil`, excluir `Trash2`, filtrar `SlidersHorizontal`, mais opções `MoreHorizontal`, atualizar `RefreshCw`, fechar `X`.

## A6. Forma

| Item | Valores |
|---|---|
| Raio | 4 px (`rounded-sm`: caixa de seleção, etiqueta) · 12 px (`rounded-lg`: botão, campo, menu, aba) · 16 px (`rounded-xl`: card, janela) · círculo (`rounded-full`) |
| Sombra | `shadow-sm` (card) · `shadow-md` (menu, dica) · `shadow-lg` (janela, aviso) |
| Borda | 1 px, cor `border`; opacidades aceitas: 100% e 50% |
| Fundo atrás de janela | uma receita só para `Dialog`, `AlertDialog`, `Sheet` e `Drawer` |

Os raios continuam ligados a `--radius`, então o ajuste de cantos do tema segue funcionando.

## A7. Camadas

| Nome | Valor | Quem usa |
|---|---|---|
| `z-raised` | 10 | cabeçalho fixo de tabela |
| `z-header` | 20 | cabeçalho de página |
| `z-fab` | 30 | botão flutuante |
| `z-nav` | 40 | barra inferior e cabeçalho do celular |
| `z-notice` | 45 | faixa de aviso do sistema |
| `z-overlay` | 50 | janela e painel lateral |
| `z-popover` | 60 | menu, seletor, dica |
| `z-toast` | 70 | aviso temporário |
| `z-call` | 80 | ligação recebida |
| `z-tour` | 90 | tour guiado |

Classe com o mesmo valor da camada (`z-10`, `z-20`) pode continuar escrita como número; a troca obrigatória é dos valores soltos. Um botão flutuante por canto. Avisos do sistema ficam em uma pilha só e não cobrem menu nem botão.

## A8. Movimento

150 ms (cor e hover), 200 ms (padrão), 250 ms (janela e painel). Uma curva: `--ease-smooth`. Transição só da propriedade que muda; `transition-all` sai. Com movimento reduzido, pelo sistema ou pelo ajuste do Zapp, animações infinitas param.

## A9. Tabela e lista

- Cabeçalho de 40 px fixo no topo, letra de 12 px; linha de 44 px no mínimo, maior só quando tem controle ou foto dentro; célula de 14 px com 12 px de respiro lateral.
- Texto à esquerda, número à direita. Texto cortado mostra o valor inteiro ao passar o mouse.
- Em 1366 × 768: primeiro dado visível sem rolar e pelo menos 8 linhas.
- Uma paginação e um estado vazio para o sistema todo.

## A10. Formulário

Rótulo sempre visível e ligado ao campo. Erro abaixo do campo, dizendo como corrigir, com `aria-invalid`. Obrigatório marcado com `*`. Telefone, CNPJ, CPF, CEP e moeda com máscara. O botão de envio trava enquanto grava.

## A11. Estados e retorno

- Toda leitura mostra carregando, vazio e erro. Erro nunca aparece como vazio.
- Vazio: ícone de 24 px, uma frase, uma orientação e, quando houver, um botão de tamanho normal.
- Erro: "Não foi possível <ação>." e o botão "Tentar novamente".
- Toda ação avisa se deu certo ou se falhou, por um único sistema de avisos (`sonner`).
- Ação destrutiva pede confirmação citando o item e a consequência.

## A12. Texto e formatos

- Maiúscula só na primeira palavra; nomes próprios à parte. Botão começa com verbo. Reticências com `…`.
- Data `dd/MM/aaaa`; data e hora `dd/MM/aaaa às HH:mm`; número `1.234,5`; moeda `R$ 1.234,56`; telefone `(11) 98765-4321` na leitura e `+55 (11) 98765-4321` onde o número é digitado ou discado, porque o WhatsApp exige o 55.
- Sem valor: `—`. Mensagem técnica do servidor nunca aparece crua.

---

# Parte B — Próprio do Zapp Web V2

## B1. O que não muda

Marca, azul primário, as 19 skins, tema claro e escuro, menu, estrutura das telas, fluxos e a biblioteca de interface (Radix com Tailwind).

**Decisões anteriores que ficam como estão:**

- texto branco sobre botão vermelho e cores vivas das skins (o contraste está medido em `AUDITORIA.md`, sem virar etapa);
- pílulas de status do Chat com 44 px de altura e letra de 15 px;
- Contatos com título principal só para leitor de tela, ao lado do texto visível;
- nomes SalesView e Journey nas abas da conversa;
- nenhuma informação sai do sistema: nenhuma etapa cria botão de copiar, exportar ou baixar.

## B2. Fontes

`Plus Jakarta Sans` na interface. `Outfit` só em título de página e no login, porque a marca já usa. `JetBrains Mono` só em código, chave e identificador; número usa `tabular-nums`. Carregar apenas os pesos 400, 500, 600 e 700, e o 400 da mono.

## B3. Cor em duas camadas

Primitivo (valor em `tokens.css`) → semântico (classe do Tailwind). A tela usa só o semântico.

| Papel | Preenchimento | Letra e ícone |
|---|---|---|
| Fundo e cartão | `bg-background`, `bg-card`, `bg-muted` | `text-foreground` |
| Texto suave | — | `text-muted-foreground`, sem opacidade |
| Primária | `bg-primary` | `text-primary` → `--primary-text`, por skin |
| Destrutiva | `bg-destructive` | `text-destructive` → `--destructive-text` |
| Sucesso | `bg-success` | `text-success` → `--success-text` |
| Alerta | `bg-warning` | `text-warning` → `--warning-text` |
| Informação | `bg-info` | `text-info` → `--info-text` |
| Borda de campo | `border-control` → `--control-border` | mínimo 3:1 |

Fundo e botão não mudam de cor. Muda só o tom usado como letra, porque hoje a cor de preenchimento é usada como letra e não alcança o contraste mínimo.

`accent` e `secondary` são cores de fundo e nunca pintam letra ou ícone. Estado nunca aparece só por cor: leva ícone ou texto.

## B4. Vocabulário único

| Usar | Em vez de |
|---|---|
| Chat | Inbox, Caixa de entrada |
| Teams (nome que está no menu) | Chat da Equipe, Equipe |
| Atendente | Agente (exceto "agente de IA") |
| E-mail | Email |
| Tag | Etiqueta |
| Prévia | Preview, Pré-visualização |
| Papel | Role |
| Ligação | Chamada (que fica só para consumo de API) |
| Apagar mensagem · Excluir registro | Deletar |
| Tentar novamente | Tentar de novo |

## B5. Tela de trabalho e vitrine

São vitrine: login, recuperar senha, nova senha, verificar e-mail, verificação em duas etapas, retorno do login, instalação, acesso negado e página não encontrada. Todas as outras são de trabalho, inclusive o Catálogo, que é usado pela equipe interna.

## B6. O que tem etapa e o que vale daqui para a frente

Nem toda linha deste padrão tem etapa entre as 150. Estes itens estão no backlog e, até lá, valem para código novo e para tela que já estiver sendo mexida:

- espaços de 6, 10 e 14 px (`*-1.5`, `*-2.5`, `*-3.5`);
- opacidade de borda diferente de 50%;
- `transition-all` fora dos componentes base;
- um ícone único por ação;
- redução dos pesos de fonte carregados no `index.html`;
- Tag, Prévia, Papel e Ligação no lugar dos sinônimos;
- "Não foi possível…" em todos os avisos de falha.

---

# Tabela de migração: valor atual → token

| Hoje | Vira |
|---|---|
| `text-3xs` (10 px), `text-2xs` (11 px), `text-[9px]` a `text-[12px]` | `text-xs` (12 px) |
| `text-[13px]` | `text-sm` em leitura; `text-xs` em legenda |
| `text-[15px]` | `text-sm`; `text-base` em título de card |
| `text-page-title` (38 px), título de 18, 20, 29 e 30 px | `text-2xl` (24 px) |
| `text-kpi-value`, `text-4xl`, `text-5xl` em número | `text-3xl` se for o único da tela; senão `text-2xl` |
| `CardTitle` de 24 px | 16 px, no próprio componente |
| `font-black`, `font-extrabold` | `font-bold` |
| `h-6` em botão de ícone | `size="icon-xs"` |
| `h-7`, `h-8` em botão | `size="xs"` ou `size="icon-sm"` |
| `h-9` em botão e campo | `size="sm"` |
| `rounded-md`, `rounded-[8px]` a `rounded-[13px]` | `rounded-lg` (12 px) |
| `rounded-2xl`, `rounded-3xl`, `rounded-[14px]` ou mais | `rounded-xl` (16 px) |
| `rounded-token-*` | removido |
| `shadow-xs` | `shadow-sm` |
| `shadow-xl`, `shadow-2xl`, `shadow-elevated`, `shadow-elev-*`, `shadow-[…]` | `shadow-md` em menu, `shadow-lg` em janela |
| `shadow-glow-*` | removido das telas de trabalho |
| `z-[…]` e número que não é o da camada certa | camada nomeada (A7); `z-10`, `z-20` etc. com o mesmo valor da camada podem ficar |
| `*-1.5` (6 px) | 4 ou 8 px |
| `*-2.5` (10 px) | 8 ou 12 px |
| `*-3.5` (14 px) | 12 ou 16 px |
| `--layout-gutter` 36 px | 16 / 24 / 32 px |
| `border-border/10` a `/80` | `border-border` ou `border-border/50` |
| `text-muted-foreground/NN` | `text-muted-foreground` |
| `text-accent`, `text-secondary` | `text-primary` ou `text-foreground` |
| `bg-blue-500` e demais cores de paleta | token de estado equivalente |
| `duration-300` ou mais | `duration-200` ou `duration-250` |
| `useToast` | `toast` do `sonner` em código novo; o existente passa por uma ponte |
| "Erro ao…", "Falha ao…" | "Não foi possível…" |
