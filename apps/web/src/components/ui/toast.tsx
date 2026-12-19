import { createSignal, onSettled, Show } from 'solid-js';
import { css } from '../../../styled-system/css';

/** A single shadcn/Sonner-style toast with an optional action, e.g. Hoàn tác. */
const toastClass = css({
  position: 'fixed',
  insetInline: '0.75rem',
  bottom: 'calc(5.25rem + env(safe-area-inset-bottom, 0px))',
  zIndex: 30,
  display: 'flex',
  alignItems: 'center',
  gap: '0.75rem',
  maxWidth: '28rem',
  marginInline: 'auto',
  paddingBlock: '0.5rem',
  paddingInlineStart: '1rem',
  paddingInlineEnd: '0.5rem',
  borderRadius: '999px',
  color: '#fffdf8',
  background: '#2d2219',
  boxShadow: '0 8px 24px #2d22192b',
  fontSize: '0.9375rem',
  md: { insetInline: 'auto', right: '1.5rem', bottom: '1.5rem' },
  '& p': { flex: 1, minWidth: 0 },
  '& button': {
    minHeight: '2.25rem',
    paddingInline: '0.875rem',
    borderRadius: '999px',
    color: '#2d2219',
    background: '#f4daa4',
    fontWeight: '700',
    cursor: 'pointer',
  },
});

export type ToastMessage = { text: string; action?: { label: string; run: () => void } };

export function Toast(props: { message: ToastMessage; onDismiss: () => void; duration?: number }) {
  const [busy, setBusy] = createSignal(false);
  onSettled(() => {
    const timer = setTimeout(() => props.onDismiss(), props.duration ?? 8000);
    return () => clearTimeout(timer);
  });
  return (
    <div class={toastClass} role="status" aria-live="polite">
      <p>{props.message.text}</p>
      <Show when={props.message.action}>
        {(action) => (
          <button
            type="button"
            disabled={busy()}
            onClick={() => {
              setBusy(true);
              action().run();
            }}
          >
            {action().label}
          </button>
        )}
      </Show>
    </div>
  );
}
