#!/usr/bin/env node
// SL-103A — prova do teste do defeito: as MESMAS checagens dos testes de guarda,
// rodadas sobre o arquivo de HEAD (antes da correção) e sobre a cópia de trabalho
// (depois). Saída: "antes: VERMELHO/N verde" por arquivo.
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const ARQUIVOS = [
  'src/components/ui/button.tsx',
  'src/components/ui/card.tsx',
  'src/components/ui/accessible-toast.tsx',
  'src/components/transitions/RouteTransition.tsx',
];

// As MESMAS regexes dos testes de guarda (button/card/accessible-toast/RouteTransition).
const CHECAGENS = [
  ['import do runtime de animação por JS', /from ['"]framer-motion['"]/],
  ['renderiza motion.*', /\bmotion\.[a-z]/],
  ['usa AnimatePresence', /\bAnimatePresence\b/],
  ['usa whileHover', /whileHover=/],
  ['usa whileTap', /whileTap=/],
];

const raiz = process.cwd();
const antes = (rel) => execSync(`git show HEAD:${rel}`, { cwd: raiz, encoding: 'utf8' });
const depois = (rel) => readFileSync(resolve(raiz, rel), 'utf8');

let vermelhosAntes = 0;
for (const arquivo of ARQUIVOS) {
  const conteudoAntes = antes(arquivo);
  const conteudoDepois = depois(arquivo);
  const falhasAntes = CHECAGENS.filter(([, re]) => re.test(conteudoAntes)).map(([nome]) => nome);
  const falhasDepois = CHECAGENS.filter(([, re]) => re.test(conteudoDepois)).map(([nome]) => nome);
  if (falhasAntes.length) vermelhosAntes += 1;
  console.log(`${arquivo}`);
  console.log(`  HEAD (antes):   ${falhasAntes.length ? 'VERMELHO' : 'verde'}  ${falhasAntes.join(' | ')}`);
  console.log(`  cópia (depois): ${falhasDepois.length ? 'VERMELHO' : 'verde'}  ${falhasDepois.join(' | ')}`);
}
console.log(`\n${vermelhosAntes}/${ARQUIVOS.length} arquivos estavam VERMELHOS antes da correção.`);
process.exit(0);
