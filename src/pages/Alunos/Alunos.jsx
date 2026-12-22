import { useState, useEffect, useCallback, useRef } from 'react'
import { useDialogo } from '../../components/ui/Dialogos'
import { supabase } from '../../services/supabase'
import { useAuth } from '../../contexts/AuthContext'
import {
  Search,
  UserCheck,
  UserX,
  ChevronRight,
  X,
  Save,
  AlertCircle,
  Users,
  SlidersHorizontal,
  Check,
  Trash2,
  ArrowDownUp,
  RefreshCw,
  CalendarDays,
} from 'lucide-react'
import { ANO_LETIVO_ATUAL, PERIODO_ATUAL, anoDoPeriodo } from '../../config/periodo'
import { usePeriodo } from '../../contexts/PeriodoContext'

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

const ESCOLAS = [
  'CEI José Alzir Silva Lima',
  'CEI José Hermínio Rodrigues do Nascimento',
  'CEI Mãe Toinha',
  'CEI Maria da Conceição Barros Pinho',
  'CEI Maria de Lourdes Bezerra Costa',
  'CEI Maria Mirtes Costa Salgado',
  'CEI Sara Rosita Ferreira',
  'CEI Terezinha Mariano Germano',
  'EEF 25 de Maio I',
  'EEF Álvaro de Araújo Carneiro',
  'EEF Dau Alberto',
  'EEF Francisco Correia Lima',
  'EEF João Costa',
  'EEF José Severo de Pinho',
  'EEF Margarida Alves',
  'EEF Padre Jaime Felício',
  'EEF Paula Queiroz',
  'EEF Vicente Patrício de Almeida',
  'EEIF Antonio Alves da Silva',
  'EEIF Comunidade Pau Ferros',
  'EEIF Damião Carneiro',
  'EEIF Eliônia Campos',
  'EEEP João Jackson Lobo Guerra',
  'EEEP Venceslau Vieira Batista',
  'EEM Alfredo Machado',
  'IEST Santa Teresinha Instituto Educacional',
  'IFCE Campus Boa Viagem',
]

const BAIRROS = [
  'Centro',
  'Santa Teresinha',
  'Henrique Jorge',
  'São José',
  'Boa Vista',
  'Alto da Alegria',
  'Bairro dos Pinhos',
  'Nova Madalena',
  'Madalena Velha',
  'Santana',
  'Macaoca',
  'Cajazeiras',
  'União',
  'Cacimba Nova',
  'Paus Branco',
]

const PROGRAMAS_SOCIAIS = [
  'Bolsa Família',
  'Pé-de-Meia',
  'Cesta Básica',
  'Nenhum',
]

const MESES_NASCIMENTO = [
  { valor: '01', nome: 'Janeiro' },
  { valor: '02', nome: 'Fevereiro' },
  { valor: '03', nome: 'Março' },
  { valor: '04', nome: 'Abril' },
  { valor: '05', nome: 'Maio' },
  { valor: '06', nome: 'Junho' },
  { valor: '07', nome: 'Julho' },
  { valor: '08', nome: 'Agosto' },
  { valor: '09', nome: 'Setembro' },
  { valor: '10', nome: 'Outubro' },
  { valor: '11', nome: 'Novembro' },
  { valor: '12', nome: 'Dezembro' },
]

const DIAS_NASCIMENTO = Array.from(
  { length: 31 },
  (_, i) => i + 1
)

const ANO_ATUAL = ANO_LETIVO_ATUAL
const PERIODO_PADRAO = PERIODO_ATUAL
const INTERVALO_REENVIO_MS = 60000

function separarDataNascimento(dataNascimento) {
  if (!dataNascimento) {
    return {
      dia: '',
      mes: '',
      ano: '',
    }
  }

  const partes = String(dataNascimento).split('-')

  if (partes.length !== 3) {
    return {
      dia: '',
      mes: '',
      ano: '',
    }
  }

  const [ano, mes, dia] = partes

  return {
    dia: dia || '',
    mes: mes || '',
    ano: ano || '',
  }
}

function montarDataNascimento(
  dia = '',
  mes = '',
  ano = ''
) {
  if (!dia || !mes || !ano) {
    return ''
  }

  const numeroDia = Number(dia)
  const numeroMes = Number(mes)
  const numeroAno = Number(ano)

  if (
    !numeroDia ||
    !numeroMes ||
    !numeroAno
  ) {
    return ''
  }

  if (
    numeroAno < 1900 ||
    numeroAno > ANO_ATUAL
  ) {
    return ''
  }

  const data = new Date(
    numeroAno,
    numeroMes - 1,
    numeroDia
  )

  const dataValida =
    data.getFullYear() === numeroAno &&
    data.getMonth() === numeroMes - 1 &&
    data.getDate() === numeroDia

  if (!dataValida) {
    return ''
  }

  return `${numeroAno}-${String(numeroMes).padStart(2, '0')}-${String(numeroDia).padStart(2, '0')}`
}

function calcularIdadeData(dataNascimento) {
  if (!dataNascimento) {
    return null
  }

  const [ano, mes, dia] =
    String(dataNascimento)
      .split('-')
      .map(Number)

  if (!ano || !mes || !dia) {
    return null
  }

  const hoje = new Date()

  let idade =
    hoje.getFullYear() - ano

  const aniversarioAindaNaoChegou =
    hoje.getMonth() + 1 < mes ||
    (
      hoje.getMonth() + 1 === mes &&
      hoje.getDate() < dia
    )

  if (aniversarioAindaNaoChegou) {
    idade -= 1
  }

  if (
    idade < 0 ||
    idade > 120
  ) {
    return null
  }

  return idade
}

function calcularIdade(aluno) {
  if (aluno?.data_nascimento) {
    const idadeData =
      calcularIdadeData(
        aluno.data_nascimento
      )

    if (idadeData !== null) {
      return idadeData
    }
  }

  if (
    Number.isFinite(
      Number(aluno?.idade)
    ) &&
    Number(aluno?.idade) > 0
  ) {
    return Number(aluno.idade)
  }

  return null
}

function formatarDataNascimento(dataNascimento) {
  if (!dataNascimento) {
    return ''
  }

  const [ano, mes, dia] =
    String(dataNascimento).split('-')

  if (!ano || !mes || !dia) {
    return ''
  }

  return `${dia}/${mes}/${ano}`
}

function mascararTelefone(telefone) {
  if (!telefone) return '***'

  const numeros =
    String(telefone)
      .replace(/\D/g, '')

  if (numeros.length < 4) {
    return '***'
  }

  return `*** *** ${numeros.slice(-4)}`
}

function normalizarProgramaSocial(valor) {
  if (Array.isArray(valor)) {
    return valor.filter(Boolean)
  }

  if (
    typeof valor === 'string' &&
    valor.trim()
  ) {
    return valor
      .split(',')
      .map(
        item => item.trim()
      )
      .filter(Boolean)
  }

  return []
}

function extrairOficinasPeriodoAtual(
  matriculasOficinas,
  periodo = PERIODO_PADRAO
) {
  const registros =
    Array.isArray(
      matriculasOficinas
    )
      ? matriculasOficinas
      : []

  const oficinasPeriodo =
    registros
      .filter(
        item =>
          item?.periodo_letivo ===
            periodo
      )
      .map(
        item =>
          item?.oficinas?.nome
      )
      .filter(Boolean)

  return [
    ...new Set(
      oficinasPeriodo
    ),
  ]
}

function tempoRelativo(dataStr) {
  if (!dataStr) {
    return ''
  }

  const agora =
    new Date()

  const data =
    new Date(dataStr)

  const diffMs =
    agora - data

  const diffMin =
    Math.floor(
      diffMs / 60000
    )

  const diffHoras =
    Math.floor(
      diffMs / 3600000
    )

  const diffDias =
    Math.floor(
      diffMs / 86400000
    )

  if (diffMin < 1) {
    return 'agora'
  }

  if (diffMin < 60) {
    return `${diffMin}min atrás`
  }

  if (diffHoras < 24) {
    return `${diffHoras}h atrás`
  }

  if (diffDias < 7) {
    return `${diffDias}d atrás`
  }

  return data.toLocaleDateString(
    'pt-BR'
  )
}

function ModalEdicao({
  aluno,
  onClose,
  onSalvo,
  onExcluir,
}) {
  const scrollRef =
    useRef(null)

  const nascimentoInicial =
    separarDataNascimento(
      aluno.data_nascimento
    )

  const [form, setForm] =
    useState({
      nome:
        aluno.nome || '',

      nascimento_dia:
        nascimentoInicial.dia,

      nascimento_mes:
        nascimentoInicial.mes,

      nascimento_ano:
        nascimentoInicial.ano,

      cpf:
        aluno.cpf || '',

      telefone:
        aluno.telefone || '',

      sexo:
        aluno.sexo === 'M'
          ? 'Masculino'
          : aluno.sexo === 'F'
            ? 'Feminino'
            : 'Outro',

      raca:
        aluno.raca || '',

      religiao:
        aluno.religiao || '',

      bairro:
        aluno.bairro || '',

      escola_origem:
        aluno.escola_origem || '',

      rede_ensino:
        aluno.rede_ensino || '',

      tipo:
        aluno.tipo ||
        'matricula',

      pcd:
        aluno.pcd === true
          ? 'sim'
          : 'nao',

      programa_social:
        normalizarProgramaSocial(
          aluno.programa_social
        ),

      integrantes_familia:
        aluno.integrantes_familia ||
        '',

      oficinas: [],

      resp_nome:
        aluno.responsaveis?.[0]
          ?.nome || '',

      resp_telefone:
        aluno.responsaveis?.[0]
          ?.telefone || '',

      resp_email:
        aluno.responsaveis?.[0]
          ?.email || '',
    })

  const [
    loadingOficinas,
    setLoadingOficinas,
  ] = useState(true)

  const [
    loading,
    setLoading,
  ] = useState(false)

  const [
    erro,
    setErro,
  ] = useState('')

  const dataNascimento =
    montarDataNascimento(
      form.nascimento_dia,
      form.nascimento_mes,
      form.nascimento_ano
    )

  const idadeCalculada =
    dataNascimento
      ? calcularIdadeData(
          dataNascimento
        )
      : null

  const idadeExibida =
    idadeCalculada !== null
      ? idadeCalculada
      : calcularIdade(aluno)

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop =
        0
    }
  }, [])

  function set(
    field,
    value
  ) {
    setForm(
      f => ({
        ...f,
        [field]: value,
      })
    )

    setErro('')
  }

  function toggleOficina(oficina) {
    setForm(
      f => ({
        ...f,

        oficinas:
          f.oficinas.includes(
            oficina
          )
            ? f.oficinas.filter(
                item =>
                  item !== oficina
              )
            : [
                ...f.oficinas,
                oficina,
              ],
      })
    )
  }

  function togglePrograma(programa) {
    setForm(
      f => {
        let lista = [
          ...f.programa_social,
        ]

        if (
          programa ===
          'Nenhum'
        ) {
          return {
            ...f,

            programa_social:
              lista.includes(
                'Nenhum'
              )
                ? []
                : ['Nenhum'],
          }
        }

        lista =
          lista.filter(
            item =>
              item !==
              'Nenhum'
          )

        return {
          ...f,

          programa_social:
            lista.includes(
              programa
            )
              ? lista.filter(
                  item =>
                    item !==
                    programa
                )
              : [
                  ...lista,
                  programa,
                ],
        }
      }
    )
  }

  useEffect(() => {
    let ativo = true

    async function carregarOficinasAluno() {
      const periodoAluno =
        aluno.periodo_letivo || PERIODO_PADRAO

      setLoadingOficinas(
        true
      )

      try {
        const {
          data,
          error,
        } = await supabase
          .from(
            'matriculas_oficinas'
          )
          .select(`
            ano_letivo,
            periodo_letivo,
            oficinas (nome)
          `)
          .eq(
            'aluno_id',
            aluno.id
          )
          .eq(
            'periodo_letivo',
            periodoAluno
          )

        if (error) {
          throw error
        }

        const oficinasCarregadas =
          (data || [])
            .map(
              item =>
                item
                  ?.oficinas
                  ?.nome
            )
            .filter(Boolean)

        if (ativo) {
          setForm(
            f => ({
              ...f,

              oficinas: [
                ...new Set(
                  oficinasCarregadas
                ),
              ],
            })
          )
        }
      } catch (e) {
        console.error(
          'Erro ao carregar oficinas do aluno:',
          e
        )
      } finally {
        if (ativo) {
          setLoadingOficinas(
            false
          )
        }
      }
    }

    carregarOficinasAluno()

    return () => {
      ativo = false
    }
  }, [aluno.id, aluno.periodo_letivo])

  async function salvar() {
    if (!form.nome.trim()) {
      setErro(
        'Nome obrigatório'
      )
      return
    }

    const informouAlgumaParteNascimento =
      Boolean(
        form.nascimento_dia ||
        form.nascimento_mes ||
        form.nascimento_ano
      )

    const informouNascimentoCompleto =
      Boolean(
        form.nascimento_dia &&
        form.nascimento_mes &&
        form.nascimento_ano
      )

    if (
      informouAlgumaParteNascimento &&
      !informouNascimentoCompleto
    ) {
      setErro(
        'Para cadastrar a data de nascimento, informe dia, mês e ano.'
      )
      return
    }

    if (
      informouNascimentoCompleto &&
      !dataNascimento
    ) {
      setErro(
        'Data de nascimento inválida.'
      )
      return
    }

    setLoading(true)
    setErro('')

    try {
      const sexoMap = {
        Masculino: 'M',
        Feminino: 'F',
        Outro: 'Outro',
      }

      let idadeParaSalvar = null

      if (dataNascimento) {
        idadeParaSalvar =
          calcularIdadeData(
            dataNascimento
          )
      } else if (
        !aluno.data_nascimento &&
        calcularIdade(aluno) !== null
      ) {
        /*
         * Enquanto o aluno antigo ainda não recebe
         * uma data de nascimento, preservamos a
         * idade que já existia no cadastro.
         */
        idadeParaSalvar =
          calcularIdade(aluno)
      }

      const {
        error:
          errorAluno,
      } = await supabase
        .from('alunos')
        .update({
          nome:
            form.nome.trim(),

          data_nascimento:
            dataNascimento ||
            null,

          idade:
            idadeParaSalvar,

          cpf:
            form.cpf?.trim() ||
            null,

          telefone:
            form.telefone?.trim() ||
            null,

          escola_origem:
            form.escola_origem ||
            null,

          rede_ensino:
            form.rede_ensino ||
            null,

          bairro:
            form.bairro ||
            null,

          sexo:
            sexoMap[
              form.sexo
            ] ||
            null,

          raca:
            form.raca ||
            null,

          religiao:
            form.religiao ||
            null,

          tipo:
            form.tipo ||
            'matricula',

          pcd:
            form.pcd ===
            'sim',

          programa_social:
            Array.isArray(
              form.programa_social
            )
              ? form.programa_social
              : [],

          integrantes_familia:
            form.integrantes_familia
              ? Number(
                  form.integrantes_familia
                )
              : null,
        })
        .eq(
          'id',
          aluno.id
        )

      if (errorAluno) {
        throw errorAluno
      }

      // Sincroniza as oficinas do período: insere as marcadas e remove as desmarcadas
      let oficinasSelecionadas = []

      if (form.oficinas.length > 0) {
        const { data: oficinasBanco, error: errorBuscaOficinas } =
          await supabase
            .from('oficinas')
            .select('id, nome')
            .in('nome', form.oficinas)

        if (errorBuscaOficinas) {
          throw errorBuscaOficinas
        }

        oficinasSelecionadas = oficinasBanco || []
      }

      const periodoAluno = aluno.periodo_letivo || PERIODO_PADRAO
      const anoAluno = Number(aluno.ano_letivo) || anoDoPeriodo(periodoAluno)

      const { data: jaMatriculado, error: erroMatriculas } = await supabase
        .from('matriculas_oficinas')
        .select('oficina_id')
        .eq('aluno_id', aluno.id)
        .eq('periodo_letivo', periodoAluno)

      if (erroMatriculas) {
        throw erroMatriculas
      }

      const idsExistentes = (jaMatriculado || []).map(m => m.oficina_id)
      const idsSelecionados = oficinasSelecionadas.map(o => o.id)

      const idsRemover = idsExistentes.filter(
        id => !idsSelecionados.includes(id)
      )

      if (idsRemover.length > 0) {
        const { error: errorDeleteOficinas } = await supabase
          .from('matriculas_oficinas')
          .delete()
          .eq('aluno_id', aluno.id)
          .eq('periodo_letivo', periodoAluno)
          .in('oficina_id', idsRemover)

        if (errorDeleteOficinas) {
          throw errorDeleteOficinas
        }
      }

      const novas = oficinasSelecionadas
        .filter(o => !idsExistentes.includes(o.id))
        .map(o => ({
          aluno_id: aluno.id,
          oficina_id: o.id,
          ano_letivo: anoAluno,
          periodo_letivo: periodoAluno,
        }))

      if (novas.length > 0) {
        const { error: errorInsertOficinas } = await supabase
          .from('matriculas_oficinas')
          .insert(novas)

        if (errorInsertOficinas) {
          throw errorInsertOficinas
        }
      }

      if (
        aluno
          .responsaveis
          ?.[0]
          ?.id
      ) {
        const {
          error:
            errorResponsavel,
        } = await supabase
          .from('responsaveis')
          .update({
            nome:
              form.resp_nome ||
              null,

            telefone:
              form.resp_telefone ||
              null,

            email:
              form.resp_email ||
              null,
          })
          .eq(
            'id',
            aluno
              .responsaveis[0]
              .id
          )

        if (
          errorResponsavel
        ) {
          throw errorResponsavel
        }
      }

      onSalvo()
    } catch (e) {
      console.error(
        'Erro ao salvar aluno:',
        e
      )

      setErro(
        e?.message ||
        'Erro ao salvar. Tente novamente.'
      )
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="fixed inset-0 bg-mis-sombra/50 z-[9999] flex items-start justify-center overflow-y-auto">

      <div
        ref={scrollRef}
        className="w-full max-w-lg bg-mis-bg2 border border-mis-borda rounded-xl2 animate-fade-in my-8 mx-4"
      >

        <div className="flex items-center justify-between p-5 border-b border-mis-borda">

          <div>
            <h2 className="text-base font-bold text-mis-texto">
              Editar Aluno
            </h2>

            <p className="text-xs text-mis-texto2 mt-0.5">
              {aluno.numero_matricula}
            </p>

            {idadeExibida !==
              null && (
              <span className="inline-block mt-1.5 bg-amarelo/15 border border-amarelo/40 text-amarelo-texto text-xs font-bold px-2 py-0.5 rounded-full">
                {idadeExibida} anos
              </span>
            )}
          </div>

          <button
            onClick={onClose}
            className="text-mis-texto2 hover:text-mis-texto"
          >
            <X size={20} />
          </button>
        </div>

        <div className="p-5 space-y-5">

          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-mis-texto2 mb-3">
              Dados do Aluno
            </p>

            <div className="space-y-3">

              <div>
                <label className="mis-label">
                  Nome completo
                </label>

                <input
                  className="mis-input"
                  value={form.nome}
                  onChange={
                    e =>
                      set(
                        'nome',
                        e.target.value
                      )
                  }
                />
              </div>

              {/* DATA DE NASCIMENTO */}

              <div>
                <div className="flex items-center gap-2 mb-2">

                  <CalendarDays
                    size={16}
                    className="text-amarelo-texto"
                  />

                  <span className="text-xs font-semibold uppercase tracking-widest text-mis-texto2">
                    Data de nascimento
                  </span>
                </div>

                <div className="grid grid-cols-[0.8fr_1.4fr_1fr] gap-2">

                  <div>
                    <span className="block text-[10px] uppercase tracking-wider text-mis-texto2 mb-1">
                      Dia
                    </span>

                    <select
                      className="mis-input"
                      value={
                        form.nascimento_dia
                      }
                      onChange={
                        e =>
                          set(
                            'nascimento_dia',
                            e.target.value
                          )
                      }
                    >
                      <option value="">
                        Dia
                      </option>

                      {DIAS_NASCIMENTO.map(
                        dia => (
                          <option
                            key={dia}
                            value={
                              String(dia)
                                .padStart(
                                  2,
                                  '0'
                                )
                            }
                          >
                            {String(dia)
                              .padStart(
                                2,
                                '0'
                              )}
                          </option>
                        )
                      )}
                    </select>
                  </div>

                  <div>
                    <span className="block text-[10px] uppercase tracking-wider text-mis-texto2 mb-1">
                      Mês
                    </span>

                    <select
                      className="mis-input"
                      value={
                        form.nascimento_mes
                      }
                      onChange={
                        e =>
                          set(
                            'nascimento_mes',
                            e.target.value
                          )
                      }
                    >
                      <option value="">
                        Mês
                      </option>

                      {MESES_NASCIMENTO.map(
                        mes => (
                          <option
                            key={
                              mes.valor
                            }
                            value={
                              mes.valor
                            }
                          >
                            {mes.nome}
                          </option>
                        )
                      )}
                    </select>
                  </div>

                  <div>
                    <span className="block text-[10px] uppercase tracking-wider text-mis-texto2 mb-1">
                      Ano
                    </span>

                    <input
                      className="mis-input"
                      type="number"
                      inputMode="numeric"
                      placeholder="Ex: 2012"
                      value={
                        form.nascimento_ano
                      }
                      onChange={
                        e =>
                          set(
                            'nascimento_ano',
                            e.target.value
                          )
                      }
                    />
                  </div>
                </div>

                {dataNascimento &&
                  idadeCalculada !==
                    null && (
                  <div className="mt-2 flex items-center justify-between bg-mis-bg3 border border-mis-borda rounded-lg px-3 py-2">

                    <div>
                      <p className="text-xs text-mis-texto2">
                        Data cadastrada
                      </p>

                      <p className="text-xs font-medium text-mis-texto mt-0.5">
                        {formatarDataNascimento(
                          dataNascimento
                        )}
                      </p>
                    </div>

                    <div className="text-right">
                      <p className="text-xs text-mis-texto2">
                        Idade
                      </p>

                      <p className="text-xs font-bold text-amarelo-texto mt-0.5">
                        {idadeCalculada} anos
                      </p>
                    </div>
                  </div>
                )}

                {!dataNascimento &&
                  !aluno.data_nascimento && (
                  <p className="text-xs text-mis-texto2 mt-2">
                    Data de nascimento ainda não cadastrada.
                  </p>
                )}
              </div>

              <div>
                <label className="mis-label">
                  CPF
                </label>

                <input
                  className="mis-input"
                  placeholder="000.000.000-00"
                  value={form.cpf}
                  onChange={
                    e =>
                      set(
                        'cpf',
                        e.target.value
                      )
                  }
                />
              </div>

              <div>
                <label className="mis-label">
                  Telefone
                </label>

                <input
                  className="mis-input"
                  placeholder="(00) 00000-0000"
                  value={
                    form.telefone
                  }
                  onChange={
                    e =>
                      set(
                        'telefone',
                        e.target.value
                      )
                  }
                />
              </div>

              <div className="grid grid-cols-2 gap-3">

                <div>
                  <label className="mis-label">
                    Sexo
                  </label>

                  <select
                    className="mis-input"
                    value={
                      form.sexo
                    }
                    onChange={
                      e =>
                        set(
                          'sexo',
                          e.target.value
                        )
                    }
                  >
                    <option value="">
                      Selecione
                    </option>

                    <option>
                      Masculino
                    </option>

                    <option>
                      Feminino
                    </option>

                    <option>
                      Outro
                    </option>
                  </select>
                </div>

                <div>
                  <label className="mis-label">
                    Raça
                  </label>

                  <select
                    className="mis-input"
                    value={
                      form.raca
                    }
                    onChange={
                      e =>
                        set(
                          'raca',
                          e.target.value
                        )
                    }
                  >
                    <option value="">
                      Selecione
                    </option>

                    <option>
                      Branca
                    </option>

                    <option>
                      Preta
                    </option>

                    <option>
                      Parda
                    </option>

                    <option>
                      Amarela
                    </option>

                    <option>
                      Indígena
                    </option>

                    <option>
                      Prefiro não informar
                    </option>
                  </select>
                </div>
              </div>

              <div>
                <label className="mis-label">
                  Religião
                </label>

                <select
                  className="mis-input"
                  value={
                    form.religiao
                  }
                  onChange={
                    e =>
                      set(
                        'religiao',
                        e.target.value
                      )
                  }
                >
                  <option value="">
                    Selecione (opcional)
                  </option>

                  <option>
                    Católica
                  </option>

                  <option>
                    Evangélica
                  </option>

                  <option>
                    Espírita
                  </option>

                  <option>
                    Umbanda/Candomblé
                  </option>

                  <option>
                    Sem religião
                  </option>

                  <option>
                    Outra
                  </option>
                </select>
              </div>

              <div>
                <label className="mis-label">
                  Bairro onde mora
                </label>

                <select
                  className="mis-input"
                  value={
                    form.bairro
                  }
                  onChange={
                    e =>
                      set(
                        'bairro',
                        e.target.value
                      )
                  }
                >
                  <option value="">
                    Selecione
                  </option>

                  {BAIRROS.map(
                    bairro => (
                      <option
                        key={bairro}
                      >
                        {bairro}
                      </option>
                    )
                  )}
                </select>
              </div>

              <div>
                <label className="mis-label">
                  Escola onde estuda
                </label>

                <select
                  className="mis-input"
                  value={
                    form.escola_origem
                  }
                  onChange={
                    e =>
                      set(
                        'escola_origem',
                        e.target.value
                      )
                  }
                >
                  <option value="">
                    Selecione
                  </option>

                  {ESCOLAS.map(
                    escola => (
                      <option
                        key={escola}
                      >
                        {escola}
                      </option>
                    )
                  )}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">

                <div>
                  <label className="mis-label">
                    Rede de Ensino
                  </label>

                  <select
                    className="mis-input"
                    value={
                      form.rede_ensino
                    }
                    onChange={
                      e =>
                        set(
                          'rede_ensino',
                          e.target.value
                        )
                    }
                  >
                    <option value="">
                      Selecione
                    </option>

                    <option>
                      Pública
                    </option>

                    <option>
                      Privada
                    </option>

                    <option>
                      Não estuda
                    </option>
                  </select>
                </div>

                <div>
                  <label className="mis-label">
                    Tipo de Matrícula
                  </label>

                  <select
                    className="mis-input"
                    value={
                      form.tipo
                    }
                    onChange={
                      e =>
                        set(
                          'tipo',
                          e.target.value
                        )
                    }
                  >
                    <option value="matricula">
                      Matrícula
                    </option>

                    <option value="rematricula">
                      Rematrícula
                    </option>
                  </select>
                </div>
              </div>

              <div>
                <label className="mis-label">
                  PCD (Pessoa com Deficiência)?
                </label>

                <div className="flex gap-3 mt-1">

                  {[
                    'nao',
                    'sim',
                  ].map(
                    valor => (
                      <button
                        key={valor}
                        type="button"
                        onClick={() =>
                          set(
                            'pcd',
                            valor
                          )
                        }
                        className={`flex-1 py-2.5 rounded-lg text-sm font-semibold border transition-all ${
                          form.pcd ===
                          valor
                            ? 'bg-amarelo/15 border-amarelo text-amarelo-texto'
                            : 'bg-mis-bg3 border-mis-borda text-mis-texto2'
                        }`}
                      >
                        {valor ===
                        'nao'
                          ? 'Não'
                          : 'Sim'
                        }
                      </button>
                    )
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* OFICINAS */}

          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-mis-texto2 mb-3">
              Oficinas — {aluno.periodo_letivo || PERIODO_PADRAO}
            </p>

            {loadingOficinas
              ? (
                <div className="text-xs text-mis-texto2">
                  Carregando oficinas do aluno...
                </div>
              )
              : (
                <div className="grid grid-cols-2 gap-2">

                  {OFICINAS.map(
                    oficina => (
                      <button
                        key={oficina}
                        type="button"
                        onClick={() =>
                          toggleOficina(
                            oficina
                          )
                        }
                        className={`flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-left border transition-all ${
                          form.oficinas.includes(
                            oficina
                          )
                            ? 'bg-amarelo/15 border-amarelo text-amarelo-texto'
                            : 'bg-mis-bg3 border-mis-borda text-mis-texto2 hover:border-amarelo/40'
                        }`}
                      >
                        <div
                          className={`w-4 h-4 rounded border flex items-center justify-center flex-shrink-0 ${
                            form.oficinas.includes(
                              oficina
                            )
                              ? 'bg-amarelo border-amarelo'
                              : 'border-mis-borda'
                          }`}
                        >
                          {form.oficinas.includes(
                            oficina
                          ) && (
                            <Check
                              size={10}
                              className="text-white"
                            />
                          )}
                        </div>

                        {oficina}
                      </button>
                    )
                  )}
                </div>
              )
            }
          </div>

          {/* RESPONSÁVEL */}

          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-mis-texto2 mb-3">
              Responsável
            </p>

            <div className="space-y-3">

              <div>
                <label className="mis-label">
                  Nome
                </label>

                <input
                  className="mis-input"
                  value={
                    form.resp_nome
                  }
                  onChange={
                    e =>
                      set(
                        'resp_nome',
                        e.target.value
                      )
                  }
                />
              </div>

              <div className="grid grid-cols-2 gap-3">

                <div>
                  <label className="mis-label">
                    Telefone
                  </label>

                  <input
                    className="mis-input"
                    value={
                      form.resp_telefone
                    }
                    onChange={
                      e =>
                        set(
                          'resp_telefone',
                          e.target.value
                        )
                    }
                  />
                </div>

                <div>
                  <label className="mis-label">
                    E-mail
                  </label>

                  <input
                    className="mis-input"
                    type="email"
                    value={
                      form.resp_email
                    }
                    onChange={
                      e =>
                        set(
                          'resp_email',
                          e.target.value
                        )
                    }
                  />
                </div>
              </div>

              <div>
                <label className="mis-label">
                  Nº Integrantes na Família
                </label>

                <input
                  className="mis-input"
                  type="number"
                  min="1"
                  value={
                    form.integrantes_familia
                  }
                  onChange={
                    e =>
                      set(
                        'integrantes_familia',
                        e.target.value
                      )
                  }
                />
              </div>

              <div>
                <label className="mis-label">
                  Programas Sociais
                </label>

                <div className="grid grid-cols-2 gap-2 mt-1">

                  {PROGRAMAS_SOCIAIS.map(
                    programa => (
                      <button
                        key={programa}
                        type="button"
                        onClick={() =>
                          togglePrograma(
                            programa
                          )
                        }
                        className={`flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium border transition-all ${
                          form.programa_social.includes(
                            programa
                          )
                            ? 'bg-azul/15 border-azul text-azul-dark'
                            : 'bg-mis-bg3 border-mis-borda text-mis-texto2'
                        }`}
                      >
                        <div
                          className={`w-4 h-4 rounded border flex items-center justify-center flex-shrink-0 ${
                            form.programa_social.includes(
                              programa
                            )
                              ? 'bg-azul border-azul'
                              : 'border-mis-borda'
                          }`}
                        >
                          {form.programa_social.includes(
                            programa
                          ) && (
                            <Check
                              size={10}
                              className="text-white"
                            />
                          )}
                        </div>

                        {programa}
                      </button>
                    )
                  )}
                </div>
              </div>
            </div>
          </div>

          {erro && (
            <div className="bg-red-100 border border-red-200 text-red-700 text-xs rounded-lg px-3 py-2 flex items-center gap-2">

              <AlertCircle
                size={14}
              />

              {erro}
            </div>
          )}
        </div>

        <div className="flex gap-3 p-5 border-t border-mis-borda">

          <button
            onClick={onClose}
            className="btn-secondary px-4 py-2"
          >
            Cancelar
          </button>

          <button
            onClick={onExcluir}
            className="px-4 py-2 rounded-lg border border-red-200 text-red-700 hover:bg-red-50 transition-colors flex items-center gap-2 text-sm font-semibold"
          >
            <Trash2 size={14} />
            Excluir
          </button>

          <button
            onClick={salvar}
            disabled={
              loading ||
              loadingOficinas
            }
            className="btn-primary flex-1 flex items-center justify-center gap-2 py-2"
          >
            {loading
              ? (
                <div className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
              )
              : (
                <>
                  <Save size={14} />
                  Salvar Alterações
                </>
              )
            }
          </button>
        </div>
      </div>
    </div>
  )
}

function ModalConfirmacao({
  aluno,
  onClose,
  onConfirmar,
}) {
  const [
    loading,
    setLoading,
  ] = useState(false)

  const ativar =
    aluno.status ===
    'inativo'

  async function confirmar() {
    try {
      setLoading(true)
      await onConfirmar()
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="fixed inset-0 bg-mis-sombra/50 z-[9999] flex items-center justify-center p-4">

      <div className="w-full max-w-sm bg-mis-bg2 border border-mis-borda rounded-xl2 p-6 animate-fade-in">

        <div
          className={`w-12 h-12 rounded-full flex items-center justify-center mb-4 mx-auto ${
            ativar
              ? 'bg-verde/20'
              : 'bg-red-100'
          }`}
        >
          {ativar
            ? (
              <UserCheck
                size={24}
                className="text-verde"
              />
            )
            : (
              <UserX
                size={24}
                className="text-red-700"
              />
            )
          }
        </div>

        <h2 className="text-base font-bold text-mis-texto text-center mb-2">
          {ativar
            ? 'Reativar Aluno'
            : 'Inativar Aluno'
          }
        </h2>

        <p className="text-sm text-mis-texto2 text-center mb-6">
          {ativar
            ? `Deseja reativar o aluno ${aluno.nome}?`
            : `Deseja inativar o aluno ${aluno.nome}? Ele não aparecerá nas turmas ativas.`
          }
        </p>

        <div className="flex gap-3">

          <button
            onClick={onClose}
            className="btn-secondary flex-1 py-2"
          >
            Cancelar
          </button>

          <button
            onClick={confirmar}
            disabled={loading}
            className={`flex-1 py-2 rounded-lg font-bold text-sm transition-colors flex items-center justify-center gap-2 ${
              ativar
                ? 'bg-verde/20 border border-verde/40 text-verde hover:bg-verde/30'
                : 'btn-danger'
            }`}
          >
            {loading
              ? (
                <div className="w-4 h-4 border-2 border-current/30 border-t-current rounded-full animate-spin" />
              )
              : ativar
                ? 'Reativar'
                : 'Inativar'
            }
          </button>
        </div>
      </div>
    </div>
  )
}

function ModalExcluir({
  aluno,
  onClose,
  onConfirmar,
}) {
  const [
    loading,
    setLoading,
  ] = useState(false)

  async function confirmar() {
    try {
      setLoading(true)
      await onConfirmar()
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="fixed inset-0 bg-mis-sombra/50 z-[9999] flex items-center justify-center p-4">

      <div className="w-full max-w-sm bg-mis-bg2 border border-mis-borda rounded-xl2 p-6 animate-fade-in">

        <div className="w-12 h-12 rounded-full bg-red-100 flex items-center justify-center mb-4 mx-auto">

          <Trash2
            size={24}
            className="text-red-700"
          />
        </div>

        <h2 className="text-base font-bold text-mis-texto text-center mb-2">
          Excluir Aluno
        </h2>

        <p className="text-sm text-mis-texto2 text-center mb-1">
          Tem certeza que deseja excluir permanentemente o aluno
        </p>

        <p className="text-sm font-bold text-mis-texto text-center mb-2">
          {aluno.nome}?
        </p>

        <p className="text-xs text-red-700 text-center mb-6">
          Esta ação não pode ser desfeita. Todos os dados, oficinas e responsáveis serão removidos.
        </p>

        <div className="flex gap-3">

          <button
            onClick={onClose}
            disabled={loading}
            className="btn-secondary flex-1 py-2"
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
                  <Trash2 size={14} />
                  Excluir permanentemente
                </>
              )
            }
          </button>
        </div>
      </div>
    </div>
  )
}

export default function Alunos() {
  const { avisar, confirmar } = useDialogo()

  // Período escolhido no seletor do topo (diretor/dev); professores ficam no atual
  const { periodoLetivo } = usePeriodo()
  const periodoLista = periodoLetivo || PERIODO_PADRAO

  const {
    isDiretor,
  } = useAuth()

  const [
    alunos,
    setAlunos,
  ] = useState([])

  const [
    loading,
    setLoading,
  ] = useState(true)

  const [
    busca,
    setBusca,
  ] = useState('')

  const [
    filtroStatus,
    setFiltroStatus,
  ] = useState('ativo')

  const [
    filtroOficina,
    setFiltroOficina,
  ] = useState('')

  const [
    filtroTipo,
    setFiltroTipo,
  ] = useState('')

  const [
    ordenacao,
    setOrdenacao,
  ] = useState('nome')

  const [
    mostrarFiltros,
    setMostrarFiltros,
  ] = useState(false)

  const [
    alunoEditar,
    setAlunoEditar,
  ] = useState(null)

  const [
    alunoToggle,
    setAlunoToggle,
  ] = useState(null)

  const [
    alunoExcluir,
    setAlunoExcluir,
  ] = useState(null)

  const [
    total,
    setTotal,
  ] = useState(0)

  const [
    excluindoId,
    setExcluindoId,
  ] = useState(null)

  const [
    reenviandoWhatsApp,
    setReenviandoWhatsApp,
  ] = useState(false)

  const [
    progressoWhatsApp,
    setProgressoWhatsApp,
  ] = useState({
    atual: 0,
    total: 0,
    iniciados: 0,
    erros: 0,
  })

  const buscarAlunos =
    useCallback(
      async () => {
        setLoading(true)

        try {
          let query =
            supabase
              .from('alunos')
              .select(`
                *,
                responsaveis (
                  id,
                  nome,
                  telefone,
                  email
                ),
                matriculas_oficinas (
                  oficina_id,
                  ano_letivo,
                  periodo_letivo,
                  oficinas (nome)
                )
              `)
              .eq(
                'periodo_letivo',
                periodoLista
              )

          if (
            ordenacao ===
            'recentes'
          ) {
            query =
              query.order(
                'created_at',
                {
                  ascending:
                    false,
                }
              )
          } else {
            query =
              query.order(
                'nome'
              )
          }

          if (
            filtroStatus
          ) {
            query =
              query.eq(
                'status',
                filtroStatus
              )
          }

          if (
            filtroTipo
          ) {
            query =
              query.eq(
                'tipo',
                filtroTipo
              )
          }

          if (
            busca.trim()
          ) {
            query =
              query.ilike(
                'nome',
                `%${busca.trim()}%`
              )
          }

          const {
            data,
            error,
          } = await query

          if (error) {
            throw error
          }

          let resultado =
            data || []

          if (
            filtroOficina
          ) {
            resultado =
              resultado.filter(
                aluno => {
                  const oficinas =
                    extrairOficinasPeriodoAtual(
                      aluno
                        .matriculas_oficinas,
                      periodoLista
                    )

                  return oficinas.includes(
                    filtroOficina
                  )
                }
              )
          }

          setAlunos(
            resultado
          )

          setTotal(
            resultado.length
          )
        } catch (e) {
          console.error(
            'Erro ao buscar alunos:',
            e
          )

          setAlunos([])
          setTotal(0)
        } finally {
          setLoading(false)
        }
      },
      [
        busca,
        filtroStatus,
        filtroOficina,
        filtroTipo,
        ordenacao,
        periodoLista,
      ]
    )

  useEffect(() => {
    const t =
      setTimeout(
        buscarAlunos,
        300
      )

    return () =>
      clearTimeout(t)
  }, [buscarAlunos])

  async function toggleStatus(
    aluno
  ) {
    const novoStatus =
      aluno.status ===
      'ativo'
        ? 'inativo'
        : 'ativo'

    await supabase
      .from('alunos')
      .update({
        status:
          novoStatus,
      })
      .eq(
        'id',
        aluno.id
      )

    setAlunoToggle(null)
    buscarAlunos()
  }

  async function excluirAluno(
    aluno
  ) {
    if (
      !aluno ||
      excluindoId
    ) {
      return
    }

    try {
      setExcluindoId(
        aluno.id
      )

      const {
        error:
          erroOficinas,
      } = await supabase
        .from(
          'matriculas_oficinas'
        )
        .delete()
        .eq(
          'aluno_id',
          aluno.id
        )

      if (
        erroOficinas
      ) {
        throw erroOficinas
      }

      const {
        error:
          erroResponsaveis,
      } = await supabase
        .from('responsaveis')
        .delete()
        .eq(
          'aluno_id',
          aluno.id
        )

      if (
        erroResponsaveis
      ) {
        throw erroResponsaveis
      }

      const {
        error:
          erroAluno,
      } = await supabase
        .from('alunos')
        .delete()
        .eq(
          'id',
          aluno.id
        )

      if (erroAluno) {
        throw erroAluno
      }

      setAlunoExcluir(null)
      setAlunoEditar(null)

      setAlunos(
        prev =>
          prev.filter(
            item =>
              item.id !==
              aluno.id
          )
      )

      setTotal(
        prev =>
          Math.max(
            0,
            prev - 1
          )
      )

      setTimeout(
        () =>
          buscarAlunos(),
        50
      )
    } catch (e) {
      console.error(
        'Erro ao excluir aluno:',
        e
      )
    } finally {
      setExcluindoId(null)
    }
  }

  async function reenviarWhatsAppFalhos() {
    if (
      reenviandoWhatsApp
    ) {
      return
    }

    const confirmou =
      await confirmar(
        `Deseja reenviar as mensagens de WhatsApp que falharam para os alunos do período ${periodoLista}?\n\n` +
        'Será feito 1 envio por aluno, inclusive quando irmãos possuem o mesmo responsável.'
      )

    if (!confirmou) {
      return
    }

    try {
      const {
        data,
        error,
      } = await supabase
        .from('responsaveis')
        .select(`
          id,
          aluno_id,
          nome,
          telefone,
          whatsapp_status,
          alunos!inner (
            id,
            nome,
            periodo_letivo
          )
        `)
        .eq(
          'no_grupo_whatsapp',
          false
        )
        .eq(
          'whatsapp_status',
          'falhou'
        )
        .eq(
          'alunos.periodo_letivo',
          periodoLista
        )
        .not(
          'telefone',
          'is',
          null
        )

      if (error) {
        throw error
      }

      const pendentes =
        (
          data || []
        ).filter(
          item =>
            item.aluno_id &&
            item.telefone &&
            String(
              item.telefone
            ).trim()
        )

      if (
        pendentes.length ===
        0
      ) {
        avisar(
          `Não há mensagens com falha para reenviar no período ${periodoLista}.`
        )

        return
      }

      const confirmouQuantidade =
        await confirmar(
          `Foram encontrados ${pendentes.length} envios com falha.\n\n` +
          'Deseja iniciar o reenvio agora?\n\n' +
          'O sistema fará um envio por vez, com intervalo de 1 minuto.'
        )

      if (
        !confirmouQuantidade
      ) {
        return
      }

      let iniciados = 0
      let erros = 0

      setReenviandoWhatsApp(
        true
      )

      setProgressoWhatsApp({
        atual: 0,
        total:
          pendentes.length,
        iniciados: 0,
        erros: 0,
      })

      for (
        let i = 0;
        i <
        pendentes.length;
        i++
      ) {
        const item =
          pendentes[i]

        setProgressoWhatsApp(
          prev => ({
            ...prev,
            atual:
              i + 1,
          })
        )

        try {
          const {
            error:
              erroFuncao,
          } =
            await supabase
              .functions
              .invoke(
                'enviar-confirmacao-matricula',
                {
                  body: {
                    aluno_id:
                      item.aluno_id,
                  },
                }
              )

          if (
            erroFuncao
          ) {
            throw erroFuncao
          }

          iniciados++
        } catch (erro) {
          console.error(
            `Erro ao reenviar WhatsApp do aluno ${item.aluno_id}:`,
            erro
          )

          erros++
        }

        setProgressoWhatsApp({
          atual:
            i + 1,

          total:
            pendentes.length,

          iniciados,
          erros,
        })

        if (
          i <
          pendentes.length -
            1
        ) {
          await new Promise(
            resolve =>
              setTimeout(
                resolve,
                INTERVALO_REENVIO_MS
              )
          )
        }
      }

      avisar(
        'Reenvio concluído!\n\n' +
        `Total localizado: ${pendentes.length}\n` +
        `Envios iniciados: ${iniciados}\n` +
        `Erros ao iniciar: ${erros}`,
        erros > 0 ? 'erro' : 'sucesso'
      )
    } catch (erro) {
      console.error(
        'Erro no reenvio de WhatsApp:',
        erro
      )

      avisar(
        'Não foi possível iniciar o reenvio.\n\n' +
        (
          erro?.message ||
          'Erro desconhecido.'
        ),
        'erro'
      )
    } finally {
      setReenviandoWhatsApp(
        false
      )
    }
  }

  function limparFiltros() {
    setFiltroStatus(
      'ativo'
    )

    setFiltroOficina('')
    setFiltroTipo('')
    setOrdenacao('nome')
    setBusca('')
  }

  const filtrosAtivos =
    filtroStatus !==
      'ativo' ||
    filtroOficina ||
    filtroTipo ||
    ordenacao !==
      'nome'

  return (
    <div className="animate-fade-in">

      <div className="flex items-center justify-between gap-4 mb-6">

        <div>
          <h1 className="page-title">
            Alunos
          </h1>

          <p className="text-mis-texto2 text-sm mt-1">
            {total}
            {' aluno'}
            {total !== 1
              ? 's'
              : ''
            }
            {' encontrado'}
            {total !== 1
              ? 's'
              : ''
            }
            {' · '}
            {periodoLista}
          </p>
        </div>

        {isDiretor && (
          <button
            onClick={
              reenviarWhatsAppFalhos
            }
            disabled={
              reenviandoWhatsApp
            }
            className="btn-secondary flex items-center gap-2 px-4 py-2 disabled:opacity-50 disabled:cursor-not-allowed"
            title="Reenviar mensagens de WhatsApp que falharam"
          >
            <RefreshCw
              size={16}
              className={
                reenviandoWhatsApp
                  ? 'animate-spin'
                  : ''
              }
            />

            <span className="hidden sm:inline">
              {reenviandoWhatsApp
                ? `Reenviando ${progressoWhatsApp.atual}/${progressoWhatsApp.total}`
                : 'Reenviar WhatsApp'
              }
            </span>
          </button>
        )}
      </div>

      {reenviandoWhatsApp &&
        progressoWhatsApp.total >
        0 && (
        <div className="mis-card mb-4 border-amarelo/30">

          <div className="flex items-center justify-between gap-3 mb-2">

            <div className="flex items-center gap-2">

              <RefreshCw
                size={15}
                className="text-amarelo-texto animate-spin"
              />

              <span className="text-sm font-semibold text-mis-texto">
                Reenviando mensagens do WhatsApp
              </span>
            </div>

            <span className="text-xs text-mis-texto2">
              {progressoWhatsApp.atual}
              {' de '}
              {progressoWhatsApp.total}
            </span>
          </div>

          <div className="w-full h-2 bg-mis-bg3 rounded-full overflow-hidden mb-2">

            <div
              className="h-full bg-amarelo transition-all duration-300"
              style={{
                width:
                  `${
                    progressoWhatsApp.total
                      ? (
                          progressoWhatsApp.atual /
                          progressoWhatsApp.total
                        ) * 100
                      : 0
                  }%`,
              }}
            />
          </div>

          <div className="flex gap-4 text-xs">

            <span className="text-verde">
              Iniciados:{' '}
              {progressoWhatsApp.iniciados}
            </span>

            <span className="text-red-700">
              Erros:{' '}
              {progressoWhatsApp.erros}
            </span>
          </div>
        </div>
      )}

      <div className="mis-card mb-4">

        <div className="flex gap-3">

          <div className="flex-1 relative">

            <Search
              size={16}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-mis-texto2"
            />

            <input
              className="mis-input pl-9"
              placeholder="Buscar por nome..."
              value={busca}
              onChange={
                e =>
                  setBusca(
                    e.target.value
                  )
              }
            />
          </div>

          <button
            onClick={() =>
              setOrdenacao(
                o =>
                  o === 'nome'
                    ? 'recentes'
                    : 'nome'
              )
            }
            className={`btn-secondary flex items-center gap-2 px-3 ${
              ordenacao ===
              'recentes'
                ? 'border-amarelo text-amarelo-texto'
                : ''
            }`}
            title={
              ordenacao ===
              'nome'
                ? 'Ordenar por mais recentes'
                : 'Ordenar por nome'
            }
          >
            <ArrowDownUp
              size={16}
            />

            <span className="hidden md:inline text-sm">
              {ordenacao ===
              'recentes'
                ? 'Recentes'
                : 'A-Z'
              }
            </span>
          </button>

          <button
            onClick={() =>
              setMostrarFiltros(
                !mostrarFiltros
              )
            }
            className={`btn-secondary flex items-center gap-2 px-4 ${
              filtrosAtivos
                ? 'border-amarelo text-amarelo-texto'
                : ''
            }`}
          >
            <SlidersHorizontal
              size={16}
            />

            Filtros

            {filtrosAtivos && (
              <span className="w-2 h-2 bg-amarelo rounded-full" />
            )}
          </button>
        </div>

        {mostrarFiltros && (
          <div className="mt-4 pt-4 border-t border-mis-borda grid grid-cols-1 md:grid-cols-3 gap-3 animate-fade-in">

            <div>
              <label className="mis-label">
                Status
              </label>

              <select
                className="mis-input"
                value={
                  filtroStatus
                }
                onChange={
                  e =>
                    setFiltroStatus(
                      e.target.value
                    )
                }
              >
                <option value="">
                  Todos
                </option>

                <option value="ativo">
                  Ativos
                </option>

                <option value="inativo">
                  Inativos
                </option>
              </select>
            </div>

            <div>
              <label className="mis-label">
                Oficina
              </label>

              <select
                className="mis-input"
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

            <div>
              <label className="mis-label">
                Tipo
              </label>

              <select
                className="mis-input"
                value={
                  filtroTipo
                }
                onChange={
                  e =>
                    setFiltroTipo(
                      e.target.value
                    )
                }
              >
                <option value="">
                  Todos
                </option>

                <option value="matricula">
                  Matrícula
                </option>

                <option value="rematricula">
                  Rematrícula
                </option>
              </select>
            </div>

            {filtrosAtivos && (
              <button
                onClick={
                  limparFiltros
                }
                className="btn-secondary text-xs flex items-center gap-1 px-3 py-1.5 md:col-span-3 w-fit"
              >
                <X size={12} />
                Limpar filtros
              </button>
            )}
          </div>
        )}
      </div>

      {loading
        ? (
          <div className="mis-card flex items-center justify-center py-16">

            <div className="flex flex-col items-center gap-3">

              <div className="w-8 h-8 border-2 border-amarelo border-t-transparent rounded-full animate-spin" />

              <span className="text-mis-texto2 text-sm">
                Carregando alunos...
              </span>
            </div>
          </div>
        )
        : alunos.length ===
          0
          ? (
            <div className="mis-card flex flex-col items-center justify-center py-16 text-center">

              <Users
                size={40}
                className="text-mis-borda mb-3"
              />

              <p className="text-mis-texto font-semibold mb-1">
                Nenhum aluno encontrado
              </p>

              <p className="text-mis-texto2 text-sm">
                Tente ajustar os filtros ou a busca.
              </p>
            </div>
          )
          : (
            <div className="space-y-2">

              {alunos.map(
                aluno => {
                  const oficinas =
                    extrairOficinasPeriodoAtual(
                      aluno
                        .matriculas_oficinas,
                      periodoLista
                    )

                  const responsavel =
                    aluno
                      .responsaveis
                      ?.[0]

                  const idade =
                    calcularIdade(
                      aluno
                    )

                  return (
                    <div
                      key={aluno.id}
                      className={`mis-card flex items-center gap-4 transition-all hover:border-mis-texto/20 ${
                        aluno.status ===
                        'inativo'
                          ? 'opacity-50'
                          : ''
                      }`}
                    >
                      <div className="w-10 h-10 rounded-full bg-amarelo/10 border border-amarelo/20 flex items-center justify-center flex-shrink-0">

                        <span className="text-amarelo-texto font-bold text-sm">
                          {aluno.nome
                            .charAt(0)
                            .toUpperCase()}
                        </span>
                      </div>

                      <div className="flex-1 min-w-0">

                        <div className="flex items-center gap-2 flex-wrap">

                          <p className="text-sm font-semibold text-mis-texto truncate">
                            {aluno.nome}
                          </p>

                          <span
                            className={`badge ${
                              aluno.status ===
                              'ativo'
                                ? 'badge-verde'
                                : 'badge-red'
                            }`}
                          >
                            {aluno.status}
                          </span>

                          <span
                            className={`badge ${
                              aluno.tipo ===
                              'rematricula'
                                ? 'badge-azul'
                                : 'badge-gray'
                            }`}
                          >
                            {aluno.tipo}
                          </span>
                        </div>

                        <div className="flex items-center gap-2 mt-0.5 flex-wrap">

                          <p className="text-xs text-mis-texto2 font-mono">
                            {aluno.numero_matricula}
                          </p>

                          {idade !==
                            null && (
                            <span className="text-xs text-mis-texto2">
                              · {idade} anos
                            </span>
                          )}

                          {aluno.data_nascimento && (
                            <span className="text-xs text-mis-texto2">
                              · Nasc.{' '}
                              {formatarDataNascimento(
                                aluno.data_nascimento
                              )}
                            </span>
                          )}

                          {ordenacao ===
                            'recentes' &&
                            aluno.created_at && (
                            <span className="text-xs text-amarelo-texto">
                              ·{' '}
                              {tempoRelativo(
                                aluno.created_at
                              )}
                            </span>
                          )}
                        </div>

                        {oficinas.length >
                          0 && (
                          <div className="flex flex-wrap gap-1 mt-1.5">

                            {oficinas
                              .slice(0, 3)
                              .map(
                                oficina => (
                                  <span
                                    key={oficina}
                                    className="badge badge-amarelo"
                                  >
                                    {oficina}
                                  </span>
                                )
                              )}

                            {oficinas.length >
                              3 && (
                              <span className="badge badge-gray">
                                +
                                {oficinas.length -
                                  3}
                              </span>
                            )}
                          </div>
                        )}

                        {responsavel && (
                          <p className="text-xs text-mis-texto2 mt-1">
                            Resp:{' '}
                            {responsavel.nome}
                            {' · '}
                            {mascararTelefone(
                              responsavel.telefone
                            )}
                          </p>
                        )}
                      </div>

                      {isDiretor && (
                        <div className="flex items-center gap-2 flex-shrink-0">

                          <button
                            onClick={() =>
                              setAlunoToggle(
                                aluno
                              )
                            }
                            title={
                              aluno.status ===
                              'ativo'
                                ? 'Inativar'
                                : 'Reativar'
                            }
                            className={`p-2 rounded-lg border transition-colors ${
                              aluno.status ===
                              'ativo'
                                ? 'text-red-700 border-red-200 hover:bg-red-50'
                                : 'text-verde border-verde/30 hover:bg-verde/10'
                            }`}
                          >
                            {aluno.status ===
                            'ativo'
                              ? (
                                <UserX
                                  size={16}
                                />
                              )
                              : (
                                <UserCheck
                                  size={16}
                                />
                              )
                            }
                          </button>

                          <button
                            onClick={() =>
                              setAlunoEditar(
                                aluno
                              )
                            }
                            title="Editar aluno"
                            className="p-2 rounded-lg border border-mis-borda text-mis-texto2 hover:text-mis-texto hover:border-mis-texto/30 transition-colors"
                          >
                            <ChevronRight
                              size={16}
                            />
                          </button>
                        </div>
                      )}
                    </div>
                  )
                }
              )}
            </div>
          )
      }

      {alunoEditar && (
        <ModalEdicao
          aluno={
            alunoEditar
          }
          onClose={() =>
            setAlunoEditar(
              null
            )
          }
          onSalvo={() => {
            setAlunoEditar(
              null
            )

            avisar(
              'Alterações do aluno salvas.',
              'sucesso'
            )

            buscarAlunos()
          }}
          onExcluir={() => {
            const alunoSelecionado =
              alunoEditar

            setAlunoEditar(
              null
            )

            setTimeout(
              () =>
                setAlunoExcluir(
                  alunoSelecionado
                ),
              50
            )
          }}
        />
      )}

      {alunoToggle && (
        <ModalConfirmacao
          aluno={
            alunoToggle
          }
          onClose={() =>
            setAlunoToggle(
              null
            )
          }
          onConfirmar={() =>
            toggleStatus(
              alunoToggle
            )
          }
        />
      )}

      {alunoExcluir && (
        <ModalExcluir
          aluno={
            alunoExcluir
          }
          onClose={() => {
            if (
              !excluindoId
            ) {
              setAlunoExcluir(
                null
              )
            }
          }}
          onConfirmar={() =>
            excluirAluno(
              alunoExcluir
            )
          }
        />
      )}
    </div>
  )
}