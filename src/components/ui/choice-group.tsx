interface Props<T extends string> {
  label: string;
  options: readonly { value: T; label: string; ariaLabel?: string }[];
  value: T | null;
  onPick: (value: T) => void;
  disabled?: boolean;
  size?: 'normal' | 'small';
}

export function ChoiceGroup<T extends string>({ label, options, value, onPick, disabled, size = 'normal' }: Props<T>) {
  return (
    <div role="group" aria-label={label} className={size === 'small' ? 'flex shrink-0 gap-1' : 'grid auto-cols-fr grid-flow-col gap-2'}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          className="ui-button ui-choice"
          data-size={size}
          aria-pressed={option.value === value}
          aria-label={option.ariaLabel}
          disabled={disabled}
          onClick={() => onPick(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
