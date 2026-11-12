import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react'

// Substitui alert() e confirm() do navegador por avisos e diálogos do próprio sistema.
//   const { avisar, confirmar } = useDialogo()
//   avisar('Salvo com sucesso!', 'sucesso')
//   if (!(await confirmar('Deseja excluir?'))) return

const DialogoContext = createContext(null)

const ESTILOS = {
  sucesso: { Icone: CheckCircle2, cor: 'text-green-700', borda: 'border-green-200 bg-green-50' },
  erro: { Icone: AlertCircle, cor: 'text-red-700', borda: 'border-red-200 bg-red-100' },
  info: { Icone: Info, cor: 'text-amarelo-texto', borda: 'border-mis-borda bg-mis-bg2' },
}

export function DialogoProvider({ children }) {
  const [avisos, setAvisos] = useState([])
  const [confirmacao, setConfirmacao] = useState(null)
  const proximoId = useRef(0)

  const fecharAviso = useCallback(id => {
    setAvisos(lista => lista.filter(a => a.id !== id))
  }, [])

  const avisar = useCallback((mensagem, tipo = 'info') => {
    const id = ++proximoId.current
    const tipoFinal = ESTILOS[tipo] ? tipo : 'info'
    setAvisos(lista => [...lista, { id, mensagem: String(mensagem), tipo: tipoFinal }])
    setTimeout(() => fecharAviso(id), tipoFinal === 'erro' ? 8000 : 4500)
  }, [fecharAviso])

  const confirmar = useCallback((mensagem, opcoes = {}) => {
    return new Promise(resolve => {
      setConfirmacao({
        mensagem: String(mensagem),
        titulo: opcoes.titulo || 'Confirmar',
        textoConfirmar: opcoes.textoConfirmar || 'Confirmar',
        perigo: Boolean(opcoes.perigo),
        resolve,
      })
    })
  }, [])

  function responder(valor) {
    confirmacao?.resolve(valor)
    setConfirmacao(null)
  }

  return (
    <DialogoContext.Provider value={{ avisar, confirmar }}>
      {children}

      {createPortal(
        <div className="fixed top-4 right-4 z-[10050] flex flex-col gap-2 w-[calc(100%-2rem)] max-w-sm pointer-events-none">
          {avisos.map(aviso => {
            const { Icone, cor, borda } = ESTILOS[aviso.tipo]
            return (
              <div
                key={aviso.id}
                role={aviso.tipo === 'erro' ? 'alert' : 'status'}
                className={`pointer-events-auto flex items-start gap-2 rounded-xl border px-3 py-2.5 text-sm text-mis-texto shadow-lg animate-fade-in ${borda}`}
              >
                <Icone size={16} className={`mt-0.5 shrink-0 ${cor}`} />
                <p className="flex-1 whitespace-pre-line">{aviso.mensagem}</p>
                <button
                  type="button"
                  aria-label="Fechar aviso"
                  onClick={() => fecharAviso(aviso.id)}
                  className="text-mis-texto2 hover:text-mis-texto"
                >
                  <X size={14} />
                </button>
              </div>
            )
          })}
        </div>,
        document.body
      )}

      {confirmacao && (
        <DialogoConfirmacao {...confirmacao} onResponder={responder} />
      )}
    </DialogoContext.Provider>
  )
}

function DialogoConfirmacao({ titulo, mensagem, textoConfirmar, perigo, onResponder }) {
  const botaoConfirmar = useRef(null)

  useEffect(() => {
    botaoConfirmar.current?.focus()
    function aoTeclar(e) {
      if (e.key === 'Escape') onResponder(false)
    }
    window.addEventListener('keydown', aoTeclar)
    return () => window.removeEventListener('keydown', aoTeclar)
  }, [onResponder])

  return createPortal(
    <div
      className="fixed inset-0 z-[10040] bg-mis-sombra/50 flex items-center justify-center p-4"
      onClick={() => onResponder(false)}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="dialogo-titulo"
        className="w-full max-w-sm bg-mis-bg2 border border-mis-borda rounded-xl2 animate-fade-in"
        onClick={e => e.stopPropagation()}
      >
        <div className="p-4">
          <h2 id="dialogo-titulo" className="text-sm font-bold text-mis-texto">{titulo}</h2>
          <p className="text-sm text-mis-texto2 mt-2 whitespace-pre-line">{mensagem}</p>
        </div>
        <div className="flex gap-2 p-4 border-t border-mis-borda">
          <button
            type="button"
            onClick={() => onResponder(false)}
            className="btn-secondary px-4 py-2 text-sm"
          >
            Cancelar
          </button>
          <button
            ref={botaoConfirmar}
            type="button"
            onClick={() => onResponder(true)}
            className={
              perigo
                ? 'flex-1 rounded-lg bg-red-600 hover:bg-red-500 text-white font-semibold py-2 text-sm'
                : 'btn-primary flex-1 py-2 text-sm'
            }
          >
            {textoConfirmar}
          </button>
        </div>
      </div>
    </div>,
    document.body
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export function useDialogo() {
  const contexto = useContext(DialogoContext)
  if (contexto) return contexto

  // Se for usado fora do provedor, volta para o comportamento do navegador.
  return {
    avisar: mensagem => window.alert(mensagem),
    confirmar: async mensagem => window.confirm(mensagem),
  }
}
