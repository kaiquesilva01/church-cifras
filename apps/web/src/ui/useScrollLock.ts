import { useLayoutEffect } from 'react';

/**
 * Prende a página de fundo enquanto o componente está montado e a devolve ao mesmo ponto ao sair.
 * `position: fixed` no body, e não `overflow: hidden`: o Safari do iPhone rola o fundo mesmo assim.
 */
export function useScrollLock(): void {
  useLayoutEffect(() => {
    const { style } = document.body;
    const previous = {
      position: style.position,
      top: style.top,
      width: style.width,
    };
    const y = window.scrollY;
    const { pathname } = window.location;
    style.position = 'fixed';
    style.top = `-${y}px`;
    style.width = '100%';
    return () => {
      Object.assign(style, previous);
      // Saiu para outra tela (salvou): ela começa do topo, não do ponto da anterior.
      if (y > 0 && window.location.pathname === pathname) window.scrollTo(0, y);
    };
  }, []);
}
