/** Passos na ordem. `first` é "O que você faz?" para o membro e "Prepare o ministério" para o admin. */
export const ONBOARDING_STEPS = ['welcome', 'first', 'notices', 'next'] as const;
export type OnboardingStep = (typeof ONBOARDING_STEPS)[number];

/** Versão gravada na conta. Só mude para mostrar o onboarding de novo a todo mundo. */
export const ONBOARDING_VERSION = 1;

export interface OnboardingProgress {
  step: OnboardingStep;
  done: boolean;
}

export const NOT_STARTED: OnboardingProgress = { step: 'welcome', done: false };

export interface OnboardingStore {
  /** Site de teste: em vez de abrir o app calado, a tela diz por que o onboarding não abriu. */
  explainFailures?: boolean;
  /** Já concluído neste aparelho: evita a leitura e a espera em toda abertura. */
  isDoneHere(uid: string): boolean;
  /** Rejeita quando não dá para saber (sem conexão, por exemplo): quem chama abre o app. */
  read(uid: string): Promise<OnboardingProgress>;
  /** Nunca lança: falha ao gravar não pode prender a pessoa no onboarding. */
  save(uid: string, progress: OnboardingProgress): void;
}
