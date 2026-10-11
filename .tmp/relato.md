Especialista: worker (design) (design-system-zapp)

## O que mudou e por quê
- src/components/auth/HeroBenefits.tsx: reescrito com os textos da V3 (título em duas linhas, 6 cartões, citação) — aproveitado do commit 741b8eb31 por cherry-pick e corrigido nos 5 pontos da recusa.
- src/components/auth/__tests__/HeroBenefits.test.tsx: teste novo cobrindo textos, citação com aspas curvas, citação fora do celular por classe e movimento reduzido.
- Só a apresentação: useAuthForm, handlers, bloqueio por tentativas e validações do Auth.tsx não foram tocados. Nenhuma cor literal: só `bg-card/60`, `border-border/30`, `text-foreground`, `text-muted-foreground`, `bg-primary/10`, `from-primary to-secondary`, `border-primary/20`.

## Prova
- vermelho antes: `git show 0a2862b45:src/components/auth/HeroBenefits.tsx > src/components/auth/HeroBenefits.tsx && npx vitest run src/components/auth/__tests__/HeroBenefits.test.tsx` → `Test Files 1 failed (1)` / `Tests 6 failed | 1 passed (7)` (o componente-base tem os textos antigos "O centro de comando do atendimento moderno").
- verde depois: `npx vitest run src/components/auth/__tests__/HeroBenefits.test.tsx` → `Test Files 1 passed (1)` / `Tests 7 passed (7)`.
- verificação: `zapp-verify . --rapido` → `OK tipos`, `OK lint`, `OK db_guard`, `OK migrations`; `VERIFY: VERDE SEM BANCO` (o banco local não é tocado por este cartão).

## Pontos do revisor (refazer 1)
- Ponto 1 (cartões opacos, relato contradizia o diff): os 6 cartões agora são `bg-card/60` + `backdrop-blur-sm` (antes `bg-card` opaco, sem blur). No relato: digo translúcido porque o diff tem a opacidade 60% e o blur; a afirmação anterior era falsa e foi retirada.
- Ponto 2 (escalonamento de 100 ms e atrasos longos): passo de 40 ms por item (`PASSO_ENTRADA = 0.04`), base `0.1`, cada item a `0.15 + index * 0.04` (último em 0.35 s), citação a `0.45`; a entrada do painel caiu de 0.6 s para 0.1 s e o teto do painel de 1.5 s para 0.45 s. Tudo continua só em `transform`/`opacity`.
- Ponto 3 (aspas retas): a citação agora usa aspas curvas, com a quebra de linha dentro do texto de forma que o conteúdo renderizado fica idêntico: `“Nós somos o que fazemos repetidamente; a excelência, portanto, não é um ato, mas um hábito.”` — o teste compara a string inteira, com as aspas curvas.
- Ponto 4 (teste sem movimento reduzido): `useReducedMotion` do framer-motion é substituído por um interruptor (`vi.mock`) ligado para `true`; o teste exige o conteúdo completo renderizado e que nenhum alvo (título, subtítulo, 6 itens, figura) fique com `opacity: 0` ou com `transform` de entrada. O mesmo teste também confere que o `figure` tem as classes `hidden` e `lg:block` (a citação sai do celular) e que a citação completa está presente.
- Ponto 5 (textos pequenos): os títulos dos cartões subiram de `text-2xs` (11 px) para `text-xs`; as descrições e o cargo "Filósofo" subiram de `text-3xs` (10 px) para `text-xs`. No celular as descrições continuam escondidas (`hidden ... lg:block`), então a grade segue com 3 colunas compactas com título apenas.

## O que NÃO fiz e por quê
- Não medi cor/contraste novo em navegador: este cartão não altera token nem introduz cor; usa as classes já existentes no projeto (`bg-card/60` é usado em 10+ arquivos, e a única superfície nova é a opacidade sobre o mapa, sem texto novo sobre cor nova).
- A "some no celular" é provada pela classe (`hidden lg:block`), não por layout: o jsdom não calcula media query. A prova de pixel exigiria Playwright, e o cartão não pede captura.
