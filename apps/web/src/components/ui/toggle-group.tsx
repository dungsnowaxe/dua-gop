import { For } from 'solid-js';
import { css } from '../../../styled-system/css';

/**
 * shadcn/ui ToggleGroup (type="single"), rendered as a radio group so screen
 * readers announce one choice. Used for the 1/2/3/6/12-month chips.
 */
const groupClass = css({
  display: 'flex',
  flexWrap: 'wrap',
  gap: '0.25rem',
  padding: '0.25rem',
  borderRadius: '999px',
  background: 'var(--secondary)',
});
const itemClass = css({
  flex: '1 0 auto',
  minWidth: '2.75rem',
  minHeight: '2.5rem',
  paddingInline: '0.75rem',
  borderRadius: '999px',
  fontWeight: '650',
  color: 'var(--muted-foreground)',
  cursor: 'pointer',
  touchAction: 'manipulation',
  _focusVisible: { outline: '2px solid var(--ring)', outlineOffset: '2px' },
  '&[aria-checked=true]': {
    color: 'var(--primary-hover)',
    background: 'var(--card)',
    boxShadow: '0 1px 2px #39281021',
  },
});

export function ToggleGroup<T extends string | number>(props: {
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
  disabled?: boolean;
}) {
  const move = (event: KeyboardEvent, index: number) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const next = props.options[(index + step + props.options.length) % props.options.length];
    if (!next) return;
    props.onChange(next.value);
    const group = (event.currentTarget as HTMLElement).parentElement;
    group?.querySelector<HTMLButtonElement>(`[data-value="${String(next.value)}"]`)?.focus();
  };
  return (
    <div role="radiogroup" aria-label={props.label} class={groupClass}>
      <For each={props.options}>
        {(option, index) => (
          <button
            type="button"
            role="radio"
            class={itemClass}
            data-value={String(option.value)}
            aria-checked={option.value === props.value ? 'true' : 'false'}
            tabindex={option.value === props.value ? 0 : -1}
            disabled={props.disabled}
            onClick={() => props.onChange(option.value)}
            onKeyDown={(event) => move(event, index())}
          >
            {option.label}
          </button>
        )}
      </For>
    </div>
  );
}
