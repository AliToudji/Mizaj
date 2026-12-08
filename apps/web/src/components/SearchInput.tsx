import { Search, X } from 'lucide-react';

interface SearchInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  autoFocus?: boolean;
  ariaLabel?: string;
}

export function SearchInput({
  value,
  onChange,
  placeholder = 'ابحث عن متجر، مكان، أو خدمة...',
  autoFocus = false,
  ariaLabel = 'بحث',
}: SearchInputProps) {
  return (
    <div className="search-input">
      <Search size={20} className="search-input-icon" aria-hidden="true" />
      <input
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        autoFocus={autoFocus}
        aria-label={ariaLabel}
        enterKeyHint="search"
      />
      {value && (
        <button
          type="button"
          className="search-clear"
          onClick={() => onChange('')}
          aria-label="مسح البحث"
        >
          <X size={17} />
        </button>
      )}
    </div>
  );
}
