// ─────────────────────────────────────────────────────────────
// BANCO DE PEÇAS DO PLANO DE AULA
// Montado a partir dos planos de curso do Período VIII (2026.2):
// Clarinete II, Flauta Doce II, Percussão I, Trompete I e II, Trombone I e II.
// O professor clica nas peças trabalhadas na aula e a IA escreve o
// Conteúdo, a Metodologia e os Materiais no estilo dos modelos.
// Para acrescentar peças, basta editar as listas abaixo.
// ─────────────────────────────────────────────────────────────

export const CATEGORIAS_PECAS = [
  { id: 'tecnica', rotulo: 'Técnica' },
  { id: 'notas', rotulo: 'Notas e escalas' },
  { id: 'ritmo', rotulo: 'Ritmo e teoria' },
  { id: 'articulacao', rotulo: 'Articulação e expressão' },
  { id: 'repertorio', rotulo: 'Repertório e métodos' },
  { id: 'conjunto', rotulo: 'Prática de conjunto' },
  { id: 'materiais', rotulo: 'Materiais' },
]

const REPERTORIO_ORQUESTRA = [
  'Escola de Menores',
  'Silvino Rodrigues',
  'Mambo Nº 5',
  'Bamboleo',
  'Viva La Vida',
  "Can't Help",
  'Sou Bom Pastor',
  'O Bom Pastor',
  'Oração de São Francisco',
  'Quem é Essa que Avança',
  'Deus Me Proteja',
  'Eu Só Quero um Xodó',
  'Parabéns',
  'Hino Nacional Brasileiro',
  'Hino de Madalena',
]

const CONJUNTO_ORQUESTRA = [
  'Ensaio com a Orquestra de Sopros',
  'Apresentação pública com a Orquestra de Sopros',
  'Escuta coletiva e equilíbrio sonoro',
  'Entradas, cortes e acompanhamento da regência',
  'Postura de palco',
]

const RITMO_BASICO = [
  'Semibreve, mínima e semínima',
  'Pausas das figuras',
  'Colcheias e semicolcheias',
  'Combinações de colcheias e semicolcheias',
  'Compasso 2/4, 3/4 e 4/4',
  'Ligadura de prolongamento',
  'Ponto de aumento',
  'Leitura rítmica com contagem e palmas',
  'Leitura melódica',
  'Pentagrama e clave de Sol',
]

const RITMO_AVANCADO = [
  'Colcheia pontuada e semicolcheia',
  'Colcheia e duas semicolcheias',
  'Quiálteras de semínimas',
  'Quiálteras de colcheias',
  'Contratempo',
  'Síncopa',
  'Compasso 2/2',
  'Compasso 6/8',
  'Contagem de compassos em silêncio',
  'Leitura rítmica e melódica',
]

const ARTICULACAO = [
  'Legato',
  'Staccato',
  'Tenuto',
  'Marcato',
  'Acentuação',
  'Dinâmicas de pp a ff',
  'Expressividade e fraseado',
  'Afinação',
]

const TECNICA_METAIS = [
  'Respiração e controle da coluna de ar',
  'Buzzing com lábios e bocal',
  'Embocadura',
  'Postura corporal',
  'Emissão e sustentação sonora',
  'Intervalos e flexibilidade',
  'História e partes do instrumento',
  'Montagem e conservação do instrumento',
]

const MATERIAIS_SOPRO = [
  'Instrumento e acessórios',
  'Partituras do repertório',
  'Exercícios de leitura rítmica',
  'Metrônomo',
  'Quadro branco e pincel',
  'Afinador',
  'Estante de partitura',
]

const METODO_TENISON = [
  'Estudos Técnicos – Melódicos, Nível 1 – Primeira Etapa (Prof. Dr. Tenison Santana)',
  'Estudos Técnicos – Melódicos, Nível 1 – Segunda Etapa (Prof. Dr. Tenison Santana)',
  'O Pastorzinho',
]

// Peças por instrumento. A chave é procurada no nome da oficina.
const PECAS_POR_INSTRUMENTO = {
  clarinete: {
    tecnica: ['Postura, embocadura, respiração e emissão sonora', 'Digitação e coordenação dos dedos', 'Trinado (ex.: Sol⁴ e Lá⁴)', 'Regularidade sonora', 'Fluência instrumental'],
    notas: ['Escala de Dó maior', 'Escala de Fá maior', 'Escala de Sol maior', 'Escalas ascendentes e descendentes', 'Escalas com variações rítmicas'],
    ritmo: [...RITMO_BASICO, ...RITMO_AVANCADO],
    articulacao: ARTICULACAO,
    repertorio: [...REPERTORIO_ORQUESTRA, 'Estudo de trechos isolados do repertório', 'Memorização sem partitura'],
    conjunto: CONJUNTO_ORQUESTRA,
    materiais: [...MATERIAIS_SOPRO, 'Palhetas'],
  },
  'flauta doce': {
    tecnica: ['Montagem e higiene da flauta', 'Postura e respiração', 'Emissão suave do sopro', 'Vedação dos orifícios', 'Exploração de sons, silêncios, pulsação e duração'],
    notas: ['Nota SI (0/1)', 'Nota LÁ (0/12)', 'Nota SOL (0/123)', 'Nota DÓ (0/2)', 'Passagem SI → DÓ e DÓ → SI', 'Leitura das notas na clave de Sol'],
    ritmo: [...RITMO_BASICO, 'Semínima pontuada e colcheia', 'Contagem de compassos em silêncio'],
    articulacao: ['Staccato', 'Acento', 'Ritornelo', 'Frases musicais e respiração', 'Controle do sopro'],
    repertorio: ['Rima', 'Pon, Pon, Pon', 'Com meu martelo', 'Clarão da Lua', 'Boa tarde, meus meninos', 'A ovelha de Maria', 'Barcarola', 'Neve'],
    conjunto: ['Escuta coletiva', 'Execução em grupo', 'Memória e coordenação'],
    materiais: ['Flauta doce', 'Partituras das melodias', 'Exercícios de leitura rítmica', 'Quadro branco e pincel', 'Álcool/flanela para higiene'],
  },
  trompete: {
    tecnica: [...TECNICA_METAIS, 'Posicionamento das mãos e dos dedos', 'Digitação'],
    notas: ['Notas Dó³ a Dó⁴', 'Nota Si²', 'Notas Fá♯³ e Dó♯³', 'Escala de Dó maior', 'Escala de Fá maior', 'Escala de Sol maior', 'Escala de Lá menor melódica', 'Escala de Mi menor melódica'],
    ritmo: [...RITMO_BASICO, ...RITMO_AVANCADO],
    articulacao: [...ARTICULACAO, 'Mordente', 'Clap hands'],
    repertorio: [...METODO_TENISON, ...REPERTORIO_ORQUESTRA],
    conjunto: CONJUNTO_ORQUESTRA,
    materiais: [...MATERIAIS_SOPRO, 'Bocal'],
  },
  trombone: {
    tecnica: [...TECNICA_METAIS, 'Funcionamento da vara', 'Sete posições da vara', 'Glissando'],
    notas: ['Notas Si♭¹ a Fá²', 'Notas Sol² e Lá²', 'Leitura na clave de Fá', 'Escala de Si♭ maior', 'Escala de Mi♭ maior', 'Escala de Fá maior', 'Escala de Sol menor melódica', 'Escala de Ré menor melódica'],
    ritmo: [...RITMO_BASICO, ...RITMO_AVANCADO],
    articulacao: [...ARTICULACAO, 'Glissando'],
    repertorio: ['Método Trombone Fácil (Lélio Alves)', 'Mary Had a Little Lamb', ...METODO_TENISON, ...REPERTORIO_ORQUESTRA],
    conjunto: [...CONJUNTO_ORQUESTRA, 'Equilíbrio do naipe de trombones'],
    materiais: [...MATERIAIS_SOPRO, 'Bocal', 'Óleo para vara'],
  },
  percuss: {
    tecnica: ['Coordenação motora', 'Independência entre mãos e pés', 'Estabilidade do andamento', 'Postura na bateria', 'Empunhadura das baquetas'],
    notas: ['Chimbal, caixa e bumbo', 'Divisões binária, ternária e quaternária do pulso'],
    ritmo: ['Semínima, colcheia e semicolcheia', 'Contagem rítmica e subdivisão em 4/4', 'Combinações de semínimas, colcheias e semicolcheias', 'Ligadura de prolongamento', 'Ponto de aumento', 'Ritornelo e casas 1 e 2', 'Leitura rítmica'],
    articulacao: ['Dinâmicas', 'Acentuação', 'Precisão rítmica'],
    repertorio: ['Levadas básicas de Pop Rock', 'Variações de Pop Rock', 'O Pastorzinho', 'Beat It'],
    conjunto: ['Acompanhamento de grupo', 'Escuta coletiva'],
    materiais: ['Bateria', 'Baquetas', 'Pad de estudo', 'Metrônomo', 'Exercícios de leitura rítmica', 'Quadro branco e pincel', 'Caixa de som'],
  },
}

// Instrumentos sem plano modelo usam a base mais próxima.
const APELIDOS = {
  saxofone: 'clarinete',
  'flauta transversal': 'clarinete',
  euphonio: 'trombone',
  bombardino: 'trombone',
  tuba: 'trombone',
  trompa: 'trompete',
  bateria: 'percuss',
}

const PECAS_GERAIS = {
  tecnica: ['Postura', 'Respiração', 'Afinação', 'Coordenação motora', 'Fluência instrumental'],
  notas: ['Escala de Dó maior', 'Leitura das notas no pentagrama'],
  ritmo: [...RITMO_BASICO, ...RITMO_AVANCADO],
  articulacao: ARTICULACAO,
  repertorio: REPERTORIO_ORQUESTRA,
  conjunto: CONJUNTO_ORQUESTRA,
  materiais: MATERIAIS_SOPRO,
}

function normalizar(texto) {
  return String(texto || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
}

export function pecasDaOficina(nomeOficina) {
  const nome = normalizar(nomeOficina)
  const chaves = Object.keys(PECAS_POR_INSTRUMENTO)

  // "flauta doce" antes de "flauta transversal"
  const direta = chaves.find(chave => nome.includes(normalizar(chave)))
  if (direta) return PECAS_POR_INSTRUMENTO[direta]

  const apelido = Object.keys(APELIDOS).find(chave => nome.includes(chave))
  if (apelido) return PECAS_POR_INSTRUMENTO[APELIDOS[apelido]]

  return PECAS_GERAIS
}
