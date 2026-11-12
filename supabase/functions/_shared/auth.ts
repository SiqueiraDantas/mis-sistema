import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2'

/**
 * CORS: defina a variável ALLOWED_ORIGINS no Supabase (Edge Functions → Secrets)
 * com os domínios do sistema separados por vírgula, por exemplo:
 *   ALLOWED_ORIGINS=https://sistema.madeinsertao.org,http://localhost:5173
 * Sem a variável, qualquer origem é aceita (a proteção real é o login abaixo).
 */
export function corsHeaders(req: Request): Record<string, string> {
  const permitidas = (Deno.env.get('ALLOWED_ORIGINS') || '')
    .split(',')
    .map(s => s.trim())
    .filter(Boolean)

  const origem = req.headers.get('origin') || ''

  const allowOrigin =
    permitidas.length === 0
      ? '*'
      : permitidas.includes(origem)
        ? origem
        : permitidas[0]

  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Headers':
      'authorization, x-client-info, apikey, content-type, x-supabase-client',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Expose-Headers': 'content-disposition',
    Vary: 'Origin',
  }
}

export function jsonResponse(
  req: Request,
  body: unknown,
  status = 200,
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(req), 'Content-Type': 'application/json' },
  })
}

export function adminClient(): SupabaseClient {
  return createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    { auth: { persistSession: false } },
  )
}

export type Autenticado = {
  ok: true
  userId: string
  perfil: string
  admin: SupabaseClient
}

export type NaoAutenticado = {
  ok: false
  response: Response
}

/**
 * Confere o token do usuário logado e o perfil na tabela `profiles`.
 * A chave pública (anon) NÃO é aceita: é preciso estar logado.
 */
export async function autenticar(
  req: Request,
  perfisPermitidos: string[],
): Promise<Autenticado | NaoAutenticado> {
  const header = req.headers.get('authorization') || ''
  const token = header.replace(/^Bearer\s+/i, '').trim()

  if (!token) {
    return {
      ok: false,
      response: jsonResponse(req, { erro: 'Login necessário.' }, 401),
    }
  }

  const admin = adminClient()

  const { data: userData, error: userError } = await admin.auth.getUser(token)

  if (userError || !userData?.user) {
    return {
      ok: false,
      response: jsonResponse(req, { erro: 'Sessão inválida ou expirada. Entre novamente.' }, 401),
    }
  }

  const { data: perfilData } = await admin
    .from('profiles')
    .select('perfil')
    .eq('id', userData.user.id)
    .maybeSingle()

  const perfil = String(perfilData?.perfil || '').toLowerCase().trim()

  const permitidos = perfisPermitidos.map(p => p.toLowerCase())

  if (!perfil || (!permitidos.includes(perfil) && perfil !== 'dev')) {
    return {
      ok: false,
      response: jsonResponse(req, { erro: 'Sem permissão para esta ação.' }, 403),
    }
  }

  return { ok: true, userId: userData.user.id, perfil, admin }
}

/**
 * Professores só podem acessar as próprias turmas. Diretor e dev acessam todas.
 */
export async function podeAcessarTurma(
  auth: Autenticado,
  turmaId: string,
): Promise<boolean> {
  if (auth.perfil === 'diretor' || auth.perfil === 'dev') return true

  const { data } = await auth.admin
    .from('turmas')
    .select('professor_id')
    .eq('id', turmaId)
    .maybeSingle()

  return data?.professor_id === auth.userId
}

/**
 * Busca todas as linhas de uma consulta, de 1000 em 1000
 * (o Supabase devolve no máximo 1000 por chamada).
 */
export async function buscarTodas<T>(
  montarConsulta: () => { range: (de: number, ate: number) => PromiseLike<{ data: T[] | null; error: unknown }> },
  tamanhoPagina = 1000,
): Promise<T[]> {
  const todas: T[] = []
  let inicio = 0

  while (true) {
    const { data, error } = await montarConsulta().range(inicio, inicio + tamanhoPagina - 1)
    if (error) throw error
    const pagina = data || []
    todas.push(...pagina)
    if (pagina.length < tamanhoPagina) break
    inicio += tamanhoPagina
  }

  return todas
}
