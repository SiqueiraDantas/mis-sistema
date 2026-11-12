import { autenticar, buscarTodas, corsHeaders, jsonResponse, podeAcessarTurma } from '../_shared/auth.ts'
import { chamarClaude, EXEMPLO_EMENTA, SISTEMA_PLANOS } from '../_shared/ia.ts'

// Monta os DADOS do Plano de Curso (no modelo do Período VIII).
// O Word e o PDF são gerados no navegador a partir destes dados.
//
// Regra: só entram as datas em que houve CHAMADA (frequência registrada)
// para a turma no período. Para cada data, usa o registro da aula do professor.

const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro']

function horasEntre(inicio?: string, fim?: string): number | null {
  const m1 = String(inicio || '').match(/^(\d{1,2}):(\d{2})/)
  const m2 = String(fim || '').match(/^(\d{1,2}):(\d{2})/)
  if (!m1 || !m2) return null
  const min = (Number(m2[1]) * 60 + Number(m2[2])) - (Number(m1[1]) * 60 + Number(m1[2]))
  return min > 0 ? min / 60 : null
}

function linhasUnicas(textos: string[]): string[] {
  const vistas = new Set<string>()
  const linhas: string[] = []
  for (const t of textos) {
    for (const l of String(t || '').split(/\n+/).map(s => s.trim()).filter(Boolean)) {
      const chave = l.toLowerCase()
      if (!vistas.has(chave)) {
        vistas.add(chave)
        linhas.push(l)
      }
    }
  }
  return linhas
}

async function escreverEmenta(curso: string, mes: string, aulas: { conteudo: string }[]): Promise<string[]> {
  const conteudos = linhasUnicas(aulas.map(a => a.conteudo))
  if (conteudos.length === 0) return []

  const prompt = `${EXEMPLO_EMENTA}

Escreva o "Plano Mensal — ${curso} (${mes})" no MESMO estilo do exemplo, resumindo o que foi trabalhado nas aulas do mês listadas abaixo.

CONTEÚDOS DAS AULAS DE ${mes.toUpperCase()}:
${conteudos.join('\n')}

Regras: 4 a 6 parágrafos curtos (1 a 3 linhas cada), agrupando por tema (técnica, escalas/notas, ritmo e leitura, articulação, repertório, prática de conjunto). Use só o que está acima.
Responda SOMENTE com os parágrafos, um por linha, sem título.`

  try {
    const texto = await chamarClaude(prompt, { maxTokens: 900, system: SISTEMA_PLANOS })
    const paragrafos = texto
      .split(/\n+/)
      .map(s => s.replace(/^[-•*\d.)\s]+/, '').trim())
      .filter(s => s && !/^plano mensal/i.test(s))
    return paragrafos.length ? paragrafos : conteudos.slice(0, 6)
  } catch {
    // Sem IA: usa os próprios conteúdos registrados
    return conteudos.slice(0, 8)
  }
}

Deno.serve(async (req) => {
  const cors = corsHeaders(req)
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })

  const auth = await autenticar(req, ['professor', 'diretor', 'dev'])
  if (!auth.ok) return auth.response

  try {
    const { turma_id, data_inicio, data_fim, gerar_ementas = true } = await req.json()

    if (!turma_id || !data_inicio || !data_fim) {
      return jsonResponse(req, { erro: 'turma_id, data_inicio e data_fim são obrigatórios' }, 400)
    }

    if (!(await podeAcessarTurma(auth, turma_id))) {
      return jsonResponse(req, { erro: 'Sem permissão para esta turma.' }, 403)
    }

    const sb = auth.admin

    const { data: turma, error: erroTurma } = await sb
      .from('turmas')
      .select('*, oficinas(nome)')
      .eq('id', turma_id)
      .single()

    if (erroTurma || !turma) {
      return jsonResponse(req, { erro: 'Turma não encontrada.' }, 404)
    }

    const [{ data: professor }, chamadas, planos] = await Promise.all([
      turma.professor_id
        ? sb.from('profiles').select('*').eq('id', turma.professor_id).maybeSingle()
        : Promise.resolve({ data: null }),
      buscarTodas<{ data_aula: string }>(() =>
        sb.from('frequencias')
          .select('data_aula')
          .eq('turma_id', turma_id)
          .not('data_aula', 'is', null)
          .gte('data_aula', data_inicio)
          .lte('data_aula', data_fim)
          .order('data_aula')
          .order('id'),
      ),
      buscarTodas<{ data_aula: string; conteudo: string; metodologia: string; materiais: string }>(() =>
        sb.from('planos_aula')
          .select('data_aula, conteudo, metodologia, materiais')
          .eq('turma_id', turma_id)
          .gte('data_aula', data_inicio)
          .lte('data_aula', data_fim)
          .order('data_aula')
          .order('id'),
      ),
    ])

    const datasChamada = [...new Set(chamadas.map(c => c.data_aula))].sort()

    if (datasChamada.length === 0) {
      return jsonResponse(req, { erro: 'Nenhuma chamada registrada para esta turma no período escolhido.' }, 400)
    }

    const planoPorData = new Map(planos.map(p => [p.data_aula, p]))

    const aulas = datasChamada.map(data => {
      const p = planoPorData.get(data)
      return {
        data,
        conteudo: p?.conteudo || '',
        metodologia: p?.metodologia || '',
        materiais: p?.materiais || '',
        registrada: Boolean(p?.conteudo),
      }
    })

    const aulasSemRegistro = aulas.filter(a => !a.registrada).map(a => a.data)
    const registrosSemChamada = planos
      .map(p => p.data_aula)
      .filter(d => !datasChamada.includes(d))

    const curso = turma?.oficinas?.nome
      ? (turma.nome && turma.nome !== turma.oficinas.nome ? turma.nome : turma.oficinas.nome)
      : (turma?.nome || '')

    // Ementas: um "Plano Mensal" por mês do período
    const porMes = new Map<string, typeof aulas>()
    for (const a of aulas) {
      const chave = a.data.slice(0, 7)
      if (!porMes.has(chave)) porMes.set(chave, [])
      porMes.get(chave)!.push(a)
    }

    const ementas = await Promise.all(
      [...porMes.entries()].map(async ([chave, aulasMes]) => {
        const mes = MESES[Number(chave.slice(5, 7)) - 1]
        const registradas = aulasMes.filter(a => a.registrada)
        return {
          mes,
          titulo: `Plano Mensal — ${curso} (${mes})`,
          paragrafos: gerar_ementas
            ? await escreverEmenta(curso, mes, registradas)
            : linhasUnicas(registradas.map(a => a.conteudo)),
        }
      }),
    )

    const duracao = horasEntre(turma.horario_inicio, turma.horario_fim) ?? 1.5
    const totalHoras = Math.round(aulas.length * duracao * 10) / 10

    const dados = {
      entidade: 'ASSOCIAÇÃO MUSICAL DE MADALENA',
      projeto: 'MADE IN SERTÃO – ESCOLA DE MÚSICA DE MADALENA',
      curso: curso.toUpperCase(),
      vagas: turma.vagas ?? turma.capacidade ?? '',
      cargaHoraria: `${String(totalHoras).replace('.', ',')} h/a`,
      periodo: { inicio: data_inicio, fim: data_fim },
      horario: {
        inicio: turma.horario_inicio ? String(turma.horario_inicio).slice(0, 5) : '',
        fim: turma.horario_fim ? String(turma.horario_fim).slice(0, 5) : '',
      },
      professor: {
        nome: String(professor?.nome || '').toUpperCase(),
        email: professor?.email_contato || professor?.email || '',
        telefone: professor?.telefone || '',
        miniCurriculo: professor?.mini_curriculo || '',
      },
      ementas,
      aulas,
      avisos: { aulasSemRegistro, registrosSemChamada },
    }

    return jsonResponse(req, { ok: true, dados })
  } catch (e) {
    return jsonResponse(req, { erro: e instanceof Error ? e.message : String(e) }, 500)
  }
})
