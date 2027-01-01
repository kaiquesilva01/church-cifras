import { useEffect, useRef, type RefObject } from 'react';

/** Falso depois que o passo saiu da tela: resposta atrasada não pode mais mudar de passo. */
export function useAlive(): RefObject<boolean> {
  const alive = useRef(false);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  return alive;
}
