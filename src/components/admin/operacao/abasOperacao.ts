// Barrel das abas de operacao do admin. Existe separado para que o AdminView
// carregue as tres por `lazy` num unico chunk sob demanda: elas somam ~12 KB
// gzip e estouravam o budget de `total-assets` quando entravam no bundle inicial.
export { EventosTab } from '../EventosTab';
export { EcossistemaTab } from '../EcossistemaTab';
export { LimiaresTab } from '../LimiaresTab';
