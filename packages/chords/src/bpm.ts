export const BPM_MIN = 40;
export const BPM_MAX = 220;

/** BPM válido: inteiro de BPM_MIN a BPM_MAX (inclusive). Qualquer outro tipo é recusado. */
export function isValidBpm(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= BPM_MIN &&
    value <= BPM_MAX
  );
}
