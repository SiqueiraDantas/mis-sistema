# Atualização de dezembro/2026 — rematrícula, vagas e lista de espera

## O que muda

### Para as famílias (formulário `/matricula`)
- A primeira tela pergunta **"Você já é aluno da escola?"**
  - **Sim, quero me rematricular:** a família digita o **nome completo, o CPF e a data de nascimento do aluno**.
    Se o cadastro antigo tem data de nascimento, ela precisa conferir; se não tem (caso de quase todos
    os cadastros de 2026.1 e 2026.2), quem precisa conferir é o **nome completo** (sem diferença de
    maiúsculas, acentos ou espaços). A data informada fica gravada no novo período.
    O formulário já vem preenchido com o cadastro do semestre anterior; é só conferir,
    corrigir o que mudou e escolher as oficinas.
  - **Não, é minha primeira vez:** cadastro completo, como antes.
- Cada oficina mostra **quantas vagas restam**. Oficina lotada aparece como
  *"Lotada · toque para lista de espera"*.
- Se o aluno escolher só oficinas lotadas, ele entra **só na lista de espera** (não recebe
  número de matrícula).
- O "Tipo de matrícula" não é mais escolhido à mão: o sistema sabe se é rematrícula pelo CPF.

### Calendário
| Fase | Quem consegue se matricular |
|---|---|
| Antes do início | Ninguém (aparece a data de abertura) |
| **Semana dos veteranos** (início da rematrícula → abertura para novos) | Só quem já estudou na escola |
| Depois da abertura para novos | Todos, até acabarem as vagas |
| Depois do encerramento (opcional) | Ninguém |

Sem datas cadastradas, o formulário continua aberto para todos, como hoje.

### Para o diretor — nova tela **Matrículas** (menu lateral)
- **Datas** da matrícula de 2027.1 (ao escolher o início, a abertura para novos é sugerida 7 dias depois).
- **Vagas por oficina**: digite o número e clique no disquete. Vazio = sem limite.
  Vaga ocupada = aluno **ativo** na oficina naquele período. Inativar um aluno libera a vaga.
- **Lista de espera** por oficina, na ordem de chegada, com botão de WhatsApp e situação
  (Aguardando → Chamado → Matriculado / Desistiu). Quem é chamado é matriculado pela tela **Alunos**.

### Segurança
- **CPF do aluno é obrigatório e precisa ser válido** (dígitos verificadores). Cada CPF só pode ter **uma matrícula por período** (trava no banco).
- A busca de rematrícula só devolve dados se **CPF e data de nascimento** conferirem.
- A resposta é a mesma para "CPF não existe" e "data errada", **tanto na busca quanto no envio da matrícula**, então ninguém descobre se um CPF estuda na escola nem acerta a data por tentativa.
- **5 tentativas erradas em 1 hora** para o mesmo CPF (somando busca e envio) bloqueiam aquele CPF por 1 hora.
- **No máximo 20 matrículas por hora vindas da mesma conexão**, quando o Supabase informa o endereço de quem enviou. Isso dificulta que alguém lote as vagas com matrículas falsas.
- Vagas, calendário e semana dos veteranos são conferidos **no banco**, não só na tela.
- Duas famílias ao mesmo tempo não conseguem pegar a mesma última vaga.

> Se o Passo 6 avisar **"CPFs repetidos no mesmo período"**, anote os CPFs, corrija na tabela `alunos` e rode o arquivo de novo.

### Importante: cadastro por período continua igual
Cada rematrícula ainda cria um registro do aluno no novo período (como já acontecia), agora
com os dados copiados do semestre anterior. Juntar tudo num cadastro único por aluno continua
na **fase 2** da reestruturação, porque mexe nos dados existentes e em várias telas.

---

## Passo a passo para publicar

### Passo 6 — Banco de dados
1. Supabase → **SQL Editor** → **New query**.
2. Cole todo o arquivo `supabase/migrations/20261204000100_vagas_rematricula.sql` e clique **Run**.
3. Se der erro dizendo que alguma **coluna não existe**, mande o print.

> Pode rodar antes de publicar o site: o formulário antigo continua funcionando.
> ⚠️ Depois deste passo, **não rode de novo o arquivo do Passo 1** (`20261112000100_matricula_segura.sql`).
> Se rodar por engano, rode o Passo 6 outra vez.

### Passo 6b — Banco de dados: rematrícula por nome (cadastros sem data de nascimento)
Rode `supabase/migrations/20261205000100_rematricula_por_nome.sql` no SQL Editor.
> Se algum dia rodar o Passo 6 de novo, rode este logo depois.

### Passo 7 — Publicar o site
Aprove o pull request (ou substitua os arquivos) e publique na Vercel como de costume.

### Passo 8 — Configurar 2027.1
1. Entre como diretor → **Matrículas** → período **2027.1**.
2. Preencha **Início da rematrícula** e **Abertura para novos** (e o encerramento, se quiser) → **Salvar datas**.
3. Em **Vagas por oficina**, digite as vagas de cada oficina.

### Passo 9 — Testar (10 minutos)
Para testar sem esperar as datas, cadastre temporariamente o início da rematrícula para **hoje**.
- [ ] Abrir `/matricula` → aparece "Você já é aluno da escola?" e "primeira vez" está bloqueado.
- [ ] Rematrícula com CPF + data de nascimento de um aluno de 2026.2 → dados vêm preenchidos.
- [ ] Data de nascimento errada → aviso "Não encontramos um cadastro…".
- [ ] Colocar 1 vaga numa oficina, matricular alguém nela → a oficina aparece **Lotada**.
- [ ] Escolher a oficina lotada → aluno aparece em **Matrículas → Lista de espera**.
- [ ] Excluir as matrículas de teste (tela Alunos, período 2027.1) e acertar as datas reais.

## Virada de semestre (lembrete)
O período **2027.1** já aparece no seletor do topo para o diretor acompanhar as matrículas
(somente leitura). Quando as aulas de 2027.1 começarem, em `src/config/periodo.js`:
```js
export const PERIODO_ATUAL = '2027.1'
export const PERIODOS_DISPONIVEIS = ['2027.1', '2026.2', '2026.1']
```
