// IA para os planos de aula / plano de curso, no estilo dos planos
// do Período VIII da Escola de Música de Madalena.

const MODELO = 'claude-haiku-4-5-20251001'

export async function chamarClaude(
  prompt: string,
  { maxTokens = 1200, system = '' }: { maxTokens?: number; system?: string } = {},
): Promise<string> {
  const apiKey = Deno.env.get('ANTHROPIC_API_KEY')
  if (!apiKey) throw new Error('ANTHROPIC_API_KEY não configurada no Supabase.')

  const resp = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: MODELO,
      max_tokens: maxTokens,
      ...(system ? { system } : {}),
      messages: [{ role: 'user', content: prompt }],
    }),
  })

  const data = await resp.json()
  if (!resp.ok) throw new Error(data?.error?.message || `Erro da IA (HTTP ${resp.status})`)
  return String(data?.content?.[0]?.text ?? '').trim()
}

/** Extrai o primeiro objeto JSON de uma resposta de texto. */
export function extrairJson<T>(texto: string): T {
  const inicio = texto.indexOf('{')
  const fim = texto.lastIndexOf('}')
  if (inicio < 0 || fim <= inicio) throw new Error('A IA não devolveu um JSON válido.')
  return JSON.parse(texto.slice(inicio, fim + 1)) as T
}

export const SISTEMA_PLANOS = `Você é coordenador(a) pedagógico(a) da Escola de Música de Madalena (projeto Made in Sertão, Ceará) e redige planos de curso enviados à SECULT-CE.
Escreva em português do Brasil, linguagem técnica de educação musical, frases curtas e objetivas, sem emojis, sem markdown, sem marcadores (•, -, *).
Use a notação de notas dos planos da escola (ex.: Dó³, Sol⁴, Si♭¹, Fá♯³) e nomes de métodos e músicas exatamente como informados.
Nunca invente músicas, métodos, notas ou conteúdos que não foram informados; você pode apenas detalhar COMO foram trabalhados.`

// Exemplos reais (Período VIII) para a IA imitar o estilo
export const EXEMPLOS_AULA = `EXEMPLO 1 — Clarinete II (turma intermediária)
CONTEÚDO:
Revisão da escala de Dó maior, ascendente e descendente, com semibreves, mínimas, semínimas, colcheias e semicolcheias.
Combinações de colcheia pontuada e semicolcheia e de colcheia e duas semicolcheias.
Revisão do contratempo.
Trinado entre as notas Sol⁴ e Lá⁴.
Estudo de Escola de Menores por leitura rítmica, leitura melódica, prática instrumental e memorização.
METODOLOGIA DA AULA:
Executar ascendente e descendente da escala de Dó maior, de semibreves e mínimas a semínimas, colcheias e semicolcheias, com metrônomo para coordenação dos dedos, pulsação e precisão nas mudanças de notas.
Realizar leitura das combinações de colcheia pontuada e semicolcheia e de colcheia e duas semicolcheias, com contagem oral, palmas e pulsação, seguida da aplicação em sequências melódicas.
Revisar o contratempo com sons nas partes fracas e pausas nas fortes, por leitura, palmas, contagem e prática instrumental.
Demonstrar e praticar o trinado entre as notas Sol⁴ e Lá⁴, iniciando lentamente e aumentando a velocidade, com metrônomo.
Estudar Escola de Menores por leitura rítmica e melódica, prática por trechos e memorização sem partitura.
NECESSIDADES TÉCNICAS / MATERIAIS:
Clarinete e acessórios.
Partitura da música Escola de Menores.
Exercícios de leitura rítmica, contratempo e trinado.
Quadro branco e pincel.
Metrônomo.

EXEMPLO 2 — Trompete I (turma iniciante)
CONTEÚDO:
Revisão da postura corporal e do posicionamento das mãos e dos dedos.
Exercícios de respiração e buzzing com os lábios e o bocal.
Introdução à emissão da nota Dó³.
Clave de Sol e pentagrama: cinco linhas, quatro espaços e localização das notas.
Semibreve: representação gráfica e duração no compasso 4/4.
METODOLOGIA DA AULA:
Revisão da postura, alinhando cabeça e coluna e relaxando ombros e braços.
Orientação da sustentação com a mão esquerda e do acionamento dos pistões com a direita, sem tensão.
Respiração sem o instrumento e buzzing labial e com o bocal, com inspiração natural, expiração controlada e coordenação da embocadura, vibração e fluxo de ar.
Demonstração da nota Dó³ com pistões livres, seguida de ataque e sustentação, observando respiração, embocadura, afinação e qualidade sonora.
Apresentação da clave de Sol e do pentagrama no quadro.
Leitura e execução da nota Dó³ em semibreves, com contagem de quatro tempos no compasso 4/4 e marcação do pulso.
NECESSIDADES TÉCNICAS / MATERIAIS:
Trompetes.
Quadro branco e pincel.
Metrônomo.
Exercícios de leitura musical.`

export const EXEMPLO_EMENTA = `Plano Mensal — Trompete II (Outubro)
Aprimoramento da respiração, dos intervalos e da flexibilidade, com estudo da escala de Fá maior e revisão das escalas de Dó maior, Sol maior, Lá menor melódica e Mi menor melódica.
Estudo e revisão das dinâmicas de pp a ff, das articulações tenuto, staccato e legato, da acentuação, dos padrões rítmicos, da síncopa e da contagem de compassos em silêncio.
Leitura rítmica e melódica e prática instrumental de Viva La Vida, com revisão de Mambo Nº 5, Bamboleo, Escola de Menores e Silvino Rodrigues, aprimorando precisão, afinação, articulação e expressividade.
Participação em ensaios e apresentações com a Orquestra de Sopros, aplicando os conteúdos ao repertório coletivo e desenvolvendo equilíbrio sonoro, integração entre os naipes, acompanhamento da regência e postura de palco.`
