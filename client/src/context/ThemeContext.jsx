// Tema claro / oscuro. Se guarda en el navegador y se aplica con la clase .dark en <html>.
import { createContext, useCallback, useContext, useState } from 'react';
import { flushSync } from 'react-dom';
import { playSound } from '../utils/sound';

const KEY = 'galaxias_tema';
const ThemeContext = createContext(null);

const actual = () => (document.documentElement.classList.contains('dark') ? 'dark' : 'light');

export function ThemeProvider({ children }) {
  const [tema, setTema] = useState(actual);

  const aplicar = useCallback((nuevo) => {
    document.documentElement.classList.toggle('dark', nuevo === 'dark');
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', nuevo === 'dark' ? '#070b16' : '#0b1730');
    localStorage.setItem(KEY, nuevo);
    setTema(nuevo);
  }, []);

  /** Cambia el tema con un círculo que se expande desde el botón (si el navegador lo permite). */
  const alternar = useCallback(
    (evento) => {
      const nuevo = actual() === 'dark' ? 'light' : 'dark';
      playSound('tick');
      const reducido = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (!document.startViewTransition || reducido) return aplicar(nuevo);

      const r = evento?.currentTarget?.getBoundingClientRect?.();
      const x = r ? r.left + r.width / 2 : window.innerWidth - 40;
      const y = r ? r.top + r.height / 2 : 32;
      const radio = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));

      const t = document.startViewTransition(() => flushSync(() => aplicar(nuevo)));
      t.ready.then(() => {
        document.documentElement.animate(
          { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radio}px at ${x}px ${y}px)`] },
          { duration: 550, easing: 'cubic-bezier(.22,1,.36,1)', pseudoElement: '::view-transition-new(root)' }
        );
      });
    },
    [aplicar]
  );

  return <ThemeContext.Provider value={{ tema, alternar }}>{children}</ThemeContext.Provider>;
}

export const useTheme = () => useContext(ThemeContext);
