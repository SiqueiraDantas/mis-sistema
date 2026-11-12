import { useState } from 'react'
import { createPortal } from 'react-dom'
import { AlertCircle, BookOpen, CalendarCheck, Download, FileText, Sparkles, X } from 'lucide-react'
import { supabase } from '../../services/supabase'
import logoCorUrl from '../../assets/logo-madeinsertao-cor.png'
import assinaturaUrl from '../../assets/assinatura-coordenacao.png'
import fonteRegularUrl from '../../assets/fontes/Sertao-Regular.ttf?url'
import fonteBoldUrl from '../../assets/fontes/Sertao-Bold.ttf?url'
import {
  dataBr,
  dataPorExtenso,
  gerarDocxPlanoCurso,
  gerarPdfPlanoCurso,
  nomeArquivoPlano,
  textoHorario,
  textoPeriodo,
} from '../../utils/planoCurso'

async function carregarBytes(url) {
  const resp = await fetch(url)
  if (!resp.ok) throw new Error('Não foi possível carregar ' + url)
  return new Uint8Array(await resp.arrayBuffer())
}

function bytesParaBase64(bytes) {
  let binario = ''
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binario += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  }
  return btoa(binario)
}

function baixar(blob, nome) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = nome
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function inicioMesAnterior() {
  const d = new Date()
  const ano = d.getMonth() === 0 ? d.getFullYear() - 1 : d.getFullYear()
  const mes = d.getMonth() === 0 ? 12 : d.getMonth()
  return `${ano}-${String(mes).padStart(2, '0')}-01`
}

function hojeIso() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export default function ModalPlanoCurso({ turmas, turmaInicial = '', onClose }) {
  const [turmaId, setTurmaId] = useState(turmaInicial || turmas[0]?.id || '')
  const [dataInicio, setDataInicio] = useState(inicioMesAnterior())
  const [dataFim, setDataFim] = useState(hojeIso())
  const [dataDocumento, setDataDocumento] = useState(dataPorExtenso())
  const [comAssinatura, setComAssinatura] = useState(true)
  const [montando, setMontando] = useState(false)
  const [baixando, setBaixando] = useState('')
  const [erro, setErro] = useState('')
  const [dados, setDados] = useState(null)

  async function montar() {
    if (!turmaId || !dataInicio || !dataFim) {
      setErro('Escolha a turma e o período.')
      return
    }
    if (dataInicio > dataFim) {
      setErro('A data de início precisa ser antes da data final.')
      return
    }

    setMontando(true)
    setErro('')

    try {
      const { data, error } = await supabase.functions.invoke('gerar-plano-curso', {
        body: { turma_id: turmaId, data_inicio: dataInicio, data_fim: dataFim },
      })

      if (error) {
        // tenta ler a mensagem de erro devolvida pela função
        let mensagem = error.message
        try {
          const corpo = await error.context?.json?.()
          if (corpo?.erro) mensagem = corpo.erro
        } catch {
          // ignora
        }
        throw new Error(mensagem)
      }
      if (data?.erro) throw new Error(data.erro)

      setDados(data.dados)
    } catch (e) {
      setErro(e?.message || 'Não foi possível montar o plano.')
    } finally {
      setMontando(false)
    }
  }

  function editarEmenta(indice, texto) {
    setDados(atual => ({
      ...atual,
      ementas: atual.ementas.map((e, i) =>
        i === indice
          ? { ...e, paragrafos: texto.split(/\n+/).map(s => s.trim()).filter(Boolean) }
          : e,
      ),
    }))
  }

  async function baixarWord() {
    setBaixando('word')
    setErro('')
    try {
      const [logoBytes, assinaturaBytes] = await Promise.all([
        carregarBytes(logoCorUrl).catch(() => null),
        comAssinatura ? carregarBytes(assinaturaUrl).catch(() => null) : null,
      ])
      const blob = await gerarDocxPlanoCurso(dados, { logoBytes, assinaturaBytes, dataDocumento })
      baixar(blob, `${nomeArquivoPlano(dados)}.docx`)
    } catch (e) {
      setErro('Erro ao gerar o Word: ' + (e?.message || ''))
    } finally {
      setBaixando('')
    }
  }

  async function baixarPdf() {
    setBaixando('pdf')
    setErro('')
    try {
      const [logo, assinatura, regular, bold] = await Promise.all([
        carregarBytes(logoCorUrl).catch(() => null),
        comAssinatura ? carregarBytes(assinaturaUrl).catch(() => null) : null,
        carregarBytes(fonteRegularUrl).catch(() => null),
        carregarBytes(fonteBoldUrl).catch(() => null),
      ])
      const doc = gerarPdfPlanoCurso(dados, {
        dataDocumento,
        logoDataUrl: logo ? `data:image/png;base64,${bytesParaBase64(logo)}` : null,
        assinaturaDataUrl: assinatura ? `data:image/png;base64,${bytesParaBase64(assinatura)}` : null,
        fontes: regular && bold
          ? { regular: bytesParaBase64(regular), bold: bytesParaBase64(bold) }
          : null,
      })
      doc.save(`${nomeArquivoPlano(dados)}.pdf`)
    } catch (e) {
      setErro('Erro ao gerar o PDF: ' + (e?.message || ''))
    } finally {
      setBaixando('')
    }
  }

  const semRegistro = dados?.avisos?.aulasSemRegistro || []
  const semChamada = dados?.avisos?.registrosSemChamada || []

  return createPortal(
    <div className="fixed inset-0 bg-mis-sombra/50 z-[9999] overflow-y-auto">
      <div className="min-h-full flex items-start justify-center p-3 py-6">
        <div className="w-full max-w-2xl bg-mis-bg2 border border-mis-borda rounded-xl2 animate-fade-in">
          <div className="flex items-center justify-between p-4 border-b border-mis-borda">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-amarelo/15 flex items-center justify-center">
                <BookOpen size={17} className="text-amarelo-texto" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-mis-texto">Plano de Curso</h2>
                <p className="text-xs text-mis-texto2">
                  No modelo do Período VIII · só entram as aulas com chamada
                </p>
              </div>
            </div>
            <button onClick={onClose} className="text-mis-texto2 hover:text-mis-texto p-1" aria-label="Fechar">
              <X size={18} />
            </button>
          </div>

          {!dados ? (
            <div className="p-4 space-y-4">
              <div>
                <label className="mis-label">Turma</label>
                <select className="mis-input" value={turmaId} onChange={e => setTurmaId(e.target.value)}>
                  {turmas.map(t => (
                    <option key={t.id} value={t.id}>
                      {t.nome}{t.oficinas?.nome && t.oficinas.nome !== t.nome ? ` (${t.oficinas.nome})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mis-label">De</label>
                  <input className="mis-input" type="date" value={dataInicio} onChange={e => setDataInicio(e.target.value)} />
                </div>
                <div>
                  <label className="mis-label">Até</label>
                  <input className="mis-input" type="date" value={dataFim} onChange={e => setDataFim(e.target.value)} />
                </div>
              </div>

              <div className="rounded-lg border border-mis-borda bg-mis-bg3 p-3 text-xs text-mis-texto2 space-y-1">
                <p className="flex items-center gap-2"><CalendarCheck size={13} className="text-azul-dark" /> As datas vêm das <b className="text-mis-texto">chamadas feitas</b> no período.</p>
                <p className="flex items-center gap-2"><FileText size={13} className="text-azul-dark" /> Conteúdo, metodologia e materiais vêm do <b className="text-mis-texto">registro de cada aula</b>.</p>
                <p className="flex items-center gap-2"><Sparkles size={13} className="text-azul-dark" /> As <b className="text-mis-texto">ementas de cada mês</b> são escritas pela IA; você pode revisar antes de baixar.</p>
              </div>
            </div>
          ) : (
            <div className="p-4 space-y-4">
              <div className="rounded-lg border border-mis-borda p-3 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div><p className="text-mis-texto2">Curso</p><p className="font-semibold text-mis-texto">{dados.curso}</p></div>
                <div><p className="text-mis-texto2">Período</p><p className="font-semibold text-mis-texto">{textoPeriodo(dados.periodo)}</p></div>
                <div><p className="text-mis-texto2">Aulas (chamadas)</p><p className="font-semibold text-mis-texto">{dados.aulas.length}</p></div>
                <div><p className="text-mis-texto2">Carga horária</p><p className="font-semibold text-mis-texto">{dados.cargaHoraria}</p></div>
                <div className="col-span-2"><p className="text-mis-texto2">Professor(a)</p><p className="font-semibold text-mis-texto">{dados.professor?.nome || '—'}</p></div>
                <div className="col-span-2"><p className="text-mis-texto2">Horário</p><p className="font-semibold text-mis-texto">{textoHorario(dados.horario) || '—'}</p></div>
              </div>

              {semRegistro.length > 0 && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                  <p className="font-semibold mb-1">
                    {semRegistro.length} aula{semRegistro.length > 1 ? 's' : ''} com chamada mas sem registro do que foi feito:
                  </p>
                  <p>{semRegistro.map(dataBr).join(' · ')}</p>
                  <p className="mt-1">Elas entram no plano com o conteúdo em branco. Registre em <b>Planos de Aula</b> e monte de novo.</p>
                </div>
              )}

              {semChamada.length > 0 && (
                <div className="rounded-lg border border-mis-borda bg-mis-bg3 p-3 text-xs text-mis-texto2">
                  Registros de aula sem chamada (não entram no plano): {semChamada.map(dataBr).join(' · ')}
                </div>
              )}

              {!dados.professor?.miniCurriculo && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                  O(a) professor(a) ainda não preencheu o <b>mini currículo</b> (Planos de Aula → Meu Currículo).
                </div>
              )}

              <div>
                <p className="mis-label">Ementas (revise se quiser — um parágrafo por linha)</p>
                <div className="space-y-3">
                  {dados.ementas.map((e, i) => (
                    <div key={e.titulo}>
                      <p className="text-xs font-semibold text-mis-texto mb-1">{e.titulo}</p>
                      <textarea
                        className="mis-input min-h-[120px] resize-y text-xs leading-relaxed"
                        value={e.paragrafos.join('\n')}
                        onChange={ev => editarEmenta(i, ev.target.value)}
                      />
                    </div>
                  ))}
                </div>
              </div>

              <label className="flex items-center gap-2 text-sm text-mis-texto cursor-pointer">
                <input
                  type="checkbox"
                  className="w-4 h-4 accent-amarelo"
                  checked={comAssinatura}
                  onChange={e => setComAssinatura(e.target.checked)}
                />
                Incluir a assinatura da coordenação pedagógica
              </label>

              <div>
                <label className="mis-label">Data no fim do documento</label>
                <div className="flex items-center gap-2 text-sm text-mis-texto">
                  <span>Madalena,</span>
                  <input className="mis-input" value={dataDocumento} onChange={e => setDataDocumento(e.target.value)} />
                </div>
              </div>
            </div>
          )}

          {erro && (
            <div className="mx-4 mb-4 bg-red-100 border border-red-200 text-red-700 text-xs rounded-lg px-3 py-2 flex items-center gap-2">
              <AlertCircle size={13} /> {erro}
            </div>
          )}

          <div className="flex gap-2 p-4 border-t border-mis-borda">
            {!dados ? (
              <>
                <button onClick={onClose} className="btn-secondary px-4 py-2 text-sm">Cancelar</button>
                <button onClick={montar} disabled={montando} className="btn-primary flex-1 flex items-center justify-center gap-2 py-2 text-sm disabled:opacity-60">
                  {montando
                    ? <><div className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" /> Montando (a IA escreve as ementas)…</>
                    : <><Sparkles size={14} /> Montar plano</>}
                </button>
              </>
            ) : (
              <>
                <button onClick={() => setDados(null)} className="btn-secondary px-4 py-2 text-sm">Voltar</button>
                <button onClick={baixarWord} disabled={Boolean(baixando)} className="btn-secondary flex-1 flex items-center justify-center gap-2 py-2 text-sm">
                  <Download size={14} /> {baixando === 'word' ? 'Gerando…' : 'Baixar Word'}
                </button>
                <button onClick={baixarPdf} disabled={Boolean(baixando)} className="btn-primary flex-1 flex items-center justify-center gap-2 py-2 text-sm">
                  <Download size={14} /> {baixando === 'pdf' ? 'Gerando…' : 'Baixar PDF'}
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  )
}
