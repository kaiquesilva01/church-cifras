import { SetlistPage } from './SetlistPage';
import { useSetlistApi } from './SetlistApiContext';

// Lazy entry point: the setlist screen stays out of the initial bundle.
export default function SetlistRoute() {
  const api = useSetlistApi();
  return <SetlistPage api={api} />;
}
