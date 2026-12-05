import test from 'node:test'
import assert from 'node:assert/strict'
import { proximoPeriodo } from '../src/config/periodo.js'
import {
  faseMatricula,
  formatarDataBR,
  formularioDaRematricula,
  situacaoVaga,
  somarDias,
} from '../src/utils/matricula.js'

test('próximo período vira o ano no segundo semestre', () => {
  assert.equal(proximoPeriodo('2026.2'), '2027.1')
  assert.equal(proximoPeriodo('2027.1'), '2027.2')
  assert.equal(proximoPeriodo('lixo'), null)
})

test('fase da matrícula segue o calendário', () => {
  const cal = { inicio_rematricula: '2027-01-05', abertura_novos: '2027-01-12', encerramento: '2027-01-31' }
  assert.equal(faseMatricula(null, '2027-01-01'), 'sem_calendario')
  assert.equal(faseMatricula(cal, '2027-01-04'), 'em_breve')
  assert.equal(faseMatricula(cal, '2027-01-05'), 'veteranos')
  assert.equal(faseMatricula(cal, '2027-01-11'), 'veteranos')
  assert.equal(faseMatricula(cal, '2027-01-12'), 'aberta')
  assert.equal(faseMatricula(cal, '2027-01-31'), 'aberta')
  assert.equal(faseMatricula(cal, '2027-02-01'), 'encerrada')
  assert.equal(faseMatricula({ ...cal, encerramento: null }, '2027-06-01'), 'aberta')
})

test('texto de vagas', () => {
  assert.deepEqual(situacaoVaga({ restantes: null }), { lotada: false, texto: '' })
  assert.deepEqual(situacaoVaga({ restantes: 0 }), { lotada: true, texto: 'Lotada' })
  assert.equal(situacaoVaga({ restantes: 1 }).texto, 'Resta 1 vaga')
  assert.equal(situacaoVaga({ restantes: 4 }).texto, 'Restam 4 vagas')
})

test('datas', () => {
  assert.equal(formatarDataBR('2027-01-12'), '12/01/2027')
  assert.equal(formatarDataBR('2027-01-12T10:00:00Z'), '12/01/2027')
  assert.equal(somarDias('2026-12-28', 7), '2027-01-04')
})

test('rematrícula preenche o formulário e só pré-marca oficinas com vaga', () => {
  const form = formularioDaRematricula(
    {
      aluno: {
        nome: 'Ana', telefone: '88999990000', data_nascimento: '2014-05-10', sexo: 'F',
        bairro: 'Centro', pcd: false, programa_social: ['Bolsa Família'], integrantes_familia: 4,
      },
      responsavel: { nome: 'Mãe', telefone: '88988887777', email: null, no_grupo_whatsapp: true },
      oficinas_anteriores: ['Violão', 'Tuba', 'Extinta'],
    },
    '529.982.247-25',
    [{ nome: 'Violão', restantes: 0 }, { nome: 'Tuba', restantes: null }],
  )
  assert.equal(form.nome, 'Ana')
  assert.equal(form.nascimento_dia, '10')
  assert.equal(form.nascimento_mes, '05')
  assert.equal(form.nascimento_ano, '2014')
  assert.equal(form.sexo, 'Feminino')
  assert.equal(form.tipo_matricula, 'rematricula')
  assert.equal(form.integrantes_familia, '4')
  assert.equal(form.responsavel_no_grupo_whatsapp, 'sim')
  assert.deepEqual(form.programas_sociais, ['Bolsa Família'])
  assert.deepEqual(form.oficinas, ['Tuba'])
  assert.deepEqual(form.lista_espera, [])
})

test('mensagens de erro da matrícula não revelam o cadastro', async () => {
  const { mensagemErroMatricula } = await import('../src/utils/matricula.js')
  const texto = mensagemErroMatricula('nao_encontrado')
  assert.ok(!/já tem cadastro/i.test(texto))
  assert.match(mensagemErroMatricula('limite_envios'), /conexão/)
  assert.match(mensagemErroMatricula('qualquer'), /Tente de novo/)
})

test('máscara de CPF', async () => {
  const { mascaraCpf } = await import('../src/utils/matricula.js')
  assert.equal(mascaraCpf('529'), '529')
  assert.equal(mascaraCpf('5299'), '529.9')
  assert.equal(mascaraCpf('5299822'), '529.982.2')
  assert.equal(mascaraCpf('52998224725'), '529.982.247-25')
  assert.equal(mascaraCpf('529.982.247-25999'), '529.982.247-25')
  assert.equal(mascaraCpf('abc'), '')
})
