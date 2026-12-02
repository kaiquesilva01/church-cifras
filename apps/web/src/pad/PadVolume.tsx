/** Native volume slider, usado pelo pad e pelo metrônomo (o rótulo diz qual). */
export function PadVolume({
  volume,
  onChange,
  label = 'Volume do pad',
}: {
  volume: number;
  onChange(v: number): void;
  label?: string;
}) {
  return (
    <input
      type="range"
      min={0}
      max={100}
      step={1}
      aria-label={label}
      value={Math.round(volume * 100)}
      onChange={(event) => onChange(Number(event.currentTarget.value) / 100)}
    />
  );
}
