import { useLayoutEffect } from 'react';

/**
 * Prende a página de fundo enquanto o componente está montado e a devolve ao mesmo ponto ao sair.
 * `position: fixed` no body, e não `overflow: hidden`: o Safari do iPhone rola o fundo mesmo assim.
 */
export function useScrollLock(): void {
  useLayoutEffect(() => {
    const root = document.documentElement;
    const { style } = document.body;
    const previous = {
      position: style.position,
      top: style.top,
      width: style.width,
    };
    const y = window.scrollY;
    const { pathname } = window.location;
    // No desktop a barra de rolagem some com o fundo preso: guarda o lugar dela, para nada andar de lado.
    const gutter = root.style.scrollbarGutter;
    if (window.innerWidth > root.clientWidth) root.style.scrollbarGutter = 'stable';
    style.position = 'fixed';
    style.top = `-${y}px`;
    style.width = '100%';
    return () => {
      Object.assign(style, previous);
      root.style.scrollbarGutter = gutter;
      // Saiu para outra tela (salvou): ela começa do topo, não do ponto da anterior.
      if (y > 0 && window.location.pathname === pathname) window.scrollTo(0, y);
    };
  }, []);
}
