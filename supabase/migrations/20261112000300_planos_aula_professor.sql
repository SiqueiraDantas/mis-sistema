-- =====================================================================
-- PASSO 3 — Registro das aulas pelo professor (Planos de Aula)
-- Pode rodar a qualquer momento. Só ADICIONA permissões e uma trava.
-- =====================================================================

-- 1) Professor pode registrar e editar as aulas que ele mesmo registrou.
--    Diretor/dev podem tudo. (Se a tabela não usa RLS, isto não muda nada.)
drop policy if exists planos_aula_professor_insere on public.planos_aula;
create policy planos_aula_professor_insere
  on public.planos_aula
  for insert
  to authenticated
  with check (professor_id = auth.uid());

drop policy if exists planos_aula_professor_edita on public.planos_aula;
create policy planos_aula_professor_edita
  on public.planos_aula
  for update
  to authenticated
  using (
    professor_id = auth.uid()
    or exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.perfil in ('diretor', 'dev')
    )
  );

drop policy if exists planos_aula_leitura on public.planos_aula;
create policy planos_aula_leitura
  on public.planos_aula
  for select
  to authenticated
  using (true);

-- 2) Um registro por aula (turma + data).
--    Se já houver registros repetidos, a trava não é criada e aparece um aviso.
do $$
declare
  v_repetidos text;
begin
  select string_agg(format('%s em %s', turma_id, data_aula), '; ')
    into v_repetidos
  from (
    select turma_id, data_aula
    from public.planos_aula
    group by turma_id, data_aula
    having count(*) > 1
  ) d;

  if v_repetidos is null then
    create unique index if not exists planos_aula_turma_data_unico
      on public.planos_aula (turma_id, data_aula);
  else
    raise notice 'ATENÇÃO: há registros de aula repetidos (turma em data): %. Apague os duplicados e rode de novo.', v_repetidos;
  end if;
end;
$$;
