import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  CalendarCheck,
  Users,
  Clock,
  Save,
  Trash2,
  AlertCircle,
  MessageCircle,
  RefreshCw,
} from 'lucide-react'
import { supabase } from '../../services/supabase'
import { useDialogo } from '../../components/ui/Dialogos'
import { PERIODO_ATUAL, proximoPeriodo } from '../../config/periodo'
import { hojeLocalISO } from '../../utils/datas'
import {
  NOME_FASE,
  faseMatricula,
  formatarDataBR,
  somarDias,
} from '../../utils/matricula'

const STATUS_ESPERA = [
  { valor: 'aguardando', nome: 'Aguardando' },
  { valor: 'chamado', nome: 'Chamado' },
  { valor: 'matriculado', nome: 'Matriculado' },
  { valor: 'desistiu', nome: 'Desistiu' },
]

const COR_STATUS = {
  aguardando: 'badge-amarelo',
  chamado: 'badge-azul',
  matriculado: 'badge-verde',
  desistiu: 'badge-gray',
}

const COR_FASE = {
  sem_calendario: 'badge-gray',
  em_breve: 'badge-azul',
  veteranos: 'badge-amarelo',
  aberta: 'badge-verde',
  encerrada: 'badge-red',
}

function linkWhatsApp(telefone = '') {
  const digitos = String(telefone).replace(/\D/g, '')
  if (digitos.length < 10) return null
  return `https://wa.me/55${digitos}`
}

function CampoData({ label, ajuda, value, onChange }) {
  return (
    <label className="block">
      <span className="block text-xs font-semibold uppercase tracking-widest text-mis-texto2 mb-1.5">
        {label}
      </span>
      <input
        type="date"
        value={value}
        onChange={e => onChange(e.target.value)}
        className="w-full bg-mis-bg3 border border-mis-borda text-mis-texto rounded-lg px-3 py-2.5 text-sm outline-none focus:border-amarelo"
      />
      {ajuda && <span className="block text-[11px] text-mis-texto2 mt-1">{ajuda}</span>}
    </label>
  )
}

export default function GestaoMatriculas() {
  const { avisar, confirmar } = useDialogo()

  const periodos = useMemo(() => {
    const proximo = proximoPeriodo(PERIODO_ATUAL)
    return proximo ? [proximo, PERIODO_ATUAL] : [PERIODO_ATUAL]
  }, [])

  const [periodo, setPeriodo] = useState(periodos[0])
  const [carregando, setCarregando] = useState(true)
  const [erroBanco, setErroBanco] = useState('')

  const [calendarioSalvo, setCalendarioSalvo] = useState(null)
  const [datas, setDatas] = useState({ inicio: '', abertura: '', encerramento: '' })
  const [salvandoDatas, setSalvandoDatas] = useState(false)

  const [oficinas, setOficinas] = useState([])
  const [vagasEditadas, setVagasEditadas] = useState({})
  const [salvandoVaga, setSalvandoVaga] = useState(null)

  const [lista, setLista] = useState([])
  const [mostrarTodos, setMostrarTodos] = useState(false)

  const carregar = useCallback(async () => {
    setCarregando(true)
    setErroBanco('')

    const [cal, resumo, espera] = await Promise.all([
      supabase
        .from('calendario_matricula')
        .select('*')
        .eq('periodo_letivo', periodo)
        .maybeSingle(),
      supabase.rpc('resumo_vagas', { p_periodo: periodo }),
      supabase
        .from('lista_espera')
        .select('id, oficina_id, nome_aluno, nome_responsavel, telefone_responsavel, status, criado_em, aluno_id, oficinas(nome)')
        .eq('periodo_letivo', periodo)
        .order('criado_em'),
    ])

    const erro = cal.error || resumo.error || espera.error
    if (erro) {
      console.error('Erro ao carregar matrículas:', erro)
      setErroBanco(
        'Não foi possível carregar os dados. Confira se o arquivo do Passo 6 (vagas e rematrícula) já foi rodado no Supabase.'
      )
      setCarregando(false)
      return
    }

    setCalendarioSalvo(cal.data || null)
    setDatas({
      inicio: cal.data?.inicio_rematricula || '',
      abertura: cal.data?.abertura_novos || '',
      encerramento: cal.data?.encerramento || '',
    })
    setOficinas(resumo.data || [])
    setVagasEditadas({})
    setLista(espera.data || [])
    setCarregando(false)
  }, [periodo])

  useEffect(() => {
    carregar()
  }, [carregar])

  const fase = faseMatricula(calendarioSalvo, hojeLocalISO())

  // ── Calendário ────────────────────────────────────────────────
  function mudarInicio(valor) {
    setDatas(d => ({
      ...d,
      inicio: valor,
      // sugestão: 1 semana para os veteranos
      abertura: d.abertura && d.abertura >= valor ? d.abertura : somarDias(valor, 7),
    }))
  }

  async function salvarDatas() {
    if (!datas.inicio || !datas.abertura) {
      avisar('Preencha o início da rematrícula e a abertura para novos alunos.', 'erro')
      return
    }
    if (datas.abertura < datas.inicio) {
      avisar('A abertura para novos alunos não pode ser antes do início da rematrícula.', 'erro')
      return
    }
    if (datas.encerramento && datas.encerramento < datas.abertura) {
      avisar('O encerramento não pode ser antes da abertura para novos alunos.', 'erro')
      return
    }

    setSalvandoDatas(true)
    const { error } = await supabase.from('calendario_matricula').upsert({
      periodo_letivo: periodo,
      inicio_rematricula: datas.inicio,
      abertura_novos: datas.abertura,
      encerramento: datas.encerramento || null,
      atualizado_em: new Date().toISOString(),
    })
    setSalvandoDatas(false)

    if (error) {
      console.error(error)
      avisar('Não foi possível salvar as datas.', 'erro')
      return
    }

    avisar('Datas salvas.', 'sucesso')
    carregar()
  }

  async function apagarDatas() {
    const ok = await confirmar(
      `Apagar as datas de ${periodo}? O formulário volta a aceitar matrículas de todos, sem semana dos veteranos.`,
      { titulo: 'Apagar datas', textoConfirmar: 'Apagar datas', perigo: true }
    )
    if (!ok) return

    const { error } = await supabase
      .from('calendario_matricula')
      .delete()
      .eq('periodo_letivo', periodo)

    if (error) {
      avisar('Não foi possível apagar as datas.', 'erro')
      return
    }
    avisar('Datas apagadas.', 'sucesso')
    carregar()
  }

  // ── Vagas ─────────────────────────────────────────────────────
  async function salvarVaga(oficina) {
    const texto = String(vagasEditadas[oficina.id] ?? '').trim()
    const vagas = texto === '' ? null : Number(texto)

    if (vagas !== null && (!Number.isInteger(vagas) || vagas < 0)) {
      avisar('Informe um número inteiro de vagas, ou deixe vazio para "sem limite".', 'erro')
      return
    }

    if (vagas !== null && vagas < oficina.ocupadas) {
      const ok = await confirmar(
        `${oficina.nome} já tem ${oficina.ocupadas} alunos neste período. Com ${vagas} vagas, ninguém sai da oficina, mas novas matrículas ficam bloqueadas. Continuar?`,
        { titulo: 'Menos vagas que alunos', textoConfirmar: 'Salvar mesmo assim' }
      )
      if (!ok) return
    }

    setSalvandoVaga(oficina.id)
    const { error } = await supabase.rpc('definir_vagas_oficina', {
      p_oficina_id: String(oficina.id),
      p_vagas: vagas,
    })
    setSalvandoVaga(null)

    if (error) {
      console.error(error)
      avisar('Não foi possível salvar as vagas.', 'erro')
      return
    }

    avisar(`Vagas de ${oficina.nome} salvas.`, 'sucesso')
    carregar()
  }

  // ── Lista de espera ───────────────────────────────────────────
  async function mudarStatus(item, status) {
    const { error } = await supabase
      .from('lista_espera')
      .update({ status, atualizado_em: new Date().toISOString() })
      .eq('id', item.id)

    if (error) {
      avisar('Não foi possível mudar a situação.', 'erro')
      return
    }

    setLista(l => l.map(x => (x.id === item.id ? { ...x, status } : x)))
  }

  const listaPorOficina = useMemo(() => {
    const grupos = new Map()
    for (const item of lista) {
      const nome = item.oficinas?.nome || 'Oficina'
      if (!grupos.has(nome)) grupos.set(nome, [])
      grupos.get(nome).push(item)
    }

    return [...grupos.entries()]
      .sort(([a], [b]) => a.localeCompare(b, 'pt-BR'))
      .map(([nome, itens]) => {
        let posicao = 0
        const comPosicao = itens.map(item => ({
          ...item,
          posicao: item.status === 'aguardando' ? ++posicao : null,
        }))
        return {
          nome,
          itens: mostrarTodos
            ? comPosicao
            : comPosicao.filter(i => i.status === 'aguardando' || i.status === 'chamado'),
        }
      })
      .filter(g => g.itens.length > 0)
  }, [lista, mostrarTodos])

  const totais = useMemo(() => ({
    ocupadas: oficinas.reduce((s, o) => s + (o.ocupadas || 0), 0),
    vagas: oficinas.every(o => o.vagas !== null)
      ? oficinas.reduce((s, o) => s + (o.vagas || 0), 0)
      : null,
    aguardando: lista.filter(i => i.status === 'aguardando').length,
  }), [oficinas, lista])

  return (
    <div className="animate-fade-in space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="page-title">Matrículas</h1>
          <p className="text-mis-texto2 text-sm mt-1">
            Datas, vagas por oficina e lista de espera
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={periodo}
            onChange={e => setPeriodo(e.target.value)}
            className="bg-white border border-mis-borda text-mis-texto rounded-lg px-3 py-2 text-sm"
          >
            {periodos.map(p => (
              <option key={p} value={p}>
                Período {p}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={carregar}
            className="btn-secondary p-2.5"
            title="Atualizar"
            aria-label="Atualizar"
          >
            <RefreshCw size={16} />
          </button>
        </div>
      </div>

      {erroBanco && (
        <div className="bg-red-100 border border-red-200 text-red-700 text-sm rounded-lg px-4 py-3 flex items-start gap-2">
          <AlertCircle size={16} className="flex-shrink-0 mt-0.5" />
          {erroBanco}
        </div>
      )}

      {carregando && !erroBanco && (
        <div className="flex justify-center py-16">
          <div className="w-8 h-8 border-2 border-amarelo/30 border-t-amarelo rounded-full animate-spin" />
        </div>
      )}

      {!carregando && !erroBanco && (
        <>
          {/* Resumo */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="mis-card">
              <p className="text-xs text-mis-texto2 uppercase tracking-widest font-semibold">Situação</p>
              <span className={`${COR_FASE[fase]} mt-2`}>{NOME_FASE[fase]}</span>
            </div>
            <div className="mis-card">
              <p className="text-xs text-mis-texto2 uppercase tracking-widest font-semibold">Vagas ocupadas</p>
              <p className="text-2xl font-black text-mis-texto mt-1">
                {totais.ocupadas}
                {totais.vagas !== null && (
                  <span className="text-base font-semibold text-mis-texto2"> / {totais.vagas}</span>
                )}
              </p>
            </div>
            <div className="mis-card">
              <p className="text-xs text-mis-texto2 uppercase tracking-widest font-semibold">Na lista de espera</p>
              <p className="text-2xl font-black text-mis-texto mt-1">{totais.aguardando}</p>
            </div>
          </div>

          {/* Datas */}
          <div className="mis-card">
            <h2 className="section-title mb-1 flex items-center gap-2">
              <CalendarCheck size={18} className="text-amarelo-texto" />
              Datas da matrícula de {periodo}
            </h2>
            <p className="text-xs text-mis-texto2 mb-4">
              Na semana dos veteranos, só quem já é aluno consegue se rematricular. Depois, as vagas
              que sobrarem abrem para alunos novos.
            </p>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <CampoData
                label="Início da rematrícula"
                ajuda="Começa a semana dos veteranos"
                value={datas.inicio}
                onChange={mudarInicio}
              />
              <CampoData
                label="Abertura para novos"
                ajuda="Veteranos e novos alunos"
                value={datas.abertura}
                onChange={v => setDatas(d => ({ ...d, abertura: v }))}
              />
              <CampoData
                label="Encerramento (opcional)"
                ajuda="Depois deste dia o formulário fecha"
                value={datas.encerramento}
                onChange={v => setDatas(d => ({ ...d, encerramento: v }))}
              />
            </div>

            <div className="flex flex-wrap gap-2 mt-4">
              <button
                type="button"
                onClick={salvarDatas}
                disabled={salvandoDatas}
                className="btn-primary flex items-center gap-2"
              >
                <Save size={15} />
                {salvandoDatas ? 'Salvando…' : 'Salvar datas'}
              </button>

              {calendarioSalvo && (
                <button type="button" onClick={apagarDatas} className="btn-danger flex items-center gap-2">
                  <Trash2 size={15} />
                  Apagar datas
                </button>
              )}
            </div>
          </div>

          {/* Vagas */}
          <div className="mis-card p-0 overflow-hidden">
            <div className="px-5 pt-5 pb-3">
              <h2 className="section-title mb-1 flex items-center gap-2">
                <Users size={18} className="text-azul-dark" />
                Vagas por oficina
              </h2>
              <p className="text-xs text-mis-texto2">
                Deixe vazio para não ter limite. Conta como vaga ocupada o aluno ativo matriculado na
                oficina neste período; se um aluno for inativado, a vaga volta a ficar livre.
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px]">
                <thead>
                  <tr>
                    <th className="table-header">Oficina</th>
                    <th className="table-header w-36">Vagas</th>
                    <th className="table-header">Ocupadas</th>
                    <th className="table-header">Restam</th>
                    <th className="table-header">Espera</th>
                  </tr>
                </thead>
                <tbody>
                  {oficinas.map(o => {
                    const editando = Object.prototype.hasOwnProperty.call(vagasEditadas, o.id)
                    const valor = editando ? vagasEditadas[o.id] : o.vagas ?? ''
                    const restam = o.vagas === null ? null : Math.max(o.vagas - o.ocupadas, 0)

                    return (
                      <tr key={o.id}>
                        <td className="table-cell font-medium">{o.nome}</td>
                        <td className="table-cell">
                          <div className="flex items-center gap-1.5">
                            <input
                              type="number"
                              min="0"
                              inputMode="numeric"
                              placeholder="Sem limite"
                              aria-label={`Vagas de ${o.nome}`}
                              value={valor}
                              onChange={e =>
                                setVagasEditadas(v => ({ ...v, [o.id]: e.target.value }))
                              }
                              onKeyDown={e => {
                                if (e.key === 'Enter' && editando) salvarVaga(o)
                              }}
                              className="w-32 bg-mis-bg3 border border-mis-borda rounded-lg px-2 py-1.5 text-sm outline-none focus:border-amarelo"
                            />
                            {editando && (
                              <button
                                type="button"
                                onClick={() => salvarVaga(o)}
                                disabled={salvandoVaga === o.id}
                                className="p-1.5 rounded-lg bg-amarelo text-white"
                                title="Salvar"
                                aria-label={`Salvar vagas de ${o.nome}`}
                              >
                                <Save size={14} />
                              </button>
                            )}
                          </div>
                        </td>
                        <td className="table-cell">{o.ocupadas}</td>
                        <td className="table-cell">
                          {restam === null ? (
                            <span className="text-mis-texto2">—</span>
                          ) : restam === 0 ? (
                            <span className="badge-red">Lotada</span>
                          ) : (
                            restam
                          )}
                        </td>
                        <td className="table-cell">
                          {o.aguardando > 0 ? <span className="badge-amarelo">{o.aguardando}</span> : '—'}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Lista de espera */}
          <div className="mis-card">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
              <h2 className="section-title flex items-center gap-2">
                <Clock size={18} className="text-marrom" />
                Lista de espera
              </h2>

              <label className="flex items-center gap-2 text-xs text-mis-texto2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={mostrarTodos}
                  onChange={e => setMostrarTodos(e.target.checked)}
                />
                Mostrar também matriculados e desistentes
              </label>
            </div>

            <p className="text-xs text-mis-texto2 mb-4">
              Quando abrir uma vaga, chame o primeiro da fila e marque "Chamado". Depois de
              matricular o aluno pela tela Alunos, marque "Matriculado".
            </p>

            {listaPorOficina.length === 0 ? (
              <p className="text-sm text-mis-texto2 py-6 text-center">Ninguém na lista de espera.</p>
            ) : (
              <div className="space-y-5">
                {listaPorOficina.map(grupo => (
                  <div key={grupo.nome}>
                    <p className="text-xs font-semibold uppercase tracking-widest text-mis-texto2 mb-2">
                      {grupo.nome}
                    </p>

                    <div className="divide-y divide-mis-borda border border-mis-borda rounded-lg">
                      {grupo.itens.map(item => {
                        const whatsapp = linkWhatsApp(item.telefone_responsavel)
                        return (
                          <div key={item.id} className="flex flex-wrap items-center gap-3 px-3 py-2.5">
                            <span className="w-7 text-center text-sm font-bold text-mis-texto2">
                              {item.posicao ? `${item.posicao}º` : ''}
                            </span>

                            <div className="flex-1 min-w-[180px]">
                              <p className="text-sm font-medium text-mis-texto">
                                {item.nome_aluno}
                                {item.aluno_id && (
                                  <span className="badge-verde ml-2">já é aluno em outra oficina</span>
                                )}
                              </p>
                              <p className="text-xs text-mis-texto2">
                                {item.nome_responsavel || 'Responsável'} ·{' '}
                                {item.telefone_responsavel || 'sem telefone'} · entrou em{' '}
                                {formatarDataBR(item.criado_em)}
                              </p>
                            </div>

                            {whatsapp && (
                              <a
                                href={whatsapp}
                                target="_blank"
                                rel="noreferrer"
                                className="btn-secondary flex items-center gap-1.5 text-xs px-3 py-1.5"
                              >
                                <MessageCircle size={14} />
                                WhatsApp
                              </a>
                            )}

                            <select
                              value={item.status}
                              onChange={e => mudarStatus(item, e.target.value)}
                              aria-label={`Situação de ${item.nome_aluno}`}
                              className={`${COR_STATUS[item.status]} border-0 cursor-pointer py-1`}
                            >
                              {STATUS_ESPERA.map(s => (
                                <option key={s.valor} value={s.valor}>
                                  {s.nome}
                                </option>
                              ))}
                            </select>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  )
}
