import { autenticar, corsHeaders, jsonResponse } from '../_shared/auth.ts'
import { chamarClaude, extrairJson, EXEMPLOS_AULA, SISTEMA_PLANOS } from '../_shared/ia.ts'

type Pecas = Record<string, string[]>

const ROTULOS: Record<string, string> = {
  tecnica: 'Técnica',
  notas: 'Notas e escalas',
  ritmo: 'Ritmo e teoria',
  articulacao: 'Articulação e expressão',
  repertorio: 'Repertório e métodos',
  conjunto: 'Prática de conjunto',
  materiais: 'Materiais usados',
}

function listarPecas(pecas: Pecas): string {
  return Object.entries(pecas || {})
    .filter(([, itens]) => Array.isArray(itens) && itens.length > 0)
    .map(([cat, itens]) => `${ROTULOS[cat] || cat}: ${itens.join('; ')}`)
    .join('\n')
}

async function escreverAula(body: {
  curso?: string
  pecas?: Pecas
  observacoes?: string
}) {
  const pecasTexto = listarPecas(body.pecas || {})
  const obs = String(body.observacoes || '').trim()

  if (!pecasTexto && !obs) {
    throw new Error('Marque as peças trabalhadas ou escreva o que foi feito na aula.')
  }

  const prompt = `${EXEMPLOS_AULA}

Agora escreva a linha da tabela de aulas para esta aula, no MESMO estilo dos exemplos.

CURSO: ${body.curso || 'não informado'}
O QUE FOI TRABALHADO (marcado pelo professor):
${pecasTexto || '(nenhuma peça marcada)'}
${obs ? `\nANOTAÇÕES DO PROFESSOR:\n${obs}` : ''}

Regras:
- "conteudo": 3 a 6 frases curtas, uma por linha, listando o que foi estudado.
- "metodologia": 3 a 7 frases, uma por linha, começando com verbos no infinitivo ou substantivos de ação (Executar, Revisar, Praticar, Demonstração, Orientação, Leitura…), dizendo COMO foi trabalhado.
- "materiais": itens curtos, um por linha, terminando com ponto. Use os materiais marcados; se nenhum foi marcado, deduza o mínimo necessário (instrumento, partituras citadas, metrônomo, quadro).
- Use apenas o que foi informado. Não invente músicas nem métodos.

Responda SOMENTE com JSON, sem texto antes ou depois:
{"conteudo": "...", "metodologia": "...", "materiais": "..."}`

  const texto = await chamarClaude(prompt, { maxTokens: 1500, system: SISTEMA_PLANOS })
  const json = extrairJson<{ conteudo: string; metodologia: string; materiais: string }>(texto)

  return {
    conteudo: String(json.conteudo || '').trim(),
    metodologia: String(json.metodologia || '').trim(),
    materiais: String(json.materiais || '').trim(),
  }
}

// Modo antigo (resumo do plano mensal a partir de uma aula) — mantido por compatibilidade
async function resumoMensal(body: { conteudo?: string; metodologia?: string; materiais?: string }) {
  const prompt = `Com base nas informações abaixo, gere um resumo conciso do Plano Mensal (4 a 6 frases, uma por linha) para o relatório SECULT-CE. Responda APENAS com as frases.

Conteúdo da aula: ${body.conteudo || ''}
${body.metodologia ? 'Metodologia: ' + body.metodologia : ''}
${body.materiais ? 'Materiais: ' + body.materiais : ''}`

  return { texto: await chamarClaude(prompt, { maxTokens: 600, system: SISTEMA_PLANOS }) }
}

Deno.serve(async (req) => {
  const cors = corsHeaders(req)

  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: cors, status: 200 })
  }

  const auth = await autenticar(req, ['professor', 'diretor', 'dev'])
  if (!auth.ok) return auth.response

  try {
    const body = await req.json()

    const resultado =
      body?.modo === 'aula'
        ? await escreverAula(body)
        : await resumoMensal(body)

    return jsonResponse(req, resultado)
  } catch (e) {
    return jsonResponse(req, { erro: e instanceof Error ? e.message : String(e) }, 500)
  }
})
