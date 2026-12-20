import { createSignal, onSettled, Show } from 'solid-js';

export type ToastMessage = { text: string; action?: { label: string; run: () => void } };

/** A short confirmation with an optional action, such as Hoàn tác. */
export function Toast(props: { message: ToastMessage; onDismiss: () => void }) {
  const [busy, setBusy] = createSignal(false);
  onSettled(() => {
    const timer = setTimeout(() => props.onDismiss(), 8000);
    return () => clearTimeout(timer);
  });
  return (
    <div class="plan-toast" role="status" aria-live="polite">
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
