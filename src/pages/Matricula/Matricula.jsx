import { useEffect, useState } from 'react'
import { supabase } from '../../services/supabase'
import {
  Music,
  ChevronRight,
  ChevronLeft,
  Check,
  AlertCircle,
  User,
  Guitar,
  Users,
  CalendarDays,
  Clock,
  RotateCcw,
  Sparkles,
  Search,
} from 'lucide-react'
import { PERIODO_ATUAL, anoDoPeriodo } from '../../config/periodo'
import {
  formatarDataBR,
  formularioDaRematricula,
  mascaraCpf,
  mensagemErroMatricula,
  mensagemErroRematricula,
  situacaoVaga,
} from '../../utils/matricula'

// Usada só se o banco ainda não tiver a atualização de vagas (Passo 6).
const OFICINAS_RESERVA = [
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

const VERSAO_TERMO_IMAGEM = '2026.2-v1'

const FORM_INICIAL = {
  nome: '',

  nascimento_dia: '',
  nascimento_mes: '',
  nascimento_ano: '',

  cpf: '',
  telefone: '',
  sexo: '',
  raca: '',
  religiao: '',
  escola: '',
  bairro: '',
  rede_ensino: '',
  tipo_matricula: 'matricula',
  pcd: 'nao',
  oficinas: [],
  lista_espera: [],

  resp_nome: '',
  resp_telefone: '',
  resp_email: '',

  integrantes_familia: '',
  programas_sociais: [],

  responsavel_no_grupo_whatsapp: '',
}

const SITUACAO_RESERVA = {
  periodo: PERIODO_ATUAL,
  fase: 'sem_calendario',
  oficinas: OFICINAS_RESERVA.map(nome => ({
    nome,
    vagas: null,
    restantes: null,
  })),
}

function somenteDigitos(valor = '') {
  return String(valor).replace(/\D/g, '')
}

function normalizarCpf(valor = '') {
  return somenteDigitos(valor)
}

function normalizarTelefone(valor = '') {
  let telefone = somenteDigitos(valor)

  if (
    telefone.startsWith('55') &&
    (telefone.length === 12 || telefone.length === 13)
  ) {
    telefone = telefone.slice(2)
  }

  return telefone
}

function cpfValido(valor = '') {
  const cpf = normalizarCpf(valor)

  if (
    cpf.length !== 11 ||
    /^(\d)\1{10}$/.test(cpf)
  ) {
    return false
  }

  const calcularDigito = tamanho => {
    let soma = 0

    for (let i = 0; i < tamanho; i += 1) {
      soma += Number(cpf[i]) * (tamanho + 1 - i)
    }

    const resto = (soma * 10) % 11

    return resto === 10 ? 0 : resto
  }

  return (
    calcularDigito(9) === Number(cpf[9]) &&
    calcularDigito(10) === Number(cpf[10])
  )
}

function telefoneValido(valor = '') {
  const telefone = normalizarTelefone(valor)

  return (
    telefone.length === 10 ||
    telefone.length === 11
  )
}

function emailValido(valor = '') {
  if (!valor.trim()) return true

  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
    valor.trim()
  )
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

function calcularIdade(dataNascimento = '') {
  if (!dataNascimento) {
    return null
  }

  const [ano, mes, dia] =
    dataNascimento
      .split('-')
      .map(Number)

  if (!ano || !mes || !dia) {
    return null
  }

  const hoje = new Date()

  let idade =
    hoje.getFullYear() - ano

  const aindaNaoFezAniversario =
    hoje.getMonth() + 1 < mes ||
    (
      hoje.getMonth() + 1 === mes &&
      hoje.getDate() < dia
    )

  if (aindaNaoFezAniversario) {
    idade -= 1
  }

  return idade
}

function formatarData(data = '') {
  if (!data) {
    return '—'
  }

  const [ano, mes, dia] =
    data.split('-')

  if (!ano || !mes || !dia) {
    return data
  }

  return `${dia}/${mes}/${ano}`
}

function StepIndicator({ step, total }) {
  return (
    <div className="flex items-center justify-center gap-2 mb-8">
      {Array.from({ length: total }).map(
        (_, i) => (
          <div
            key={i}
            className="flex items-center gap-2"
          >
            <div
              className={`
                w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold transition-all
                ${
                  i + 1 < step
                    ? 'bg-verde text-white'
                    : i + 1 === step
                      ? 'bg-amarelo text-white'
                      : 'bg-mis-bg3 text-mis-texto2 border border-mis-borda'
                }
              `}
            >
              {i + 1 < step
                ? <Check size={14} />
                : i + 1
              }
            </div>

            {i < total - 1 && (
              <div
                className={`w-8 h-0.5 ${
                  i + 1 < step
                    ? 'bg-verde'
                    : 'bg-mis-borda'
                }`}
              />
            )}
          </div>
        )
      )}
    </div>
  )
}

function Label({
  children,
  required,
}) {
  return (
    <label className="block text-xs font-semibold uppercase tracking-widest text-mis-texto2 mb-1.5">
      {children}

      {required && (
        <span className="text-amarelo-texto">
          {' '}*
        </span>
      )}
    </label>
  )
}

function Input({
  label,
  required,
  error,
  ...props
}) {
  return (
    <div>
      {label && (
        <Label required={required}>
          {label}
        </Label>
      )}

      <input
        className={`w-full bg-mis-bg3 border ${
          error
            ? 'border-red-500'
            : 'border-mis-borda'
        } text-mis-texto rounded-lg px-3 py-2.5 text-sm font-poppins outline-none transition-colors focus:border-amarelo placeholder:text-mis-texto2`}
        {...props}
      />

      {error && (
        <p className="text-red-700 text-xs mt-1">
          {error}
        </p>
      )}
    </div>
  )
}

function Select({
  label,
  required,
  error,
  children,
  ...props
}) {
  return (
    <div>
      {label && (
        <Label required={required}>
          {label}
        </Label>
      )}

      <select
        className={`w-full bg-mis-bg3 border ${
          error
            ? 'border-red-500'
            : 'border-mis-borda'
        } text-mis-texto rounded-lg px-3 py-2.5 text-sm font-poppins outline-none transition-colors focus:border-amarelo`}
        {...props}
      >
        {children}
      </select>

      {error && (
        <p className="text-red-700 text-xs mt-1">
          {error}
        </p>
      )}
    </div>
  )
}

function CamposNascimento({
  dia,
  mes,
  ano,
  onChange,
  erro,
  idade,
}) {
  const classeCampo = `w-full bg-mis-bg3 border ${
    erro ? 'border-red-500' : 'border-mis-borda'
  } text-mis-texto rounded-lg px-2 py-2.5 text-sm font-poppins outline-none transition-colors focus:border-amarelo placeholder:text-mis-texto2`

  return (
    <div>
      <div className="flex items-center gap-2 mb-2">
        <CalendarDays
          size={16}
          className="text-amarelo-texto"
        />

        <span className="text-xs font-semibold uppercase tracking-widest text-mis-texto2">
          Data de nascimento
          <span className="text-amarelo-texto">
            {' '}*
          </span>
        </span>
      </div>

      <div className="grid grid-cols-[0.8fr_1.4fr_1fr] gap-2">
        <label>
          <span className="block text-[10px] uppercase tracking-wider text-mis-texto2 mb-1">
            Dia
          </span>

          <select
            className={classeCampo}
            value={dia}
            onChange={e => onChange('nascimento_dia', e.target.value)}
          >
            <option value="">Dia</option>

            {DIAS_NASCIMENTO.map(d => {
              const valor = String(d).padStart(2, '0')
              return (
                <option key={d} value={valor}>
                  {valor}
                </option>
              )
            })}
          </select>
        </label>

        <label>
          <span className="block text-[10px] uppercase tracking-wider text-mis-texto2 mb-1">
            Mês
          </span>

          <select
            className={classeCampo}
            value={mes}
            onChange={e => onChange('nascimento_mes', e.target.value)}
          >
            <option value="">Mês</option>

            {MESES_NASCIMENTO.map(m => (
              <option key={m.valor} value={m.valor}>
                {m.nome}
              </option>
            ))}
          </select>
        </label>

        <label>
          <span className="block text-[10px] uppercase tracking-wider text-mis-texto2 mb-1">
            Ano
          </span>

          <input
            type="number"
            inputMode="numeric"
            placeholder="Ex: 2012"
            className={classeCampo}
            value={ano}
            onChange={e => onChange('nascimento_ano', e.target.value)}
          />
        </label>
      </div>

      {erro && (
        <p className="text-red-700 text-xs mt-2">
          {erro}
        </p>
      )}

      {idade !== null && idade !== undefined && (
        <div className="mt-2 flex items-center justify-between bg-mis-bg3 border border-mis-borda rounded-lg px-3 py-2">
          <span className="text-xs text-mis-texto2">
            Idade calculada
          </span>

          <span
            className={`text-xs font-bold ${
              idade >= 8 && idade <= 18
                ? 'text-amarelo-texto'
                : 'text-red-700'
            }`}
          >
            {idade} anos
          </span>
        </div>
      )}
    </div>
  )
}

export default function Matricula() {
  const [step, setStep] =
    useState(1)

  const [enviado, setEnviado] =
    useState(false)

  const [loading, setLoading] =
    useState(false)

  const [erroGeral, setErroGeral] =
    useState('')

  const [
    numeroMatricula,
    setNumeroMatricula,
  ] = useState('')

  const [erros, setErros] =
    useState({})

  const [
    aceitouTermos,
    setAceitouTermos,
  ] = useState(false)

  const [form, setForm] =
    useState(FORM_INICIAL)

  // null = tela "Você já é aluno?"; 'rematricula' ou 'novo'
  const [modo, setModo] =
    useState(null)

  // rematrícula: cadastro anterior já encontrado
  const [cadastroEncontrado, setCadastroEncontrado] =
    useState(null)

  const [busca, setBusca] = useState({
    cpf: '',
    nascimento_dia: '',
    nascimento_mes: '',
    nascimento_ano: '',
    nome: '',
    erro: '',
    buscando: false,
  })

  const [situacao, setSituacao] =
    useState(null)

  const [resultado, setResultado] =
    useState(null)

  useEffect(() => {
    let ativo = true

    supabase
      .rpc('situacao_matricula_publica', {
        p_periodo_padrao: PERIODO_ATUAL,
      })
      .then(({ data, error }) => {
        if (!ativo) return

        if (error || !data?.periodo) {
          if (error) {
            console.error('Não foi possível carregar as vagas:', error)
          }
          setSituacao(SITUACAO_RESERVA)
          return
        }

        setSituacao({
          ...data,
          oficinas:
            Array.isArray(data.oficinas) && data.oficinas.length > 0
              ? data.oficinas
              : SITUACAO_RESERVA.oficinas,
        })
      })

    return () => {
      ativo = false
    }
  }, [])

  const periodoMatricula =
    situacao?.periodo || PERIODO_ATUAL

  const anoMatricula =
    anoDoPeriodo(periodoMatricula)

  const fase =
    situacao?.fase || 'sem_calendario'

  const novosLiberados =
    fase === 'aberta' || fase === 'sem_calendario'

  const veteranosLiberados =
    novosLiberados || fase === 'veteranos'

  const dataNascimento =
    montarDataNascimento(
      form.nascimento_dia,
      form.nascimento_mes,
      form.nascimento_ano
    )

  const idadeCalculada =
    dataNascimento
      ? calcularIdade(dataNascimento)
      : null

  function set(field, value) {
    setForm(f => ({
      ...f,
      [field]: value,
    }))

    setErros(e => ({
      ...e,
      [field]: '',
      ...(
        field.startsWith('nascimento_')
          ? { data_nascimento: '' }
          : {}
      ),
    }))
  }

  function toggleOficina(oficina, lotada) {
    const campo = lotada ? 'lista_espera' : 'oficinas'

    setForm(f => ({
      ...f,

      [campo]:
        f[campo].includes(oficina)
          ? f[campo].filter(
              item => item !== oficina
            )
          : [
              ...f[campo],
              oficina,
            ],
    }))

    setErros(e => ({ ...e, oficinas: '' }))
  }

  function escolherModo(novoModo) {
    setForm({
      ...FORM_INICIAL,
      tipo_matricula:
        novoModo === 'rematricula'
          ? 'rematricula'
          : 'matricula',
    })
    setErros({})
    setErroGeral('')
    setAceitouTermos(false)
    setCadastroEncontrado(null)
    setBusca(b => ({ ...b, erro: '' }))
    setModo(novoModo)
    setStep(1)
    window.scrollTo(0, 0)
  }

  function voltarAoInicio() {
    setForm(FORM_INICIAL)
    setErros({})
    setErroGeral('')
    setAceitouTermos(false)
    setCadastroEncontrado(null)
    setBusca({
      cpf: '',
      nascimento_dia: '',
      nascimento_mes: '',
      nascimento_ano: '',
      nome: '',
      erro: '',
      buscando: false,
    })
    setModo(null)
    setStep(1)
    window.scrollTo(0, 0)
  }

  function setBuscaCampo(campo, valor) {
    setBusca(b => ({ ...b, [campo]: valor, erro: '' }))
  }

  async function buscarCadastro() {
    const nascimento = montarDataNascimento(
      busca.nascimento_dia,
      busca.nascimento_mes,
      busca.nascimento_ano
    )

    if (!cpfValido(busca.cpf)) {
      setBusca(b => ({ ...b, erro: 'Informe um CPF válido.' }))
      return
    }

    if (!nascimento) {
      setBusca(b => ({ ...b, erro: 'Informe a data de nascimento completa.' }))
      return
    }

    if (busca.nome.trim().split(/\s+/).length < 2) {
      setBusca(b => ({ ...b, erro: 'Informe o nome completo do aluno.' }))
      return
    }

    setBusca(b => ({ ...b, buscando: true, erro: '' }))

    const { data, error } = await supabase.rpc(
      'buscar_rematricula',
      {
        p_cpf: normalizarCpf(busca.cpf),
        p_data_nascimento: nascimento,
        p_periodo: periodoMatricula,
        p_nome: busca.nome.trim(),
      }
    )

    if (error || !data || data.erro) {
      if (error) console.error('Erro ao buscar cadastro:', error)
      setBusca(b => ({
        ...b,
        buscando: false,
        erro: mensagemErroRematricula(data?.erro),
      }))
      return
    }

    const preenchido = formularioDaRematricula(
      data,
      busca.cpf,
      situacao?.oficinas || []
    )

    // Se a escola/bairro antigo não está mais na lista, pede para escolher de novo
    if (!ESCOLAS.includes(preenchido.escola)) preenchido.escola = ''
    if (!BAIRROS.includes(preenchido.bairro)) preenchido.bairro = ''

    setForm(preenchido)
    setCadastroEncontrado(data)
    setBusca(b => ({ ...b, buscando: false }))
    window.scrollTo(0, 0)
  }

  function togglePrograma(programa) {
    setForm(f => {
      let lista = [
        ...f.programas_sociais,
      ]

      if (programa === 'Nenhum') {
        return {
          ...f,

          programas_sociais:
            lista.includes('Nenhum')
              ? []
              : ['Nenhum'],
        }
      }

      lista = lista.filter(
        item => item !== 'Nenhum'
      )

      return {
        ...f,

        programas_sociais:
          lista.includes(programa)
            ? lista.filter(
                item =>
                  item !== programa
              )
            : [
                ...lista,
                programa,
              ],
      }
    })
  }

  function validarStep1() {
    const e = {}

    if (!form.nome.trim()) {
      e.nome =
        'Nome obrigatório'
    }

    if (
      !form.nascimento_dia ||
      !form.nascimento_mes ||
      !form.nascimento_ano
    ) {
      e.data_nascimento =
        'Informe dia, mês e ano de nascimento'
    } else if (!dataNascimento) {
      e.data_nascimento =
        'Data de nascimento inválida'
    } else if (
      idadeCalculada === null ||
      idadeCalculada < 8 ||
      idadeCalculada > 18
    ) {
      e.data_nascimento =
        'O aluno deve ter entre 8 e 18 anos'
    }

    if (!form.cpf.trim()) {
      e.cpf =
        'CPF obrigatório'
    } else if (
      !cpfValido(form.cpf)
    ) {
      e.cpf =
        'CPF inválido'
    }

    if (!form.telefone.trim()) {
      e.telefone =
        'Telefone obrigatório'
    } else if (
      !telefoneValido(form.telefone)
    ) {
      e.telefone =
        'Informe um telefone com DDD'
    }

    if (
      form.oficinas.length === 0 &&
      form.lista_espera.length === 0
    ) {
      e.oficinas =
        'Selecione ao menos uma oficina'
    }

    if (!form.sexo) {
      e.sexo =
        'Sexo obrigatório'
    }

    if (!form.raca) {
      e.raca =
        'Raça obrigatória'
    }

    if (!form.escola) {
      e.escola =
        'Escola obrigatória'
    }

    if (!form.bairro) {
      e.bairro =
        'Bairro obrigatório'
    }

    if (!form.rede_ensino) {
      e.rede_ensino =
        'Rede de ensino obrigatória'
    }

    if (!form.pcd) {
      e.pcd =
        'Campo obrigatório'
    }

    setErros(e)

    return (
      Object.keys(e).length === 0
    )
  }

  function validarStep2() {
    const e = {}

    if (!form.resp_nome.trim()) {
      e.resp_nome =
        'Nome do responsável obrigatório'
    }

    if (
      !form.resp_telefone.trim()
    ) {
      e.resp_telefone =
        'Telefone do responsável obrigatório'
    } else if (
      !telefoneValido(
        form.resp_telefone
      )
    ) {
      e.resp_telefone =
        'Informe um telefone com DDD'
    }

    if (
      !emailValido(
        form.resp_email
      )
    ) {
      e.resp_email =
        'E-mail inválido'
    }

    if (
      form.integrantes_familia
    ) {
      const integrantes =
        Number(
          form.integrantes_familia
        )

      if (
        !Number.isInteger(
          integrantes
        ) ||
        integrantes < 1 ||
        integrantes > 20
      ) {
        e.integrantes_familia =
          'Informe um número entre 1 e 20'
      }
    }

    setErros(e)

    return (
      Object.keys(e).length === 0
    )
  }

  function avancar() {
    if (
      step === 1 &&
      !validarStep1()
    ) {
      return
    }

    if (
      step === 2 &&
      !validarStep2()
    ) {
      return
    }

    setStep(s => s + 1)

    window.scrollTo(0, 0)
  }

  function voltar() {
    if (step === 1) {
      voltarAoInicio()
      return
    }

    setStep(s => s - 1)

    window.scrollTo(0, 0)
  }

  async function enviar() {
    if (
      !form.responsavel_no_grupo_whatsapp
    ) {
      setErros(e => ({
        ...e,

        responsavel_no_grupo_whatsapp:
          'Informe se o responsável já participa do grupo.',
      }))

      setErroGeral(
        'Responda à pergunta sobre o grupo de responsáveis.'
      )

      return
    }

    if (!aceitouTermos) {
      setErroGeral(
        'Você precisa aceitar os termos para continuar.'
      )

      return
    }

    setLoading(true)
    setErroGeral('')

    try {
      const oficinasSelecionadas =
        [
          ...new Set(
            form.oficinas
          ),
        ].filter(Boolean)

      const listaEsperaSelecionada =
        [
          ...new Set(
            form.lista_espera
          ),
        ].filter(Boolean)

      if (
        oficinasSelecionadas.length === 0 &&
        listaEsperaSelecionada.length === 0
      ) {
        throw new Error(
          'Nenhuma oficina foi selecionada.'
        )
      }

      const idade =
        calcularIdade(
          dataNascimento
        )

      if (
        !dataNascimento ||
        idade === null ||
        idade < 8 ||
        idade > 18
      ) {
        throw new Error(
          'O aluno deve ter entre 8 e 18 anos.'
        )
      }

      const cpfNormalizado =
        normalizarCpf(form.cpf)

      const telefoneAlunoNormalizado =
        normalizarTelefone(
          form.telefone
        )

      const telefoneResponsavelNormalizado =
        normalizarTelefone(
          form.resp_telefone
        )

      const emailResponsavelNormalizado =
        form.resp_email
          ?.trim()
          .toLowerCase() ||
        null

      const programasSociaisNormalizados =
        form.programas_sociais
          .length > 0
          ? form.programas_sociais
          : ['Nenhum']

      if (
        !cpfValido(
          cpfNormalizado
        )
      ) {
        throw new Error(
          'O CPF informado é inválido.'
        )
      }

      if (
        !telefoneValido(
          telefoneAlunoNormalizado
        )
      ) {
        throw new Error(
          'O telefone do aluno é inválido.'
        )
      }

      if (
        !telefoneValido(
          telefoneResponsavelNormalizado
        )
      ) {
        throw new Error(
          'O telefone do responsável é inválido.'
        )
      }

      if (
        !emailValido(
          emailResponsavelNormalizado ||
          ''
        )
      ) {
        throw new Error(
          'O e-mail do responsável é inválido.'
        )
      }

      // Grava aluno + responsável + oficinas de uma vez só no banco
      // (se algo falhar, nada fica salvo pela metade).
      const {
        data: resultadoMatricula,
        error: errMatricula,
      } = await supabase.rpc(
        'registrar_matricula_publica',
        {
          p_aluno: {
            tipo:
              form.tipo_matricula,

            nome:
              form.nome.trim(),

            cpf:
              cpfNormalizado,

            telefone:
              telefoneAlunoNormalizado,

            idade,

            data_nascimento:
              dataNascimento,

            sexo:
              form.sexo ===
              'Masculino'
                ? 'M'
                : form.sexo ===
                  'Feminino'
                  ? 'F'
                  : 'O',

            raca:
              form.raca,

            religiao:
              form.religiao ||
              null,

            bairro:
              form.bairro,

            rede_ensino:
              form.rede_ensino,

            escola_origem:
              form.escola,

            programa_social:
              programasSociaisNormalizados,

            integrantes_familia:
              form.integrantes_familia
                ? Number(
                    form.integrantes_familia
                  )
                : null,

            pcd:
              form.pcd === 'sim',

            aceite_uso_imagem:
              true,

            versao_termo_imagem:
              VERSAO_TERMO_IMAGEM,
          },

          p_responsavel: {
            nome:
              form.resp_nome.trim(),

            telefone:
              telefoneResponsavelNormalizado,

            email:
              emailResponsavelNormalizado,

            no_grupo_whatsapp:
              form.responsavel_no_grupo_whatsapp ===
              'sim',
          },

          p_oficinas:
            oficinasSelecionadas,

          p_periodo:
            periodoMatricula,

          // só envia quando há lista de espera (funciona também com o
          // banco antigo, antes do Passo 6)
          ...(listaEsperaSelecionada.length > 0
            ? { p_lista_espera: listaEsperaSelecionada }
            : {}),
        }
      )

      if (errMatricula) {
        throw errMatricula
      }

      if (resultadoMatricula?.erro) {
        throw new Error(
          mensagemErroMatricula(resultadoMatricula.erro)
        )
      }

      const alunoBuscado = {
        id:
          resultadoMatricula?.aluno_id,

        numero_matricula:
          resultadoMatricula?.numero_matricula,
      }

      if (alunoBuscado.id) {
        const {
          error:
            errConfirmacaoWhatsApp,
        } =
          await supabase
            .functions
            .invoke(
              'enviar-confirmacao-matricula',
              {
                body: {
                  aluno_id:
                    alunoBuscado.id,
                },
              }
            )

        if (
          errConfirmacaoWhatsApp
        ) {
          console.error(
            'A matrícula foi concluída, mas não foi possível iniciar a confirmação pelo WhatsApp:',
            errConfirmacaoWhatsApp
          )
        }
      }

      setResultado({
        oficinas:
          Array.isArray(resultadoMatricula?.oficinas)
            ? resultadoMatricula.oficinas
            : oficinasSelecionadas,
        lista_espera:
          Array.isArray(resultadoMatricula?.lista_espera)
            ? resultadoMatricula.lista_espera
            : [],
        tipo:
          resultadoMatricula?.tipo ||
          form.tipo_matricula,
      })

      setNumeroMatricula(
        alunoBuscado
          .numero_matricula || ''
      )

      setEnviado(true)

      window.scrollTo(0, 0)
    } catch (err) {
      console.error(
        'Erro ao enviar matrícula:',
        err
      )

      if (
        err?.code === '23505'
      ) {
        setErroGeral(
          `Já existe uma matrícula ou rematrícula para este CPF no período ${periodoMatricula}.`
        )
      } else {
        setErroGeral(
          err?.message ||
          'Erro ao enviar matrícula. Tente novamente.'
        )
      }
    } finally {
      setLoading(false)
    }
  }

  const emFormulario =
    Boolean(situacao) &&
    (modo === 'novo' ||
      (modo === 'rematricula' && Boolean(cadastroEncontrado)))

  if (enviado) {
    const soListaEspera =
      !numeroMatricula &&
      (resultado?.lista_espera || []).length > 0

    const titulo = soListaEspera
      ? 'Você entrou na lista de espera'
      : resultado?.tipo === 'rematricula'
        ? 'Rematrícula confirmada!'
        : 'Matrícula enviada!'

    return (
      <div className="min-h-screen bg-mis-bg flex items-center justify-center p-4">
        <div className="w-full max-w-md text-center">
          <div
            className={`inline-flex items-center justify-center w-20 h-20 rounded-full mb-6 border ${
              soListaEspera
                ? 'bg-azul/15 border-azul/30'
                : 'bg-verde/20 border-verde/30'
            }`}
          >
            {soListaEspera ? (
              <Clock size={40} className="text-azul-dark" />
            ) : (
              <Check size={40} className="text-verde" />
            )}
          </div>

          <h1 className="text-2xl font-black text-mis-texto font-poppins mb-2">
            {titulo}
          </h1>

          <p className="text-mis-texto2 text-sm mb-6">
            {soListaEspera ? (
              <>
                As oficinas escolhidas estão lotadas. A escola vai entrar em contato
                com o responsável de{' '}
                <strong className="text-mis-texto">{form.nome}</strong>{' '}
                se abrir uma vaga.
              </>
            ) : (
              <>
                A matrícula de{' '}
                <strong className="text-mis-texto">{form.nome}</strong>{' '}
                para {periodoMatricula} foi registrada com sucesso.
              </>
            )}
          </p>

          {numeroMatricula && (
            <div className="mis-card mb-6">
              <p className="text-xs text-mis-texto2 mb-1 uppercase tracking-widest font-semibold">
                Número de Matrícula
              </p>

              <p className="text-2xl font-black text-amarelo-texto font-mono">
                {numeroMatricula}
              </p>

              <p className="text-xs text-mis-texto2 mt-2">
                Guarde este número para consultas futuras.
              </p>
            </div>
          )}

          {(resultado?.oficinas || []).length > 0 && (
            <div className="mis-card text-left mb-4">
              <p className="text-xs font-semibold text-mis-texto2 uppercase tracking-widest mb-3">
                Oficinas inscritas
              </p>

              <div className="flex flex-wrap gap-2">
                {resultado.oficinas.map(oficina => (
                  <span key={oficina} className="badge badge-amarelo">
                    {oficina}
                  </span>
                ))}
              </div>
            </div>
          )}

          {(resultado?.lista_espera || []).length > 0 && (
            <div className="mis-card text-left">
              <p className="text-xs font-semibold text-mis-texto2 uppercase tracking-widest mb-1">
                Lista de espera
              </p>

              <p className="text-xs text-mis-texto2 mb-3">
                Se abrir vaga, a escola avisa o responsável pelo telefone informado.
              </p>

              <div className="flex flex-wrap gap-2">
                {resultado.lista_espera.map(oficina => (
                  <span key={oficina} className="badge badge-azul">
                    {oficina}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-mis-bg py-8 px-4">
      <div className="max-w-lg mx-auto">

        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-14 h-14 bg-amarelo rounded-2xl mb-4">
            <Music
              size={28}
              className="text-white"
            />
          </div>

          <h1 className="text-2xl font-black text-mis-texto font-poppins">
            Made In Sertão
          </h1>

          <p className="text-mis-texto2 text-sm mt-1">
            Matrículas {periodoMatricula}
          </p>
        </div>

        {!situacao && (
          <div className="flex justify-center py-12">
            <div className="w-8 h-8 border-2 border-amarelo/30 border-t-amarelo rounded-full animate-spin" />
          </div>
        )}

        {situacao && modo === null && (
          <div className="space-y-4 animate-fade-in">
            {fase === 'em_breve' && (
              <div className="mis-card text-center">
                <Clock size={28} className="mx-auto text-amarelo-texto mb-3" />
                <h2 className="section-title mb-2">
                  As matrículas ainda não abriram
                </h2>
                <p className="text-sm text-mis-texto2">
                  Rematrícula (quem já é aluno): a partir de{' '}
                  <strong className="text-mis-texto">
                    {formatarDataBR(situacao.inicio_rematricula)}
                  </strong>
                  .<br />
                  Novos alunos: a partir de{' '}
                  <strong className="text-mis-texto">
                    {formatarDataBR(situacao.abertura_novos)}
                  </strong>
                  .
                </p>
              </div>
            )}

            {fase === 'encerrada' && (
              <div className="mis-card text-center">
                <AlertCircle size={28} className="mx-auto text-amarelo-texto mb-3" />
                <h2 className="section-title mb-2">
                  Matrículas encerradas
                </h2>
                <p className="text-sm text-mis-texto2">
                  As matrículas de {periodoMatricula} foram encerradas
                  {situacao.encerramento
                    ? ` em ${formatarDataBR(situacao.encerramento)}`
                    : ''}
                  . Procure a secretaria da escola.
                </p>
              </div>
            )}

            {veteranosLiberados && (
              <>
                <div className="mis-card">
                  <h2 className="section-title mb-1">
                    Você já é aluno da escola?
                  </h2>

                  <p className="text-xs text-mis-texto2 mb-4">
                    Escolha uma opção para começar.
                  </p>

                  <div className="space-y-3">
                    <button
                      type="button"
                      onClick={() => escolherModo('rematricula')}
                      className="w-full flex items-start gap-3 text-left px-4 py-4 rounded-xl border border-amarelo bg-amarelo/10 hover:bg-amarelo/15 transition-all"
                    >
                      <span className="w-9 h-9 rounded-lg bg-amarelo text-white flex items-center justify-center flex-shrink-0">
                        <RotateCcw size={18} />
                      </span>
                      <span>
                        <span className="block text-sm font-bold text-mis-texto">
                          Sim, quero me rematricular
                        </span>
                        <span className="block text-xs text-mis-texto2 mt-0.5">
                          Informe o CPF e a data de nascimento do aluno. Os dados
                          já vêm preenchidos, é só conferir.
                        </span>
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={!novosLiberados}
                      onClick={() => escolherModo('novo')}
                      className={`w-full flex items-start gap-3 text-left px-4 py-4 rounded-xl border transition-all ${
                        novosLiberados
                          ? 'border-mis-borda bg-mis-bg3 hover:border-amarelo/50'
                          : 'border-mis-borda bg-mis-bg3 opacity-60 cursor-not-allowed'
                      }`}
                    >
                      <span className="w-9 h-9 rounded-lg bg-azul/20 text-azul-dark flex items-center justify-center flex-shrink-0">
                        <Sparkles size={18} />
                      </span>
                      <span>
                        <span className="block text-sm font-bold text-mis-texto">
                          Não, é minha primeira vez
                        </span>
                        <span className="block text-xs text-mis-texto2 mt-0.5">
                          {novosLiberados
                            ? 'Preencha o cadastro completo do aluno.'
                            : `As matrículas para novos alunos abrem em ${formatarDataBR(situacao.abertura_novos)}.`}
                        </span>
                      </span>
                    </button>
                  </div>
                </div>

                {fase === 'veteranos' && (
                  <p className="text-xs text-center text-mis-texto2">
                    Semana de rematrícula: até{' '}
                    {formatarDataBR(situacao.abertura_novos)} só quem já é aluno
                    pode garantir a vaga.
                  </p>
                )}
              </>
            )}
          </div>
        )}

        {situacao && modo === 'rematricula' && !cadastroEncontrado && (
          <div className="space-y-4 animate-fade-in">
            <div className="mis-card">
              <h2 className="section-title mb-1 flex items-center gap-2">
                <span className="w-6 h-6 bg-amarelo/20 text-amarelo-texto rounded flex items-center justify-center">
                  <Search size={14} />
                </span>
                Encontrar o cadastro do aluno
              </h2>

              <p className="text-xs text-mis-texto2 mb-4">
                Use os dados do aluno (não do responsável).
              </p>

              <div className="space-y-4">
                <Input
                  label="Nome completo do aluno"
                  required
                  placeholder="Como está no cadastro da escola"
                  value={busca.nome}
                  onChange={e => setBuscaCampo('nome', e.target.value)}
                />

                <Input
                  label="CPF do aluno"
                  required
                  inputMode="numeric"
                  placeholder="000.000.000-00"
                  value={busca.cpf}
                  maxLength={14}
                  onChange={e => setBuscaCampo('cpf', mascaraCpf(e.target.value))}
                />

                <CamposNascimento
                  dia={busca.nascimento_dia}
                  mes={busca.nascimento_mes}
                  ano={busca.nascimento_ano}
                  onChange={setBuscaCampo}
                  idade={null}
                />

                {busca.erro && (
                  <div className="bg-red-100 border border-red-200 text-red-700 text-sm rounded-lg px-4 py-3 flex items-start gap-2">
                    <AlertCircle size={16} className="flex-shrink-0 mt-0.5" />
                    {busca.erro}
                  </div>
                )}
              </div>
            </div>

            <div className="flex gap-3">
              <button
                type="button"
                onClick={voltarAoInicio}
                className="btn-secondary flex items-center gap-2 px-5 py-3"
              >
                <ChevronLeft size={16} />
                Voltar
              </button>

              <button
                type="button"
                onClick={buscarCadastro}
                disabled={busca.buscando}
                className="btn-primary flex-1 flex items-center justify-center gap-2 py-3"
              >
                {busca.buscando ? (
                  <div className="w-5 h-5 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                ) : (
                  <>
                    Buscar cadastro
                    <ChevronRight size={16} />
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        {emFormulario && (
          <StepIndicator
            step={step}
            total={3}
          />
        )}

        {emFormulario && step === 1 && modo === 'rematricula' && (
          <div className="bg-verde/10 border border-verde/30 text-sm text-mis-texto rounded-lg px-4 py-3 mb-6 flex items-start gap-2">
            <Check size={16} className="text-verde flex-shrink-0 mt-0.5" />
            <span>
              Encontramos o cadastro de <strong>{form.nome}</strong>. Confira os
              dados, corrija o que mudou e escolha as oficinas de {periodoMatricula}.
            </span>
          </div>
        )}

        {emFormulario && step === 1 && (
          <div className="space-y-6 animate-fade-in">

            <div className="mis-card">
              <h2 className="section-title mb-4 flex items-center gap-2">
                <span className="w-6 h-6 bg-amarelo/20 text-amarelo-texto rounded flex items-center justify-center">
                  <User size={14} />
                </span>

                Dados do Aluno
              </h2>

              <div className="space-y-4">

                {modo !== 'rematricula' && (
                  <Input
                    label="Nome completo"
                    required
                    placeholder="Nome do aluno"
                    value={form.nome}
                    onChange={
                      e =>
                        set(
                          'nome',
                          e.target.value
                        )
                    }
                    error={erros.nome}
                  />
                )}

                {modo === 'rematricula' ? (
                  <div className="bg-mis-bg3 border border-mis-borda rounded-lg px-3 py-2.5 text-sm space-y-1">
                    <div className="flex justify-between gap-3">
                      <span className="text-mis-texto2">Aluno</span>
                      <span className="text-mis-texto font-medium text-right">{form.nome}</span>
                    </div>
                    <div className="flex justify-between gap-3">
                      <span className="text-mis-texto2">CPF</span>
                      <span className="text-mis-texto font-medium">{form.cpf}</span>
                    </div>
                    <div className="flex justify-between gap-3">
                      <span className="text-mis-texto2">Nascimento</span>
                      <span className="text-mis-texto font-medium">
                        {formatarData(dataNascimento)}
                        {idadeCalculada !== null && ` (${idadeCalculada} anos)`}
                      </span>
                    </div>
                    {erros.data_nascimento && (
                      <p className="text-red-700 text-xs">{erros.data_nascimento}</p>
                    )}
                  </div>
                ) : (
                  <CamposNascimento
                    dia={form.nascimento_dia}
                    mes={form.nascimento_mes}
                    ano={form.nascimento_ano}
                    onChange={set}
                    erro={erros.data_nascimento}
                    idade={dataNascimento ? idadeCalculada : null}
                  />
                )}

                {modo !== 'rematricula' && (
                  <Input
                    label="CPF"
                    required
                    placeholder="000.000.000-00"
                    inputMode="numeric"
                    maxLength={14}
                    value={form.cpf}
                    onChange={
                      e =>
                        set(
                          'cpf',
                          mascaraCpf(e.target.value)
                        )
                    }
                    error={erros.cpf}
                  />
                )}

                <Input
                  label="Telefone"
                  required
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
                  error={
                    erros.telefone
                  }
                />
              </div>
            </div>

            <div className="mis-card">
              <h2 className="section-title mb-1 flex items-center gap-2">
                <span className="w-6 h-6 bg-amarelo/20 text-amarelo-texto rounded flex items-center justify-center">
                  <Guitar size={14} />
                </span>

                Oficinas
              </h2>

              <p className="text-xs text-mis-texto2 mb-4">
                Selecione uma ou mais oficinas. Se uma oficina estiver lotada,
                você pode entrar na lista de espera.
              </p>

              {modo === 'rematricula' &&
                (cadastroEncontrado?.oficinas_anteriores || []).length > 0 && (
                  <p className="text-xs text-mis-texto2 mb-3">
                    No semestre anterior:{' '}
                    <strong className="text-mis-texto">
                      {cadastroEncontrado.oficinas_anteriores.join(', ')}
                    </strong>
                  </p>
                )}

              <div className="grid grid-cols-2 gap-2">
                {(situacao?.oficinas || []).map(oficina => {
                  const { lotada, texto } = situacaoVaga(oficina)
                  const marcada = lotada
                    ? form.lista_espera.includes(oficina.nome)
                    : form.oficinas.includes(oficina.nome)

                  const estilo = marcada
                    ? lotada
                      ? 'bg-azul/15 border-azul text-azul-dark'
                      : 'bg-amarelo/15 border-amarelo text-amarelo-texto'
                    : 'bg-mis-bg3 border-mis-borda text-mis-texto2 hover:border-amarelo/50'

                  const caixa = marcada
                    ? lotada
                      ? 'bg-azul border-azul'
                      : 'bg-amarelo border-amarelo'
                    : 'border-mis-borda'

                  return (
                    <button
                      key={oficina.nome}
                      type="button"
                      onClick={() => toggleOficina(oficina.nome, lotada)}
                      className={`flex items-start gap-2 px-3 py-2 rounded-lg text-xs font-medium text-left border transition-all duration-150 ${estilo}`}
                    >
                      <div
                        className={`w-4 h-4 mt-0.5 rounded border flex items-center justify-center flex-shrink-0 ${caixa}`}
                      >
                        {marcada && (
                          <Check size={10} className="text-white" />
                        )}
                      </div>

                      <span className="min-w-0">
                        <span className="block">{oficina.nome}</span>
                        {texto && (
                          <span
                            className={`block text-[10px] mt-0.5 ${
                              lotada ? 'text-red-700' : 'text-mis-texto2'
                            }`}
                          >
                            {lotada
                              ? marcada
                                ? 'Lotada · na lista de espera'
                                : 'Lotada · toque para lista de espera'
                              : texto}
                          </span>
                        )}
                      </span>
                    </button>
                  )
                })}
              </div>

              {erros.oficinas && (
                <p className="text-red-700 text-xs mt-2">
                  {erros.oficinas}
                </p>
              )}
            </div>

            <div className="mis-card">
              <h2 className="section-title mb-4">
                Informações Complementares
              </h2>

              <div className="space-y-4">

                <Select
                  label="Sexo"
                  required
                  value={form.sexo}
                  onChange={
                    e =>
                      set(
                        'sexo',
                        e.target.value
                      )
                  }
                  error={erros.sexo}
                >
                  <option value="">
                    Selecione
                  </option>
                  <option>Masculino</option>
                  <option>Feminino</option>
                  <option>Outro</option>
                </Select>

                <Select
                  label="Raça"
                  required
                  value={form.raca}
                  onChange={
                    e =>
                      set(
                        'raca',
                        e.target.value
                      )
                  }
                  error={erros.raca}
                >
                  <option value="">
                    Selecione
                  </option>
                  <option>Branca</option>
                  <option>Preta</option>
                  <option>Parda</option>
                  <option>Amarela</option>
                  <option>Indígena</option>
                  <option>Prefiro não informar</option>
                </Select>

                <Select
                  label="Religião"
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
                  <option>Católica</option>
                  <option>Evangélica</option>
                  <option>Espírita</option>
                  <option>Umbanda/Candomblé</option>
                  <option>Sem religião</option>
                  <option>Outra</option>
                </Select>

                <Select
                  label="Escola onde estuda"
                  required
                  value={form.escola}
                  onChange={
                    e =>
                      set(
                        'escola',
                        e.target.value
                      )
                  }
                  error={erros.escola}
                >
                  <option value="">
                    Selecione a escola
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
                </Select>

                <Select
                  label="Bairro onde mora"
                  required
                  value={form.bairro}
                  onChange={
                    e =>
                      set(
                        'bairro',
                        e.target.value
                      )
                  }
                  error={erros.bairro}
                >
                  <option value="">
                    Selecione o bairro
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
                </Select>

                <Select
                  label="Rede de Ensino"
                  required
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
                  error={
                    erros.rede_ensino
                  }
                >
                  <option value="">
                    Selecione
                  </option>
                  <option>Pública</option>
                  <option>Privada</option>
                  <option>Não estuda</option>
                </Select>

                <div>
                  <Label required>
                    PCD (Pessoa com Deficiência)?
                  </Label>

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
                            : 'Sim'}
                        </button>
                      )
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {emFormulario && step === 2 && (
          <div className="space-y-6 animate-fade-in">

            <div className="mis-card">
              <h2 className="section-title mb-4 flex items-center gap-2">
                <span className="w-6 h-6 bg-azul/20 text-azul-dark rounded flex items-center justify-center">
                  <Users size={14} />
                </span>

                Dados do Responsável
              </h2>

              <div className="space-y-4">

                <Input
                  label="Nome completo"
                  required
                  placeholder="Nome do responsável"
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
                  error={
                    erros.resp_nome
                  }
                />

                <Input
                  label="Telefone"
                  required
                  placeholder="(00) 00000-0000"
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
                  error={
                    erros.resp_telefone
                  }
                />

                <Input
                  label="E-mail"
                  type="email"
                  placeholder="email@exemplo.com (opcional)"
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
                  error={
                    erros.resp_email
                  }
                />

                <Input
                  label="Nº de Integrantes na Família"
                  type="number"
                  min="1"
                  max="20"
                  placeholder="Ex: 4"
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
                  error={
                    erros.integrantes_familia
                  }
                />

                <div>
                  <Label>
                    Programas Sociais
                  </Label>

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
                          className={`
                            flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-left
                            border transition-all duration-150
                            ${
                              form.programas_sociais.includes(
                                programa
                              )
                                ? 'bg-azul/15 border-azul text-azul-dark'
                                : 'bg-mis-bg3 border-mis-borda text-mis-texto2 hover:border-azul/50'
                            }
                          `}
                        >
                          <div
                            className={`w-4 h-4 rounded border flex items-center justify-center flex-shrink-0 ${
                              form.programas_sociais.includes(
                                programa
                              )
                                ? 'bg-azul border-azul'
                                : 'border-mis-borda'
                            }`}
                          >
                            {form.programas_sociais.includes(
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
          </div>
        )}

        {emFormulario && step === 3 && (
          <div className="space-y-4 animate-fade-in">

            <div className="mis-card">
              <h2 className="section-title mb-4">
                Revisão dos Dados
              </h2>

              <div className="space-y-2 text-sm">

                <div className="flex justify-between py-2 border-b border-mis-borda">
                  <span className="text-mis-texto2">
                    Aluno
                  </span>

                  <span className="text-mis-texto font-medium">
                    {form.nome}
                  </span>
                </div>

                <div className="flex justify-between py-2 border-b border-mis-borda">
                  <span className="text-mis-texto2">
                    Data de nascimento
                  </span>

                  <span className="text-mis-texto">
                    {formatarData(
                      dataNascimento
                    )}
                  </span>
                </div>

                <div className="flex justify-between py-2 border-b border-mis-borda">
                  <span className="text-mis-texto2">
                    Idade
                  </span>

                  <span className="text-mis-texto">
                    {idadeCalculada} anos
                  </span>
                </div>

                <div className="flex justify-between py-2 border-b border-mis-borda">
                  <span className="text-mis-texto2">
                    CPF
                  </span>

                  <span className="text-mis-texto">
                    {form.cpf}
                  </span>
                </div>

                <div className="flex justify-between py-2 border-b border-mis-borda">
                  <span className="text-mis-texto2">
                    Tipo
                  </span>

                  <span className="text-mis-texto">
                    {modo === 'rematricula'
                      ? 'Rematrícula'
                      : 'Matrícula (novo aluno)'}
                  </span>
                </div>

                <div className="flex justify-between py-2 border-b border-mis-borda">
                  <span className="text-mis-texto2">
                    Escola
                  </span>

                  <span className="text-mis-texto text-right max-w-[60%]">
                    {form.escola}
                  </span>
                </div>

                <div className="flex justify-between py-2 border-b border-mis-borda">
                  <span className="text-mis-texto2">
                    Bairro
                  </span>

                  <span className="text-mis-texto">
                    {form.bairro}
                  </span>
                </div>

                <div className="flex justify-between py-2 border-b border-mis-borda">
                  <span className="text-mis-texto2">
                    Responsável
                  </span>

                  <span className="text-mis-texto">
                    {form.resp_nome}
                  </span>
                </div>

                <div className="py-2">
                  <span className="text-mis-texto2 block mb-2">
                    Oficinas
                  </span>

                  <div className="flex flex-wrap gap-1">
                    {form.oficinas.length === 0 && (
                      <span className="text-xs text-mis-texto2">
                        Nenhuma com vaga
                      </span>
                    )}
                    {form.oficinas.map(
                      oficina => (
                        <span
                          key={oficina}
                          className="badge badge-amarelo"
                        >
                          {oficina}
                        </span>
                      )
                    )}
                  </div>

                  {form.lista_espera.length > 0 && (
                    <>
                      <span className="text-mis-texto2 block mt-3 mb-2">
                        Lista de espera
                      </span>

                      <div className="flex flex-wrap gap-1">
                        {form.lista_espera.map(oficina => (
                          <span
                            key={oficina}
                            className="badge badge-azul"
                          >
                            {oficina}
                          </span>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>

            <div className="mis-card border border-azul/20">

              <h3 className="text-sm font-bold text-mis-texto mb-2 flex items-center gap-2">
                <Users
                  size={16}
                  className="text-azul-dark"
                />

                Grupo de responsáveis
              </h3>

              <p className="text-xs text-mis-texto2 leading-relaxed mb-4">
                O responsável já participa do grupo oficial de responsáveis da Escola de Música?
              </p>

              <div className="grid grid-cols-2 gap-3">
                {[
                  {
                    valor: 'sim',
                    texto: 'Sim',
                  },
                  {
                    valor: 'nao',
                    texto: 'Não',
                  },
                ].map(
                  opcao => (
                    <button
                      key={
                        opcao.valor
                      }
                      type="button"
                      onClick={() =>
                        set(
                          'responsavel_no_grupo_whatsapp',
                          opcao.valor
                        )
                      }
                      className={`py-2.5 rounded-lg text-sm font-semibold border transition-all ${
                        form.responsavel_no_grupo_whatsapp ===
                        opcao.valor
                          ? 'bg-azul/15 border-azul text-azul-dark'
                          : 'bg-mis-bg3 border-mis-borda text-mis-texto2'
                      }`}
                    >
                      {opcao.texto}
                    </button>
                  )
                )}
              </div>

              {erros.responsavel_no_grupo_whatsapp && (
                <p className="text-red-700 text-xs mt-2">
                  {erros.responsavel_no_grupo_whatsapp}
                </p>
              )}
            </div>

            <div className="mis-card border border-amarelo/20">

              <h3 className="text-sm font-bold text-mis-texto mb-3 flex items-center gap-2">
                <AlertCircle
                  size={16}
                  className="text-amarelo-texto"
                />

                Termo de Uso de Imagem
              </h3>

              <p className="text-xs text-mis-texto2 leading-relaxed mb-4">
                Ao enviar esta matrícula, o responsável legal declara estar ciente e de acordo que a
                <strong className="text-mis-texto">
                  {' '}Escola de Música Made In Sertão
                </strong>{' '}
                poderá utilizar imagens e vídeos do(a) aluno(a) capturados durante as atividades do programa
                para fins de divulgação institucional em redes sociais, materiais gráficos, relatórios
                e demais canais de comunicação oficiais da escola, sem qualquer ônus. O responsável
                poderá revogar esta autorização a qualquer momento mediante solicitação formal à
                coordenação da escola.
              </p>

              <button
                type="button"
                onClick={() =>
                  setAceitouTermos(
                    !aceitouTermos
                  )
                }
                className={`
                  flex items-center gap-3 w-full text-left px-3 py-2 rounded-lg border transition-all
                  ${
                    aceitouTermos
                      ? 'bg-verde/10 border-verde/40'
                      : 'bg-mis-bg3 border-mis-borda'
                  }
                `}
              >
                <div
                  className={`w-5 h-5 rounded border flex items-center justify-center flex-shrink-0 ${
                    aceitouTermos
                      ? 'bg-verde border-verde'
                      : 'border-mis-borda'
                  }`}
                >
                  {aceitouTermos && (
                    <Check
                      size={12}
                      className="text-white"
                    />
                  )}
                </div>

                <span className="text-xs text-mis-texto">
                  Li e estou de acordo com o termo de uso de imagem.
                </span>
              </button>
            </div>

            {erroGeral && (
              <div className="bg-red-100 border border-red-200 text-red-700 text-sm rounded-lg px-4 py-3 flex items-center gap-2">
                <AlertCircle
                  size={16}
                />

                {erroGeral}
              </div>
            )}
          </div>
        )}

        {emFormulario && (
        <div className="flex gap-3 mt-6">

          <button
            type="button"
            onClick={voltar}
            className="btn-secondary flex items-center gap-2 px-5 py-3"
          >
            <ChevronLeft size={16} />
            Voltar
          </button>

          {step < 3 ? (
            <button
              type="button"
              onClick={avancar}
              className="btn-primary flex-1 flex items-center justify-center gap-2 py-3"
            >
              Próximo

              <ChevronRight size={16} />
            </button>
          ) : (
            <button
              type="button"
              onClick={enviar}
              disabled={loading}
              className="btn-primary flex-1 flex items-center justify-center gap-2 py-3"
            >
              {loading
                ? (
                  <div className="w-5 h-5 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                )
                : modo === 'rematricula'
                  ? 'Confirmar Rematrícula'
                  : 'Enviar Matrícula'
              }
            </button>
          )}
        </div>
        )}

        <p className="text-center text-xs text-mis-texto2 mt-6 pb-8">
          Made In Sertão — Escola de Música de Madalena © {anoMatricula}
        </p>
      </div>
    </div>
  )
}