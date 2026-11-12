import test from 'node:test'
import assert from 'node:assert/strict'
import { hojeLocalISO } from '../src/utils/datas.js'
import { anoDoPeriodo } from '../src/config/periodo.js'
import { buscarTodasPaginas } from '../src/utils/paginacao.js'

test('hojeLocalISO usa a data local, não UTC', () => {
  // 11/11/2026 às 22h em Fortaleza = 12/11 01h UTC
  const data = new Date(2026, 10, 11, 22, 30)
  assert.equal(hojeLocalISO(data), '2026-11-11')
})

test('ano letivo vem do período, não do relógio', () => {
  assert.equal(anoDoPeriodo('2026.2'), 2026)
  assert.equal(anoDoPeriodo('2027.1'), 2027)
})

test('buscarTodasPaginas junta todas as páginas', async () => {
  const total = 2350
  const todos = Array.from({ length: total }, (_, i) => i)
  const chamadas = []
  const resultado = await buscarTodasPaginas(() => ({
    range: async (de, ate) => {
      chamadas.push([de, ate])
      return { data: todos.slice(de, ate + 1), error: null }
    },
  }))
  assert.equal(resultado.length, total)
  assert.deepEqual(chamadas, [[0, 999], [1000, 1999], [2000, 2999]])
})
