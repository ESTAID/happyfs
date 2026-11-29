import { Button } from './button';

interface Props {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
  disabled?: boolean;
}

export function Stepper({ label, value, min, max, onChange, disabled }: Props) {
  return (
    <div className="flex items-center justify-between">
      <Button size="step" aria-label={`${label} 1점 빼기`} disabled={disabled || value <= min} onClick={() => onChange(value - 1)}>
        −
      </Button>
      <output className="text-[2rem] leading-none font-bold tabular-nums">{value}</output>
      <Button size="step" variant="primary" aria-label={`${label} 1점 더하기`} disabled={disabled || value >= max} onClick={() => onChange(value + 1)}>
        +
      </Button>
    </div>
  );
}
