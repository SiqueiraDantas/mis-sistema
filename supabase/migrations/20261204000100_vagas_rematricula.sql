-- =====================================================================
-- PASSO 6 — Vagas por oficina, semana dos veteranos e lista de espera
-- Rode no Supabase: SQL Editor → New query → cole tudo → Run.
--
-- O que este arquivo faz:
--   1) Cada oficina ganha um número de vagas (vazio = sem limite).
--   2) Calendário de matrícula por período: semana só para veteranos,
--      depois abertura para alunos novos e, se quiser, data de encerramento.
--   3) Lista de espera para oficinas lotadas.
--   4) Rematrícula: a família informa CPF + data de nascimento e o
--      formulário já vem preenchido com o cadastro anterior.
--   5) A matrícula pública passa a respeitar vagas e calendário.
--
-- Pode rodar mais de uma vez sem problema.
-- Enquanto nenhum calendário for cadastrado, a matrícula continua aberta
-- como hoje (só passa a respeitar as vagas que você definir).
-- =====================================================================


-- ---------------------------------------------------------------------
-- 0) Quem é diretor/dev (usado nas regras de acesso abaixo)
-- ---------------------------------------------------------------------
create or replace function public.eh_diretor()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.perfil in ('diretor', 'dev')
  );
$$;

revoke all on function public.eh_diretor() from public, anon;
grant execute on function public.eh_diretor() to authenticated;


-- ---------------------------------------------------------------------
-- 1) Vagas por oficina
-- ---------------------------------------------------------------------
alter table public.oficinas
  add column if not exists vagas integer;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'oficinas_vagas_positivas'
  ) then
    alter table public.oficinas
      add constraint oficinas_vagas_positivas check (vagas is null or vagas >= 0);
  end if;
end;
$$;

-- Vaga ocupada = aluno ATIVO matriculado na oficina naquele período.
-- Se o diretor inativar um aluno (desistência), a vaga volta a ficar livre.
create or replace function public.vagas_ocupadas(p_oficina_id anyelement, p_periodo text)
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select count(distinct mo.aluno_id)::int
  from public.matriculas_oficinas mo
  join public.alunos a on a.id = mo.aluno_id
  where mo.oficina_id = p_oficina_id
    and mo.periodo_letivo = p_periodo
    and a.status = 'ativo';
$$;

revoke all on function public.vagas_ocupadas(anyelement, text) from public, anon, authenticated;


-- ---------------------------------------------------------------------
-- 2) Calendário de matrícula
-- ---------------------------------------------------------------------
create table if not exists public.calendario_matricula (
  periodo_letivo      text primary key check (periodo_letivo ~ '^\d{4}\.[12]$'),
  inicio_rematricula  date not null,
  abertura_novos      date not null,
  encerramento        date,
  atualizado_em       timestamptz not null default now(),
  check (abertura_novos >= inicio_rematricula),
  check (encerramento is null or encerramento >= abertura_novos)
);

alter table public.calendario_matricula enable row level security;
revoke all on table public.calendario_matricula from anon;

drop policy if exists calendario_matricula_leitura on public.calendario_matricula;
create policy calendario_matricula_leitura
  on public.calendario_matricula for select to authenticated
  using (true);

drop policy if exists calendario_matricula_diretor on public.calendario_matricula;
create policy calendario_matricula_diretor
  on public.calendario_matricula for all to authenticated
  using (public.eh_diretor())
  with check (public.eh_diretor());


-- Fase de um período numa data:
--   'sem_calendario' | 'em_breve' | 'veteranos' | 'aberta' | 'encerrada'
create or replace function public.fase_matricula(p_periodo text, p_hoje date)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (
      select case
        when p_hoje < c.inicio_rematricula then 'em_breve'
        when p_hoje < c.abertura_novos then 'veteranos'
        when c.encerramento is not null and p_hoje > c.encerramento then 'encerrada'
        else 'aberta'
      end
      from public.calendario_matricula c
      where c.periodo_letivo = p_periodo
    ),
    'sem_calendario'
  );
$$;

revoke all on function public.fase_matricula(text, date) from public, anon, authenticated;


-- ---------------------------------------------------------------------
-- 3) Lista de espera
--    (os tipos das colunas seguem os ids das tabelas que já existem)
-- ---------------------------------------------------------------------
do $$
declare
  v_tipo_oficina text;
  v_tipo_aluno   text;
begin
  select format_type(atttypid, atttypmod) into v_tipo_oficina
  from pg_attribute where attrelid = 'public.oficinas'::regclass and attname = 'id';

  select format_type(atttypid, atttypmod) into v_tipo_aluno
  from pg_attribute where attrelid = 'public.alunos'::regclass and attname = 'id';

  execute format($f$
    create table if not exists public.lista_espera (
      id                    uuid primary key default gen_random_uuid(),
      periodo_letivo        text not null,
      oficina_id            %s not null references public.oficinas(id) on delete cascade,
      aluno_id              %s references public.alunos(id) on delete set null,
      nome_aluno            text not null,
      cpf                   text,
      data_nascimento       date,
      nome_responsavel      text,
      telefone_responsavel  text,
      status                text not null default 'aguardando'
                            check (status in ('aguardando', 'chamado', 'matriculado', 'desistiu')),
      observacao            text,
      criado_em             timestamptz not null default now(),
      atualizado_em         timestamptz not null default now()
    )
  $f$, v_tipo_oficina, v_tipo_aluno);
end;
$$;

create unique index if not exists lista_espera_unica
  on public.lista_espera (periodo_letivo, oficina_id, cpf);

create index if not exists lista_espera_periodo_idx
  on public.lista_espera (periodo_letivo, oficina_id, criado_em);

alter table public.lista_espera enable row level security;
revoke all on table public.lista_espera from anon;

drop policy if exists lista_espera_diretor on public.lista_espera;
create policy lista_espera_diretor
  on public.lista_espera for all to authenticated
  using (public.eh_diretor())
  with check (public.eh_diretor());


-- ---------------------------------------------------------------------
-- 4) Situação da matrícula para o formulário público
--    Diz qual período está com matrícula, em que fase está e quantas
--    vagas restam em cada oficina. Não mostra nenhum dado pessoal.
-- ---------------------------------------------------------------------
create or replace function public.situacao_matricula_publica(p_periodo_padrao text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_hoje    date := (now() at time zone 'America/Fortaleza')::date;
  c         public.calendario_matricula%rowtype;
  v_periodo text;
  v_fase    text;
begin
  -- O primeiro período que ainda não encerrou
  select * into c
  from public.calendario_matricula
  where coalesce(encerramento, 'infinity'::date) >= v_hoje
  order by periodo_letivo
  limit 1;

  if found then
    v_periodo := c.periodo_letivo;
    v_fase := public.fase_matricula(v_periodo, v_hoje);
  else
    if p_periodo_padrao is null or p_periodo_padrao !~ '^\d{4}\.[12]$' then
      raise exception 'Período letivo inválido.';
    end if;

    -- Nenhum calendário em andamento: se já houve um para este período
    -- (ou um mais novo), a matrícula está encerrada; senão, segue aberta
    -- como antes ('sem_calendario').
    select * into c
    from public.calendario_matricula
    where periodo_letivo >= p_periodo_padrao
    order by periodo_letivo desc
    limit 1;

    v_periodo := coalesce(c.periodo_letivo, p_periodo_padrao);
    v_fase := public.fase_matricula(v_periodo, v_hoje);
  end if;

  return jsonb_build_object(
    'periodo', v_periodo,
    'fase', v_fase,
    'hoje', v_hoje,
    'inicio_rematricula', c.inicio_rematricula,
    'abertura_novos', c.abertura_novos,
    'encerramento', c.encerramento,
    'oficinas', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'nome', x.nome,
          'vagas', x.vagas,
          'restantes', case when x.vagas is null then null
                            else greatest(x.vagas - x.ocupadas, 0) end
        )
        order by x.nome
      )
      from (
        select o.nome, o.vagas, public.vagas_ocupadas(o.id, v_periodo) as ocupadas
        from public.oficinas o
        where coalesce(o.ativo, true)
      ) x
    ), '[]'::jsonb)
  );
end;
$$;

revoke all on function public.situacao_matricula_publica(text) from public;
grant execute on function public.situacao_matricula_publica(text) to anon, authenticated;


-- ---------------------------------------------------------------------
-- 5) Buscar cadastro para rematrícula (CPF + data de nascimento)
--    • Só devolve os dados se CPF E data de nascimento conferirem.
--    • Mesma resposta para "CPF não existe" e "data errada" (ninguém
--      descobre se um CPF estuda na escola).
--    • Depois de 5 erros em 1 hora para o mesmo CPF, bloqueia por 1 hora.
-- ---------------------------------------------------------------------
-- CPF com 11 dígitos e dígitos verificadores corretos
create or replace function public.cpf_valido(p text)
returns boolean
language plpgsql
immutable
set search_path = public
as $$
declare
  d int[];
  s int;
  r int;
begin
  if p is null or p !~ '^\d{11}$' or p ~ '^(\d)\1{10}$' then
    return false;
  end if;

  d := array(select substr(p, i, 1)::int from generate_series(1, 11) as i);

  s := 0;
  for i in 1..9 loop s := s + d[i] * (11 - i); end loop;
  r := (s * 10) % 11;
  if r = 10 then r := 0; end if;
  if r <> d[10] then return false; end if;

  s := 0;
  for i in 1..10 loop s := s + d[i] * (12 - i); end loop;
  r := (s * 10) % 11;
  if r = 10 then r := 0; end if;
  return r = d[11];
end;
$$;

grant execute on function public.cpf_valido(text) to anon, authenticated;

-- Endereço de quem chamou a API (quando o Supabase informa; senão, vazio)
create or replace function public.ip_requisicao()
returns text
language sql
stable
set search_path = public
as $$
  select nullif(trim(split_part(coalesce(
    nullif(current_setting('request.headers', true), '')::json ->> 'x-forwarded-for', ''
  ), ',', 1)), '');
$$;

revoke all on function public.ip_requisicao() from public, anon, authenticated;

-- Envios de matrícula pública por endereço (limite anti-abuso)
create table if not exists public.envios_matricula (
  id        bigserial primary key,
  ip        text not null,
  criado_em timestamptz not null default now()
);

create index if not exists envios_matricula_ip_idx
  on public.envios_matricula (ip, criado_em);

alter table public.envios_matricula enable row level security;
revoke all on table public.envios_matricula from anon, authenticated;


create table if not exists public.tentativas_rematricula (
  id        bigserial primary key,
  cpf       text not null,
  criado_em timestamptz not null default now()
);

create index if not exists tentativas_rematricula_cpf_idx
  on public.tentativas_rematricula (cpf, criado_em);

alter table public.tentativas_rematricula enable row level security;
revoke all on table public.tentativas_rematricula from anon, authenticated;


create or replace function public.buscar_rematricula(
  p_cpf             text,
  p_data_nascimento date,
  p_periodo         text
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
  if not public.cpf_valido(v_cpf) or p_data_nascimento is null then
    return jsonb_build_object('erro', 'dados_invalidos');
  end if;

  -- limpeza de tentativas antigas
  delete from public.tentativas_rematricula where criado_em < now() - interval '7 days';

  select count(*) into v_erros
  from public.tentativas_rematricula
  where cpf = v_cpf and criado_em > now() - interval '1 hour';

  if v_erros >= 5 then
    return jsonb_build_object('erro', 'muitas_tentativas');
  end if;

  -- cadastro mais recente desse CPF em outro período
  select * into a
  from public.alunos
  where regexp_replace(coalesce(cpf, ''), '\D', '', 'g') = v_cpf
    and periodo_letivo is distinct from p_periodo
  order by periodo_letivo desc nulls last, numero_matricula desc nulls last
  limit 1;

  if not found or a.data_nascimento is distinct from p_data_nascimento then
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
      'data_nascimento', a.data_nascimento,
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

revoke all on function public.buscar_rematricula(text, date, text) from public;
grant execute on function public.buscar_rematricula(text, date, text) to anon, authenticated;


-- ---------------------------------------------------------------------
-- 6) Matrícula pública com vagas, calendário e lista de espera
--    Substitui a versão do PASSO 1 (mesmo nome; ganhou p_lista_espera).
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
  -- CPF existente com outra data de nascimento, ou CPF desconhecido na
  -- semana dos veteranos.
  if (v_tem_anterior and v_anterior.data_nascimento is distinct from a.data_nascimento)
     or (v_tem_atual and v_atual.data_nascimento is distinct from a.data_nascimento)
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


-- ---------------------------------------------------------------------
-- 7) Para a tela "Matrículas" do diretor
-- ---------------------------------------------------------------------
create or replace function public.resumo_vagas(p_periodo text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.eh_diretor() then
    raise exception 'Apenas a direção pode ver este resumo.';
  end if;

  return coalesce((
    select jsonb_agg(
      jsonb_build_object(
        'id', o.id,
        'nome', o.nome,
        'vagas', o.vagas,
        'ocupadas', public.vagas_ocupadas(o.id, p_periodo),
        'aguardando', (
          select count(*) from public.lista_espera le
          where le.oficina_id = o.id
            and le.periodo_letivo = p_periodo
            and le.status = 'aguardando'
        )
      )
      order by o.nome
    )
    from public.oficinas o
    where coalesce(o.ativo, true)
  ), '[]'::jsonb);
end;
$$;

revoke all on function public.resumo_vagas(text) from public, anon;
grant execute on function public.resumo_vagas(text) to authenticated;


create or replace function public.definir_vagas_oficina(p_oficina_id text, p_vagas integer)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.eh_diretor() then
    raise exception 'Apenas a direção pode alterar as vagas.';
  end if;

  if p_vagas is not null and p_vagas < 0 then
    raise exception 'O número de vagas não pode ser negativo.';
  end if;

  update public.oficinas
  set vagas = p_vagas
  where id::text = p_oficina_id;

  if not found then
    raise exception 'Oficina não encontrada.';
  end if;
end;
$$;

revoke all on function public.definir_vagas_oficina(text, integer) from public, anon;
grant execute on function public.definir_vagas_oficina(text, integer) to authenticated;
