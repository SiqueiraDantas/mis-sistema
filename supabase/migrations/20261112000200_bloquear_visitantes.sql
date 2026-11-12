-- =====================================================================
-- PASSO 2 — Bloquear visitantes (sem login) nas tabelas com dados pessoais
-- ⚠️ Rode SOMENTE DEPOIS de publicar o site novo (o formulário público de
--    matrícula passa a usar a função registrar_matricula_publica do PASSO 1).
--    Se rodar antes, o formulário antigo para de funcionar.
-- =====================================================================

-- (Opcional) Ver antes como estão as regras atuais dessas tabelas:
-- select tablename, policyname, roles, cmd, qual, with_check
-- from pg_policies
-- where schemaname = 'public'
--   and tablename in ('alunos','responsaveis','matriculas_oficinas','frequencias','profiles','turmas','planos_aula')
-- order by tablename, policyname;

-- Garante que as regras de acesso (RLS) estão ligadas
alter table public.alunos              enable row level security;
alter table public.responsaveis        enable row level security;
alter table public.matriculas_oficinas enable row level security;
alter table public.frequencias         enable row level security;

-- Visitante sem login não lê nem grava nada nessas tabelas.
-- (Usuários logados usam o papel "authenticated" e não são afetados.)
revoke all on table public.alunos              from anon;
revoke all on table public.responsaveis        from anon;
revoke all on table public.matriculas_oficinas from anon;
revoke all on table public.frequencias         from anon;
revoke all on table public.profiles            from anon;
revoke all on table public.planos_aula         from anon;

-- A tabela de oficinas continua com leitura liberada para o formulário público.
grant select on table public.oficinas to anon;

-- Teste rápido (deve dar erro "permission denied"):
-- set role anon; select count(*) from public.alunos; reset role;
