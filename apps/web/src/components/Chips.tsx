interface ChipOption {
  value: string;
  label: string;
  count?: number;
}

interface ChipsProps {
  options: ChipOption[];
  value: string;
  onChange: (value: string) => void;
  label?: string;
}

export function Chips({ options, value, onChange, label = 'تصفية' }: ChipsProps) {
  return (
    <div className="chips" role="group" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          className={`chip ${value === option.value ? 'is-active' : ''}`}
          onClick={() => onChange(option.value)}
          aria-pressed={value === option.value}
        >
          {option.label}
          {typeof option.count === 'number' && <span className="chip-count">{option.count}</span>}
        </button>
      ))}
    </div>
  );
}
