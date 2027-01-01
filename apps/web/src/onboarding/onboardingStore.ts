import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import type { FirebaseServices } from '../lib/firebase';
import { originForHostname } from '../setlists/origin';
import {
  NOT_STARTED,
  ONBOARDING_STEPS,
  ONBOARDING_VERSION,
  type OnboardingStep,
  type OnboardingStore,
} from './types';

export const ONBOARDING_KEY = 'cifras.onboarding.v1';

type LocalStore = Pick<Storage, 'getItem' | 'setItem'> | undefined;

const isStep = (value: unknown): value is OnboardingStep =>
  ONBOARDING_STEPS.some((step) => step === value);

/** Contas que já concluíram neste aparelho. Valor ausente ou inválido vale como nenhuma. */
function readDone(storage: LocalStore): string[] {
  try {
    const parsed: unknown = JSON.parse(storage?.getItem(ONBOARDING_KEY) ?? '[]');
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

function markDone(storage: LocalStore, uid: string): void {
  const done = readDone(storage);
  if (done.includes(uid)) return;
  try {
    storage?.setItem(ONBOARDING_KEY, JSON.stringify([...done, uid]));
  } catch {
    // Armazenamento bloqueado ou cheio: vale o que está gravado na conta.
  }
}

/** `users/{uid}/state/onboarding`: na conta, porque o app instalado no iPhone não vê o armazenamento do Safari. */
export function createOnboardingStore(
  { db }: Pick<FirebaseServices, 'db'>,
  storage: LocalStore,
  hostname: string = window.location.hostname,
): OnboardingStore {
  const ref = (uid: string) => doc(db, 'users', uid, 'state', 'onboarding');
  return {
    explainFailures: originForHostname(hostname) === 'teste',
    isDoneHere: (uid) => readDone(storage).includes(uid),
    async read(uid) {
      // Sem internet o SDK demora a desistir; o app não pode esperar por isso.
      if (!navigator.onLine) throw new Error('sem internet');
      try {
        const data = (await getDoc(ref(uid))).data();
        if (!data || data.version !== ONBOARDING_VERSION) return NOT_STARTED;
        const done = data.done === true;
        if (done) markDone(storage, uid);
        return { step: isStep(data.step) ? data.step : 'welcome', done };
      } catch (error) {
        // O site de teste usa as Rules de produção: antes do release elas negam esta leitura.
        const denied = (error as { code?: unknown } | null)?.code === 'permission-denied';
        if (denied && originForHostname(hostname) === 'teste') return NOT_STARTED;
        throw error;
      }
    },
    save(uid, { step, done }) {
      if (done) markDone(storage, uid);
      setDoc(ref(uid), {
        version: ONBOARDING_VERSION,
        step,
        done,
        updatedAt: serverTimestamp(),
      }).catch((error: unknown) => console.warn('Falha ao gravar o onboarding', error));
    },
  };
}
