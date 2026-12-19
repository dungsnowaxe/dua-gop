import type { JSX } from '@solidjs/web';
import { omit } from 'solid-js';
import { css } from '../../../styled-system/css';

/** shadcn/ui Card family. */
export const cardClass = css({
  background: 'var(--card)',
  color: 'var(--card-foreground)',
  border: '1px solid var(--border)',
  borderRadius: 'var(--radius)',
  overflow: 'hidden',
});

const headerClass = css({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: '0.75rem',
  paddingInline: '1rem',
  paddingTop: '0.875rem',
  paddingBottom: '0.5rem',
});
const contentClass = css({ padding: '1rem' });
const descriptionClass = css({ color: 'var(--muted-foreground)', fontSize: '0.875rem' });

type DivProps = JSX.HTMLAttributes<HTMLDivElement> & { class?: string };

export function Card(props: DivProps) {
  const rest = omit(props, 'class');
  return <div {...rest} class={[cardClass, props.class]} />;
}
export function CardHeader(props: DivProps) {
  const rest = omit(props, 'class');
  return <div {...rest} class={[headerClass, props.class]} />;
}
export function CardContent(props: DivProps) {
  const rest = omit(props, 'class');
  return <div {...rest} class={[contentClass, props.class]} />;
}
export function CardDescription(props: { class?: string; children: JSX.Element }) {
  return <p class={[descriptionClass, props.class]}>{props.children}</p>;
}
