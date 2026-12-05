-- =====================================================================
-- PASSO 7 — Rematrícula para cadastros antigos sem data de nascimento
-- Rode no Supabase: SQL Editor → New query → cole tudo → Run.
--
-- Os cadastros de 2026.1 e quase todos de 2026.2 não têm data de
-- nascimento. Regra nova para confirmar quem é o aluno (além do CPF):
--   • cadastro antigo COM data de nascimento → a data precisa conferir;
--   • cadastro antigo SEM data de nascimento → o NOME COMPLETO precisa
--     conferir (sem diferença de maiúsculas, acentos ou espaços).
-- A data informada pela família fica gravada no novo período, então a
-- partir da próxima rematrícula vale a data.
-- Pode rodar mais de uma vez. Precisa do Passo 6 antes.
-- =====================================================================


-- "  José  da SILVA " → "jose da silva"
create or replace function public.normalizar_nome(p text)
returns text
language sql
immutable
set search_path = public
as $$
  select nullif(trim(regexp_replace(
    translate(
      lower(coalesce(p, '')),
      'áàâãäéèêëíìîïóòôõöúùûüçñ',
      'aaaaaeeeeiiiiooooouuuucn'
    ),
    '[^a-z0-9]+', ' ', 'g'
  )), '');
$$;

revoke all on function public.normalizar_nome(text) from public, anon, authenticated;


-- Confere a identidade contra um cadastro existente
create or replace function public.confere_identidade(
  p_nasc_cadastro date,
  p_nome_cadastro text,
  p_nasc_informada date,
  p_nome_informado text
)
returns boolean
language sql
immutable
set search_path = public
as $$
  select case
    when p_nasc_cadastro is not null then p_nasc_cadastro = p_nasc_informada
    else public.normalizar_nome(p_nome_cadastro) is not null
         and public.normalizar_nome(p_nome_cadastro) = public.normalizar_nome(p_nome_informado)
  end;
$$;

revoke all on function public.confere_identidade(date, text, date, text) from public, anon, authenticated;


-- ---------------------------------------------------------------------
-- Busca da rematrícula: agora recebe também o nome completo
-- ---------------------------------------------------------------------
drop function if exists public.buscar_rematricula(text, date, text);

create or replace function public.buscar_rematricula(
  p_cpf             text,
  p_data_nascimento date,
  p_periodo         text,
  p_nome            text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_cpf    text := regexp_replace(coalesce(p_cpf, ''), '\D', '', 'g');
  v_erros  int;
  a        public.alunos%rowtype;
  r        public.responsaveis%rowtype;
begin
  if not public.cpf_valido(v_cpf) or p_data_nascimento is null
     or public.normalizar_nome(p_nome) is null then
    return jsonb_build_object('erro', 'dados_invalidos');
  end if;

  delete from public.tentativas_rematricula where criado_em < now() - interval '7 days';

  select count(*) into v_erros
  from public.tentativas_rematricula
  where cpf = v_cpf and criado_em > now() - interval '1 hour';

  if v_erros >= 5 then
    return jsonb_build_object('erro', 'muitas_tentativas');
  end if;

  select * into a
  from public.alunos
  where regexp_replace(coalesce(cpf, ''), '\D', '', 'g') = v_cpf
    and periodo_letivo is distinct from p_periodo
  order by periodo_letivo desc nulls last, numero_matricula desc nulls last
  limit 1;

  if not found or not public.confere_identidade(a.data_nascimento, a.nome, p_data_nascimento, p_nome) then
    insert into public.tentativas_rematricula (cpf) values (v_cpf);
    return jsonb_build_object('erro', 'nao_encontrado');
  end if;

  if exists (
    select 1 from public.alunos
    where regexp_replace(coalesce(cpf, ''), '\D', '', 'g') = v_cpf
      and periodo_letivo = p_periodo
  ) then
    return jsonb_build_object('erro', 'ja_matriculado');
  end if;

  select * into r
  from public.responsaveis
  where aluno_id = a.id
  limit 1;

  return jsonb_build_object(
    'aluno', jsonb_build_object(
      'nome', a.nome,
      'telefone', a.telefone,
      -- cadastro antigo sem data: usa a data que a família informou
      'data_nascimento', coalesce(a.data_nascimento, p_data_nascimento),
      'sexo', a.sexo,
      'raca', a.raca,
      'religiao', a.religiao,
      'bairro', a.bairro,
      'rede_ensino', a.rede_ensino,
      'escola_origem', a.escola_origem,
      'programa_social', to_jsonb(a.programa_social),
      'integrantes_familia', a.integrantes_familia,
      'pcd', a.pcd,
      'periodo_anterior', a.periodo_letivo
    ),
    'responsavel', jsonb_build_object(
      'nome', r.nome,
      'telefone', r.telefone,
      'email', r.email,
      'no_grupo_whatsapp', r.no_grupo_whatsapp
    ),
    'oficinas_anteriores', coalesce((
      select jsonb_agg(distinct o.nome)
      from public.matriculas_oficinas mo
      join public.oficinas o on o.id = mo.oficina_id
      where mo.aluno_id = a.id
    ), '[]'::jsonb)
  );
end;
$$;

revoke all on function public.buscar_rematricula(text, date, text, text) from public;
grant execute on function public.buscar_rematricula(text, date, text, text) to anon, authenticated;


-- ---------------------------------------------------------------------
-- Matrícula pública: mesma regra de identidade
-- ---------------------------------------------------------------------
drop function if exists public.registrar_matricula_publica(jsonb, jsonb, text[], text);

create or replace function public.registrar_matricula_publica(
  p_aluno        jsonb,
  p_responsavel  jsonb,
  p_oficinas     text[],
  p_periodo      text,
  p_lista_espera text[] default '{}'
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_hoje       date := (now() at time zone 'America/Fortaleza')::date;
  v_ano        int;
  v_fase       text;
  c            public.calendario_matricula%rowtype;
  a            public.alunos%rowtype;
  r            public.responsaveis%rowtype;
  v_anterior   public.alunos%rowtype;
  v_tem_anterior boolean := false;
  v_atual      public.alunos%rowtype;
  v_tem_atual  boolean := false;
  v_ip         text;
  v_cpf        text;
  v_tipo       text;
  v_pedidas    text[];
  v_com_vaga   text[] := '{}';
  v_lotadas    text[] := '{}';
  v_of         record;
  v_aluno_id   public.alunos.id%type;
  v_numero     text;
  v_faltando   text;
begin
  if p_periodo is null or p_periodo !~ '^\d{4}\.[12]$' then
    raise exception 'Período letivo inválido.';
  end if;
  v_ano := split_part(p_periodo, '.', 1)::int;

  a := jsonb_populate_record(null::public.alunos, p_aluno);
  r := jsonb_populate_record(null::public.responsaveis, p_responsavel);
  v_cpf := regexp_replace(coalesce(a.cpf, ''), '\D', '', 'g');

  if coalesce(trim(a.nome), '') = '' then
    raise exception 'Informe o nome do aluno.';
  end if;

  if coalesce(trim(r.nome), '') = '' then
    raise exception 'Informe o nome do responsável.';
  end if;

  if not public.cpf_valido(v_cpf) then
    raise exception 'Informe um CPF válido do aluno.';
  end if;

  if a.data_nascimento is null then
    raise exception 'Informe a data de nascimento do aluno.';
  end if;

  v_pedidas := array(
    select distinct x
    from unnest(coalesce(p_oficinas, '{}') || coalesce(p_lista_espera, '{}')) as x
    where coalesce(trim(x), '') <> ''
  );

  if array_length(v_pedidas, 1) is null then
    raise exception 'Selecione pelo menos uma oficina.';
  end if;

  -- Oficinas são conferidas ANTES de qualquer coisa que dependa do CPF,
  -- para que a resposta não revele nada sobre o cadastro.
  select string_agg(nome_pedido, ', ')
    into v_faltando
  from unnest(v_pedidas) as nome_pedido
  where not exists (
    select 1 from public.oficinas o
    where o.nome = nome_pedido and coalesce(o.ativo, true)
  );

  if v_faltando is not null then
    raise exception 'Algumas oficinas não foram encontradas: %', v_faltando;
  end if;

  -- ── Calendário ──────────────────────────────────────────────────
  v_fase := public.fase_matricula(p_periodo, v_hoje);
  select * into c from public.calendario_matricula where periodo_letivo = p_periodo;

  if v_fase = 'sem_calendario' and exists (
    select 1 from public.calendario_matricula
    where coalesce(encerramento, 'infinity'::date) >= v_hoje
       or periodo_letivo > p_periodo
  ) then
    raise exception 'As matrículas não estão abertas para o período %. Atualize a página e tente de novo.', p_periodo;
  end if;

  if v_fase = 'em_breve' then
    raise exception 'As matrículas de % começam em %.', p_periodo, to_char(c.inicio_rematricula, 'DD/MM/YYYY');
  end if;

  if v_fase = 'encerrada' then
    raise exception 'As matrículas de % foram encerradas em %.', p_periodo, to_char(c.encerramento, 'DD/MM/YYYY');
  end if;

  -- ── Limites anti-abuso (respostas normais, para os registros valerem) ──
  v_ip := public.ip_requisicao();

  delete from public.envios_matricula where criado_em < now() - interval '7 days';

  if v_ip is not null and (
    select count(*) from public.envios_matricula
    where ip = v_ip and criado_em > now() - interval '1 hour'
  ) >= 20 then
    return jsonb_build_object('erro', 'limite_envios');
  end if;

  if (
    select count(*) from public.tentativas_rematricula
    where cpf = v_cpf and criado_em > now() - interval '1 hour'
  ) >= 5 then
    return jsonb_build_object('erro', 'muitas_tentativas');
  end if;

  -- ── Cadastro anterior e cadastro neste período ──────────────────
  select * into v_anterior
  from public.alunos
  where regexp_replace(coalesce(cpf, ''), '\D', '', 'g') = v_cpf
    and periodo_letivo is distinct from p_periodo
  order by periodo_letivo desc nulls last, numero_matricula desc nulls last
  limit 1;
  v_tem_anterior := found;

  select * into v_atual
  from public.alunos
  where regexp_replace(coalesce(cpf, ''), '\D', '', 'g') = v_cpf
    and periodo_letivo = p_periodo
  limit 1;
  v_tem_atual := found;

  -- Mesma resposta (e mesma contagem de tentativas) que buscar_rematricula:
  -- CPF existente cujos dados não conferem (data de nascimento, ou nome
  -- completo quando o cadastro antigo não tem data), ou CPF desconhecido
  -- na semana dos veteranos.
  if (v_tem_anterior and not public.confere_identidade(v_anterior.data_nascimento, v_anterior.nome, a.data_nascimento, a.nome))
     or (v_tem_atual and not public.confere_identidade(v_atual.data_nascimento, v_atual.nome, a.data_nascimento, a.nome))
     or (v_fase = 'veteranos' and not v_tem_anterior) then
    insert into public.tentativas_rematricula (cpf) values (v_cpf);
    return jsonb_build_object('erro', 'nao_encontrado');
  end if;

  if v_tem_atual then
    return jsonb_build_object('erro', 'ja_matriculado');
  end if;

  v_tipo := case when v_tem_anterior then 'rematricula' else 'matricula' end;

  -- ── Vagas ───────────────────────────────────────────────────────
  -- Trava as oficinas pedidas: duas famílias ao mesmo tempo não pegam
  -- a última vaga juntas.
  for v_of in
    select o.id, o.nome, o.vagas
    from public.oficinas o
    where o.nome = any (v_pedidas)
    order by o.nome
    for update
  loop
    if v_of.vagas is null or public.vagas_ocupadas(v_of.id, p_periodo) < v_of.vagas then
      v_com_vaga := v_com_vaga || v_of.nome;
    else
      v_lotadas := v_lotadas || v_of.nome;
    end if;
  end loop;

  -- ── Grava ───────────────────────────────────────────────────────
  if array_length(v_com_vaga, 1) is not null then
    v_numero := public.gerar_numero_matricula(v_tipo, v_ano);

    insert into public.alunos (
      numero_matricula, tipo, nome, cpf, telefone, idade, data_nascimento,
      sexo, raca, religiao, bairro, rede_ensino, escola_origem,
      programa_social, integrantes_familia, pcd,
      status, ano_letivo, periodo_letivo,
      aceite_uso_imagem, aceite_uso_imagem_em, versao_termo_imagem
    ) values (
      v_numero, v_tipo, trim(a.nome), v_cpf, a.telefone, a.idade, a.data_nascimento,
      a.sexo, a.raca, a.religiao, a.bairro, a.rede_ensino, a.escola_origem,
      a.programa_social, a.integrantes_familia, coalesce(a.pcd, false),
      'ativo', v_ano, p_periodo,
      coalesce(a.aceite_uso_imagem, false), now(), a.versao_termo_imagem
    )
    returning id into v_aluno_id;

    insert into public.responsaveis (
      aluno_id, nome, telefone, email, no_grupo_whatsapp, whatsapp_status
    ) values (
      v_aluno_id, trim(r.nome), r.telefone, lower(nullif(trim(r.email), '')),
      coalesce(r.no_grupo_whatsapp, false), 'pendente'
    );

    insert into public.matriculas_oficinas (aluno_id, oficina_id, ano_letivo, periodo_letivo)
    select v_aluno_id, o.id, v_ano, p_periodo
    from public.oficinas o
    where o.nome = any (v_com_vaga);
  end if;

  if array_length(v_lotadas, 1) is not null then
    insert into public.lista_espera (
      periodo_letivo, oficina_id, aluno_id, nome_aluno, cpf, data_nascimento,
      nome_responsavel, telefone_responsavel
    )
    select p_periodo, o.id, v_aluno_id, trim(a.nome), v_cpf, a.data_nascimento,
           trim(r.nome), r.telefone
    from public.oficinas o
    where o.nome = any (v_lotadas)
    on conflict (periodo_letivo, oficina_id, cpf) do nothing;
  end if;

  if v_ip is not null then
    insert into public.envios_matricula (ip) values (v_ip);
  end if;

  return jsonb_build_object(
    'aluno_id', v_aluno_id,
    'numero_matricula', v_numero,
    'tipo', v_tipo,
    'oficinas', to_jsonb(v_com_vaga),
    'lista_espera', to_jsonb(v_lotadas)
  );
end;
$$;

revoke all on function public.registrar_matricula_publica(jsonb, jsonb, text[], text, text[]) from public;

-- Um CPF por período (trava no banco). Se já houver repetidos, a trava não
-- é criada e aparece um aviso com os CPFs para corrigir à mão.
do $$
declare
  v_repetidos text;
begin
  select string_agg(format('%s em %s', c, p), '; ')
    into v_repetidos
  from (
    select regexp_replace(cpf, '\D', '', 'g') as c, periodo_letivo as p
    from public.alunos
    where coalesce(regexp_replace(cpf, '\D', '', 'g'), '') <> ''
    group by 1, 2
    having count(*) > 1
  ) d;

  if v_repetidos is null then
    create unique index if not exists alunos_cpf_periodo_unico
      on public.alunos ((regexp_replace(cpf, '\D', '', 'g')), periodo_letivo)
      where coalesce(regexp_replace(cpf, '\D', '', 'g'), '') <> '';
  else
    raise notice 'ATENÇÃO: CPFs repetidos no mesmo período: %. Corrija e rode este arquivo de novo.', v_repetidos;
  end if;
end;
$$;
grant execute on function public.registrar_matricula_publica(jsonb, jsonb, text[], text, text[]) to anon, authenticated;
