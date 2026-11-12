import { useState, useEffect, useCallback } from 'react'
import { createPortal } from 'react-dom'
import { jsPDF } from 'jspdf'
import { supabase } from '../../services/supabase'
import { useAuth } from '../../contexts/AuthContext'
import logoMadeInSertao from '../../assets/logo-madeinsertao-cor.png'
import {
  Plus,
  X,
  Save,
  Trash2,
  Users,
  BookOpen,
  ChevronRight,
  AlertCircle,
  Check,
  Search,
  Calendar,
  Download,
} from 'lucide-react'
import { ANO_LETIVO_ATUAL, PERIODO_ATUAL } from '../../config/periodo'
import { buscarTodasPaginas } from '../../utils/paginacao'

const OFICINAS = [
  'Flauta Doce',
  'Clarinete',
  'Trompete',
  'Trombone',
  'Saxofone',
  'Trompa',
  'Euphonio',
  'Tuba',
  'Percussão',
  'Bateria',
  'Flauta Transversal',
  'Flauta Doce (Macaoca)',
  'Violão (Macaoca)',
]

const DIAS = [
  'Segunda',
  'Terça',
  'Quarta',
  'Quinta',
  'Sexta',
]

const ANO_ATUAL = ANO_LETIVO_ATUAL
const PERIODO_PADRAO = PERIODO_ATUAL

const RODAPE_EXPORTACAO = [
  'Associação Musical de Madalena - Made In Sertão - CNPJ 11.197.755/0001-44',
  'Rua Alfredo Machado, 130B - Bairro São José - Madalena - Ceará - CEP: 63860-000',
  '(85) 99286-0120 - madeinsertao.org@gmail.com',
]

function obterDiasTurma(turma) {
  return turma?.dias_semana?.length > 0
    ? turma.dias_semana
    : turma?.dia_semana
      ? [turma.dia_semana]
      : []
}

function formatarDiasTurma(turma) {
  const dias = obterDiasTurma(turma)

  if (dias.length === 0) {
    return 'Dia não informado'
  }

  if (dias.length === 1) {
    return dias[0]
  }

  if (dias.length === 2) {
    return `${dias[0]} e ${dias[1]}`
  }

  return `${dias.slice(0, -1).join(', ')} e ${dias[dias.length - 1]}`
}

function formatarHoraTurma(horario) {
  if (!horario) {
    return 'Horário não informado'
  }

  const [hora = '00', minuto = '00'] =
    horario
      .slice(0, 5)
      .split(':')

  return minuto === '00'
    ? `${hora}h`
    : `${hora}h${minuto}`
}

function formatarTituloTurmaExportacao(turma) {
  const nomeTurma = (
    turma?.nome ||
    turma?.oficinas?.nome ||
    'Turma'
  ).toUpperCase()

  return `${nomeTurma} (${formatarDiasTurma(turma)} - ${formatarHoraTurma(turma?.horario_inicio)})`
}

function formatarTelefoneExportacao(valor) {
  const digitos = String(valor || '').replace(/\D/g, '')

  if (digitos.length === 11) {
    return `(${digitos.slice(0, 2)}) ${digitos.slice(2, 7)}-${digitos.slice(7)}`
  }

  if (digitos.length === 10) {
    return `(${digitos.slice(0, 2)}) ${digitos.slice(2, 6)}-${digitos.slice(6)}`
  }

  return valor ? String(valor).trim() : ''
}

function formatarCpfExportacao(valor) {
  const d = String(valor || '').replace(/\D/g, '')
  if (d.length !== 11) return valor ? String(valor).trim() : ''
  return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`
}

function idadeExportacao(dataNascimento, idadeGravada) {
  const m = String(dataNascimento || '').match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (!m) return idadeGravada != null && idadeGravada !== '' ? String(idadeGravada) : ''
  const hoje = new Date()
  let idade = hoje.getFullYear() - Number(m[1])
  const fezAniversario =
    hoje.getMonth() + 1 > Number(m[2]) ||
    (hoje.getMonth() + 1 === Number(m[2]) && hoje.getDate() >= Number(m[3]))
  if (!fezAniversario) idade -= 1
  return idade >= 0 ? String(idade) : ''
}

function dataBrExportacao(valor) {
  const m = String(valor || '').match(/^(\d{4})-(\d{2})-(\d{2})/)
  return m ? `${m[3]}/${m[2]}/${m[1]}` : ''
}

// Colunas que podem ser escolhidas na exportação da lista de turmas.
// "peso" define a largura relativa de cada coluna no PDF.
const COLUNAS_EXPORTACAO = [
  { id: 'responsavel', rotulo: 'Nome do responsável', titulo: 'RESPONSÁVEL', peso: 3 },
  { id: 'telefone', rotulo: 'Telefone do responsável', titulo: 'TELEFONE', peso: 1.7 },
  { id: 'cpf', rotulo: 'CPF do aluno', titulo: 'CPF', peso: 1.6 },
  { id: 'idade', rotulo: 'Idade', titulo: 'IDADE', peso: 0.7 },
  { id: 'nascimento', rotulo: 'Data de nascimento', titulo: 'NASCIMENTO', peso: 1.3 },
  { id: 'escola', rotulo: 'Escola onde estuda', titulo: 'ESCOLA', peso: 3 },
  { id: 'bairro', rotulo: 'Bairro', titulo: 'BAIRRO', peso: 1.8 },
  { id: 'matricula', rotulo: 'Nº de matrícula', titulo: 'Nº MATRÍCULA', peso: 2 },
]

const COLUNAS_PADRAO = ['responsavel', 'telefone']

const CHAVE_COLUNAS_EXPORTACAO = 'mis_colunas_exportacao_turmas'

function lerColunasSalvas() {
  try {
    const salvas = JSON.parse(localStorage.getItem(CHAVE_COLUNAS_EXPORTACAO) || 'null')
    if (Array.isArray(salvas)) {
      return salvas.filter(id => COLUNAS_EXPORTACAO.some(c => c.id === id))
    }
  } catch {
    // sem acesso ao armazenamento: usa o padrão
  }
  return COLUNAS_PADRAO
}

function normalizarNomeArquivo(valor) {
  return String(valor || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

async function carregarImagemComoDataUrl(src) {
  const resposta = await fetch(src)
  const blob = await resposta.blob()

  return await new Promise(
    (resolve, reject) => {
      const reader = new FileReader()

      reader.onloadend = () =>
        resolve(reader.result)

      reader.onerror = reject

      reader.readAsDataURL(blob)
    }
  )
}

function ModalTurma({
  turma,
  professores,
  onClose,
  onSalvo,
}) {
  const editando = !!turma

  const diasAtuais =
    turma?.dias_semana?.length > 0
      ? turma.dias_semana
      : turma?.dia_semana
        ? [turma.dia_semana]
        : []

  const [form, setForm] = useState({
    nome: turma?.nome || '',
    oficina_id:
      turma?.oficina_id || '',
    professor_id:
      turma?.professor_id || '',
    dias_semana:
      diasAtuais,
    horario_inicio:
      turma?.horario_inicio
        ?.slice(0, 5) || '',
    horario_fim:
      turma?.horario_fim
        ?.slice(0, 5) || '',
    vagas:
      turma?.vagas || 20,
  })

  const [oficinas, setOficinas] =
    useState([])

  const [loading, setLoading] =
    useState(false)

  const [erro, setErro] =
    useState('')

  useEffect(() => {
    supabase
      .from('oficinas')
      .select('id, nome')
      .order('nome')
      .then(({ data }) =>
        setOficinas(data || [])
      )
  }, [])

  function setField(
    field,
    value
  ) {
    setForm(f => ({
      ...f,
      [field]: value,
    }))
  }

  function toggleDia(dia) {
    setForm(f => ({
      ...f,

      dias_semana:
        f.dias_semana.includes(dia)
          ? f.dias_semana.filter(
              d => d !== dia
            )
          : [
              ...f.dias_semana,
              dia,
            ],
    }))
  }

  async function salvar() {
    if (!form.nome.trim()) {
      setErro(
        'Nome da turma obrigatório'
      )
      return
    }

    if (!form.oficina_id) {
      setErro(
        'Selecione uma oficina'
      )
      return
    }

    if (
      form.dias_semana.length === 0
    ) {
      setErro(
        'Selecione ao menos um dia'
      )
      return
    }

    if (
      !form.horario_inicio ||
      !form.horario_fim
    ) {
      setErro(
        'Informe o horário'
      )
      return
    }

    setLoading(true)
    setErro('')

    try {
      const payload = {
        nome:
          form.nome.trim(),

        oficina_id:
          form.oficina_id,

        professor_id:
          form.professor_id ||
          null,

        dia_semana:
          form.dias_semana[0],

        dias_semana:
          form.dias_semana,

        horario_inicio:
          form.horario_inicio,

        horario_fim:
          form.horario_fim,

        vagas:
          Number(form.vagas),
      }

      const { error } =
        editando
          ? await supabase
              .from('turmas')
              .update(payload)
              .eq(
                'id',
                turma.id
              )

          : await supabase
              .from('turmas')
              .insert({
                ...payload,

                ano_letivo:
                  ANO_ATUAL,

                periodo_letivo:
                  PERIODO_PADRAO,

                ativa: true,
              })

      if (error) {
        throw error
      }

      onSalvo()
    } catch (e) {
      console.error(e)

      setErro(
        'Erro: ' +
        (
          e?.message ||
          'Tente novamente.'
        )
      )
    } finally {
      setLoading(false)
    }
  }

  return createPortal(
    <div className="fixed inset-0 bg-mis-sombra/50 z-[9999] overflow-y-auto">
      <div className="min-h-full flex items-start justify-center p-3 py-6">

        <div className="w-full max-w-lg bg-mis-bg2 border border-mis-borda rounded-xl2 animate-fade-in">

          <div className="flex items-center justify-between p-4 border-b border-mis-borda">

            <div>
              <h2 className="text-sm font-bold text-mis-texto">
                {editando
                  ? 'Editar Turma'
                  : 'Nova Turma'
                }
              </h2>

              <p className="text-xs text-mis-texto2 mt-0.5">
                Período {PERIODO_PADRAO}
              </p>
            </div>

            <button
              onClick={onClose}
              className="text-mis-texto2 hover:text-mis-texto p-1"
            >
              <X size={18} />
            </button>
          </div>

          <div className="p-4 space-y-3">

            <div>
              <label className="mis-label">
                Nome{' '}
                <span className="text-amarelo-texto">
                  *
                </span>
              </label>

              <input
                className="mis-input"
                placeholder="Ex: Flauta Doce — Manhã"
                value={form.nome}
                onChange={
                  e =>
                    setField(
                      'nome',
                      e.target.value
                    )
                }
              />
            </div>

            <div>
              <label className="mis-label">
                Oficina{' '}
                <span className="text-amarelo-texto">
                  *
                </span>
              </label>

              <select
                className="mis-input"
                value={
                  form.oficina_id
                }
                onChange={
                  e =>
                    setField(
                      'oficina_id',
                      e.target.value
                    )
                }
              >
                <option value="">
                  Selecione
                </option>

                {oficinas.map(
                  oficina => (
                    <option
                      key={oficina.id}
                      value={oficina.id}
                    >
                      {oficina.nome}
                    </option>
                  )
                )}
              </select>
            </div>

            <div>
              <label className="mis-label">
                Professor
              </label>

              <select
                className="mis-input"
                value={
                  form.professor_id
                }
                onChange={
                  e =>
                    setField(
                      'professor_id',
                      e.target.value
                    )
                }
              >
                <option value="">
                  Sem professor
                </option>

                {professores.map(
                  professor => (
                    <option
                      key={professor.id}
                      value={professor.id}
                    >
                      {professor.nome}
                    </option>
                  )
                )}
              </select>
            </div>

            <div>
              <label className="mis-label">
                Dias da semana{' '}
                <span className="text-amarelo-texto">
                  *
                </span>
              </label>

              <div className="flex gap-2 mt-1 flex-wrap">
                {DIAS.map(
                  dia => (
                    <button
                      key={dia}
                      type="button"
                      onClick={() =>
                        toggleDia(dia)
                      }
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all ${
                        form.dias_semana
                          .includes(dia)
                          ? 'bg-amarelo/15 border-amarelo text-amarelo-texto'
                          : 'bg-mis-bg3 border-mis-borda text-mis-texto2 hover:border-amarelo/40'
                      }`}
                    >
                      {dia}
                    </button>
                  )
                )}
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">

              <div>
                <label className="mis-label">
                  Vagas
                </label>

                <input
                  className="mis-input"
                  type="number"
                  min="1"
                  max="100"
                  value={form.vagas}
                  onChange={
                    e =>
                      setField(
                        'vagas',
                        e.target.value
                      )
                  }
                />
              </div>

              <div>
                <label className="mis-label">
                  Início{' '}
                  <span className="text-amarelo-texto">
                    *
                  </span>
                </label>

                <input
                  className="mis-input"
                  type="time"
                  value={
                    form.horario_inicio
                  }
                  onChange={
                    e =>
                      setField(
                        'horario_inicio',
                        e.target.value
                      )
                  }
                />
              </div>

              <div>
                <label className="mis-label">
                  Fim{' '}
                  <span className="text-amarelo-texto">
                    *
                  </span>
                </label>

                <input
                  className="mis-input"
                  type="time"
                  value={
                    form.horario_fim
                  }
                  onChange={
                    e =>
                      setField(
                        'horario_fim',
                        e.target.value
                      )
                  }
                />
              </div>
            </div>

            {erro && (
              <div className="bg-red-100 border border-red-200 text-red-700 text-xs rounded-lg px-3 py-2 flex items-center gap-2">
                <AlertCircle size={13} />
                {erro}
              </div>
            )}
          </div>

          <div className="flex gap-2 p-4 border-t border-mis-borda">

            <button
              onClick={onClose}
              className="btn-secondary px-4 py-2 text-sm"
            >
              Cancelar
            </button>

            <button
              onClick={salvar}
              disabled={loading}
              className="btn-primary flex-1 flex items-center justify-center gap-2 py-2 text-sm"
            >
              {loading
                ? (
                  <div className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                )
                : (
                  <>
                    <Save size={13} />

                    {editando
                      ? 'Salvar'
                      : 'Criar Turma'
                    }
                  </>
                )
              }
            </button>
          </div>
        </div>
      </div>
    </div>,

    document.body
  )
}

function ModalAlunos({
  turma,
  onClose,
}) {
  const [
    alunosTurma,
    setAlunosTurma,
  ] = useState([])

  const [
    todosAlunos,
    setTodosAlunos,
  ] = useState([])

  const [busca, setBusca] =
    useState('')

  const [
    filtroOficina,
    setFiltroOficina,
  ] = useState(
    turma?.oficinas?.nome ||
    ''
  )

  const [loading, setLoading] =
    useState(true)

  const [
    salvando,
    setSalvando,
  ] = useState(null)

  async function carregar() {
    setLoading(true)

    try {
      const [
        { data: alunosVinculados },
        { data: todos },
      ] = await Promise.all([
        supabase
          .from('frequencias')
          .select('aluno_id')
          .eq(
            'turma_id',
            turma.id
          )
          .is(
            'data_aula',
            null
          ),

        supabase
          .from('alunos')
          .select(`
            id,
            nome,
            numero_matricula,
            periodo_letivo,
            matriculas_oficinas (
              ano_letivo,
              periodo_letivo,
              oficinas (nome)
            )
          `)
          .eq(
            'status',
            'ativo'
          )
          .eq(
            'ano_letivo',
            ANO_ATUAL
          )
          .eq(
            'periodo_letivo',
            PERIODO_PADRAO
          )
          .order('nome'),
      ])

      setAlunosTurma(
        [
          ...new Set(
            (
              alunosVinculados ||
              []
            ).map(
              item =>
                item.aluno_id
            )
          ),
        ]
      )

      setTodosAlunos(
        todos || []
      )
    } catch (e) {
      console.error(
        'Erro ao carregar alunos da turma:',
        e
      )

      setTodosAlunos([])
      setAlunosTurma([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    carregar()
    // recarrega só quando muda a turma aberta no modal
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [turma.id])

  async function toggleAluno(
    alunoId
  ) {
    setSalvando(alunoId)

    try {
      const vinculado =
        alunosTurma.includes(
          alunoId
        )

      if (vinculado) {
        const { error } =
          await supabase
            .from('frequencias')
            .delete()
            .eq(
              'turma_id',
              turma.id
            )
            .eq(
              'aluno_id',
              alunoId
            )
            .is(
              'data_aula',
              null
            )

        if (error) {
          throw error
        }

        setAlunosTurma(
          prev =>
            prev.filter(
              id =>
                id !== alunoId
            )
        )
      } else {
        const {
          data: existe,
          error: erroBusca,
        } = await supabase
          .from('frequencias')
          .select('id')
          .eq(
            'turma_id',
            turma.id
          )
          .eq(
            'aluno_id',
            alunoId
          )
          .is(
            'data_aula',
            null
          )
          .maybeSingle()

        if (erroBusca) {
          throw erroBusca
        }

        if (!existe) {
          const { error } =
            await supabase
              .from(
                'frequencias'
              )
              .insert({
                turma_id:
                  turma.id,

                aluno_id:
                  alunoId,

                data_aula:
                  null,

                status:
                  'presente',

                periodo_letivo:
                  PERIODO_PADRAO,
              })

          if (error) {
            throw error
          }
        }

        setAlunosTurma(
          prev => [
            ...prev,
            alunoId,
          ]
        )
      }
    } catch (e) {
      console.error(
        'Erro ao vincular aluno:',
        e
      )
    } finally {
      setSalvando(null)
    }
  }

  const filtrados =
    todosAlunos.filter(
      aluno => {
        const nomeOk =
          aluno.nome
            .toLowerCase()
            .includes(
              busca.toLowerCase()
            )

        const oficinasAluno =
          (
            aluno
              .matriculas_oficinas ||
            []
          )
            .filter(
              item =>
                Number(
                  item?.ano_letivo
                ) ===
                  ANO_ATUAL &&
                item?.periodo_letivo ===
                  PERIODO_PADRAO
            )
            .map(
              item =>
                item
                  ?.oficinas
                  ?.nome
            )
            .filter(Boolean)

        const oficinaOk =
          !filtroOficina ||
          oficinasAluno.includes(
            filtroOficina
          )

        return (
          nomeOk &&
          oficinaOk
        )
      }
    )

  return createPortal(
    <div className="fixed inset-0 bg-mis-sombra/50 z-[9999] overflow-y-auto">

      <div className="min-h-full flex items-start justify-center p-3 py-6">

        <div className="w-full max-w-lg bg-mis-bg2 border border-mis-borda rounded-xl2 animate-fade-in">

          <div className="flex items-center justify-between p-4 border-b border-mis-borda">

            <div>
              <h2 className="text-sm font-bold text-mis-texto">
                Alunos da Turma
              </h2>

              <p className="text-xs text-mis-texto2 mt-0.5">
                {turma.nome}
                {' · '}
                {PERIODO_PADRAO}
                {' · '}
                {alunosTurma.length}
                {' aluno'}
                {alunosTurma.length !== 1
                  ? 's'
                  : ''
                }
              </p>
            </div>

            <button
              onClick={onClose}
              className="text-mis-texto2 hover:text-mis-texto p-1"
            >
              <X size={18} />
            </button>
          </div>

          <div className="p-4">

            <div className="space-y-3 mb-3">

              <div>
                <label className="mis-label">
                  Filtrar por oficina
                </label>

                <select
                  className="mis-input text-sm"
                  value={
                    filtroOficina
                  }
                  onChange={
                    e =>
                      setFiltroOficina(
                        e.target.value
                      )
                  }
                >
                  <option value="">
                    Todas as oficinas
                  </option>

                  {OFICINAS.map(
                    oficina => (
                      <option
                        key={oficina}
                        value={oficina}
                      >
                        {oficina}
                      </option>
                    )
                  )}
                </select>
              </div>

              <div className="relative">
                <Search
                  size={14}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-mis-texto2"
                />

                <input
                  className="mis-input pl-9 text-sm"
                  placeholder="Buscar aluno pelo nome..."
                  value={busca}
                  onChange={
                    e =>
                      setBusca(
                        e.target.value
                      )
                  }
                />
              </div>
            </div>

            {loading
              ? (
                <div className="flex items-center justify-center py-10">
                  <div className="w-6 h-6 border-2 border-amarelo border-t-transparent rounded-full animate-spin" />
                </div>
              )
              : (
                <div className="space-y-1.5 max-h-72 overflow-y-auto">

                  {filtrados.map(
                    aluno => {
                      const vinculado =
                        alunosTurma.includes(
                          aluno.id
                        )

                      return (
                        <button
                          key={aluno.id}
                          onClick={() =>
                            toggleAluno(
                              aluno.id
                            )
                          }
                          disabled={
                            salvando ===
                            aluno.id
                          }
                          className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg border transition-all text-left ${
                            vinculado
                              ? 'bg-amarelo/10 border-amarelo/40'
                              : 'bg-mis-bg3 border-mis-borda hover:border-amarelo/30'
                          }`}
                        >
                          <div
                            className={`w-5 h-5 rounded border flex items-center justify-center flex-shrink-0 ${
                              vinculado
                                ? 'bg-amarelo border-amarelo'
                                : 'border-mis-borda'
                            }`}
                          >
                            {salvando ===
                            aluno.id
                              ? (
                                <div className="w-3 h-3 border border-current border-t-transparent rounded-full animate-spin" />
                              )
                              : vinculado && (
                                  <Check
                                    size={10}
                                    className="text-white"
                                  />
                                )
                            }
                          </div>

                          <div className="flex-1 min-w-0">

                            <p className="text-sm font-medium text-mis-texto truncate">
                              {aluno.nome}
                            </p>

                            <p className="text-xs text-mis-texto2 font-mono">
                              {aluno.numero_matricula}
                            </p>
                          </div>
                        </button>
                      )
                    }
                  )}

                  {filtrados.length ===
                    0 && (
                    <p className="text-center text-mis-texto2 text-sm py-6">
                      Nenhum aluno encontrado no período {PERIODO_PADRAO}.
                    </p>
                  )}
                </div>
              )
            }
          </div>

          <div className="p-4 border-t border-mis-borda">

            <button
              onClick={onClose}
              className="btn-primary w-full py-2 text-sm"
            >
              Concluir
            </button>
          </div>
        </div>
      </div>
    </div>,

    document.body
  )
}

function ModalExcluir({
  turma,
  onClose,
  onConfirmar,
}) {
  const [loading, setLoading] =
    useState(false)

  async function confirmar() {
    setLoading(true)

    await onConfirmar()

    setLoading(false)
  }

  return createPortal(
    <div className="fixed inset-0 bg-mis-sombra/50 z-[9999] flex items-center justify-center p-4">

      <div className="w-full max-w-sm bg-mis-bg2 border border-mis-borda rounded-xl2 p-5 animate-fade-in">

        <div className="w-11 h-11 rounded-full bg-red-100 flex items-center justify-center mb-4 mx-auto">
          <Trash2
            size={20}
            className="text-red-700"
          />
        </div>

        <h2 className="text-sm font-bold text-mis-texto text-center mb-1">
          Excluir Turma
        </h2>

        <p className="text-sm text-mis-texto2 text-center mb-0.5">
          Deseja excluir
        </p>

        <p className="text-sm font-bold text-mis-texto text-center mb-2">
          {turma.nome}?
        </p>

        <p className="text-xs text-red-700 text-center mb-4">
          Esta ação não pode ser desfeita.
        </p>

        <div className="flex gap-2">

          <button
            onClick={onClose}
            className="btn-secondary flex-1 py-2 text-sm"
          >
            Cancelar
          </button>

          <button
            onClick={confirmar}
            disabled={loading}
            className="flex-1 py-2 rounded-lg font-bold text-sm bg-red-100 border border-red-200 text-red-700 hover:bg-red-200 transition-colors flex items-center justify-center gap-2"
          >
            {loading
              ? (
                <div className="w-4 h-4 border-2 border-red-300 border-t-red-400 rounded-full animate-spin" />
              )
              : (
                <>
                  <Trash2 size={13} />
                  Excluir
                </>
              )
            }
          </button>
        </div>
      </div>
    </div>,

    document.body
  )
}

function ModalExportarListas({
  turmas,
  turmasFiltradas,
  onClose,
}) {
  const [
    modoExportacao,
    setModoExportacao,
  ] = useState('todas')

  const [
    turmaId,
    setTurmaId,
  ] = useState(
    turmas[0]?.id || ''
  )

  const [
    gerando,
    setGerando,
  ] = useState(false)

  const [
    colunasSelecionadas,
    setColunasSelecionadas,
  ] = useState(lerColunasSalvas)

  function alternarColuna(id) {
    setColunasSelecionadas(atual => {
      const nova = atual.includes(id)
        ? atual.filter(c => c !== id)
        : COLUNAS_EXPORTACAO.map(c => c.id).filter(c => c === id || atual.includes(c))
      try {
        localStorage.setItem(CHAVE_COLUNAS_EXPORTACAO, JSON.stringify(nova))
      } catch {
        // ignora
      }
      return nova
    })
  }

  const [erro, setErro] =
    useState('')

  useEffect(() => {
    if (
      !turmas.some(
        turma =>
          turma.id === turmaId
      )
    ) {
      setTurmaId(
        turmas[0]?.id || ''
      )
    }
  }, [
    turmas,
    turmaId,
  ])

  const turmasSelecionadas =
    modoExportacao ===
    'filtradas'
      ? turmasFiltradas
      : modoExportacao ===
        'turma'
        ? turmas.filter(
            turma =>
              turma.id === turmaId
          )
        : turmas

  async function exportarPdf() {
    if (gerando) {
      return
    }

    if (
      turmasSelecionadas.length ===
      0
    ) {
      setErro(
        'Nenhuma turma disponível para exportar.'
      )
      return
    }

    setGerando(true)
    setErro('')

    try {
      const turmaIds =
        turmasSelecionadas.map(
          turma => turma.id
        )

      // Busca todas as páginas (o Supabase limita a 1000 linhas por consulta)
      const data = await buscarTodasPaginas(() => supabase
        .from('frequencias')
        .select(`
          turma_id,
          aluno_id,
          alunos (
            id,
            nome,
            status,
            periodo_letivo,
            cpf,
            idade,
            data_nascimento,
            escola_origem,
            bairro,
            numero_matricula,
            responsaveis (
              nome,
              telefone
            )
          )
        `)
        .in(
          'turma_id',
          turmaIds
        )
        .is(
          'data_aula',
          null
        )
        .order('id'))


      const alunosPorTurma =
        new Map(
          turmaIds.map(
            id => [
              id,
              new Map(),
            ]
          )
        )

      for (
        const item of
        data || []
      ) {
        const aluno =
          Array.isArray(
            item?.alunos
          )
            ? item.alunos[0]
            : item?.alunos

        const nomeAluno =
          aluno
            ?.nome
            ?.trim()

        if (
          !item?.turma_id ||
          !item?.aluno_id ||
          !nomeAluno
        ) {
          continue
        }

        if (
          aluno?.status !==
            'ativo' ||
          aluno?.periodo_letivo !==
            PERIODO_PADRAO
        ) {
          continue
        }

        if (
          !alunosPorTurma.has(
            item.turma_id
          )
        ) {
          alunosPorTurma.set(
            item.turma_id,
            new Map()
          )
        }

        const responsavel =
          Array.isArray(
            aluno?.responsaveis
          )
            ? aluno.responsaveis[0]
            : aluno?.responsaveis

        alunosPorTurma
          .get(item.turma_id)
          .set(
            item.aluno_id,
            {
              nome: nomeAluno,
              responsavel:
                responsavel?.nome?.trim() || '',
              telefone:
                formatarTelefoneExportacao(
                  responsavel?.telefone
                ),
              cpf:
                formatarCpfExportacao(aluno?.cpf),
              idade:
                idadeExportacao(
                  aluno?.data_nascimento,
                  aluno?.idade
                ),
              nascimento:
                dataBrExportacao(aluno?.data_nascimento),
              escola:
                aluno?.escola_origem?.trim() || '',
              bairro:
                aluno?.bairro?.trim() || '',
              matricula:
                aluno?.numero_matricula || '',
            }
          )
      }

      const logoDataUrl =
        await carregarImagemComoDataUrl(
          logoMadeInSertao
        ).catch(
          () => null
        )

      const colunasExtras =
        COLUNAS_EXPORTACAO.filter(c =>
          colunasSelecionadas.includes(c.id)
        )

      // Com muitas colunas, a folha fica deitada (paisagem)
      const pesoTotal =
        3.2 + colunasExtras.reduce((soma, c) => soma + c.peso, 0)

      const doc =
        new jsPDF({
          orientation:
            pesoTotal > 9.5
              ? 'landscape'
              : 'portrait',

          unit:
            'mm',

          format:
            'a4',
        })

      const larguraPagina =
        doc.internal.pageSize
          .getWidth()

      const alturaPagina =
        doc.internal.pageSize
          .getHeight()

      const centroX =
        larguraPagina / 2

      const larguraTitulo =
        150

      const margemLista =
        28

      const inicioConteudo =
        38

      const limiteConteudo =
        alturaPagina - 34

      let y =
        inicioConteudo

      let numeroPagina =
        0

      function desenharCabecalho() {
        if (logoDataUrl) {
          doc.addImage(
            logoDataUrl,
            'PNG',
            16,
            12,
            16,
            16 * 149 / 279
          )
        }

        doc.setDrawColor(
          30,
          30,
          30
        )

        doc.setTextColor(
          20,
          20,
          20
        )

        doc.setFont(
          'helvetica',
          'bold'
        )

        doc.setFontSize(12)

        doc.text(
          'ESCOLA DE MÚSICA DE MADALENA',
          34,
          17
        )

        doc.setLineWidth(0.4)

        doc.line(
          34,
          19.5,
          124,
          19.5
        )
      }

      function desenharRodape() {
        doc.setFont(
          'helvetica',
          'normal'
        )

        doc.setFontSize(8)

        doc.setTextColor(
          90,
          90,
          90
        )

        RODAPE_EXPORTACAO.forEach(
          (linha, index) => {
            doc.text(
              linha,
              centroX,
              alturaPagina -
                18 +
                index * 4,
              {
                align:
                  'center',
              }
            )
          }
        )
      }

      function abrirPagina() {
        if (
          numeroPagina > 0
        ) {
          doc.addPage()
        }

        numeroPagina += 1

        desenharCabecalho()
        desenharRodape()

        y =
          inicioConteudo
      }

      function escreverTituloTurma(
        titulo
      ) {
        const linhas =
          doc.splitTextToSize(
            titulo,
            larguraTitulo
          )

        doc.setFont(
          'helvetica',
          'bold'
        )

        doc.setFontSize(11)

        doc.setTextColor(
          30,
          30,
          30
        )

        doc.text(
          linhas,
          centroX,
          y,
          {
            align:
              'center',
          }
        )

        y +=
          linhas.length *
          5 +
          2

        doc.setDrawColor(
          205,
          205,
          205
        )

        doc.setLineWidth(0.3)

        doc.line(
          36,
          y,
          larguraPagina - 36,
          y
        )

        y += 5
      }

      abrirPagina()

      doc.setFont(
        'helvetica',
        'bold'
      )

      doc.setFontSize(13)

      doc.setTextColor(
        20,
        20,
        20
      )

      doc.text(
        `INSCRITOS PARA OS CURSOS - PERÍODO ${PERIODO_PADRAO}`,
        centroX,
        y + 2,
        {
          align:
            'center',
        }
      )

      y += 14

      for (
        const turma of
        turmasSelecionadas
      ) {
        const alunosTurma = [
          ...(
            alunosPorTurma
              .get(turma.id)
              ?.values() ||
            []
          ),
        ].sort(
          (a, b) =>
            a.nome.localeCompare(
              b.nome,
              'pt-BR'
            )
        )

        const tituloTurma =
          formatarTituloTurmaExportacao(
            turma
          )

        if (
          alunosTurma.length === 0
        ) {
          if (y + 17 > limiteConteudo) {
            abrirPagina()
          }

          escreverTituloTurma(tituloTurma)

          doc.setFont('helvetica', 'normal')
          doc.setFontSize(10)
          doc.setTextColor(110, 110, 110)
          doc.text(
            'Nenhum aluno vinculado nesta turma.',
            margemLista,
            y
          )

          y += 11
          continue
        }

        if (colunasExtras.length === 0) {
          const alturaPrevista =
            12 + alunosTurma.length * 5

          if (y + alturaPrevista > limiteConteudo) {
            abrirPagina()
          }

          escreverTituloTurma(tituloTurma)

          for (const aluno of alunosTurma) {
            const linhas = doc.splitTextToSize(
              `- ${aluno.nome}`,
              150
            )

            if (y + linhas.length * 5 > limiteConteudo) {
              abrirPagina()
              escreverTituloTurma(
                `${tituloTurma} (continuação)`
              )
            }

            doc.setFont('helvetica', 'normal')
            doc.setFontSize(10)
            doc.setTextColor(35, 35, 35)
            doc.text(linhas, margemLista, y)

            y += linhas.length * 5
          }

          y += 6
          continue
        }

        // Tabela com as colunas escolhidas
        const larguraUtil = larguraPagina - 32
        const espacoEntreColunas = 3
        let xAtual = 16

        const colunas = [
          { titulo: 'ALUNO', peso: 3.2, campo: 'nome' },
          ...colunasExtras.map(c => ({ titulo: c.titulo, peso: c.peso, campo: c.id })),
        ].map(coluna => {
          const largura =
            (larguraUtil * coluna.peso) / pesoTotal - espacoEntreColunas
          const resultado = { ...coluna, x: xAtual, largura }
          xAtual += largura + espacoEntreColunas
          return resultado
        })

        function escreverCabecalhoTabela() {
          doc.setFillColor(238, 238, 238)
          doc.rect(14, y - 4, larguraPagina - 28, 6.5, 'F')

          doc.setFont('helvetica', 'bold')
          doc.setFontSize(8.5)
          doc.setTextColor(40, 40, 40)

          colunas.forEach(coluna => {
            doc.text(coluna.titulo, coluna.x, y)
          })

          y += 6.5
        }

        if (y + 30 > limiteConteudo) {
          abrirPagina()
        }

        escreverTituloTurma(tituloTurma)
        escreverCabecalhoTabela()

        for (const [index, aluno] of alunosTurma.entries()) {
          doc.setFont('helvetica', 'normal')
          doc.setFontSize(9)

          const celulas = colunas
            .map(coluna =>
              coluna.campo === 'nome'
                ? `${index + 1}. ${aluno.nome}`
                : aluno[coluna.campo] || '—'
            )
            .map((texto, i) =>
              doc.splitTextToSize(String(texto), colunas[i].largura)
            )

          const alturaLinha =
            Math.max(...celulas.map(c => c.length)) * 4.2 + 1.8

          if (y + alturaLinha > limiteConteudo) {
            abrirPagina()
            escreverTituloTurma(
              `${tituloTurma} (continuação)`
            )
            escreverCabecalhoTabela()
          }

          doc.setFont('helvetica', 'normal')
          doc.setFontSize(9)
          doc.setTextColor(35, 35, 35)

          celulas.forEach((linhas, i) => {
            doc.text(linhas, colunas[i].x, y)
          })

          doc.setDrawColor(225, 225, 225)
          doc.setLineWidth(0.2)
          doc.line(
            14,
            y + alturaLinha - 3.4,
            larguraPagina - 14,
            y + alturaLinha - 3.4
          )

          y += alturaLinha
        }

        y += 6
      }

      const nomeArquivo =
        modoExportacao ===
          'turma' &&
        turmasSelecionadas[0]
          ? `lista-${normalizarNomeArquivo(
              turmasSelecionadas[0]
                .nome
            )}-${PERIODO_PADRAO}.pdf`

          : `listas-turmas-${PERIODO_PADRAO}.pdf`

      doc.save(
        nomeArquivo
      )

      onClose()
    } catch (e) {
      console.error(
        'Erro ao exportar listas das turmas:',
        e
      )

      setErro(
        e?.message ||
        'Não foi possível gerar o PDF agora.'
      )
    } finally {
      setGerando(false)
    }
  }

  return createPortal(
    <div className="fixed inset-0 bg-mis-sombra/50 z-[9999] overflow-y-auto">

      <div className="min-h-full flex items-start justify-center p-3 py-6">

        <div className="w-full max-w-xl bg-mis-bg2 border border-mis-borda rounded-xl2 animate-fade-in">

          <div className="flex items-center justify-between p-4 border-b border-mis-borda">

            <div>
              <h2 className="text-sm font-bold text-mis-texto">
                Exportar Lista de Alunos
              </h2>

              <p className="text-xs text-mis-texto2 mt-0.5">
                Gere um PDF das turmas do período {PERIODO_PADRAO}.
              </p>
            </div>

            <button
              onClick={onClose}
              className="text-mis-texto2 hover:text-mis-texto p-1"
            >
              <X size={18} />
            </button>
          </div>

          <div className="p-4 space-y-3">

            <button
              type="button"
              onClick={() =>
                setModoExportacao(
                  'todas'
                )
              }
              className={`w-full text-left rounded-xl border px-4 py-3 transition-all ${
                modoExportacao ===
                'todas'
                  ? 'border-amarelo bg-amarelo/10'
                  : 'border-mis-borda bg-mis-bg3 hover:border-amarelo/30'
              }`}
            >
              <p className="text-sm font-semibold text-mis-texto">
                Exportar geral
              </p>

              <p className="text-xs text-mis-texto2 mt-1">
                Inclui todas as{' '}
                {turmas.length}{' '}
                turma
                {turmas.length !==
                1
                  ? 's'
                  : ''
                }{' '}
                cadastradas no período{' '}
                {PERIODO_PADRAO}.
              </p>
            </button>

            <button
              type="button"
              onClick={() =>
                setModoExportacao(
                  'filtradas'
                )
              }
              className={`w-full text-left rounded-xl border px-4 py-3 transition-all ${
                modoExportacao ===
                'filtradas'
                  ? 'border-amarelo bg-amarelo/10'
                  : 'border-mis-borda bg-mis-bg3 hover:border-amarelo/30'
              }`}
            >
              <p className="text-sm font-semibold text-mis-texto">
                Exportar turmas da tela
              </p>

              <p className="text-xs text-mis-texto2 mt-1">
                Usa exatamente as{' '}
                {turmasFiltradas.length}{' '}
                turma
                {turmasFiltradas.length !==
                1
                  ? 's'
                  : ''
                }{' '}
                que estão aparecendo agora.
              </p>
            </button>

            <button
              type="button"
              onClick={() =>
                setModoExportacao(
                  'turma'
                )
              }
              className={`w-full text-left rounded-xl border px-4 py-3 transition-all ${
                modoExportacao ===
                'turma'
                  ? 'border-amarelo bg-amarelo/10'
                  : 'border-mis-borda bg-mis-bg3 hover:border-amarelo/30'
              }`}
            >
              <p className="text-sm font-semibold text-mis-texto">
                Exportar uma turma específica
              </p>

              <p className="text-xs text-mis-texto2 mt-1">
                Escolha uma única turma para baixar a lista separada.
              </p>
            </button>

            {modoExportacao ===
              'turma' && (
              <div>
                <label className="mis-label">
                  Turma
                </label>

                <select
                  className="mis-input text-sm"
                  value={turmaId}
                  onChange={
                    e =>
                      setTurmaId(
                        e.target.value
                      )
                  }
                >
                  {turmas.map(
                    turma => (
                      <option
                        key={turma.id}
                        value={turma.id}
                      >
                        {turma.nome}
                        {' · '}
                        {formatarDiasTurma(
                          turma
                        )}
                        {' · '}
                        {turma
                          .horario_inicio
                          ?.slice(
                            0,
                            5
                          )}
                      </option>
                    )
                  )}
                </select>
              </div>
            )}

            <div className="pt-1">
              <div className="flex items-center justify-between mb-1.5">
                <span className="mis-label mb-0">
                  O que vai na lista
                </span>

                {colunasSelecionadas.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setColunasSelecionadas([])
                      try {
                        localStorage.setItem(CHAVE_COLUNAS_EXPORTACAO, '[]')
                      } catch {
                        // ignora
                      }
                    }}
                    className="text-xs text-mis-texto2 hover:text-amarelo-texto"
                  >
                    Limpar
                  </button>
                )}
              </div>

              <p className="text-xs text-mis-texto2 mb-2">
                O nome do aluno sempre aparece. Marque o que mais quiser incluir:
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {COLUNAS_EXPORTACAO.map(coluna => {
                  const marcada =
                    colunasSelecionadas.includes(coluna.id)

                  return (
                    <label
                      key={coluna.id}
                      className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium cursor-pointer transition-all ${
                        marcada
                          ? 'border-amarelo bg-amarelo/10 text-mis-texto'
                          : 'border-mis-borda bg-mis-bg3 text-mis-texto2 hover:border-amarelo/40'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={marcada}
                        onChange={() => alternarColuna(coluna.id)}
                        className="w-4 h-4 accent-amarelo"
                      />

                      {coluna.rotulo}
                    </label>
                  )
                })}
              </div>

              {colunasSelecionadas.some(id => id === 'cpf' || id === 'telefone') && (
                <p className="text-[11px] text-mis-texto2 mt-2">
                  A lista terá dados pessoais (CPF/telefone). Compartilhe só com quem precisa.
                </p>
              )}
            </div>

            {erro && (
              <div className="bg-red-100 border border-red-200 text-red-700 text-xs rounded-lg px-3 py-2 flex items-center gap-2">
                <AlertCircle
                  size={13}
                />

                {erro}
              </div>
            )}
          </div>

          <div className="flex gap-2 p-4 border-t border-mis-borda">

            <button
              onClick={onClose}
              disabled={gerando}
              className="btn-secondary px-4 py-2 text-sm"
            >
              Cancelar
            </button>

            <button
              onClick={exportarPdf}
              disabled={gerando}
              className="btn-primary flex-1 flex items-center justify-center gap-2 py-2 text-sm"
            >
              {gerando
                ? (
                  <div className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                )
                : (
                  <>
                    <Download size={14} />
                    Exportar PDF
                  </>
                )
              }
            </button>
          </div>
        </div>
      </div>
    </div>,

    document.body
  )
}

function GradeSemanal({
  turmas,
  onClose,
}) {
  const horarios = [
    ...new Set(
      turmas.map(
        turma =>
          turma.horario_inicio
      )
    ),
  ].sort()

  return createPortal(
    <div className="fixed inset-0 bg-mis-sombra/50 z-[9999] overflow-y-auto">

      <div className="min-h-full flex items-start justify-center p-3 py-6">

        <div className="w-full max-w-4xl bg-mis-bg2 border border-mis-borda rounded-xl2 animate-fade-in">

          <div className="flex items-center justify-between p-4 border-b border-mis-borda">

            <div>
              <h2 className="text-sm font-bold text-mis-texto">
                Grade Semanal
              </h2>

              <p className="text-xs text-mis-texto2 mt-0.5">
                Período{' '}
                {PERIODO_PADRAO}
                {' · '}
                {turmas.length}
                {' turma'}
                {turmas.length !== 1
                  ? 's'
                  : ''
                }
              </p>
            </div>

            <button
              onClick={onClose}
              className="text-mis-texto2 hover:text-mis-texto p-1"
            >
              <X size={18} />
            </button>
          </div>

          <div className="p-4 overflow-x-auto">

            {turmas.length === 0
              ? (
                <p className="text-center text-mis-texto2 text-sm py-10">
                  Nenhuma turma cadastrada no período {PERIODO_PADRAO}.
                </p>
              )
              : (
                <table className="w-full text-xs border-collapse min-w-[480px]">

                  <thead>
                    <tr>

                      <th className="text-left font-bold uppercase tracking-widest text-mis-texto2 pb-3 pr-3 w-16">
                        Hora
                      </th>

                      {DIAS.map(
                        dia => (
                          <th
                            key={dia}
                            className="text-center font-bold uppercase tracking-widest text-mis-texto2 pb-3 px-1"
                          >
                            {dia.slice(
                              0,
                              3
                            )}
                          </th>
                        )
                      )}
                    </tr>
                  </thead>

                  <tbody>
                    {horarios.map(
                      horario => (
                        <tr
                          key={horario}
                          className="border-t border-mis-borda"
                        >
                          <td className="py-2 pr-3 font-bold text-amarelo-texto align-top whitespace-nowrap">
                            {horario
                              ?.slice(
                                0,
                                5
                              )}
                          </td>

                          {DIAS.map(
                            dia => {
                              const turmasDia =
                                turmas.filter(
                                  turma =>
                                    turma.horario_inicio ===
                                      horario &&
                                    (
                                      turma
                                        .dias_semana
                                        ?.includes(
                                          dia
                                        ) ||
                                      turma.dia_semana ===
                                        dia
                                    )
                                )

                              return (
                                <td
                                  key={dia}
                                  className="py-1.5 px-1 align-top"
                                >
                                  {turmasDia.map(
                                    turma => (
                                      <div
                                        key={turma.id}
                                        className="bg-amarelo/10 border border-amarelo/20 rounded-lg p-2 mb-1"
                                      >
                                        <p className="font-semibold text-mis-texto leading-tight">
                                          {turma.nome}
                                        </p>

                                        <p className="text-amarelo-texto mt-0.5">
                                          {turma
                                            .oficinas
                                            ?.nome}
                                        </p>

                                        {turma.profiles && (
                                          <p className="text-mis-texto2">
                                            Prof.{' '}
                                            {turma
                                              .profiles
                                              .nome}
                                          </p>
                                        )}

                                        <p className="text-mis-texto2">
                                          {turma
                                            .horario_inicio
                                            ?.slice(
                                              0,
                                              5
                                            )}
                                          –
                                          {turma
                                            .horario_fim
                                            ?.slice(
                                              0,
                                              5
                                            )}
                                        </p>
                                      </div>
                                    )
                                  )}
                                </td>
                              )
                            }
                          )}
                        </tr>
                      )
                    )}
                  </tbody>
                </table>
              )
            }
          </div>

          <div className="p-4 border-t border-mis-borda">

            <button
              onClick={onClose}
              className="btn-secondary w-full py-2 text-sm"
            >
              Fechar
            </button>
          </div>
        </div>
      </div>
    </div>,

    document.body
  )
}

export default function Turmas() {
  const { isDiretor } =
    useAuth()

  const [turmas, setTurmas] =
    useState([])

  const [
    professores,
    setProfessores,
  ] = useState([])

  const [loading, setLoading] =
    useState(true)

  const [
    filtroDia,
    setFiltroDia,
  ] = useState('')

  const [
    filtroOficina,
    setFiltroOficina,
  ] = useState('')

  const [
    modalNova,
    setModalNova,
  ] = useState(false)

  const [
    turmaEditar,
    setTurmaEditar,
  ] = useState(null)

  const [
    turmaExcluir,
    setTurmaExcluir,
  ] = useState(null)

  const [
    turmaAlunos,
    setTurmaAlunos,
  ] = useState(null)

  const [
    mostrarGrade,
    setMostrarGrade,
  ] = useState(false)

  const [
    mostrarExportacao,
    setMostrarExportacao,
  ] = useState(false)

  const buscarDados =
    useCallback(
      async () => {
        setLoading(true)

        try {
          const [
            {
              data:
                turmasData,
              error:
                erroTurmas,
            },

            {
              data:
                professoresData,
            },
          ] =
            await Promise.all([
              supabase
                .from('turmas')
                .select(`
                  id,
                  nome,
                  dia_semana,
                  dias_semana,
                  horario_inicio,
                  horario_fim,
                  vagas,
                  ativa,
                  ano_letivo,
                  periodo_letivo,
                  oficina_id,
                  professor_id,
                  oficinas (
                    id,
                    nome
                  ),
                  profiles (
                    id,
                    nome
                  )
                `)
                .eq(
                  'ano_letivo',
                  ANO_ATUAL
                )
                .eq(
                  'periodo_letivo',
                  PERIODO_PADRAO
                )
                .eq(
                  'ativa',
                  true
                )
                .order(
                  'horario_inicio'
                ),

              supabase
                .from('profiles')
                .select(
                  'id, nome'
                )
                .eq(
                  'perfil',
                  'professor'
                )
                .order('nome'),
            ])

          if (erroTurmas) {
            console.error(
              'Erro turmas:',
              erroTurmas
            )
          }

          setTurmas(
            turmasData ||
            []
          )

          setProfessores(
            professoresData ||
            []
          )
        } catch (e) {
          console.error(e)
        } finally {
          setLoading(false)
        }
      },

      []
    )

  useEffect(() => {
    buscarDados()
  }, [buscarDados])

  async function excluirTurma(
    turma
  ) {
    const {
      error:
        erroFrequencias,
    } = await supabase
      .from('frequencias')
      .delete()
      .eq(
        'turma_id',
        turma.id
      )

    if (
      erroFrequencias
    ) {
      console.error(
        'Erro ao excluir vínculos da turma:',
        erroFrequencias
      )
      return
    }

    const {
      error:
        erroTurma,
    } = await supabase
      .from('turmas')
      .delete()
      .eq(
        'id',
        turma.id
      )

    if (erroTurma) {
      console.error(
        'Erro ao excluir turma:',
        erroTurma
      )
      return
    }

    setTurmaExcluir(null)

    buscarDados()
  }

  const turmasFiltradas =
    turmas.filter(
      turma => {
        const dias =
          obterDiasTurma(
            turma
          )

        if (
          filtroDia &&
          !dias.includes(
            filtroDia
          )
        ) {
          return false
        }

        if (
          filtroOficina &&
          turma
            .oficinas
            ?.nome !==
            filtroOficina
        ) {
          return false
        }

        return true
      }
    )

  return (
    <div className="animate-fade-in">

      <div className="flex items-start justify-between mb-5 gap-2">

        <div>
          <h1 className="page-title">
            Turmas
          </h1>

          <p className="text-mis-texto2 text-sm mt-1">
            {turmas.length}
            {' turma'}
            {turmas.length !== 1
              ? 's'
              : ''
            }
            {' · Período '}
            {PERIODO_PADRAO}
          </p>
        </div>

        <div className="flex flex-col gap-2 flex-shrink-0">

          <button
            onClick={() =>
              setMostrarExportacao(
                true
              )
            }
            disabled={
              loading ||
              turmas.length === 0
            }
            className="btn-secondary flex items-center gap-2 px-3 py-2 text-sm whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Download size={14} />
            Exportar Lista
          </button>

          <button
            onClick={() =>
              setMostrarGrade(
                true
              )
            }
            className="btn-secondary flex items-center gap-2 px-3 py-2 text-sm whitespace-nowrap"
          >
            <Calendar size={14} />
            Grade Semanal
          </button>

          {isDiretor && (
            <button
              onClick={() =>
                setModalNova(
                  true
                )
              }
              className="btn-primary flex items-center gap-2 px-3 py-2 text-sm whitespace-nowrap"
            >
              <Plus size={14} />
              Nova Turma
            </button>
          )}
        </div>
      </div>

      <div className="mis-card mb-4">

        <div className="grid grid-cols-2 gap-3">

          <div>
            <label className="mis-label">
              Dia
            </label>

            <select
              className="mis-input text-sm"
              value={
                filtroDia
              }
              onChange={
                e =>
                  setFiltroDia(
                    e.target.value
                  )
              }
            >
              <option value="">
                Todos
              </option>

              {DIAS.map(
                dia => (
                  <option
                    key={dia}
                  >
                    {dia}
                  </option>
                )
              )}
            </select>
          </div>

          <div>
            <label className="mis-label">
              Oficina
            </label>

            <select
              className="mis-input text-sm"
              value={
                filtroOficina
              }
              onChange={
                e =>
                  setFiltroOficina(
                    e.target.value
                  )
              }
            >
              <option value="">
                Todas
              </option>

              {OFICINAS.map(
                oficina => (
                  <option
                    key={oficina}
                  >
                    {oficina}
                  </option>
                )
              )}
            </select>
          </div>
        </div>
      </div>

      {loading
        ? (
          <div className="mis-card flex items-center justify-center py-16">

            <div className="flex flex-col items-center gap-3">

              <div className="w-8 h-8 border-2 border-amarelo border-t-transparent rounded-full animate-spin" />

              <span className="text-mis-texto2 text-sm">
                Carregando turmas...
              </span>
            </div>
          </div>
        )
        : turmasFiltradas.length ===
          0
          ? (
            <div className="mis-card flex flex-col items-center justify-center py-16 text-center">

              <BookOpen
                size={36}
                className="text-mis-borda mb-3"
              />

              <p className="text-mis-texto font-semibold mb-1">
                Nenhuma turma encontrada
              </p>

              <p className="text-xs text-mis-texto2">
                Período {PERIODO_PADRAO}
              </p>

              {isDiretor && (
                <button
                  onClick={() =>
                    setModalNova(
                      true
                    )
                  }
                  className="btn-primary mt-3 flex items-center gap-2 px-4 py-2 text-sm"
                >
                  <Plus size={14} />
                  Criar primeira turma
                </button>
              )}
            </div>
          )
          : (
            <div className="space-y-2">

              {turmasFiltradas.map(
                turma => {
                  const dias =
                    obterDiasTurma(
                      turma
                    )

                  return (
                    <div
                      key={turma.id}
                      className="mis-card hover:border-mis-texto/20 transition-all"
                    >
                      <div className="flex items-center gap-3">

                        <div className="flex-shrink-0 text-center w-14">

                          <p className="text-xs font-bold text-amarelo-texto">
                            {turma
                              .horario_inicio
                              ?.slice(
                                0,
                                5
                              )}
                          </p>

                          <p className="text-xs text-mis-texto2">
                            {turma
                              .horario_fim
                              ?.slice(
                                0,
                                5
                              )}
                          </p>
                        </div>

                        <div className="w-px h-10 bg-mis-borda flex-shrink-0" />

                        <div className="flex-1 min-w-0">

                          <p className="text-sm font-semibold text-mis-texto truncate">
                            {turma.nome}
                          </p>

                          <div className="flex items-center gap-1.5 mt-1 flex-wrap">

                            {turma.oficinas && (
                              <span className="badge badge-amarelo">
                                {turma
                                  .oficinas
                                  .nome}
                              </span>
                            )}

                            {dias.map(
                              dia => (
                                <span
                                  key={dia}
                                  className="badge badge-gray"
                                >
                                  {dia.slice(
                                    0,
                                    3
                                  )}
                                </span>
                              )
                            )}

                            <span className="badge badge-azul">
                              {PERIODO_PADRAO}
                            </span>
                          </div>

                          {turma.profiles && (
                            <p className="text-xs text-mis-texto2 mt-0.5">
                              Prof.{' '}
                              {turma
                                .profiles
                                .nome}
                            </p>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5 flex-shrink-0">

                          <button
                            onClick={() =>
                              setTurmaAlunos(
                                turma
                              )
                            }
                            title="Alunos"
                            className="p-1.5 rounded-lg border border-mis-borda text-mis-texto2 hover:text-amarelo-texto hover:border-amarelo/40 transition-colors"
                          >
                            <Users size={14} />
                          </button>

                          {isDiretor && (
                            <>
                              <button
                                onClick={() =>
                                  setTurmaEditar(
                                    turma
                                  )
                                }
                                title="Editar"
                                className="p-1.5 rounded-lg border border-mis-borda text-mis-texto2 hover:text-mis-texto transition-colors"
                              >
                                <ChevronRight
                                  size={14}
                                />
                              </button>

                              <button
                                onClick={() =>
                                  setTurmaExcluir(
                                    turma
                                  )
                                }
                                title="Excluir"
                                className="p-1.5 rounded-lg border border-red-200 text-red-700 hover:bg-red-50 transition-colors"
                              >
                                <Trash2
                                  size={14}
                                />
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  )
                }
              )}
            </div>
          )
      }

      {(modalNova ||
        turmaEditar) && (
        <ModalTurma
          turma={turmaEditar}
          professores={
            professores
          }
          onClose={() => {
            setModalNova(false)
            setTurmaEditar(null)
          }}
          onSalvo={() => {
            setModalNova(false)
            setTurmaEditar(null)
            buscarDados()
          }}
        />
      )}

      {turmaExcluir && (
        <ModalExcluir
          turma={turmaExcluir}
          onClose={() =>
            setTurmaExcluir(
              null
            )
          }
          onConfirmar={() =>
            excluirTurma(
              turmaExcluir
            )
          }
        />
      )}

      {turmaAlunos && (
        <ModalAlunos
          turma={turmaAlunos}
          onClose={() => {
            setTurmaAlunos(
              null
            )

            buscarDados()
          }}
        />
      )}

      {mostrarGrade && (
        <GradeSemanal
          turmas={turmas}
          onClose={() =>
            setMostrarGrade(
              false
            )
          }
        />
      )}

      {mostrarExportacao && (
        <ModalExportarListas
          turmas={turmas}
          turmasFiltradas={
            turmasFiltradas
          }
          onClose={() =>
            setMostrarExportacao(
              false
            )
          }
        />
      )}
    </div>
  )
}