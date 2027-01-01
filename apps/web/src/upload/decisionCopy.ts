import type { UploadDecision } from './decideUpload';

export function decisionBanner(
  decision: UploadDecision,
  ctx: { keyLabel: string; blockedKey: string },
): string | null {
  switch (decision) {
    case 'add-key':
      return `Essa música já existe. Vamos adicionar o tom ${ctx.keyLabel}.`;
    case 'replace-generated':
      return `Essa música já existe. O tom ${ctx.keyLabel} foi gerado pelo sistema. O que você está enviando vai substituir o gerado.`;
    case 'blocked':
      return `Essa música já tem um arranjo enviado à mão em ${ctx.blockedKey}. Para trocar, peça a um admin para apagar o tom antes.`;
    case 'new-song':
      return null;
  }
}
