/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        // "amarelo" agora é o LARANJA de destaque (nome mantido para não mexer em todas as telas)
        amarelo:  { DEFAULT: '#E8730C', dark: '#D9650A', light: '#F9A54B', texto: '#C2410C' },
        azul:     { DEFAULT: '#3A7EC6', dark: '#2C62A0', light: '#6BA3D6' },
        marrom:   { DEFAULT: '#7B4A2D', dark: '#5C3520', light: '#A0714F' },
        verde:    { DEFAULT: '#2E7D32', dark: '#1B5E20', light: '#43A047' },
        // Tema claro: branco, azul-claro e laranja
        mis: {
          bg:       '#F3F8FD', // fundo da página (azul bem claro)
          bg2:      '#FFFFFF', // cartões, modais, topo
          bg3:      '#F7FAFD', // campos e áreas suaves
          borda:    '#DCE7F2',
          texto:    '#1E2B3A', // azul-marinho escuro
          texto2:   '#4B5E73', // texto secundário
          sombra:   '#1E2B3A', // fundo escurecido atrás dos modais
        },
        // Menu lateral azul-claro
        sertao: {
          DEFAULT:  '#E6F1FB',
          escuro:   '#1E2B3A',
          claro:    '#1E2B3A',
          suave:    '#4B5E73',
          borda:    '#CFE2F5',
        }
      },
      fontFamily: {
        poppins: ['Poppins', 'sans-serif'],
        mono:    ['DM Mono', 'monospace'],
      },
      borderRadius: {
        xl2: '1rem',
        xl3: '1.25rem',
      },
      boxShadow: {
        card: '0 2px 12px rgba(30,43,58,0.06)',
        glow: '0 0 0 3px rgba(232,115,12,0.25)',
      }
    },
  },
  plugins: [],
}