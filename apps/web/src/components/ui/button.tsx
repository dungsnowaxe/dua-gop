import type { JSX } from '@solidjs/web';
import { omit } from 'solid-js';
import { cva, type RecipeVariantProps } from '../../../styled-system/css';

/** shadcn/ui Button, ported to Solid 2 and Panda. */
export const buttonVariants = cva({
  base: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '0.5rem',
    minHeight: '2.75rem',
    paddingInline: '1rem',
    borderRadius: '999px',
    fontWeight: '650',
    fontSize: '0.9375rem',
    lineHeight: '1.2',
    whiteSpace: 'nowrap',
    cursor: 'pointer',
    touchAction: 'manipulation',
    userSelect: 'none',
    transition: 'background-color 120ms ease, border-color 120ms ease',
    _focusVisible: { outline: '2px solid var(--ring)', outlineOffset: '3px' },
    _disabled: { opacity: 0.6, cursor: 'not-allowed' },
    '& svg': { flexShrink: 0 },
  },
  variants: {
    variant: {
      default: {
        color: 'var(--primary-foreground)',
        background: 'var(--primary)',
        _hover: { background: 'var(--primary-hover)' },
      },
      destructive: {
        color: 'var(--primary-foreground)',
        background: 'var(--destructive)',
      },
      outline: {
        color: 'var(--foreground)',
        background: 'var(--card)',
        border: '1px solid var(--border)',
        _hover: { background: 'var(--muted)' },
      },
      secondary: {
        color: 'var(--secondary-foreground)',
        background: 'var(--secondary)',
        _hover: { background: 'var(--accent)' },
      },
      ghost: {
        color: 'var(--foreground)',
        background: 'transparent',
        _hover: { background: 'var(--muted)' },
      },
      link: {
        color: 'var(--primary-hover)',
        background: 'transparent',
        textDecoration: 'underline',
        textUnderlineOffset: '0.2em',
        paddingInline: '0.25rem',
      },
    },
    size: {
      default: {},
      sm: { minHeight: '2.25rem', paddingInline: '0.75rem', fontSize: '0.875rem' },
      lg: { minHeight: '3rem', paddingInline: '1.5rem', fontSize: '1rem' },
      icon: { width: '2.75rem', paddingInline: '0' },
    },
    block: { true: { width: '100%' } },
  },
  defaultVariants: { variant: 'default', size: 'default' },
});

export type ButtonVariants = NonNullable<RecipeVariantProps<typeof buttonVariants>>;

export function Button(
  props: JSX.ButtonHTMLAttributes<HTMLButtonElement> & ButtonVariants & { class?: string },
) {
  const rest = omit(props, 'variant', 'size', 'block', 'class', 'type');
  return (
    <button
      type={props.type ?? 'button'}
      class={[
        buttonVariants({ variant: props.variant, size: props.size, block: props.block }),
        props.class,
      ]}
      {...rest}
    />
  );
}
