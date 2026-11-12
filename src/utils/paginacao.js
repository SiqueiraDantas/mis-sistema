// O Supabase devolve no máximo 1000 linhas por consulta.
// Esta função busca todas as páginas até acabar.
// Use sempre com .order(...) na consulta, para a paginação ser estável.
export const TAMANHO_PAGINA = 1000

export async function buscarTodasPaginas(criarConsulta, tamanhoPagina = TAMANHO_PAGINA) {
  const registros = []

  for (let inicio = 0; ; inicio += tamanhoPagina) {
    const { data, error } = await criarConsulta().range(inicio, inicio + tamanhoPagina - 1)
    if (error) throw error
    registros.push(...(data || []))
    if (!data || data.length < tamanhoPagina) return registros
  }
}
