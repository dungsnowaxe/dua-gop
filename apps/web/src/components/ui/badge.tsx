import type { JSX } from '@solidjs/web';
import { cva, type RecipeVariantProps } from '../../../styled-system/css';

/** shadcn/ui Badge with Dưa Góp's ledger states. */
export const badgeVariants = cva({
  base: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '0.25rem',
    paddingInline: '0.5rem',
    paddingBlock: '0.125rem',
    borderRadius: '999px',
    fontSize: '0.75rem',
    fontWeight: '700',
    lineHeight: '1.4',
    whiteSpace: 'nowrap',
    fontVariantNumeric: 'tabular-nums',
  },
  variants: {
    variant: {
      default: { color: 'var(--primary-foreground)', background: 'var(--primary)' },
      secondary: { color: 'var(--secondary-foreground)', background: 'var(--secondary)' },
      outline: { color: 'var(--muted-foreground)', border: '1px solid var(--border)' },
      success: { color: 'var(--success)', background: 'var(--success-soft)' },
      warning: { color: 'var(--warning)', background: 'var(--warning-soft)' },
      destructive: { color: 'var(--destructive)', background: 'var(--destructive-soft)' },
    },
  },
  defaultVariants: { variant: 'default' },
});

export type BadgeVariant = NonNullable<RecipeVariantProps<typeof badgeVariants>>['variant'];

export function Badge(props: { variant?: BadgeVariant; class?: string; children: JSX.Element }) {
  return (
    <span class={[badgeVariants({ variant: props.variant }), props.class]}>{props.children}</span>
  );
}
