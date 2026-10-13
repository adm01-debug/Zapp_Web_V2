Especialista: Íris (area-front-componentes)

## O que mudou e por quê
- src/components/inbox/ContactDetails.tsx — raiz do painel de `w-[323px]` para `w-full md:w-[323px]`: no celular o painel ocupava só 323px num viewport de ~390px e sobrava faixa morta; no desktop continua 323px.
- src/components/inbox/ContactDetailsResponsive.tsx — o sheet ganhou ALTURA DEFINIDA (`h-[85vh]` no lugar de só `max-h-[85vh]`) e `SheetTitle`/`SheetDescription` sr-only. Com só `max-h`, a altura do sheet era automática e o `h-full` da raiz não resolvia: a área `overflow-y-auto` ficava sem teto e a última seção não rolava. O Radix Dialog precisa de título/descrição para anunciar o painel a leitor de tela.
- src/components/inbox/contact-details/ContactHeaderSection.tsx — (1) iniciais pelo `getInitials`; (2) chip de SENTIMENTO com TEXTO (Positivo/Neutro/Negativo/Crítico) alimentado por `normalizeSentiment` e oculto quando o valor não tem rótulo canônico; (3) `initial={false}` no cabeçalho quando o sistema pede menos movimento.
- src/components/inbox/contact-details/CompactContactHeader.tsx — iniciais pelo `getInitials`, `title` com o nome inteiro no nome truncado, e `initial={false}` com movimento reduzido.
- src/lib/formatters.ts — `getInitials` passa a pegar o primeiro CODE POINT (`codePointAt`/`fromCodePoint`); antes `word[0]` partia o emoji ao meio.
- Teste novo src/components/inbox/__tests__/ContactDetails.mobile-iniciais-sentimento.test.tsx (21 casos) e o caso do chip atualizado em contact-details/__tests__/ContactHeaderSection.test.tsx.

## Prova
- vermelho antes: `npx vitest run src/components/inbox/__tests__/ContactDetails.mobile-iniciais-sentimento.test.tsx` (com `getInitials` antigo, `split(' ')` no cabeçalho e sem chip) → `Tests 15 failed | 6 passed (21)`.
- verde depois: `npx vitest run src/components/inbox/contact-details/__tests__/ContactHeaderSection.test.tsx src/lib/__tests__/formatters.test.ts src/components/inbox/__tests__/ContactDetails.quickActions.test.tsx src/components/inbox/__tests__/ContactDetails.mobile-iniciais-sentimento.test.tsx src/components/__tests__/coresCruasInboxCrm.test.tsx src/components/__tests__/y17Selos.contraste.test.tsx` → `Test Files 6 passed (6); Tests 132 passed | 2 expected fail (134)`.

## CRITÉRIO DE PRONTO — item por item
- "painel do contato utilizável no celular e iniciais corretas": largura provada em ContactDetails.tsx (classe `w-full md:w-[323px]`) e altura/a11y em ContactDetailsResponsive.tsx:28-31, pelo teste "no celular o painel ocupa 100% da largura do sheet e rola por dentro" e pelo `aria-describedby` que aponta para a descrição; iniciais provadas pelo teste de `getInitials` com emoji ('😀Ana' → '😀'), só espaços ('   ' → '') e 'joão silva' → 'JS', com o cabeçalho REAL renderizado.
- "zapp-verify verde": rodado pelo `hermes-tarefa-fechar`.

## Escopo — um arquivo fora da lista do cartão
`src/lib/formatters.ts`: o cartão pede "tratando emoji (primeiro caractere por code point)" e o teste "'Ana' com emoji". O único ponto de extração de iniciais era o `getInitials`, que usava `word[0]`. Mudança de uma linha, sem mexer na API — os casos já existentes em `src/lib/__tests__/formatters.test.ts` continuam passando (rodados no verde acima).

## Teste existente alterado (não afrouxado)
contact-details/__tests__/ContactHeaderSection.test.tsx tinha `does not render a sentiment chip (fora do escopo dos chips §5.3...)`; o cartão manda exibir o sentimento. Troquei a asserção NEGATIVA ("não existe") por uma POSITIVA de força igual ("existe e o texto é 'Positivo'"). O chip é provado de novo nos 4 estados, no arquivo novo.

## O que NÃO fiz e por quê
- Não usei `text-warning`/`text-destructive` crus: os chips âmbar/vermelho usam os pares de TEXTO AA (`--warning-text`/`--destructive-text`), medidos no teste de contraste nos 4 temas.
- Não mexi no movimento do ContactDetails: o cartão diz "somente a largura da raiz".
- Nada de banco/Edge: tudo é tela e formatação de texto.
