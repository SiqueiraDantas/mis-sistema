# Atualização de novembro/2026 — segurança e correções

Este pacote corrige os problemas encontrados na auditoria do sistema.
**Siga a ordem dos passos.** Cada passo depende do anterior.

---

## O que mudou

### Segurança
| Antes | Agora |
|---|---|
| As funções `gerar-relatorio`, `gerar-frequencia`, `gerar-plano` e `gerar-plano-curso` usavam a chave de administrador sem conferir quem chamava. Qualquer pessoa com a chave pública podia puxar dados ou gastar créditos da IA. | Todas exigem login. O relatório só funciona para diretor/dev. Professor só acessa as próprias turmas. Arquivo novo: `supabase/functions/_shared/auth.ts`. |
| O formulário público de matrícula lia a tabela `alunos` sem login (para checar o CPF). | A matrícula agora é feita por uma função do banco (`registrar_matricula_publica`). O visitante não lê mais nenhuma tabela com dados pessoais. |
| A tela de professores e a exportação de frequência chamavam funções com a chave pública. | Agora enviam o login do diretor. |
| `supabase/.temp/` (com o endereço do banco) estava no GitHub. | Removido e colocado no `.gitignore`. |

### Dados e números
| Antes | Agora |
|---|---|
| Relatório SECULT contava alunos de **todos** os períodos e usava só as primeiras 1000 linhas de frequência. | Conta só o período escolhido, e os totais são calculados no banco, sem limite. |
| Número de matrícula vinha do relógio e podia repetir. | Vem de uma sequência do banco e tem trava de número único. |
| Matrícula pública gravava em 3 etapas soltas (podia ficar pela metade). | Grava tudo ou nada. |
| O mesmo aluno podia ser vinculado duas vezes à mesma turma. | Trava no banco impede (vínculos repetidos existentes são limpos). |
| Desmarcar oficina na edição do aluno não removia. | Remove. |
| Exportar lista de turmas cortava em 1000 vínculos. | Busca tudo. Lista também traz **responsável e telefone**. |

### Funcionamento
| Antes | Agora |
|---|---|
| O ano letivo vinha da data de hoje: em **1º/01/2027** as oficinas dos alunos de 2026.2 iam "sumir". | O ano vem do período. **Para trocar de semestre, edite só `src/config/periodo.js`.** |
| Painel do professor mostrava o dia seguinte depois das 21h. | Usa a data local de Fortaleza. |
| Avisos com `alert()`/`confirm()` do navegador e modal de edição fechando sem confirmação. | Avisos e confirmações do próprio sistema (`src/components/ui/Dialogos.jsx`) e mensagem "Alterações salvas". |
| 19 problemas no lint, 1 arquivo de teste. | Lint limpo e testes novos (`npm test`). |

---

## Passo a passo para publicar

### Passo 1 — Banco de dados (SQL, parte 1)
1. Abra o Supabase → **SQL Editor** → **New query**.
2. Cole todo o arquivo `supabase/migrations/20261112000100_matricula_segura.sql` e clique **Run**.
3. Se aparecer o aviso **"números de matrícula repetidos"**, anote os números, corrija um deles na tabela `alunos` e rode o arquivo de novo.
4. Se der erro dizendo que alguma **coluna não existe**, me mande o print: o nome da coluna no seu banco é diferente do que o site usa.

> Este passo só adiciona coisas. O site antigo continua funcionando.

### Passo 2 — Publicar o site
Substitua os arquivos (ou aprove o pull request) e publique na Vercel como de costume.

### Passo 3 — Publicar as funções do servidor
No computador, dentro da pasta do projeto:

```bash
npx supabase login
npx supabase link --project-ref rvmucdufiaalckacmlmi
npx supabase functions deploy gerar-plano gerar-plano-curso gerar-frequencia gerar-relatorio
```

Opcional (recomendado): limitar quais sites podem chamar as funções.
No Supabase → Edge Functions → **Secrets**, crie:
```
ALLOWED_ORIGINS = https://SEU-DOMINIO-DO-SISTEMA,http://localhost:5173
```

### Passo 4 — Testar (5 minutos)
- [ ] Fazer uma matrícula de teste pelo formulário público (`/matricula`) e conferir o número gerado.
- [ ] Tentar a mesma matrícula de novo → deve avisar que o CPF já existe.
- [ ] Editar um aluno, desmarcar uma oficina, salvar → aparece "Alterações salvas" e a oficina some.
- [ ] Turmas → Exportar Lista → "Aluno, responsável e telefone".
- [ ] Diretor → exportar frequência de uma turma.
- [ ] Relatórios → gerar o relatório de execução.
- [ ] Planos de aula → gerar plano com IA (como professor).
- [ ] Excluir a matrícula de teste.

### Passo 4b — Banco de dados (SQL, parte 3: registro das aulas)
Rode `supabase/migrations/20261112000300_planos_aula_professor.sql` no SQL Editor.
Ele deixa o professor registrar as próprias aulas e impede dois registros para a mesma aula.

### Passo 5 — Banco de dados (SQL, parte 2: bloquear visitantes)
**Só depois que o passo 4 estiver ok.**
Rode `supabase/migrations/20261112000200_bloquear_visitantes.sql` no SQL Editor.
Depois, faça mais uma matrícula de teste pelo formulário público para confirmar.

---

## Plano de Curso (novo)

**Como funciona no dia a dia**
1. O professor faz a chamada em **Frequência**, como sempre.
2. Em **Planos de Aula**, a aula aparece como *"Falta registrar"*.
3. Ele clica em **Registrar**, marca as peças do que trabalhou (técnica, notas/escalas, ritmo,
   articulação, repertório, prática de conjunto, materiais), escreve uma anotação se quiser e clica
   em **Escrever com IA**. A IA escreve Conteúdo, Metodologia e Materiais no estilo dos planos do
   Período VIII. Ele revisa e salva.
4. A cada 2 meses: **Planos de Aula → Plano de Curso** (ou Painel do Diretor → Plano de Curso),
   escolhe a turma e o período, clica em **Montar plano**, revisa as ementas e baixa em
   **Word** ou **PDF**.

**Regras**
- Só entram no plano as datas em que **houve chamada**.
- As **ementas** ("Plano Mensal — Curso (Mês)") são escritas pela IA, uma por mês, a partir dos
  registros. Dá para editar antes de baixar.
- Carga horária = nº de aulas × duração da turma (horário de início e fim).
- O documento segue as medidas do modelo do Período VIII (Word 2013): Arial 11, rótulos em
  negrito, cinza #D9D9D9, assinaturas em #EFEFEF, logo colorido no cabeçalho e
  **assinatura da coordenação pedagógica** (arquivo `src/assets/assinatura-coordenacao.png`).
  Para trocar a assinatura, substitua esse arquivo por outro PNG com fundo transparente.
- O banco de peças fica em `src/config/pecasPlanoAula.js` e foi montado a partir dos 7 planos
  modelo. Dá para acrescentar peças ali, ou digitar na hora em "Outra coisa…".
- Precisa do segredo `ANTHROPIC_API_KEY` nas Edge Functions do Supabase (já usado hoje).

## Pendências que dependem de você

1. **Funções que não estão no GitHub:** `gerenciar-professores` (criar/desativar professor) e
   `enviar-confirmacao-matricula` (WhatsApp) existem só no Supabase. Elas precisam ser revisadas
   porque, até hoje, eram chamadas sem login. Para trazê-las ao projeto:
   ```bash
   npx supabase functions download gerenciar-professores
   npx supabase functions download enviar-confirmacao-matricula
   ```
   Depois, me envie os arquivos para eu aplicar a mesma proteção.
2. **Regras de acesso (RLS) por perfil:** confira se professor só enxerga os próprios alunos.
   A consulta para listar as regras está no topo do arquivo do Passo 5.
3. **Estrutura aluno × período** (cada rematrícula cria um aluno novo): está na fase 2 da
   reestruturação, porque mexe nos dados existentes.

## Virada de semestre (lembrete)
Em `src/config/periodo.js`:
```js
export const PERIODO_ATUAL = '2027.1'
export const PERIODOS_DISPONIVEIS = ['2027.1', '2026.2', '2026.1']
```
