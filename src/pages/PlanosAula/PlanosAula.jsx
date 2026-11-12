import { useState, useEffect, useCallback, useMemo } from 'react'
import { createPortal } from 'react-dom'
import { supabase } from '../../services/supabase'
import { useAuth } from '../../contexts/AuthContext'
import { useDialogo } from '../../components/ui/Dialogos'
import ModalPlanoCurso from '../../components/PlanoCurso/ModalPlanoCurso'
import { Plus, X, Save, Trash2, ChevronRight, AlertCircle, User, FileText, Sparkles, BookOpen, CalendarCheck, Check } from 'lucide-react'
import { ANO_LETIVO_ATUAL } from '../../config/periodo'
import { CATEGORIAS_PECAS, pecasDaOficina } from '../../config/pecasPlanoAula'
import { buscarTodasPaginas } from '../../utils/paginacao'

const ANO_ATUAL = ANO_LETIVO_ATUAL
const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro']

function dataBr(iso) {
  return iso ? new Date(iso + 'T12:00:00').toLocaleDateString('pt-BR') : ''
}

// ─── REGISTRO DA AULA (quebra-cabeça de peças + IA) ──────────────────────────

function ModalPlano({ plano, turma, dataAula, professorId, onClose, onSalvo }) {
  const editando = Boolean(plano?.id)
  const { avisar, confirmar } = useDialogo()
  const nomeOficina = turma?.oficinas?.nome || turma?.nome || ''
  const pecasBase = useMemo(() => pecasDaOficina(nomeOficina), [nomeOficina])

  const [form, setForm] = useState({
    conteudo: plano?.conteudo || '',
    metodologia: plano?.metodologia || '',
    materiais: plano?.materiais || '',
  })
  const [marcadas, setMarcadas] = useState({})
  const [extras, setExtras] = useState({})
  const [novaPeca, setNovaPeca] = useState({})
  const [observacoes, setObservacoes] = useState('')
  const [categoriaAberta, setCategoriaAberta] = useState('tecnica')
  const [loading, setLoading] = useState(false)
  const [gerando, setGerando] = useState(false)
  const [erro, setErro] = useState('')

  const totalMarcadas = Object.values(marcadas).reduce((n, l) => n + l.length, 0)

  function set(campo, valor) {
    setForm(f => ({ ...f, [campo]: valor }))
  }

  function alternar(categoria, peca) {
    setMarcadas(atual => {
      const lista = atual[categoria] || []
      return {
        ...atual,
        [categoria]: lista.includes(peca) ? lista.filter(p => p !== peca) : [...lista, peca],
      }
    })
  }

  function adicionarExtra(categoria) {
    const texto = String(novaPeca[categoria] || '').trim()
    if (!texto) return
    setExtras(atual => ({ ...atual, [categoria]: [...(atual[categoria] || []), texto] }))
    alternar(categoria, texto)
    setNovaPeca(atual => ({ ...atual, [categoria]: '' }))
  }

  async function escreverComIA() {
    if (totalMarcadas === 0 && !observacoes.trim()) {
      setErro('Marque as peças trabalhadas na aula (ou escreva uma anotação) antes de pedir para a IA escrever.')
      return
    }
    if ((form.conteudo || form.metodologia) && !(await confirmar('Substituir o texto atual pelo que a IA escrever?', { titulo: 'Escrever com IA', textoConfirmar: 'Substituir' }))) {
      return
    }
    setGerando(true)
    setErro('')
    try {
      const { data, error } = await supabase.functions.invoke('gerar-plano', {
        body: { modo: 'aula', curso: nomeOficina, pecas: marcadas, observacoes },
      })
      if (error) throw error
      if (data?.erro) throw new Error(data.erro)
      setForm({
        conteudo: data.conteudo || '',
        metodologia: data.metodologia || '',
        materiais: data.materiais || '',
      })
    } catch (e) {
      setErro('Não foi possível escrever com a IA: ' + (e?.message || ''))
    } finally {
      setGerando(false)
    }
  }

  async function salvar() {
    if (!form.conteudo.trim()) {
      setErro('Preencha o conteúdo da aula (ou use "Escrever com IA").')
      return
    }
    setLoading(true)
    setErro('')
    try {
      const payload = {
        conteudo: form.conteudo.trim(),
        metodologia: form.metodologia.trim(),
        materiais: form.materiais.trim(),
      }
      const { error } = editando
        ? await supabase.from('planos_aula').update(payload).eq('id', plano.id)
        : await supabase.from('planos_aula').insert({
            ...payload,
            turma_id: turma.id,
            professor_id: professorId,
            data_aula: dataAula,
            ano_letivo: ANO_ATUAL,
          })
      if (error) throw error
      avisar('Registro da aula salvo.', 'sucesso')
      onSalvo()
    } catch (e) {
      console.error(e)
      setErro('Erro ao salvar: ' + (e?.message || 'Tente novamente.'))
    } finally {
      setLoading(false)
    }
  }

  return createPortal(
    <div className="fixed inset-0 bg-mis-sombra/50 z-[9999] overflow-y-auto">
      <div className="min-h-full flex items-start justify-center p-3 py-6">
        <div className="w-full max-w-3xl bg-mis-bg2 border border-mis-borda rounded-xl2 animate-fade-in">
          <div className="flex items-center justify-between p-4 border-b border-mis-borda">
            <div>
              <h2 className="text-sm font-bold text-mis-texto">
                {editando ? 'Editar registro da aula' : 'Registrar aula'}
              </h2>
              <p className="text-xs text-mis-texto2">
                {turma?.nome} · {dataBr(dataAula)}
              </p>
            </div>
            <button onClick={onClose} className="text-mis-texto2 hover:text-mis-texto p-1" aria-label="Fechar"><X size={18} /></button>
          </div>

          <div className="p-4 space-y-4">
            {/* 1. Peças */}
            <div className="rounded-xl border border-mis-borda bg-mis-bg3 p-3">
              <div className="flex items-center justify-between gap-2 mb-2">
                <p className="text-sm font-semibold text-mis-texto">
                  1. O que foi trabalhado? <span className="font-normal text-mis-texto2">Clique nas peças</span>
                </p>
                {totalMarcadas > 0 && (
                  <button type="button" onClick={() => setMarcadas({})} className="text-xs text-mis-texto2 hover:text-amarelo-texto">
                    Limpar ({totalMarcadas})
                  </button>
                )}
              </div>

              <div className="flex flex-wrap gap-1.5 mb-3">
                {CATEGORIAS_PECAS.map(cat => {
                  const qtd = (marcadas[cat.id] || []).length
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setCategoriaAberta(cat.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                        categoriaAberta === cat.id
                          ? 'bg-azul text-white border-azul'
                          : 'bg-white border-mis-borda text-mis-texto2 hover:border-azul/40'
                      }`}
                    >
                      {cat.rotulo}{qtd > 0 ? ` · ${qtd}` : ''}
                    </button>
                  )
                })}
              </div>

              <div className="flex flex-wrap gap-1.5">
                {[...(pecasBase[categoriaAberta] || []), ...(extras[categoriaAberta] || [])].map(peca => {
                  const ativa = (marcadas[categoriaAberta] || []).includes(peca)
                  return (
                    <button
                      key={peca}
                      type="button"
                      onClick={() => alternar(categoriaAberta, peca)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs border transition-colors ${
                        ativa
                          ? 'bg-amarelo/15 border-amarelo text-mis-texto font-semibold'
                          : 'bg-white border-mis-borda text-mis-texto hover:border-amarelo/50'
                      }`}
                    >
                      {ativa && <Check size={12} className="text-amarelo-texto" />}
                      {peca}
                    </button>
                  )
                })}
              </div>

              <div className="flex gap-2 mt-2">
                <input
                  className="mis-input text-xs py-1.5"
                  placeholder="Outra coisa (ex.: nome de música, nota, exercício)…"
                  value={novaPeca[categoriaAberta] || ''}
                  onChange={e => setNovaPeca(a => ({ ...a, [categoriaAberta]: e.target.value }))}
                  onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); adicionarExtra(categoriaAberta) } }}
                />
                <button type="button" onClick={() => adicionarExtra(categoriaAberta)} className="btn-secondary px-3 py-1.5 text-xs whitespace-nowrap">
                  <Plus size={12} className="inline" /> Adicionar
                </button>
              </div>

              <textarea
                className="mis-input mt-3 min-h-[60px] text-xs resize-y"
                rows={2}
                placeholder="Anotações livres do professor (opcional): como foi a aula, dificuldades, trechos estudados…"
                value={observacoes}
                onChange={e => setObservacoes(e.target.value)}
              />

              <button
                type="button"
                onClick={escreverComIA}
                disabled={gerando}
                className="mt-3 w-full flex items-center justify-center gap-2 py-2 rounded-lg text-sm font-semibold bg-azul text-white hover:bg-azul-dark transition-colors disabled:opacity-60"
              >
                {gerando
                  ? <><div className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" /> Escrevendo no estilo do plano de curso…</>
                  : <><Sparkles size={14} /> 2. Escrever com IA</>}
              </button>
            </div>

            {/* 3. Texto final */}
            <p className="text-sm font-semibold text-mis-texto -mb-2">
              3. Revise o texto <span className="font-normal text-mis-texto2">(é isto que vai para o plano de curso)</span>
            </p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="mis-label">Conteúdo <span className="text-amarelo-texto">*</span></label>
                <textarea className="mis-input min-h-[200px] resize-y text-xs leading-relaxed" value={form.conteudo} onChange={e => set('conteudo', e.target.value)} placeholder="Uma frase por linha…" />
              </div>
              <div>
                <label className="mis-label">Metodologia da aula</label>
                <textarea className="mis-input min-h-[200px] resize-y text-xs leading-relaxed" value={form.metodologia} onChange={e => set('metodologia', e.target.value)} placeholder="Como foi trabalhado…" />
              </div>
              <div>
                <label className="mis-label">Necessidades técnicas / Materiais</label>
                <textarea className="mis-input min-h-[200px] resize-y text-xs leading-relaxed" value={form.materiais} onChange={e => set('materiais', e.target.value)} placeholder="Um item por linha…" />
              </div>
            </div>

            {erro && (
              <div className="bg-red-100 border border-red-200 text-red-700 text-xs rounded-lg px-3 py-2 flex items-center gap-2">
                <AlertCircle size={13} /> {erro}
              </div>
            )}
          </div>

          <div className="flex gap-2 p-4 border-t border-mis-borda">
            <button onClick={onClose} className="btn-secondary px-4 py-2 text-sm">Cancelar</button>
            <button onClick={salvar} disabled={loading} className="btn-primary flex-1 flex items-center justify-center gap-2 py-2 text-sm">
              {loading ? <div className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" /> : <><Save size={13} /> {editando ? 'Salvar alterações' : 'Salvar registro'}</>}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  )
}

function ModalExcluir({ plano, onClose, onConfirmar }) {
  const [loading, setLoading] = useState(false)

  async function confirmar() {
    setLoading(true)
    await onConfirmar()
    setLoading(false)
  }

  return createPortal(
    <div className="fixed inset-0 bg-mis-sombra/50 z-[9999] flex items-center justify-center p-4">
      <div className="w-full max-w-sm bg-mis-bg2 border border-mis-borda rounded-xl2 p-5 animate-fade-in">
        <div className="w-11 h-11 rounded-full bg-red-100 flex items-center justify-center mb-4 mx-auto">
          <Trash2 size={20} className="text-red-700" />
        </div>
        <h2 className="text-sm font-bold text-mis-texto text-center mb-1">Excluir Plano</h2>
        <p className="text-sm text-mis-texto2 text-center mb-2">
          Aula do dia <span className="font-bold text-mis-texto">
            {plano.data_aula ? new Date(plano.data_aula + 'T12:00:00').toLocaleDateString('pt-BR') : ''}
          </span>
        </p>
        <p className="text-xs text-red-700 text-center mb-4">Esta ação não pode ser desfeita.</p>
        <div className="flex gap-2">
          <button onClick={onClose} className="btn-secondary flex-1 py-2 text-sm">Cancelar</button>
          <button onClick={confirmar} disabled={loading}
            className="flex-1 py-2 rounded-lg font-bold text-sm bg-red-100 border border-red-200 text-red-700 hover:bg-red-200 transition-colors flex items-center justify-center gap-2">
            {loading ? <div className="w-4 h-4 border-2 border-red-300 border-t-red-400 rounded-full animate-spin" /> : <><Trash2 size={13} /> Excluir</>}
          </button>
        </div>
      </div>
    </div>,
    document.body
  )
}

function ModalCurriculo({ perfil, onClose, onSalvo }) {
  const [form, setForm] = useState({
    mini_curriculo: perfil?.mini_curriculo || '',
    email_contato: perfil?.email_contato || perfil?.email || '',
    telefone: perfil?.telefone || '',
  })
  const [loading, setLoading] = useState(false)

  function set(field, value) {
    setForm((f) => ({ ...f, [field]: value }))
  }

  async function salvar() {
    setLoading(true)
    try {
      const { error } = await supabase.from('profiles').update({
        mini_curriculo: form.mini_curriculo.trim(),
        email_contato: form.email_contato.trim(),
        telefone: form.telefone.trim(),
      }).eq('id', perfil.id)
      if (error) throw error
      onSalvo()
    } catch (e) {
      console.error(e)
    } finally {
      setLoading(false)
    }
  }

  return createPortal(
    <div className="fixed inset-0 bg-mis-sombra/50 z-[9999] overflow-y-auto">
      <div className="min-h-full flex items-start justify-center p-3 py-6">
        <div className="w-full max-w-lg bg-mis-bg2 border border-mis-borda rounded-xl2 animate-fade-in">
          <div className="flex items-center justify-between p-4 border-b border-mis-borda">
            <h2 className="text-sm font-bold text-mis-texto">Meu mini currículo</h2>
            <button onClick={onClose} className="text-mis-texto2 hover:text-mis-texto p-1"><X size={18} /></button>
          </div>
          <div className="p-4 space-y-3">
            <p className="text-xs text-mis-texto2">Essas informações aparecem no Plano de Curso enviado à SECULT.</p>
            <div>
              <label className="mis-label">E-mail de contato</label>
              <input className="mis-input" type="email" placeholder="seu@email.com" value={form.email_contato} onChange={(e) => set('email_contato', e.target.value)} />
            </div>
            <div>
              <label className="mis-label">Telefone</label>
              <input className="mis-input" placeholder="(88) 99999-9999" value={form.telefone} onChange={(e) => set('telefone', e.target.value)} />
            </div>
            <div>
              <label className="mis-label">Mini currículo</label>
              <textarea className="mis-input min-h-[140px] resize-y" rows={6} placeholder="Descreva sua formação e experiência musical..." value={form.mini_curriculo} onChange={(e) => set('mini_curriculo', e.target.value)} />
            </div>
          </div>
          <div className="flex gap-2 p-4 border-t border-mis-borda">
            <button onClick={onClose} className="btn-secondary px-4 py-2 text-sm">Cancelar</button>
            <button onClick={salvar} disabled={loading} className="btn-primary flex-1 flex items-center justify-center gap-2 py-2 text-sm">
              {loading ? <div className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" /> : <><Save size={13} /> Salvar</>}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  )
}

// ─── PÁGINA ──────────────────────────────────────────────────────────────────

export default function PlanosAula() {
  const { usuario: user, isDiretor, isDev } = useAuth()
  const veTudo = Boolean(isDiretor || isDev)

  const [turmas, setTurmas] = useState([])
  const [mesFiltro, setMesFiltro] = useState(new Date().getMonth())
  const [turmaFiltro, setTurmaFiltro] = useState('')
  const [aulas, setAulas] = useState([])
  const [perfil, setPerfil] = useState(null)
  const [loading, setLoading] = useState(false)
  const [registrar, setRegistrar] = useState(null) // { turma, data, plano }
  const [planoExcluir, setPlanoExcluir] = useState(null)
  const [modalCurriculo, setModalCurriculo] = useState(false)
  const [modalPlanoCurso, setModalPlanoCurso] = useState(false)

  const minhasTurmas = useMemo(() => turmas.filter(t => t.professor_id === user?.id), [turmas, user])
  const outrasTurmas = useMemo(() => turmas.filter(t => t.professor_id !== user?.id), [turmas, user])

  // Turmas que aparecem na lista quando o filtro está em "todas"
  const turmasVisiveis = useMemo(
    () => (veTudo ? turmas : minhasTurmas.length ? minhasTurmas : turmas),
    [veTudo, turmas, minhasTurmas],
  )

  useEffect(() => {
    async function init() {
      const [{ data: prof }, { data: todasTurmas }] = await Promise.all([
        supabase.from('profiles').select('*').eq('id', user.id).single(),
        supabase.from('turmas').select('id, nome, professor_id, oficinas(nome)').eq('ano_letivo', ANO_ATUAL).order('nome'),
      ])
      setPerfil(prof)
      setTurmas(todasTurmas || [])
    }
    if (user?.id) init()
  }, [user])

  const buscarAulas = useCallback(async () => {
    const ids = turmaFiltro ? [turmaFiltro] : turmasVisiveis.map(t => t.id)
    if (ids.length === 0) {
      setAulas([])
      return
    }

    setLoading(true)
    const mes = String(mesFiltro + 1).padStart(2, '0')
    const dataInicio = `${ANO_ATUAL}-${mes}-01`
    const ultimoDia = new Date(ANO_ATUAL, mesFiltro + 1, 0).getDate()
    const dataFim = `${ANO_ATUAL}-${mes}-${String(ultimoDia).padStart(2, '0')}`

    try {
      const [chamadas, { data: planos, error }] = await Promise.all([
        buscarTodasPaginas(() =>
          supabase
            .from('frequencias')
            .select('turma_id, data_aula')
            .in('turma_id', ids)
            .not('data_aula', 'is', null)
            .gte('data_aula', dataInicio)
            .lte('data_aula', dataFim)
            .order('id'),
        ),
        supabase
          .from('planos_aula')
          .select('*')
          .in('turma_id', ids)
          .gte('data_aula', dataInicio)
          .lte('data_aula', dataFim)
          .order('data_aula'),
      ])
      if (error) throw error

      const porChave = new Map()
      for (const c of chamadas) {
        if (!c?.data_aula) continue
        const chave = `${c.turma_id}|${c.data_aula}`
        if (!porChave.has(chave)) porChave.set(chave, { turma_id: c.turma_id, data: c.data_aula, temChamada: true, plano: null })
      }
      for (const p of planos || []) {
        if (!p?.data_aula) continue
        const chave = `${p.turma_id}|${p.data_aula}`
        if (porChave.has(chave)) porChave.get(chave).plano = p
        else porChave.set(chave, { turma_id: p.turma_id, data: p.data_aula, temChamada: false, plano: p })
      }

      const lista = [...porChave.values()]
        .map(a => ({ ...a, turma: turmas.find(t => t.id === a.turma_id) }))
        .sort((a, b) => (a.data === b.data ? (a.turma?.nome || '').localeCompare(b.turma?.nome || '') : a.data.localeCompare(b.data)))

      setAulas(lista)
    } catch (e) {
      console.error(e)
      setAulas([])
    } finally {
      setLoading(false)
    }
  }, [mesFiltro, turmaFiltro, turmasVisiveis, turmas])

  useEffect(() => {
    if (user?.id && turmas.length) buscarAulas()
  }, [buscarAulas, user, turmas.length])

  async function excluir(plano) {
    await supabase.from('planos_aula').delete().eq('id', plano.id)
    setPlanoExcluir(null)
    buscarAulas()
  }

  const pendentes = aulas.filter(a => a.temChamada && !a.plano?.conteudo).length
  const registradas = aulas.filter(a => a.temChamada && a.plano?.conteudo).length

  return (
    <div className="animate-fade-in">
      <div className="flex items-start justify-between mb-5 gap-2">
        <div>
          <h1 className="page-title">Planos de Aula</h1>
          <p className="text-mis-texto2 text-sm mt-1">
            {MESES[mesFiltro]} {ANO_ATUAL} · {registradas} registrada{registradas !== 1 ? 's' : ''}
            {pendentes > 0 && <span className="text-amarelo-texto font-semibold"> · {pendentes} para registrar</span>}
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-2 flex-shrink-0">
          <button onClick={() => setModalCurriculo(true)} className="btn-secondary flex items-center gap-2 px-3 py-2 text-sm whitespace-nowrap">
            <User size={14} /> Meu Currículo
          </button>
          <button onClick={() => setModalPlanoCurso(true)} className="btn-primary flex items-center gap-2 px-3 py-2 text-sm whitespace-nowrap">
            <BookOpen size={14} /> Plano de Curso
          </button>
        </div>
      </div>

      {/* Filtros */}
      <div className="mis-card mb-4">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mis-label">Mês</label>
            <select className="mis-input text-sm" value={mesFiltro} onChange={e => setMesFiltro(Number(e.target.value))}>
              {MESES.map((m, i) => <option key={i} value={i}>{m}</option>)}
            </select>
          </div>
          <div>
            <label className="mis-label">Turma</label>
            <select className="mis-input text-sm" value={turmaFiltro} onChange={e => setTurmaFiltro(e.target.value)}>
              <option value="">{veTudo ? 'Todas as turmas' : 'Minhas turmas'}</option>
              {veTudo
                ? turmas.map(t => <option key={t.id} value={t.id}>{t.nome}</option>)
                : (
                  <>
                    {minhasTurmas.length > 0 && (
                      <optgroup label="Minhas turmas">
                        {minhasTurmas.map(t => <option key={t.id} value={t.id}>{t.nome}</option>)}
                      </optgroup>
                    )}
                    {outrasTurmas.length > 0 && (
                      <optgroup label="Outras turmas (substituição)">
                        {outrasTurmas.map(t => <option key={t.id} value={t.id}>{t.nome}</option>)}
                      </optgroup>
                    )}
                  </>
                )}
            </select>
          </div>
        </div>
        <p className="text-xs text-mis-texto2 mt-3 flex items-center gap-1.5">
          <CalendarCheck size={13} className="text-azul-dark" />
          As aulas aparecem aqui quando a chamada é feita em Frequência. Depois é só registrar o que foi trabalhado.
        </p>
      </div>

      {loading ? (
        <div className="mis-card flex items-center justify-center py-16">
          <div className="flex flex-col items-center gap-3">
            <div className="w-8 h-8 border-2 border-amarelo border-t-transparent rounded-full animate-spin" />
            <span className="text-mis-texto2 text-sm">Carregando aulas…</span>
          </div>
        </div>
      ) : aulas.length === 0 ? (
        <div className="mis-card flex flex-col items-center justify-center py-16 text-center">
          <FileText size={36} className="text-mis-borda mb-3" />
          <p className="text-mis-texto font-semibold mb-1">Nenhuma aula com chamada em {MESES[mesFiltro]}</p>
          <p className="text-mis-texto2 text-sm">Faça a chamada em Frequência e a aula aparece aqui para registrar.</p>
        </div>
      ) : (
        <div className="space-y-2">
          {aulas.map(aula => {
            const data = new Date(aula.data + 'T12:00:00')
            const registrada = Boolean(aula.plano?.conteudo)
            const podeEditar = veTudo || !aula.plano || aula.plano.professor_id === user?.id
            return (
              <div key={`${aula.turma_id}|${aula.data}`} className={`mis-card transition-all ${!registrada && aula.temChamada ? 'border-amarelo/50' : ''}`}>
                <div className="flex items-start gap-3">
                  <div className="flex-shrink-0 text-center w-12 bg-mis-bg3 rounded-lg p-2 border border-mis-borda">
                    <p className="text-xs text-mis-texto2 capitalize">{data.toLocaleDateString('pt-BR', { weekday: 'short' })}</p>
                    <p className="text-lg font-bold text-amarelo-texto leading-tight">{data.getDate()}</p>
                    <p className="text-xs text-mis-texto2">{MESES[data.getMonth()].slice(0, 3)}</p>
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap mb-1">
                      <p className="text-sm font-semibold text-mis-texto">{aula.turma?.nome || 'Turma'}</p>
                      {aula.temChamada
                        ? (registrada
                          ? <span className="badge badge-verde">Registrada</span>
                          : <span className="badge badge-amarelo">Falta registrar</span>)
                        : <span className="badge badge-gray" title="Não entra no plano de curso">Sem chamada</span>}
                    </div>
                    {registrada
                      ? <p className="text-xs text-mis-texto2 line-clamp-2 whitespace-pre-line">{aula.plano.conteudo}</p>
                      : <p className="text-xs text-mis-texto2">Chamada feita. Registre o que foi trabalhado nesta aula.</p>}
                  </div>

                  <div className="flex items-center gap-1.5 flex-shrink-0">
                    {podeEditar && (
                      registrada ? (
                        <button onClick={() => setRegistrar({ turma: aula.turma, data: aula.data, plano: aula.plano })} title="Editar"
                          className="p-1.5 rounded-lg border border-mis-borda text-mis-texto2 hover:text-mis-texto transition-colors">
                          <ChevronRight size={14} />
                        </button>
                      ) : (
                        <button onClick={() => setRegistrar({ turma: aula.turma, data: aula.data, plano: aula.plano })}
                          className="btn-primary flex items-center gap-1.5 px-3 py-1.5 text-xs">
                          <Plus size={13} /> Registrar
                        </button>
                      )
                    )}
                    {veTudo && aula.plano && (
                      <button onClick={() => setPlanoExcluir(aula.plano)} title="Excluir registro"
                        className="p-1.5 rounded-lg border border-red-200 text-red-700 hover:bg-red-50 transition-colors">
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {registrar && (
        <ModalPlano
          plano={registrar.plano}
          turma={registrar.turma}
          dataAula={registrar.data}
          professorId={user.id}
          onClose={() => setRegistrar(null)}
          onSalvo={() => { setRegistrar(null); buscarAulas() }}
        />
      )}

      {planoExcluir && (
        <ModalExcluir
          plano={planoExcluir}
          onClose={() => setPlanoExcluir(null)}
          onConfirmar={() => excluir(planoExcluir)}
        />
      )}

      {modalPlanoCurso && (
        <ModalPlanoCurso
          turmas={veTudo ? turmas : (minhasTurmas.length ? minhasTurmas : turmas)}
          turmaInicial={turmaFiltro}
          onClose={() => setModalPlanoCurso(false)}
        />
      )}

      {modalCurriculo && perfil && (
        <ModalCurriculo
          perfil={perfil}
          onClose={() => setModalCurriculo(false)}
          onSalvo={() => {
            setModalCurriculo(false)
            supabase.from('profiles').select('*').eq('id', user.id).single().then(({ data }) => setPerfil(data))
          }}
        />
      )}
    </div>
  )
}
