import { initialsOf } from '../ui/initials';
import type { RoleSection } from './types';

export interface PersonAvatarProps {
  name: string;
  /** Cor pela seção; sem ela, neutro (seletor). */
  tone?: RoleSection;
  /** `lg` 40 px (leitura e seletor), `md` 32 px (edição), `sm` 22 px (chip). */
  size?: 'lg' | 'md' | 'sm';
}

/** Círculo com as iniciais. Decorativo: o nome vem ao lado. */
export function PersonAvatar({ name, tone, size = 'lg' }: PersonAvatarProps) {
  return (
    <span
      aria-hidden="true"
      className={`equipe-avatar equipe-avatar--${size}${tone ? ` equipe-avatar--${tone}` : ''}`}
    >
      {initialsOf(name)}
    </span>
  );
}
