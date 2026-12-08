import { WorkspaceSessionSchema, type WorkspaceSession } from '@duagop/shared';
import { createSignal, Match, onSettled, Show, Switch } from 'solid-js';
import { authRateLimited, authUnavailable, postAuth } from '../auth-api';
import AuthLayout, { primaryButton, secondaryButton } from '../components/AuthLayout';
import SignIn from '../components/SignIn';

type SessionState = 'loading' | 'signed-out' | 'unavailable' | WorkspaceSession;

export default function Home() {
  const [session, setSession] = createSignal<SessionState>('loading');
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal('');
  const controller = new AbortController();
  const workspace = () => {
    const current = session();
    return typeof current === 'object' ? current : undefined;
  };

  async function loadSession() {
    setSession('loading');
    try {
      const response = await fetch('/api/me', { signal: controller.signal, cache: 'no-store' });
      if (response.status === 401) {
        setSession('signed-out');
      } else if (response.ok) {
        setSession(WorkspaceSessionSchema.parse(await response.json()));
      } else {
        setSession('unavailable');
      }
    } catch {
      if (!controller.signal.aborted) setSession('unavailable');
    }
  }

  onSettled(() => {
    void loadSession();
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted) void loadSession();
    };
    window.addEventListener('pageshow', restore);
    return () => {
      controller.abort();
      window.removeEventListener('pageshow', restore);
    };
  });

  async function signOut() {
    if (busy()) return;
    setBusy(true);
    setError('');
    try {
      const response = await postAuth('sign-out');
      if (response.ok || response.status === 401) setSession('signed-out');
      else setError(response.status === 429 ? authRateLimited : authUnavailable);
    } catch {
      setError(authUnavailable);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Switch>
      <Match when={session() === 'signed-out'}>
        <SignIn />
      </Match>
      <Match when={session() === 'loading'}>
        <AuthLayout>
          <div class="auth-actions">
            <p role="status">Đang kiểm tra phiên đăng nhập…</p>
          </div>
        </AuthLayout>
      </Match>
      <Match when={session() === 'unavailable'}>
        <AuthLayout>
          <div class="auth-actions">
            <p role="alert">{authUnavailable}</p>
            <button class={primaryButton} type="button" onClick={() => void loadSession()}>
              Thử lại
            </button>
          </div>
        </AuthLayout>
      </Match>
      <Match when={workspace()}>
        {(workspace) => (
          <AuthLayout>
            <div class="auth-actions">
              <h2>Không gian làm việc</h2>
              <p>Chào {workspace().user.name || workspace().user.email}!</p>
              <p class="auth-owner">{workspace().user.email}</p>
              <a class={secondaryButton} href="/settings">
                Cài đặt
              </a>
              <button
                class={secondaryButton}
                type="button"
                disabled={busy()}
                onClick={() => void signOut()}
              >
                {busy() ? 'Đang đăng xuất…' : 'Đăng xuất'}
              </button>
              <Show when={error()}>
                <p class="auth-error" role="alert">
                  {error()}
                </p>
              </Show>
            </div>
          </AuthLayout>
        )}
      </Match>
    </Switch>
  );
}
