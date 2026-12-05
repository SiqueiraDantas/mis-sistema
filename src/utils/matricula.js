// Regras da matrícula / rematrícula que não dependem de tela.
// Ficam aqui para poderem ser testadas (npm test).

// "2026-12-11" → "11/12/2026"
export function formatarDataBR(iso = '') {
  if (!iso) return '—'
  const [ano, mes, dia] = String(iso).slice(0, 10).split('-')
  if (!ano || !mes || !dia) return String(iso)
  return `${dia}/${mes}/${ano}`
}

// Texto de vagas de uma oficina, como vem de situacao_matricula_publica:
//   { nome, vagas, restantes }  (vagas/restantes = null → sem limite)
export function situacaoVaga(oficina) {
  if (!oficina || oficina.restantes === null || oficina.restantes === undefined) {
    return { lotada: false, texto: '' }
  }

  const restantes = Number(oficina.restantes)

  if (restantes <= 0) {
    return { lotada: true, texto: 'Lotada' }
  }

  return {
    lotada: false,
    texto: restantes === 1 ? 'Resta 1 vaga' : `Restam ${restantes} vagas`,
  }
}

const SEXO_POR_LETRA = { M: 'Masculino', F: 'Feminino', O: 'Outro' }

// Converte o cadastro devolvido por buscar_rematricula nos campos do formulário.
// oficinasDisponiveis: lista de situacao_matricula_publica (para pré-marcar só
// as oficinas que ainda existem e têm vaga).
export function formularioDaRematricula(resultado, cpfDigitado, oficinasDisponiveis = []) {
  const aluno = resultado?.aluno || {}
  const resp = resultado?.responsavel || {}
  const [ano = '', mes = '', dia = ''] = String(aluno.data_nascimento || '').slice(0, 10).split('-')

  const programas = Array.isArray(aluno.programa_social)
    ? aluno.programa_social.filter(Boolean)
    : aluno.programa_social
      ? [String(aluno.programa_social)]
      : []

  const disponiveis = new Map(oficinasDisponiveis.map(o => [o.nome, o]))
  const oficinas = (resultado?.oficinas_anteriores || []).filter(nome => {
    const oficina = disponiveis.get(nome)
    return oficina && !situacaoVaga(oficina).lotada
  })

  return {
    nome: aluno.nome || '',
    nascimento_dia: dia,
    nascimento_mes: mes,
    nascimento_ano: ano,
    cpf: cpfDigitado,
    telefone: aluno.telefone || '',
    sexo: SEXO_POR_LETRA[aluno.sexo] || '',
    raca: aluno.raca || '',
    religiao: aluno.religiao || '',
    escola: aluno.escola_origem || '',
    bairro: aluno.bairro || '',
    rede_ensino: aluno.rede_ensino || '',
    tipo_matricula: 'rematricula',
    pcd: aluno.pcd ? 'sim' : 'nao',
    oficinas,
    lista_espera: [],
    resp_nome: resp.nome || '',
    resp_telefone: resp.telefone || '',
    resp_email: resp.email || '',
    integrantes_familia:
      aluno.integrantes_familia === null || aluno.integrantes_familia === undefined
        ? ''
        : String(aluno.integrantes_familia),
    programas_sociais: programas,
    responsavel_no_grupo_whatsapp:
      resp.no_grupo_whatsapp === true ? 'sim' : resp.no_grupo_whatsapp === false ? 'nao' : '',
  }
}

// Mensagem para cada erro de buscar_rematricula
export function mensagemErroRematricula(codigo) {
  switch (codigo) {
    case 'nao_encontrado':
      return 'Não encontramos o cadastro. Confira o CPF, a data de nascimento e o nome completo do aluno (como está no cadastro da escola). Se o aluno nunca estudou na escola, escolha "É minha primeira vez". Se continuar, procure a secretaria.'
    case 'ja_matriculado':
      return 'Este aluno já está matriculado no novo período. Não precisa fazer de novo.'
    case 'muitas_tentativas':
      return 'Muitas tentativas com este CPF. Aguarde 1 hora ou procure a secretaria da escola.'
    case 'dados_invalidos':
      return 'Informe um CPF válido, a data de nascimento completa e o nome completo do aluno.'
    default:
      return 'Não foi possível buscar o cadastro agora. Tente de novo em instantes.'
  }
}

// Mesma regra do banco (fase_matricula), para mostrar na tela do diretor.
// Datas no formato AAAA-MM-DD.
export function faseMatricula(calendario, hojeISO) {
  if (!calendario?.inicio_rematricula || !calendario?.abertura_novos) {
    return 'sem_calendario'
  }
  if (hojeISO < calendario.inicio_rematricula) return 'em_breve'
  if (hojeISO < calendario.abertura_novos) return 'veteranos'
  if (calendario.encerramento && hojeISO > calendario.encerramento) return 'encerrada'
  return 'aberta'
}

export const NOME_FASE = {
  sem_calendario: 'Sem datas definidas (formulário aberto para todos)',
  em_breve: 'Ainda não abriu',
  veteranos: 'Semana dos veteranos (só rematrícula)',
  aberta: 'Aberta para todos',
  encerrada: 'Encerrada',
}

// "2027-01-05" + 7 → "2027-01-12"
export function somarDias(iso, dias) {
  if (!iso) return ''
  const [ano, mes, dia] = iso.split('-').map(Number)
  const data = new Date(ano, mes - 1, dia + dias)
  const m = String(data.getMonth() + 1).padStart(2, '0')
  const d = String(data.getDate()).padStart(2, '0')
  return `${data.getFullYear()}-${m}-${d}`
}

// Respostas de registrar_matricula_publica que vêm como { erro: '...' }
export function mensagemErroMatricula(codigo) {
  switch (codigo) {
    case 'nao_encontrado':
      return 'Não foi possível confirmar os dados do aluno. Confira o CPF, a data de nascimento e o nome completo. Se o problema continuar, procure a secretaria da escola.'
    case 'ja_matriculado':
      return 'Este aluno já está matriculado neste período. Não precisa enviar de novo.'
    case 'muitas_tentativas':
      return 'Muitas tentativas com este CPF. Aguarde 1 hora ou procure a secretaria da escola.'
    case 'limite_envios':
      return 'Muitas matrículas foram enviadas desta conexão na última hora. Tente mais tarde ou procure a secretaria da escola.'
    default:
      return 'Não foi possível enviar a matrícula agora. Tente de novo em instantes.'
  }
}

// Formata o CPF enquanto a pessoa digita: "52998224725" → "529.982.247-25"
export function mascaraCpf(valor = '') {
  const d = String(valor).replace(/\D/g, '').slice(0, 11)
  if (d.length <= 3) return d
  if (d.length <= 6) return `${d.slice(0, 3)}.${d.slice(3)}`
  if (d.length <= 9) return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6)}`
  return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`
}
