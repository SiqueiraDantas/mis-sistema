// Envia pelo WhatsApp Business da escola (API oficial da Meta) a confirmação
// de matrícula ou rematrícula para o responsável.
//
//   • Responsável que marcou "já estou no grupo"  → só a confirmação
//   • Responsável que NÃO está no grupo            → confirmação + link do grupo
//
// Quem chama:
//   • o formulário público, logo depois da matrícula (sem login): só funciona
//     para matrícula feita nos últimos 15 minutos e ainda não enviada;
//   • o diretor, pelo botão "reenviar" da tela Alunos (com login).
//
// Segredos (Supabase → Edge Functions → Secrets):
//   WHATSAPP_TOKEN            token de acesso permanente da Meta
//   WHATSAPP_PHONE_NUMBER_ID  "Phone number ID" do número da escola
//   WHATSAPP_LINK_GRUPO_SEDE      link de convite do grupo da Sede (https://chat.whatsapp.com/...)
//   WHATSAPP_LINK_GRUPO_MACAOCA   link de convite do grupo de Macaoca
//     (oficina com "(Macaoca)" no nome → grupo de Macaoca; as outras → Sede;
//      aluno nas duas → recebe os dois links)
//   WHATSAPP_LINK_GRUPO       (antigo) usado como Sede se o de cima não existir
//   WHATSAPP_CONTATO_ESCOLA   (opcional) como os pais falam com a escola; padrão: "grupo ou fale com a Vall ou o Siqueira Júnior"
//   WHATSAPP_TEMPLATE         (opcional) padrão: confirmacao_matricula
//   WHATSAPP_TEMPLATE_GRUPO   (opcional) padrão: confirmacao_matricula_com_grupo
//   WHATSAPP_TEMPLATE_IDIOMA  (opcional) padrão: pt_BR
//   WHATSAPP_API_VERSION      (opcional) padrão: v23.0

import { adminClient, autenticar, corsHeaders, jsonResponse } from '../_shared/auth.ts'

const JANELA_MINUTOS = 15

// Parâmetros de modelo não podem ter quebra de linha, tab nem muitos espaços
function limpar(texto: unknown, limite = 300): string {
  const t = String(texto ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim()
  return t.length > limite ? `${t.slice(0, limite - 1)}…` : t
}

function primeiroNome(nome: unknown): string {
  return limpar(nome).split(' ')[0] || 'responsável'
}

// "(88) 99999-0000" → "5588999990000"
export function telefoneWhatsApp(telefone: unknown): string | null {
  const d = String(telefone ?? '').replace(/\D/g, '')
  if (d.length === 10 || d.length === 11) return `55${d}`
  if ((d.length === 12 || d.length === 13) && d.startsWith('55')) return d
  return null
}

async function chamadaDoDiretor(req: Request): Promise<boolean> {
  const token = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '').trim()
  if (!token) return false
  // A chave pública do site também vem como Bearer: só conta se for um login de verdade
  const auth = await autenticar(req, ['diretor'])
  return auth.ok
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders(req) })
  }

  if (req.method !== 'POST') {
    return jsonResponse(req, { erro: 'Método não permitido.' }, 405)
  }

  const token = Deno.env.get('WHATSAPP_TOKEN')
  const phoneNumberId = Deno.env.get('WHATSAPP_PHONE_NUMBER_ID')
  const linkSede = (Deno.env.get('WHATSAPP_LINK_GRUPO_SEDE') || Deno.env.get('WHATSAPP_LINK_GRUPO') || '').trim()
  const linkMacaoca = (Deno.env.get('WHATSAPP_LINK_GRUPO_MACAOCA') || '').trim()
  const contatoEscola = limpar(Deno.env.get('WHATSAPP_CONTATO_ESCOLA') || 'grupo ou fale com a Vall ou o Siqueira Júnior', 60)
  const modelo = Deno.env.get('WHATSAPP_TEMPLATE') || 'confirmacao_matricula'
  const modeloGrupo = Deno.env.get('WHATSAPP_TEMPLATE_GRUPO') || 'confirmacao_matricula_com_grupo'
  const idioma = Deno.env.get('WHATSAPP_TEMPLATE_IDIOMA') || 'pt_BR'
  const versao = Deno.env.get('WHATSAPP_API_VERSION') || 'v23.0'

  if (!token || !phoneNumberId) {
    return jsonResponse(req, { erro: 'WhatsApp não configurado (faltam os segredos da Meta).' }, 503)
  }

  let alunoId = ''
  try {
    const body = await req.json()
    alunoId = String(body?.aluno_id || '').trim()
  } catch {
    // corpo inválido
  }

  if (!/^[\w-]{1,64}$/.test(alunoId)) {
    return jsonResponse(req, { erro: 'aluno_id inválido.' }, 400)
  }

  const admin = adminClient()
  const ehDiretor = await chamadaDoDiretor(req)

  const { data: aluno, error: erroAluno } = await admin
    .from('alunos')
    .select('id, nome, tipo, periodo_letivo, numero_matricula, created_at')
    .eq('id', alunoId)
    .maybeSingle()

  if (erroAluno || !aluno) {
    return jsonResponse(req, { erro: 'Matrícula não encontrada.' }, 404)
  }

  const { data: resp } = await admin
    .from('responsaveis')
    .select('id, nome, telefone, no_grupo_whatsapp, whatsapp_status')
    .eq('aluno_id', alunoId)
    .limit(1)
    .maybeSingle()

  if (!resp) {
    return jsonResponse(req, { erro: 'Responsável não encontrado.' }, 404)
  }

  // Sem login: só a matrícula que acabou de ser feita, e uma única vez
  if (!ehDiretor) {
    const criadoEm = new Date(aluno.created_at || 0).getTime()
    const recente = Date.now() - criadoEm < JANELA_MINUTOS * 60 * 1000
    if (!recente || resp.whatsapp_status !== 'pendente') {
      return jsonResponse(req, { erro: 'Envio não permitido.' }, 403)
    }
  }

  const telefone = telefoneWhatsApp(resp.telefone)

  if (!telefone) {
    await admin.from('responsaveis').update({ whatsapp_status: 'falhou' }).eq('id', resp.id)
    return jsonResponse(req, { erro: 'Telefone do responsável inválido.' }, 422)
  }

  // Trava contra envio duplicado: só segue quem conseguir mudar o status
  const statusAntes = resp.whatsapp_status
  const { data: travado } = await admin
    .from('responsaveis')
    .update({ whatsapp_status: 'enviado' })
    .eq('id', resp.id)
    .eq('whatsapp_status', statusAntes ?? 'pendente')
    .select('id')

  if (!travado || travado.length === 0) {
    return jsonResponse(req, { ok: true, ja_enviado: true })
  }

  const { data: vinculos } = await admin
    .from('matriculas_oficinas')
    .select('oficinas (nome)')
    .eq('aluno_id', alunoId)

  const listaOficinas: string[] = [
    ...new Set(
      (vinculos || [])
        // deno-lint-ignore no-explicit-any
        .map((v: any) => String(v?.oficinas?.nome || ''))
        .filter(Boolean),
    ),
  ]
  const oficinas = listaOficinas.join(', ')

  // Qual grupo: oficina com "Macaoca" no nome → Macaoca; as outras → Sede
  const temMacaoca = listaOficinas.some(n => /macaoca/i.test(n))
  const temSede = listaOficinas.length === 0 || listaOficinas.some(n => !/macaoca/i.test(n))
  const links: string[] = []
  if (temSede && linkSede) links.push(temMacaoca && linkMacaoca ? `Sede ${linkSede}` : linkSede)
  if (temMacaoca && linkMacaoca) links.push(temSede && linkSede ? `Macaoca ${linkMacaoca}` : linkMacaoca)
  if (links.length === 0 && (linkSede || linkMacaoca)) links.push(linkSede || linkMacaoca)
  const linkGrupo = links.join(' e ')

  const tipo = aluno.tipo === 'rematricula' ? 'rematrícula' : 'matrícula'
  const mandarLink = resp.no_grupo_whatsapp !== true && linkGrupo !== ''

  const parametros = [
    primeiroNome(resp.nome),
    tipo,
    limpar(aluno.nome, 120),
    limpar(aluno.periodo_letivo, 20),
    limpar(oficinas || 'a confirmar', 300),
    limpar(aluno.numero_matricula || '—', 40),
    ...(mandarLink ? [linkGrupo] : []),
    contatoEscola,
  ].map(text => ({ type: 'text', text }))

  const corpo = {
    messaging_product: 'whatsapp',
    to: telefone,
    type: 'template',
    template: {
      name: mandarLink ? modeloGrupo : modelo,
      language: { code: idioma },
      components: [{ type: 'body', parameters: parametros }],
    },
  }

  try {
    const r = await fetch(`https://graph.facebook.com/${versao}/${phoneNumberId}/messages`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(corpo),
    })

    const resposta = await r.json().catch(() => ({}))

    if (!r.ok) {
      console.error('Meta recusou o envio:', JSON.stringify(resposta?.error || resposta))
      await admin.from('responsaveis').update({ whatsapp_status: 'falhou' }).eq('id', resp.id)
      return jsonResponse(req, { erro: 'O WhatsApp recusou o envio.' }, 502)
    }

    return jsonResponse(req, { ok: true, com_link_grupo: mandarLink })
  } catch (e) {
    console.error('Erro ao chamar o WhatsApp:', e)
    await admin.from('responsaveis').update({ whatsapp_status: 'falhou' }).eq('id', resp.id)
    return jsonResponse(req, { erro: 'Não foi possível falar com o WhatsApp.' }, 502)
  }
})
