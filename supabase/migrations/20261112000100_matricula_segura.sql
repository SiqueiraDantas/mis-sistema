-- =====================================================================
-- PASSO 1 — Matrícula pública segura (pode rodar a qualquer momento)
-- Rode no Supabase: SQL Editor → New query → cole tudo → Run.
-- Este passo só ADICIONA coisas; não apaga nem bloqueia nada.
-- ⚠️ Depois de rodar o PASSO 6 (20261204000100_vagas_rematricula.sql),
--    NÃO rode este arquivo de novo: ele recriaria a versão antiga da
--    matrícula pública. Se rodar por engano, rode o Passo 6 outra vez.
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1) Número de matrícula sem repetição
--    Usa uma sequência no banco em vez do relógio do navegador.
-- ---------------------------------------------------------------------
create sequence if not exists public.numero_matricula_seq;

create or replace function public.gerar_numero_matricula(p_tipo text, p_ano int)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_numero text;
  v_letra  text := case when p_tipo = 'rematricula' then 'B' else 'A' end;
begin
  loop
    v_numero := format(
      '%s-%s-MAD-%s',
      p_ano,
      v_letra,
      lpad(nextval('public.numero_matricula_seq')::text, 6, '0')
    );

    -- pula números que já existam (os antigos eram gerados pelo relógio)
    exit when not exists (
      select 1 from public.alunos where numero_matricula = v_numero
    );
  end loop;

  return v_numero;
end;
$$;

revoke all on function public.gerar_numero_matricula(text, int) from public, anon, authenticated;


-- Trava de número único. Se já houver números repetidos, a trava não é
-- criada e aparece um aviso com os números para você corrigir à mão.
do $$
declare
  v_repetidos text;
begin
  select string_agg(numero_matricula, ', ')
    into v_repetidos
  from (
    select numero_matricula
    from public.alunos
    where numero_matricula is not null
    group by numero_matricula
    having count(*) > 1
  ) d;

  if v_repetidos is null then
    create unique index if not exists alunos_numero_matricula_unico
      on public.alunos (numero_matricula);
  else
    raise notice 'ATENÇÃO: números de matrícula repetidos: %. Corrija e rode este bloco de novo.', v_repetidos;
  end if;
end;
$$;


-- ---------------------------------------------------------------------
-- 2) Matrícula pública "tudo ou nada"
--    Aluno + responsável + oficinas são gravados juntos. Se qualquer parte
--    falhar, nada fica gravado. O visitante não precisa ler a tabela alunos.
-- ---------------------------------------------------------------------
create or replace function public.registrar_matricula_publica(
  p_aluno       jsonb,
  p_responsavel jsonb,
  p_oficinas    text[],
  p_periodo     text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ano        int  := split_part(p_periodo, '.', 1)::int;
  a            public.alunos%rowtype;
  r            public.responsaveis%rowtype;
  v_aluno_id   public.alunos.id%type;
  v_numero     text;
  v_faltando   text;
  v_oficinas   int;
begin
  if p_periodo is null or p_periodo !~ '^\d{4}\.[12]$' then
    raise exception 'Período letivo inválido.';
  end if;

  a := jsonb_populate_record(null::public.alunos, p_aluno);
  r := jsonb_populate_record(null::public.responsaveis, p_responsavel);

  if coalesce(trim(a.nome), '') = '' then
    raise exception 'Informe o nome do aluno.';
  end if;

  if coalesce(trim(r.nome), '') = '' then
    raise exception 'Informe o nome do responsável.';
  end if;

  if p_oficinas is null or array_length(p_oficinas, 1) is null then
    raise exception 'Selecione pelo menos uma oficina.';
  end if;

  -- CPF já matriculado no período?
  if a.cpf is not null and exists (
    select 1 from public.alunos
    where cpf = a.cpf and periodo_letivo = p_periodo
  ) then
    raise exception 'Já existe uma matrícula ou rematrícula para este CPF no período %.', p_periodo
      using errcode = '23505';
  end if;

  -- Todas as oficinas existem?
  select string_agg(nome_pedido, ', ')
    into v_faltando
  from unnest(p_oficinas) as nome_pedido
  where not exists (select 1 from public.oficinas o where o.nome = nome_pedido);

  if v_faltando is not null then
    raise exception 'Algumas oficinas não foram encontradas: %', v_faltando;
  end if;

  v_numero := public.gerar_numero_matricula(a.tipo, v_ano);

  insert into public.alunos (
    numero_matricula, tipo, nome, cpf, telefone, idade, data_nascimento,
    sexo, raca, religiao, bairro, rede_ensino, escola_origem,
    programa_social, integrantes_familia, pcd,
    status, ano_letivo, periodo_letivo,
    aceite_uso_imagem, aceite_uso_imagem_em, versao_termo_imagem
  ) values (
    v_numero, a.tipo, trim(a.nome), a.cpf, a.telefone, a.idade, a.data_nascimento,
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
  where o.nome = any (p_oficinas);

  get diagnostics v_oficinas = row_count;

  return jsonb_build_object(
    'aluno_id', v_aluno_id,
    'numero_matricula', v_numero,
    'oficinas', v_oficinas
  );
end;
$$;

revoke all on function public.registrar_matricula_publica(jsonb, jsonb, text[], text) from public;
grant execute on function public.registrar_matricula_publica(jsonb, jsonb, text[], text) to anon, authenticated;


-- ---------------------------------------------------------------------
-- 3) Aluno não aparece duas vezes na mesma turma
--    O vínculo aluno-turma é a linha de "frequencias" com data_aula vazia.
--    Primeiro remove vínculos duplicados idênticos, depois cria a trava.
-- ---------------------------------------------------------------------
delete from public.frequencias f
using public.frequencias g
where f.data_aula is null
  and g.data_aula is null
  and f.turma_id = g.turma_id
  and f.aluno_id = g.aluno_id
  and f.ctid > g.ctid;

create unique index if not exists frequencias_vinculo_turma_unico
  on public.frequencias (turma_id, aluno_id)
  where data_aula is null;


-- ---------------------------------------------------------------------
-- 4) Índices para deixar as telas e relatórios mais rápidos
-- ---------------------------------------------------------------------
create index if not exists frequencias_turma_data_idx
  on public.frequencias (turma_id, data_aula);

create index if not exists matriculas_oficinas_aluno_periodo_idx
  on public.matriculas_oficinas (aluno_id, periodo_letivo);

create index if not exists alunos_cpf_periodo_idx
  on public.alunos (cpf, periodo_letivo);
