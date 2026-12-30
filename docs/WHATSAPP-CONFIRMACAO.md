# Confirmação de matrícula pelo WhatsApp da escola

Depois de cada matrícula ou rematrícula feita pelo site, o responsável recebe uma mensagem
do **WhatsApp Business da escola**:

- **Já está no grupo** (marcou "sim" no formulário) → só a confirmação.
- **Não está no grupo** → a confirmação **e o link do grupo**, para entrar sozinho:
  oficina com "(Macaoca)" no nome → grupo de **Macaoca**; as outras → grupo da **Sede**;
  aluno com oficinas nos dois lugares → recebe os dois links.

Quem entrou só na lista de espera não recebe nada (não tem matrícula ainda).
O diretor pode reenviar as que falharam pelo botão da tela **Alunos**.

**Custo:** mensagem de "utilidade" da Meta, cerca de US$ 0,0068 cada no Brasil
(menos de R$ 10 por semestre). O texto não pode ter propaganda, senão vira "marketing", que é mais caro.

---

## 1. Ligar o número da escola à API oficial (uma vez só)

A escola usa o número **+55 85 92199-5573** só para os avisos automáticos (ele saiu do app WhatsApp
Business em 30/12/2026). Por isso a mensagem traz o telefone de contato da escola.
Mantenha o chip ativo (com recarga), senão a operadora pode repassar o número.

1. No celular da escola, atualize o **WhatsApp Business** (versão 2.24.17 ou mais nova).
2. Em **business.facebook.com**, confira se a escola tem um portfólio empresarial (antigo Gerenciador de Negócios).
3. Em **developers.facebook.com** → **Meus apps** → **Criar app** → tipo **Empresa** → adicione o produto **WhatsApp**.
4. Em **WhatsApp → Configuração da API**, adicione um número e escolha **conectar o número do app WhatsApp Business**.
   Escaneie o código QR que aparece, pelo celular da escola.
   *Se não aparecer essa opção, pare aqui e me avise.*
5. Em **WhatsApp Manager → Configurações de pagamento**, cadastre um cartão.
6. Abra o app WhatsApp Business no celular **pelo menos uma vez a cada 13 dias**, senão a conexão cai.

## 2. Criar os dois modelos de mensagem

**WhatsApp Manager → Modelos de mensagem → Criar modelo.** Categoria **Utilidade**, idioma **Português (BR)**.
Copie os textos exatamente (as variáveis `{{1}}`, `{{2}}`… precisam estar na mesma ordem).

### Modelo `confirmacao_matricula` (quem já está no grupo)
```
Olá, {{1}}! A {{2}} de {{3}} na Escola de Música Made In Sertão para o período {{4}} foi confirmada.

Oficinas: {{5}}
Número de matrícula: {{6}}

Este número só envia avisos automáticos. Para falar com a escola, chame no {{7}}. Obrigado!
```

### Modelo `confirmacao_matricula_com_grupo` (quem não está no grupo)
```
Olá, {{1}}! A {{2}} de {{3}} na Escola de Música Made In Sertão para o período {{4}} foi confirmada.

Oficinas: {{5}}
Número de matrícula: {{6}}

Para receber os avisos da escola, entre no nosso grupo do WhatsApp: {{7}}

Este número só envia avisos automáticos. Para falar com a escola, chame no {{8}}. Obrigado!
```

Exemplos para a Meta (ela pede na criação):
`{{1}}` Maria · `{{2}}` rematrícula · `{{3}}` João da Silva · `{{4}}` 2027.1 ·
`{{5}}` Violão, Flauta Doce · `{{6}}` 2027-B-MAD-000123 ·
no modelo sem grupo `{{7}}` (85) 99999-0000 ·
no modelo com grupo `{{7}}` https://chat.whatsapp.com/ABC123 e `{{8}}` (85) 99999-0000

A aprovação costuma levar de alguns minutos a 1 dia.

## 3. Gerar o token permanente

1. **business.facebook.com → Configurações → Usuários do sistema → Adicionar** (perfil Administrador).
2. **Atribuir ativos**: o app do passo 1 e a conta do WhatsApp, com controle total.
3. **Gerar token**: escolha o app, validade **Nunca**, permissões `whatsapp_business_messaging` e `whatsapp_business_management`.
4. Guarde o token: ele só aparece uma vez. **Não mande o token por chat ou e-mail.**

Anote também o **Phone number ID** (WhatsApp → Configuração da API).

## 4. Colocar no sistema

**Supabase → Edge Functions → Secrets**, crie:

| Nome | Valor |
|---|---|
| `WHATSAPP_TOKEN` | o token do passo 3 |
| `WHATSAPP_PHONE_NUMBER_ID` | o Phone number ID |
| `WHATSAPP_LINK_GRUPO_SEDE` | o link de convite do grupo da **Sede** (`https://chat.whatsapp.com/...`) |
| `WHATSAPP_LINK_GRUPO_MACAOCA` | o link de convite do grupo de **Macaoca** |
| `WHATSAPP_CONTATO_ESCOLA` | o telefone para os pais falarem com a escola, ex.: `(85) 99999-0000` |

Depois, no computador, dentro da pasta do projeto:
```bash
npx supabase functions deploy enviar-confirmacao-matricula
```

> ⚠️ Só publique a função **depois** dos passos 1 a 4. Ela substitui a função de WhatsApp que existe hoje.

## 5. Testar
Faça uma matrícula de teste com o **seu** telefone como responsável:
1. marcando que **não** está no grupo → deve chegar a confirmação com o link;
2. outra marcando que **já** está no grupo → só a confirmação.

Se não chegar: Supabase → Edge Functions → `enviar-confirmacao-matricula` → **Logs**, e me mande o print.

## Segurança
- Sem login, a função só envia para matrícula feita **nos últimos 15 minutos** e que **ainda não recebeu** mensagem.
- Reenvio só com login de **diretor**.
- O token da Meta fica só nos segredos do Supabase, nunca no site.
