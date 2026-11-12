// Data de hoje no fuso do navegador (ex.: Fortaleza), no formato AAAA-MM-DD.
// Não use new Date().toISOString() para isso: ele usa UTC e, depois das 21h
// em Fortaleza, já devolve o dia seguinte.
export function hojeLocalISO(data = new Date()) {
  const ano = data.getFullYear()
  const mes = String(data.getMonth() + 1).padStart(2, '0')
  const dia = String(data.getDate()).padStart(2, '0')
  return `${ano}-${mes}-${dia}`
}
