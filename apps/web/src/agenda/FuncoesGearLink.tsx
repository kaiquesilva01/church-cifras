import { Link } from 'react-router';
import { isMinistryAdmin } from '../auth/permissions';
import { useAuth } from '../auth/useAuth';
import { GearIcon } from '../ui/menuIcons';

/** Engrenagem da Agenda para o admin do ministério. Fica no cabeçalho da tela Agenda (#194). */
export function FuncoesGearLink() {
  const auth = useAuth();
  if (!isMinistryAdmin(auth)) return null;
  return (
    <Link to="/agenda/funcoes" className="funcao-gear" aria-label="Funções da escala">
      <GearIcon />
    </Link>
  );
}
