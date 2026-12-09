import { WorkspaceSessionSchema, type WorkspaceSession } from '@duagop/shared';
import { createSignal, Match, onSettled, Show, Switch } from 'solid-js';
import { authResponseError, authUnavailable, postAuth } from '../auth-api';
import AuthLayout, { primaryButton } from './AuthLayout';
import PlanWorkspace from './PlanWorkspace';
import SignIn from './SignIn';

type SessionState = 'loading' | 'signed-out' | 'unavailable' | WorkspaceSession;

export default function OwnerWorkspace(props: {
  view: 'home' | 'list' | 'detail';
  planId?: string;
}) {
  const [session, setSession] = createSignal<SessionState>('loading');
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal('');
  let sessionRequest: AbortController | undefined;
  const workspace = () => {
    const current = session();
    return typeof current === 'object' ? current : undefined;
  };

  async function loadSession(showLoading = false) {
    sessionRequest?.abort();
    const request = new AbortController();
    sessionRequest = request;
    if (showLoading) setSession('loading');
    let next: SessionState = 'unavailable';
    try {
      const response = await fetch('/api/me', { signal: request.signal, cache: 'no-store' });
      if (response.status === 401) next = 'signed-out';
      else if (response.ok) next = WorkspaceSessionSchema.parse(await response.json());
    } catch {
      // Failed checks leave the workspace unavailable; superseded checks are ignored below.
    }
    if (!request.signal.aborted) setSession(next);
  }

  onSettled(() => {
    void loadSession();
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted && !busy()) void loadSession(true);
    };
    const focus = () => {
      if (!busy()) void loadSession();
    };
    window.addEventListener('pageshow', restore);
    window.addEventListener('focus', focus);
    return () => {
      sessionRequest?.abort();
      window.removeEventListener('pageshow', restore);
      window.removeEventListener('focus', focus);
    };
  });

  function sessionLost() {
    sessionRequest?.abort();
    setSession('signed-out');
  }

  async function signOut() {
    if (busy()) return;
    sessionRequest?.abort();
    setBusy(true);
    setError('');
    try {
      const response = await postAuth('sign-out');
      if (response.ok || response.status === 401) sessionLost();
      else setError(authResponseError(response));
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
            <button class={primaryButton} type="button" onClick={() => void loadSession(true)}>
              Thử lại
            </button>
          </div>
        </AuthLayout>
      </Match>
      <Match when={workspace()}>
        {(current) => (
          <Show when={current().accountId} keyed>
            <PlanWorkspace
              session={current()}
              view={props.view}
              planId={props.planId}
              signingOut={busy()}
              authError={error()}
              onSignOut={() => void signOut()}
              onSessionLost={sessionLost}
            />
          </Show>
        )}
      </Match>
    </Switch>
  );
}
