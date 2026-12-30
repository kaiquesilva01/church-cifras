import { Link } from 'react-router';
import { UnavailableIcon } from '../ui/menuIcons';

/** Atalho do cabeçalho da Agenda para todos os membros: a própria indisponibilidade. */
export function IndisponibilidadeLink() {
  return (
    <Link
      to="/agenda/indisponibilidade"
      className="agenda-icon-link"
      aria-label="Minha indisponibilidade"
    >
      <UnavailableIcon />
    </Link>
  );
}
