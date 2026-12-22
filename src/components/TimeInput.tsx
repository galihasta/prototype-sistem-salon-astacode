import { formatMinToInputTime, formatMinToTime, parseTimeToMin } from '../utils/export';

interface TimeInputProps {
  valueMin: number;
  onChangeMin: (min: number) => void;
  startMin?: number;
  endMin?: number;
  stepMin?: number;
  disabledValues?: Set<number>;
  ariaLabel?: string;
}

export function TimeInput({
  valueMin,
  onChangeMin,
  startMin = 480, // 08:00
  endMin = 1200, // 20:00
  stepMin = 30,
  disabledValues,
  ariaLabel = 'Pilih jam',
}: TimeInputProps) {
  const presets: number[] = [];
  for (let m = startMin; m <= endMin; m += stepMin) {
    presets.push(m);
  }
  const hasExactPreset = presets.includes(valueMin);

  return (
    <div className="grid grid-cols-2 gap-2">
      <select
        aria-label={`${ariaLabel} (dropdown)`}
        value={hasExactPreset ? String(valueMin) : '__custom__'}
        onChange={(e) => {
          if (e.target.value === '__custom__') return;
          onChangeMin(Number(e.target.value));
        }}
        className="h-9 w-full rounded-lg border border-[#CFC6CB] bg-white px-2.5 font-mono text-xs tabular-nums focus:border-[#A81E55] focus:outline-none"
      >
        {!hasExactPreset && (
          <option value="__custom__">{formatMinToTime(valueMin)} (manual)</option>
        )}
        {presets.map((m) => {
          const disabled = disabledValues?.has(m);
          return (
            <option key={m} value={String(m)} disabled={disabled}>
              {formatMinToTime(m)}
              {disabled ? ' (penuh)' : ''}
            </option>
          );
        })}
      </select>
      <input
        type="time"
        aria-label={`${ariaLabel} (manual)`}
        value={formatMinToInputTime(valueMin)}
        onChange={(e) => {
          const parsed = parseTimeToMin(e.target.value);
          if (parsed !== null) onChangeMin(parsed);
        }}
        className="h-9 w-full rounded-lg border border-[#CFC6CB] bg-white px-2.5 font-mono text-xs tabular-nums focus:border-[#A81E55] focus:outline-none"
      />
    </div>
  );
}
