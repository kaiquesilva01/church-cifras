/** Quem serve em qual função, antes de virar documento. */
export interface AssignmentPair {
  memberId: string;
  roleId: string;
}

/**
 * Pessoas e funções distintas por lote. Para cada atribuição as Rules consultam a pessoa, a função,
 * a escala e o vínculo do admin, e o Firestore aceita até 20 documentos distintos por lote:
 * 15 + 2 deixa folga.
 */
export const ASSIGNMENT_LOOKUPS_MAX = 15;

/** Id do documento: `memberId_roleId`, o mesmo que a Rule confere. */
export function assignmentId({ memberId, roleId }: AssignmentPair): string {
  return `${memberId}_${roleId}`;
}

/** Divide em lotes que as Rules aceitam, na ordem recebida e sem repetir pessoa na mesma função. */
export function splitAssignments(pairs: readonly AssignmentPair[]): AssignmentPair[][] {
  const unique = new Map(pairs.map((pair) => [assignmentId(pair), pair]));
  const chunks: AssignmentPair[][] = [];
  let lookups = new Set<string>();
  for (const pair of unique.values()) {
    const keys = [`member/${pair.memberId}`, `role/${pair.roleId}`];
    const current = chunks.at(-1);
    if (current && new Set([...lookups, ...keys]).size <= ASSIGNMENT_LOOKUPS_MAX) {
      current.push(pair);
      keys.forEach((key) => lookups.add(key));
    } else {
      chunks.push([pair]);
      lookups = new Set(keys);
    }
  }
  return chunks;
}
