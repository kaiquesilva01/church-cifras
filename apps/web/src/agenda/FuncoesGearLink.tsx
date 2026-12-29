import { Link } from 'react-router';
import { isMinistryAdmin } from '../auth/permissions';
import { useAuth } from '../auth/useAuth';
import { GearIcon } from '../ui/menuIcons';

/** Engrenagem da Agenda para o admin do ministério. Ainda sem tela raiz (D1): a #194 o põe no ScreenHeader. */
export function FuncoesGearLink() {
  const auth = useAuth();
  if (!isMinistryAdmin(auth)) return null;
  return (
    <Link to="/agenda/funcoes" className="funcao-gear" aria-label="Funções da escala">
      <GearIcon />
    </Link>
  );
}
