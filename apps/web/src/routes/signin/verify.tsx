import { createSignal, Match, onSettled, Show, Switch } from 'solid-js';
import { authResponseError, authUnavailable, postAuth } from '../../auth-api';
import AuthLayout, { primaryButton } from '../../components/AuthLayout';

export default function Verify() {
  const [state, setState] = createSignal<'loading' | 'ready' | 'invalid'>('loading');
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal('');
  const readToken = () => new URLSearchParams(window.location.hash.slice(1)).get('token');

  onSettled(() => {
    const syncLink = () => {
      setError('');
      setState(readToken() ? 'ready' : 'invalid');
    };
    syncLink();
    window.addEventListener('hashchange', syncLink);
    return () => window.removeEventListener('hashchange', syncLink);
  });

  async function confirm() {
    const token = readToken();
    if (!token || busy()) return;
    setError('');
    setBusy(true);
    try {
      const response = await postAuth('magic-link/confirm', { token });
      if (response.status === 204) {
        window.location.replace('/');
        return;
      }
      // A failed confirmation must not clear or annotate a newer link.
      if (readToken() !== token) return;
      if (response.status === 400) {
        window.history.replaceState(window.history.state, '', window.location.pathname);
        setState('invalid');
        return;
      }
      setError(authResponseError(response));
    } catch {
      if (readToken() === token) setError(authUnavailable);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthLayout>
      <div class="auth-actions">
        <Switch>
          <Match when={state() === 'loading'}>
            <p role="status">Đang mở link…</p>
          </Match>
          <Match when={state() === 'ready'}>
            <h2>Đăng nhập bằng email</h2>
            <p>Bấm xác nhận để vào không gian làm việc trên thiết bị này.</p>
            <button
              class={primaryButton}
              type="button"
              disabled={busy()}
              onClick={() => void confirm()}
            >
              {busy() ? 'Đang xác nhận…' : 'Xác nhận đăng nhập'}
            </button>
          </Match>
          <Match when={state() === 'invalid'}>
            <div role="alert">
              <h2>Link đã hết hạn hoặc đã được dùng</h2>
              <p>Link đăng nhập chỉ dùng được một lần trong 15 phút. Bạn có thể xin link mới.</p>
            </div>
            <a class={primaryButton} href="/signin">
              Xin link mới
            </a>
          </Match>
        </Switch>
        <Show when={error()}>
          <p class="auth-error" role="alert">
            {error()}
          </p>
        </Show>
      </div>
    </AuthLayout>
  );
}
