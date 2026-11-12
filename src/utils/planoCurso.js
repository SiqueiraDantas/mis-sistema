// Gera o PLANO DE CURSO em Word (.docx) e PDF IGUAL ao modelo do Período VIII
// (feito no Word 2013). Medidas tiradas do PDF original, em pontos (pt):
//  - Arial 11 em tudo; rótulos em negrito; título 14 negrito; cabeçalho 18 sublinhado;
//    títulos das ementas 16 negrito; "Madalena, ..." 11 negrito.
//  - Cinza dos rótulos #D9D9D9; linha das assinaturas #EFEFEF; bordas pretas de 1 pt.
//  - Logo em x=69 y=31 (101 x 54 pt); texto do cabeçalho em x=180.
//  - Tabelas de x=58 a x=539/540 (identificação, mini currículo, ementas, aulas).
//  - Assinaturas: tabela de x=54 a 542, assinatura da coordenação na célula direita.

import JSZip from 'jszip'
import { jsPDF } from 'jspdf'

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']

export function dataBr(iso) {
  const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/)
  return m ? `${m[3]}/${m[2]}/${m[1]}` : ''
}

export function dataPorExtenso(data = new Date()) {
  return `${data.getDate()} de ${MESES[data.getMonth()]} de ${data.getFullYear()}`
}

function horaBr(hhmm) {
  const m = String(hhmm || '').match(/^(\d{1,2}):(\d{2})/)
  if (!m) return ''
  return m[2] === '00' ? `${Number(m[1])}h` : `${Number(m[1])}h${m[2]}`
}

export function textoHorario(horario) {
  const ini = horaBr(horario?.inicio)
  const fim = horaBr(horario?.fim)
  if (ini && fim) return `${ini} às ${fim}.`
  return ini || ''
}

export function textoPeriodo(periodo) {
  return `${dataBr(periodo?.inicio)} a ${dataBr(periodo?.fim)}`
}

export function nomeArquivoPlano(dados) {
  return `PLANO DE CURSO - ${dados.curso || 'TURMA'}`
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^\w\s-]/g, '')
    .replace(/\s+/g, '_')
}

function linhas(texto) {
  return String(texto || '')
    .split(/\n+/)
    .map(s => s.trim())
    .filter(Boolean)
}

function normalizar(s) {
  return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
}

// No modelo, o nome do professor no início do mini currículo fica em negrito.
// Detecta as primeiras palavras do texto que fazem parte do nome cadastrado.
export function separarNomeNoCurriculo(texto, nomeProfessor) {
  const original = String(texto || '')
  const conectores = new Set(['de', 'da', 'do', 'das', 'dos', 'e'])
  const nomes = new Set(normalizar(nomeProfessor).split(/\s+/).filter(Boolean))
  const re = /\S+/g
  let m
  let fimAceito = 0
  let fimNome = 0
  let qtdNomes = 0
  while ((m = re.exec(original))) {
    const palavra = m[0]
    const n = normalizar(palavra).replace(/[^a-z0-9]/g, '')
    const maiuscula = /^[A-ZÀ-Ý]/.test(palavra)
    // aceita palavras do nome cadastrado e, depois de 2 delas, outras com inicial maiúscula
    // (ex.: cadastro "CARMOS" e texto "Carmo")
    if (maiuscula && !conectores.has(n) && (nomes.has(n) || qtdNomes >= 2)) {
      qtdNomes++
      fimAceito = m.index + palavra.length
      fimNome = fimAceito
    } else if (conectores.has(n) && qtdNomes > 0) {
      fimAceito = m.index + palavra.length
    } else {
      break
    }
  }
  void fimAceito
  if (qtdNomes < 2) return { negrito: '', resto: original }
  return { negrito: original.slice(0, fimNome), resto: original.slice(fimNome) }
}

// ═════════════════════════════════════════════════════════════
// MEDIDAS DO MODELO (pt)
// ═════════════════════════════════════════════════════════════

const M = {
  margemEsq: 72,
  margemDir: 72,
  topoCorpo: 86,
  baseCorpo: 841.9 - 71,
  logo: { x: 69, y: 31, w: 101, h: 54 },
  cabecalho: { x: 180, baseline: 66, tam: 18 },
  numeroPagina: { xDir: 523, baseline: 806 },
  cinza: [217, 217, 217],
  cinzaClaro: [239, 239, 239],
  borda: 1,
  // Tabela de identificação: bordas em 58,122,226,342,411,476,539
  ident: { x: 58, col: [64, 104, 116, 69, 65, 63], padRotulo: 1, padValor: 4.2 },
  caixa: { x: 58, w: 480, pad: 5.4 }, // mini currículo e ementas
  aulas: { x: 58, col: [65, 141, 149, 127], pad: 4.8 },
  assin: { x: 54, col: [243, 244], alturaAssinatura: 65 },
  padV: 3, // margem de cima e de baixo das células
  depois: 8, // espaço depois de cada parágrafo (padrão Word 2013)
  fatorLinha: 1.149, // espaçamento simples do Arial
}

const twip = pt => Math.round(pt * 20)

// ═════════════════════════════════════════════════════════════
// WORD (.docx)
// ═════════════════════════════════════════════════════════════

const FONTE = 'Arial'

function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function run(texto, { negrito = false, tam = 11, sublinhado = false } = {}) {
  const meio = tam * 2
  return `<w:r><w:rPr><w:rFonts w:ascii="${FONTE}" w:hAnsi="${FONTE}" w:cs="${FONTE}" w:eastAsia="${FONTE}"/>${negrito ? '<w:b/><w:bCs/>' : ''}${sublinhado ? '<w:u w:val="single"/>' : ''}<w:sz w:val="${meio}"/><w:szCs w:val="${meio}"/></w:rPr><w:t xml:space="preserve">${esc(texto).replace(/\n/g, '</w:t><w:br/><w:t xml:space="preserve">')}</w:t></w:r>`
}

// runs: [{texto, negrito}]
function par(runs, { tam = 11, alinhar = 'left', antes = 0, depois = M.depois, recuo = 0, quebraAntes = false, manterComProximo = false } = {}) {
  const lista = typeof runs === 'string' ? [{ texto: runs }] : runs
  const jc = alinhar === 'justify' ? 'both' : alinhar
  const conteudo = lista.filter(r => r.texto).map(r => run(r.texto, { tam, negrito: r.negrito, sublinhado: r.sublinhado })).join('')
  return `<w:p><w:pPr>${quebraAntes ? '<w:pageBreakBefore/>' : ''}${manterComProximo ? '<w:keepNext/>' : ''}<w:spacing w:before="${twip(antes)}" w:after="${twip(depois)}" w:line="240" w:lineRule="auto"/>${recuo ? `<w:ind w:left="${twip(recuo)}"/>` : ''}<w:jc w:val="${jc}"/><w:rPr><w:rFonts w:ascii="${FONTE}" w:hAnsi="${FONTE}"/><w:sz w:val="${tam * 2}"/></w:rPr></w:pPr>${conteudo}</w:p>`
}

// parágrafo minúsculo para separar tabelas (o modelo usa fonte 1)
const SEPARADOR = `<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/><w:rPr><w:sz w:val="2"/><w:szCs w:val="2"/></w:rPr></w:pPr></w:p>`

function cel(largura, paragrafosXml, { span = 1, fundo = null, vAlign = 'top' } = {}) {
  return `<w:tc><w:tcPr><w:tcW w:w="${twip(largura)}" w:type="dxa"/>${span > 1 ? `<w:gridSpan w:val="${span}"/>` : ''}${fundo ? `<w:shd w:val="clear" w:color="auto" w:fill="${fundo}"/>` : ''}<w:vAlign w:val="${vAlign}"/></w:tcPr>${paragrafosXml || par('')}</w:tc>`
}

function tabela({ x, colunas, linhas: linhasXml, pad, cabecalhoRepete = false, semBordas = false }) {
  const largura = colunas.reduce((a, b) => a + b, 0)
  const borda = semBordas ? 'nil' : 'single'
  const bordas = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV']
    .map(b => `<w:${b} w:val="${borda}" w:sz="${M.borda * 8}" w:space="0" w:color="000000"/>`)
    .join('')
  const linhasFinal = linhasXml.map((l, i) =>
    cabecalhoRepete && i === 0 ? l.replace('<w:tr>', '<w:tr><w:trPr><w:tblHeader/></w:trPr>') : l,
  )
  return `<w:tbl><w:tblPr><w:tblW w:w="${twip(largura)}" w:type="dxa"/><w:tblInd w:w="${twip(x - M.margemEsq)}" w:type="dxa"/><w:tblBorders>${bordas}</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="${twip(M.padV)}" w:type="dxa"/><w:left w:w="${twip(pad)}" w:type="dxa"/><w:bottom w:w="${twip(M.padV)}" w:type="dxa"/><w:right w:w="${twip(pad)}" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${colunas.map(c => `<w:gridCol w:w="${twip(c)}"/>`).join('')}</w:tblGrid>${linhasFinal.join('')}</w:tbl>`
}

const tr = (...cels) => `<w:tr>${cels.join('')}</w:tr>`
const trAltura = (altura, ...cels) => `<w:tr><w:trPr><w:trHeight w:val="${twip(altura)}" w:hRule="exact"/></w:trPr>${cels.join('')}</w:tr>`

const CINZA_HEX = 'D9D9D9'
const CINZA_CLARO_HEX = 'EFEFEF'

function imagemInline(rId, larguraPt, alturaPt, id, nome) {
  const cx = Math.round(larguraPt * 12700)
  const cy = Math.round(alturaPt * 12700)
  return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${id}" name="${nome}"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${id}" name="${nome}.png"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rId}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`
}

function imagemAncorada(rId, xPt, yPt, larguraPt, alturaPt, id, nome) {
  const cx = Math.round(larguraPt * 12700)
  const cy = Math.round(alturaPt * 12700)
  return `<w:r><w:drawing><wp:anchor distT="0" distB="0" distL="0" distR="0" simplePos="0" relativeHeight="1" behindDoc="0" locked="0" layoutInCell="1" allowOverlap="1"><wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="page"><wp:posOffset>${Math.round(xPt * 12700)}</wp:posOffset></wp:positionH><wp:positionV relativeFrom="page"><wp:posOffset>${Math.round(yPt * 12700)}</wp:posOffset></wp:positionV><wp:extent cx="${cx}" cy="${cy}"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:wrapNone/><wp:docPr id="${id}" name="${nome}"/><wp:cNvGraphicFramePr/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${id}" name="${nome}.png"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rId}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:anchor></w:drawing></w:r>`
}

function documentoXml(dados, { dataDocumento, comAssinatura }) {
  const [c0, c1, c2, c3, c4, c5] = M.ident.col
  const rot = (texto, largura, span = 1) =>
    cel(largura, par([{ texto, negrito: true }]), { span, fundo: CINZA_HEX })
  // valores com a mesma regra do modelo (último parágrafo com 8 pt depois)
  const valor = (texto, largura, span = 1) => {
    const ls = linhas(texto)
    const ps = (ls.length ? ls : ['']).map((l, i, arr) =>
      par(l, { recuo: M.ident.padValor - M.ident.padRotulo, depois: i === arr.length - 1 ? M.depois : 4 }),
    ).join('')
    return cel(largura, ps, { span })
  }

  const periodo = `${dataBr(dados.periodo?.inicio)} a\n${dataBr(dados.periodo?.fim)}`

  const ident = tabela({
    x: M.ident.x,
    colunas: M.ident.col,
    pad: M.ident.padRotulo,
    linhas: [
      tr(rot('ENTIDADE:', c0), valor(dados.entidade, c1 + c2 + c3 + c4 + c5, 5)),
      tr(rot('PROJETO:', c0), valor(dados.projeto, c1 + c2 + c3 + c4 + c5, 5)),
      tr(
        rot('NOME DO CURSO:', c0),
        valor(dados.curso, c1 + c2, 2),
        cel(c3, par([{ texto: 'VAGAS:', negrito: true }, { texto: ` ${dados.vagas ?? ''}` }]), { fundo: CINZA_HEX }),
        rot('CARGA HORÁRIA:', c4),
        valor(dados.cargaHoraria, c5),
      ),
      tr(
        rot('DATA:', c0),
        valor(periodo, c1 + c2, 2),
        valor('', c3),
        rot('HORÁRIO:', c4),
        valor(textoHorario(dados.horario), c5),
      ),
      tr(
        rot('NOME DO PROFESSOR (A):', c0 + c1, 2),
        rot('E-MAIL:', c2 + c3, 2),
        rot('TELEFONE:', c4 + c5, 2),
      ),
      tr(
        valor(dados.professor?.nome, c0 + c1, 2),
        valor(dados.professor?.email, c2 + c3, 2),
        valor(dados.professor?.telefone, c4 + c5, 2),
      ),
    ],
  })

  const { negrito: nomeNegrito, resto } = separarNomeNoCurriculo(dados.professor?.miniCurriculo, dados.professor?.nome)
  const curriculoPs = linhas(resto).length || nomeNegrito
    ? (() => {
        const ls = String(resto || '').split(/\n+/)
        return ls.map((l, i) => par(
          i === 0 && nomeNegrito ? [{ texto: nomeNegrito, negrito: true }, { texto: l }] : [{ texto: l.trim() }],
          { alinhar: 'justify' },
        )).join('')
      })()
    : par('')

  const curriculo = tabela({
    x: M.caixa.x,
    colunas: [M.caixa.w],
    pad: M.caixa.pad,
    linhas: [
      tr(cel(M.caixa.w, par([{ texto: 'MINI CURRÍCULO DO PROFESSOR:', negrito: true }]), { fundo: CINZA_HEX })),
      tr(cel(M.caixa.w, curriculoPs)),
    ],
  })

  const ementasConteudo = (dados.ementas || []).map((e, i) =>
    par([{ texto: e.titulo, negrito: true }], { tam: 16, antes: i === 0 ? 8 : 0, depois: 6, manterComProximo: true }) +
    (e.paragrafos || []).map(p => par(p, { alinhar: 'justify', depois: 6 })).join(''),
  ).join('')

  const ementas = tabela({
    x: M.caixa.x,
    colunas: [M.caixa.w],
    pad: M.caixa.pad,
    linhas: [
      tr(cel(M.caixa.w, par([{ texto: 'EMENTAS:', negrito: true }]), { fundo: CINZA_HEX })),
      tr(cel(M.caixa.w, ementasConteudo || par(''))),
    ],
  })

  const [a0, a1, a2, a3] = M.aulas.col
  const celAula = (texto, largura) => {
    const ls = linhas(texto)
    const ps = (ls.length ? ls : ['']).map((l, i, arr) => par(l, { depois: i === arr.length - 1 ? M.depois : 4 })).join('')
    return cel(largura, ps)
  }
  const aulas = tabela({
    x: M.aulas.x,
    colunas: M.aulas.col,
    pad: M.aulas.pad,
    cabecalhoRepete: true,
    linhas: [
      tr(
        cel(a0, par([{ texto: 'DATA:', negrito: true }]), { fundo: CINZA_HEX }),
        cel(a1, par([{ texto: 'CONTEÚDO:', negrito: true }]), { fundo: CINZA_HEX }),
        cel(a2, par([{ texto: 'METODOLOGIA DA\nAULA:', negrito: true }]), { fundo: CINZA_HEX }),
        cel(a3, par([{ texto: 'NECESSIDADES TÉCNICAS / MATERIAIS', negrito: true }]), { fundo: CINZA_HEX }),
      ),
      ...(dados.aulas || []).map(a => tr(
        celAula(dataBr(a.data), a0),
        celAula(a.conteudo, a1),
        celAula(a.metodologia, a2),
        celAula(a.materiais, a3),
      )),
    ],
  })

  const [s0, s1] = M.assin.col
  const celAssinatura = comAssinatura
    ? cel(s1, `<w:p><w:pPr><w:spacing w:before="0" w:after="0"/><w:jc w:val="center"/></w:pPr>${imagemInline('rIdAssinatura', 230, 40, 3, 'Assinatura')}</w:p>`, { vAlign: 'bottom' })
    : cel(s1, par(''))
  const assinaturas = tabela({
    x: M.assin.x,
    colunas: M.assin.col,
    pad: 5.4,
    linhas: [
      trAltura(M.assin.alturaAssinatura, cel(s0, par('')), celAssinatura),
      tr(
        cel(s0, par([{ texto: 'PROFESSOR(A)', negrito: true }], { alinhar: 'center' }), { fundo: CINZA_CLARO_HEX }),
        cel(s1, par([{ texto: 'COORDENAÇÃO PEDAGÓGICA', negrito: true }], { alinhar: 'center' }), { fundo: CINZA_CLARO_HEX }),
      ),
    ],
  })

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing">
<w:body>
${par([{ texto: 'PLANO DE CURSO', negrito: true }], { tam: 14, alinhar: 'center', depois: 5 })}
${ident}
${SEPARADOR}
${curriculo}
<w:p><w:pPr><w:pageBreakBefore/><w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/><w:rPr><w:sz w:val="2"/></w:rPr></w:pPr></w:p>
${ementas}
${SEPARADOR}
${aulas}
${par('')}
${par([{ texto: `Madalena, ${dataDocumento}`, negrito: true }], { alinhar: 'center' })}
${par('', { depois: 0 })}
${assinaturas}
${SEPARADOR}
<w:sectPr>
  <w:headerReference w:type="default" r:id="rIdHeader"/>
  <w:footerReference w:type="default" r:id="rIdFooter"/>
  <w:pgSz w:w="11906" w:h="16838"/>
  <w:pgMar w:top="${twip(M.topoCorpo)}" w:right="${twip(M.margemDir)}" w:bottom="${twip(71)}" w:left="${twip(M.margemEsq)}" w:header="${twip(M.logo.y)}" w:footer="${twip(35)}" w:gutter="0"/>
</w:sectPr>
</w:body>
</w:document>`
}

function cabecalhoXml(temLogo) {
  // Texto em x=180 com linha de base em ~66 pt; logo ancorado em (69, 31)
  const logo = temLogo ? imagemAncorada('rIdLogo', M.logo.x, M.logo.y, M.logo.w, M.logo.h, 1, 'Logo') : ''
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:hdr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing">
<w:p><w:pPr><w:spacing w:before="${twip(19)}" w:after="0" w:line="240" w:lineRule="auto"/><w:ind w:left="${twip(M.cabecalho.x - M.margemEsq)}"/></w:pPr>${logo}${run('ESCOLA DE MÚSICA DE MADALENA', { tam: M.cabecalho.tam, sublinhado: true })}</w:p>
</w:hdr>`
}

const RODAPE_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:ftr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
<w:p><w:pPr><w:spacing w:before="0" w:after="0"/><w:jc w:val="right"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="${FONTE}" w:hAnsi="${FONTE}"/><w:sz w:val="22"/></w:rPr><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:rPr><w:rFonts w:ascii="${FONTE}" w:hAnsi="${FONTE}"/><w:sz w:val="22"/></w:rPr><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r><w:r><w:rPr><w:rFonts w:ascii="${FONTE}" w:hAnsi="${FONTE}"/><w:sz w:val="22"/></w:rPr><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:rPr><w:rFonts w:ascii="${FONTE}" w:hAnsi="${FONTE}"/><w:sz w:val="22"/></w:rPr><w:t>1</w:t></w:r><w:r><w:rPr><w:rFonts w:ascii="${FONTE}" w:hAnsi="${FONTE}"/><w:sz w:val="22"/></w:rPr><w:fldChar w:fldCharType="end"/></w:r></w:p>
</w:ftr>`

const ESTILOS_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="${FONTE}" w:hAnsi="${FONTE}" w:cs="${FONTE}" w:eastAsia="${FONTE}"/><w:sz w:val="22"/><w:szCs w:val="22"/><w:lang w:val="pt-BR"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="${twip(M.depois)}" w:line="240" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>
</w:styles>`

export async function gerarDocxPlanoCurso(dados, { logoBytes = null, assinaturaBytes = null, dataDocumento = dataPorExtenso() } = {}) {
  const zip = new JSZip()
  const temLogo = Boolean(logoBytes)
  const comAssinatura = Boolean(assinaturaBytes)

  zip.file('[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Default Extension="png" ContentType="image/png"/>
<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
<Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/>
<Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>
</Types>`)

  zip.file('_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`)

  zip.file('word/_rels/document.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
<Relationship Id="rIdHeader" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/>
<Relationship Id="rIdFooter" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/>
${comAssinatura ? '<Relationship Id="rIdAssinatura" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/assinatura.png"/>' : ''}
</Relationships>`)

  zip.file('word/_rels/header1.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
${temLogo ? '<Relationship Id="rIdLogo" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/logo.png"/>' : ''}
</Relationships>`)

  if (temLogo) zip.file('word/media/logo.png', logoBytes)
  if (comAssinatura) zip.file('word/media/assinatura.png', assinaturaBytes)

  zip.file('word/styles.xml', ESTILOS_XML)
  zip.file('word/document.xml', documentoXml(dados, { dataDocumento, comAssinatura }))
  zip.file('word/header1.xml', cabecalhoXml(temLogo))
  zip.file('word/footer1.xml', RODAPE_XML)

  return zip.generateAsync({
    type: 'blob',
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  })
}

// ═════════════════════════════════════════════════════════════
// PDF (mesmas medidas, em pt)
// ═════════════════════════════════════════════════════════════

export function gerarPdfPlanoCurso(dados, { logoDataUrl = null, assinaturaDataUrl = null, dataDocumento = dataPorExtenso(), fontes = null } = {}) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' })
  const L = doc.internal.pageSize.getWidth()

  // Fonte métrica-compatível com Arial (Liberation Sans) + símbolos ⁴ ♭ ♯
  let FONTE_PDF = 'helvetica'
  if (fontes?.regular && fontes?.bold) {
    doc.addFileToVFS('Sertao-Regular.ttf', fontes.regular)
    doc.addFileToVFS('Sertao-Bold.ttf', fontes.bold)
    doc.addFont('Sertao-Regular.ttf', 'Sertao', 'normal')
    doc.addFont('Sertao-Bold.ttf', 'Sertao', 'bold')
    FONTE_PDF = 'Sertao'
  }

  // calibrado com o PDF original (Word 2013): linha de 11 pt ≈ 12,9 pt
  const alturaLinha = tam => tam * 1.17
  const ascendente = tam => tam * 0.905 + tam * 0.12

  const PADV = 3.5 // margem vertical das células (calibrada com o original)
  let y = M.topoCorpo

  function fonte(negrito, tam) {
    doc.setFont(FONTE_PDF, negrito ? 'bold' : 'normal')
    doc.setFontSize(tam)
  }

  function cabecalhoPagina() {
    if (logoDataUrl) doc.addImage(logoDataUrl, 'PNG', M.logo.x, M.logo.y, M.logo.w, M.logo.h)
    fonte(false, M.cabecalho.tam)
    doc.setTextColor(0, 0, 0)
    const t = 'ESCOLA DE MÚSICA DE MADALENA'
    doc.text(t, M.cabecalho.x, M.cabecalho.baseline)
    doc.setLineWidth(1.2)
    doc.setDrawColor(0, 0, 0)
    doc.line(M.cabecalho.x, M.cabecalho.baseline + 3.6, M.cabecalho.x + doc.getTextWidth(t), M.cabecalho.baseline + 3.6)
  }

  function novaPagina() {
    doc.addPage()
    cabecalhoPagina()
    y = M.topoCorpo
  }

  // ── Layout de parágrafos (com negrito misto e justificado) ──
  // paragrafo: { runs:[{texto,negrito}], tam, alinhar, antes, depois }
  function quebrarParagrafo(p, largura) {
    const tam = p.tam || 11
    const tokens = []
    for (const r of p.runs) {
      const partes = String(r.texto || '').split(/(\n|[^\S\n]+)/).filter(s => s !== '')
      for (const parte of partes) {
        if (parte === '\n') { tokens.push({ quebra: true }); continue }
        tokens.push({ texto: parte, negrito: Boolean(r.negrito), espaco: /^\s+$/.test(parte) })
      }
    }
    const medir = t => { fonte(t.negrito, tam); return doc.getTextWidth(t.espaco ? ' ' : t.texto) }
    const linhasP = []
    let atual = []
    let larguraAtual = 0
    for (const t of tokens) {
      if (t.quebra) {
        while (atual.length && atual[atual.length - 1].espaco) { larguraAtual -= atual.pop().w }
        linhasP.push({ tokens: atual, largura: larguraAtual, ultima: true })
        atual = []
        larguraAtual = 0
        continue
      }
      const w = medir(t)
      if (t.espaco) {
        if (atual.length) { atual.push({ ...t, w }); larguraAtual += w }
        continue
      }
      if (larguraAtual + w > largura && atual.length) {
        while (atual.length && atual[atual.length - 1].espaco) { larguraAtual -= atual.pop().w }
        linhasP.push({ tokens: atual, largura: larguraAtual })
        atual = []
        larguraAtual = 0
      }
      atual.push({ ...t, w })
      larguraAtual += w
    }
    while (atual.length && atual[atual.length - 1].espaco) { larguraAtual -= atual.pop().w }
    linhasP.push({ tokens: atual, largura: larguraAtual, ultima: true })
    return linhasP.map(l => ({ ...l, tam, alinhar: p.alinhar || 'left' }))
  }

  // Converte parágrafos em "itens" posicionáveis (linha a linha, com espaços)
  function montarItens(paragrafos, largura) {
    const itens = []
    paragrafos.forEach(p => {
      const tam = p.tam || 11
      if (p.antes) itens.push({ tipo: 'espaco', h: p.antes })
      const ls = quebrarParagrafo(p, largura)
      ls.forEach(l => itens.push({ tipo: 'linha', h: alturaLinha(tam), linha: l }))
      if (p.depois) itens.push({ tipo: 'espaco', h: p.depois })
    })
    return itens
  }

  function desenharLinha(l, x, topo, largura) {
    const base = topo + ascendente(l.tam)
    const extra = largura - l.largura
    const espacos = l.tokens.filter(t => t.espaco).length
    let cx = x
    if (l.alinhar === 'center') cx = x + extra / 2
    if (l.alinhar === 'right') cx = x + extra
    const porEspaco = l.alinhar === 'justify' && !l.ultima && espacos > 0 ? extra / espacos : 0
    for (const t of l.tokens) {
      if (t.espaco) { cx += t.w + porEspaco; continue }
      fonte(t.negrito, l.tam)
      doc.text(t.texto, cx, base)
      cx += t.w
    }
  }

  function retangulo(x, y0, w, h, fundo) {
    if (fundo) {
      doc.setFillColor(...fundo)
      doc.rect(x, y0, w, h, 'F')
    }
    doc.setDrawColor(0, 0, 0)
    doc.setLineWidth(M.borda)
    doc.rect(x, y0, w, h)
  }

  // celulas: [{ w, fundo, pad, paragrafos, recuo, vAlign, imagem }]
  // Desenha uma linha de tabela; se não couber, quebra entre páginas.
  function linhaTabela(celulas, { aoQuebrar = null, alturaMin = 0 } = {}) {
    const preparadas = celulas.map(c => {
      const largura = c.w - c.pad * 2 - (c.recuo || 0)
      const itens = montarItens(c.paragrafos || [], largura)
      return { ...c, itens, largura }
    })
    let indices = preparadas.map(() => 0)
    let primeira = true

    while (true) {
      const disponivel = M.baseCorpo - y
      // altura necessária para o restante
      const restante = preparadas.map((c, i) => c.itens.slice(indices[i]).reduce((s, it) => s + it.h, 0))
      const precisa = Math.max(alturaMin, ...restante.map(h => h + PADV * 2))

      if (precisa <= disponivel) {
        desenharTrecho(preparadas, indices, preparadas.map(c => c.itens.length), precisa)
        y += precisa
        return
      }

      // cabe pelo menos 2 linhas? senão, pula para a próxima página
      if (disponivel < alturaLinha(11) * 2 + PADV * 2 + 2 || !aoQuebrar) {
        if (primeira && y > M.topoCorpo + 1) {
          novaPagina()
          if (aoQuebrar) aoQuebrar()
          primeira = false
          continue
        }
      }

      // quebra: cada célula leva o que couber
      const limite = disponivel - PADV * 2
      const fins = preparadas.map((c, i) => {
        let soma = 0
        let j = indices[i]
        while (j < c.itens.length && soma + c.itens[j].h <= limite) { soma += c.itens[j].h; j++ }
        return j
      })
      desenharTrecho(preparadas, indices, fins, disponivel)
      indices = fins
      novaPagina()
      if (aoQuebrar) aoQuebrar()
      primeira = false
    }
  }

  function desenharTrecho(preparadas, inicios, fins, altura) {
    let x = celulasX0
    preparadas.forEach((c, i) => {
      retangulo(x, y, c.w, altura, c.fundo)
      const conteudoAltura = c.itens.slice(inicios[i], fins[i]).reduce((s, it) => s + it.h, 0)
      let ty = y + PADV
      if (c.vAlign === 'bottom') ty = y + altura - PADV - conteudoAltura
      doc.setTextColor(0, 0, 0)
      for (let k = inicios[i]; k < fins[i]; k++) {
        const it = c.itens[k]
        if (it.tipo === 'linha') desenharLinha(it.linha, x + c.pad + (c.recuo || 0), ty, c.largura)
        ty += it.h
      }
      if (c.imagem && fins[i] === c.itens.length) {
        const im = c.imagem
        doc.addImage(im.dataUrl, 'PNG', x + (c.w - im.w) / 2, y + altura - im.h - 4, im.w, im.h)
      }
      x += c.w
    })
  }

  let celulasX0 = M.ident.x
  const P = (runs, extra = {}) => ({ runs: typeof runs === 'string' ? [{ texto: runs }] : runs, tam: 11, depois: M.depois, ...extra })
  const rotulo = texto => [P([{ texto, negrito: true }])]
  const valorPs = texto => {
    const ls = linhas(texto)
    return (ls.length ? ls : ['']).map((l, i, arr) => P(l, { depois: i === arr.length - 1 ? M.depois : 4 }))
  }

  cabecalhoPagina()

  // Título
  fonte(true, 14)
  doc.text('PLANO DE CURSO', L / 2, y + ascendente(14), { align: 'center' })
  y += alturaLinha(14) + 5

  // Identificação
  const [c0, c1, c2, c3, c4, c5] = M.ident.col
  const R = (texto, w) => ({ w, fundo: M.cinza, pad: M.ident.padRotulo, paragrafos: rotulo(texto) })
  const V = (texto, w) => ({ w, pad: M.ident.padRotulo, recuo: M.ident.padValor - M.ident.padRotulo, paragrafos: valorPs(texto) })
  celulasX0 = M.ident.x
  linhaTabela([R('ENTIDADE:', c0), V(dados.entidade, c1 + c2 + c3 + c4 + c5)])
  linhaTabela([R('PROJETO:', c0), V(dados.projeto, c1 + c2 + c3 + c4 + c5)])
  linhaTabela([
    R('NOME DO CURSO:', c0),
    V(dados.curso, c1 + c2),
    { w: c3, fundo: M.cinza, pad: M.ident.padRotulo, paragrafos: [P([{ texto: 'VAGAS:', negrito: true }, { texto: ` ${dados.vagas ?? ''}` }])] },
    R('CARGA HORÁRIA:', c4),
    V(dados.cargaHoraria, c5),
  ])
  linhaTabela([
    R('DATA:', c0),
    V(`${dataBr(dados.periodo?.inicio)} a\n${dataBr(dados.periodo?.fim)}`, c1 + c2),
    V('', c3),
    R('HORÁRIO:', c4),
    V(textoHorario(dados.horario), c5),
  ])
  linhaTabela([R('NOME DO PROFESSOR (A):', c0 + c1), R('E-MAIL:', c2 + c3), R('TELEFONE:', c4 + c5)])
  linhaTabela([V(dados.professor?.nome, c0 + c1), V(dados.professor?.email, c2 + c3), V(dados.professor?.telefone, c4 + c5)])

  // Mini currículo
  y += 1
  celulasX0 = M.caixa.x
  linhaTabela([{ w: M.caixa.w, fundo: M.cinza, pad: M.caixa.pad, paragrafos: rotulo('MINI CURRÍCULO DO PROFESSOR:') }])
  const { negrito: nomeNegrito, resto } = separarNomeNoCurriculo(dados.professor?.miniCurriculo, dados.professor?.nome)
  const partesCurriculo = String(resto || '').split(/\n+/)
  const psCurriculo = (nomeNegrito || resto?.trim())
    ? partesCurriculo.map((l, i) => P(
        i === 0 && nomeNegrito ? [{ texto: nomeNegrito, negrito: true }, { texto: l }] : [{ texto: l.trim() }],
        { alinhar: 'justify' },
      ))
    : [P('')]
  linhaTabela([{ w: M.caixa.w, pad: M.caixa.pad, paragrafos: psCurriculo }])

  // Ementas (nova página)
  novaPagina()
  y += 1
  celulasX0 = M.caixa.x
  linhaTabela([{ w: M.caixa.w, fundo: M.cinza, pad: M.caixa.pad, paragrafos: rotulo('EMENTAS:') }])
  const psEmentas = (dados.ementas || []).flatMap((e, i) => [
    P([{ texto: e.titulo, negrito: true }], { tam: 16, antes: i === 0 ? 8 : 0, depois: 6 }),
    ...(e.paragrafos || []).map(p => P(p, { alinhar: 'justify', depois: 6 })),
  ])
  linhaTabela([{ w: M.caixa.w, pad: M.caixa.pad, paragrafos: psEmentas.length ? psEmentas : [P('')] }], { aoQuebrar: () => {} })

  // Aulas
  y += 1
  celulasX0 = M.aulas.x
  const [a0, a1, a2, a3] = M.aulas.col
  const cabecalhoAulas = () => {
    celulasX0 = M.aulas.x
    linhaTabela([
      { w: a0, fundo: M.cinza, pad: M.aulas.pad, paragrafos: rotulo('DATA:') },
      { w: a1, fundo: M.cinza, pad: M.aulas.pad, paragrafos: rotulo('CONTEÚDO:') },
      { w: a2, fundo: M.cinza, pad: M.aulas.pad, paragrafos: rotulo('METODOLOGIA DA\nAULA:') },
      { w: a3, fundo: M.cinza, pad: M.aulas.pad, paragrafos: rotulo('NECESSIDADES TÉCNICAS / MATERIAIS') },
    ])
  }
  if (y + 90 > M.baseCorpo) novaPagina()
  cabecalhoAulas()
  const celAula = (texto, w) => {
    const ls = linhas(texto)
    return { w, pad: M.aulas.pad, paragrafos: (ls.length ? ls : ['']).map((l, i, arr) => P(l, { depois: i === arr.length - 1 ? M.depois : 4 })) }
  }
  for (const a of dados.aulas || []) {
    celulasX0 = M.aulas.x
    linhaTabela([
      celAula(dataBr(a.data), a0),
      celAula(a.conteudo, a1),
      celAula(a.metodologia, a2),
      celAula(a.materiais, a3),
    ], { aoQuebrar: cabecalhoAulas })
  }

  // Fechamento
  const alturaFechamento = 20.6 + 20.6 + 12.6 + M.assin.alturaAssinatura + 27
  if (y + alturaFechamento > M.baseCorpo) novaPagina()
  y += alturaLinha(11) + M.depois
  fonte(true, 11)
  doc.text(`Madalena, ${dataDocumento}`, L / 2, y + ascendente(11), { align: 'center' })
  y += alturaLinha(11) + M.depois + alturaLinha(11)

  celulasX0 = M.assin.x
  const [s0, s1] = M.assin.col
  linhaTabela([
    { w: s0, pad: 5.4, paragrafos: [] },
    {
      w: s1,
      pad: 5.4,
      paragrafos: [],
      imagem: assinaturaDataUrl ? { dataUrl: assinaturaDataUrl, w: 230, h: 40 } : null,
    },
  ], { alturaMin: M.assin.alturaAssinatura })
  linhaTabela([
    { w: s0, fundo: M.cinzaClaro, pad: 5.4, paragrafos: [P([{ texto: 'PROFESSOR(A)', negrito: true }], { alinhar: 'center' })] },
    { w: s1, fundo: M.cinzaClaro, pad: 5.4, paragrafos: [P([{ texto: 'COORDENAÇÃO PEDAGÓGICA', negrito: true }], { alinhar: 'center' })] },
  ])

  // Números de página
  const total = doc.getNumberOfPages()
  for (let i = 1; i <= total; i++) {
    doc.setPage(i)
    fonte(false, 11)
    doc.setTextColor(0, 0, 0)
    doc.text(String(i), M.numeroPagina.xDir, M.numeroPagina.baseline, { align: 'right' })
  }

  return doc
}
