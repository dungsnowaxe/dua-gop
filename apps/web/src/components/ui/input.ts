import { css } from '../../../styled-system/css';

/** shadcn/ui Input. */
export const inputClass = css({
  width: '100%',
  minHeight: '2.75rem',
  paddingInline: '0.875rem',
  borderRadius: '0.75rem',
  border: '1px solid var(--input)',
  background: 'var(--card)',
  color: 'var(--foreground)',
  fontSize: '1rem',
  fontVariantNumeric: 'tabular-nums',
  _placeholder: { color: 'var(--muted-foreground)' },
  _focusVisible: { outline: '2px solid var(--ring)', outlineOffset: '2px' },
  _disabled: { opacity: 0.6 },
});
