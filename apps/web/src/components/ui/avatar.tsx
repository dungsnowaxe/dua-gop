import { css } from '../../../styled-system/css';

/** shadcn/ui Avatar with an initial as the fallback. */
const avatarClass = css({
  display: 'inline-grid',
  placeItems: 'center',
  flexShrink: 0,
  width: '2.25rem',
  height: '2.25rem',
  borderRadius: '999px',
  background: 'var(--secondary)',
  color: 'var(--foreground)',
  fontWeight: '750',
  fontSize: '0.875rem',
  '&[data-size=lg]': { width: '3rem', height: '3rem', fontSize: '1.125rem' },
});

export function initial(name: string) {
  return Array.from(name.trim())[0]?.toLocaleUpperCase('vi-VN') ?? '?';
}

export function Avatar(props: { name: string; size?: 'lg' }) {
  return (
    <span class={avatarClass} data-size={props.size} aria-hidden="true">
      {initial(props.name)}
    </span>
  );
}
