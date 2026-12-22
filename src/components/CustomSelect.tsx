import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Check, ChevronDown } from 'lucide-react';

export type CustomSelectOption = {
  value: string;
  label: string;
  meta?: string;
  icon?: ReactNode;
  disabled?: boolean;
};

type CustomSelectProps = {
  id?: string;
  ariaLabel: string;
  value: string;
  options: readonly CustomSelectOption[];
  onChange: (value: string) => void;
  disabled?: boolean;
  size?: 'default' | 'sm' | 'inline';
  align?: 'left' | 'right';
  title?: string;
  className?: string;
};

export function CustomSelect({
  id,
  ariaLabel,
  value,
  options,
  onChange,
  disabled = false,
  size = 'default',
  align = 'left',
  title,
  className = '',
}: CustomSelectProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };
    window.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const selected = options.find((opt) => opt.value === value) ?? options[0];

  const rootClass = [
    'fw-cselect',
    size !== 'default' ? `fw-cselect--${size}` : '',
    open ? 'fw-cselect--open' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  function stepSelection(direction: 1 | -1) {
    const enabled = options.filter((opt) => !opt.disabled);
    if (enabled.length === 0) return;
    const currentIndex = enabled.findIndex((opt) => opt.value === value);
    const nextIndex =
      currentIndex === -1
        ? 0
        : (currentIndex + direction + enabled.length) % enabled.length;
    onChange(enabled[nextIndex].value);
  }

  return (
    <div className={rootClass} ref={rootRef}>
      <button
        id={id}
        type="button"
        className="fw-cselect__trigger"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        title={title}
        disabled={disabled}
        onClick={() => setOpen((prev) => !prev)}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown') {
            event.preventDefault();
            if (!open) {
              setOpen(true);
            } else {
              stepSelection(1);
            }
          } else if (event.key === 'ArrowUp') {
            event.preventDefault();
            if (!open) {
              setOpen(true);
            } else {
              stepSelection(-1);
            }
          }
        }}
      >
        <span className="fw-cselect__value">
          <span className="fw-cselect__label">{selected?.label ?? value}</span>
          {selected?.icon ? (
            <span className="fw-cselect__icon" aria-hidden="true">{selected.icon}</span>
          ) : null}
          {selected?.meta ? (
            <span className="fw-cselect__meta">{selected.meta}</span>
          ) : null}
        </span>
        <ChevronDown size={14} className="fw-cselect__chevron" aria-hidden="true" />
      </button>

      {open ? (
        <ul
          className={
            align === 'right'
              ? 'fw-cselect__menu fw-cselect__menu--right'
              : 'fw-cselect__menu'
          }
          role="listbox"
          aria-label={ariaLabel}
        >
          {options.map((opt) => {
            const isSelected = opt.value === value;
            return (
              <li key={opt.value} role="presentation">
                <button
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  disabled={opt.disabled}
                  className={
                    isSelected
                      ? 'fw-cselect__option fw-cselect__option--selected'
                      : 'fw-cselect__option'
                  }
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                  }}
                >
                  <span className="fw-cselect__option-main">
                    <span className="fw-cselect__option-label-wrap">
                      <span className="fw-cselect__option-label">{opt.label}</span>
                      {opt.icon ? (
                        <span className="fw-cselect__icon" aria-hidden="true">{opt.icon}</span>
                      ) : null}
                    </span>
                    {opt.meta ? (
                      <span className="fw-cselect__option-meta">{opt.meta}</span>
                    ) : null}
                  </span>
                  {isSelected ? (
                    <Check size={13} className="fw-cselect__option-check" aria-hidden="true" />
                  ) : null}
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
