// ─────────────────────────────────────────────────────────────
// PERÍODO LETIVO — único lugar para trocar o semestre do sistema.
// No início de cada semestre: atualize PERIODO_ATUAL e adicione
// o novo período no topo de PERIODOS_DISPONIVEIS.
// ─────────────────────────────────────────────────────────────
export const PERIODO_ATUAL = '2026.2'

export const PERIODOS_DISPONIVEIS = ['2026.2', '2026.1']

// O ano letivo vem do período ("2026.2" → 2026), e não da data de hoje.
// Assim o sistema continua certo na virada do ano.
export function anoDoPeriodo(periodo = PERIODO_ATUAL) {
  const ano = Number(String(periodo).split('.')[0])
  return Number.isFinite(ano) && ano > 0 ? ano : new Date().getFullYear()
}

export const ANO_LETIVO_ATUAL = anoDoPeriodo(PERIODO_ATUAL)
