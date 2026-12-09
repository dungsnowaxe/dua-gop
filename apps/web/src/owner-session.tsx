import { WorkspaceSessionSchema, type WorkspaceSession } from '@duagop/shared';
import { createContext, createSignal, onSettled, useContext, type ParentProps } from 'solid-js';
import { authResponseError, authUnavailable, postAuth } from './auth-api';

type SessionState = 'loading' | 'signed-out' | 'unavailable' | WorkspaceSession;

const OwnerSession = createContext<{
  session: () => SessionState;
  workspace: () => WorkspaceSession | undefined;
  busy: () => boolean;
  error: () => string;
  attach: () => () => void;
  retry: () => void;
  sessionLost: () => void;
  signOut: () => void;
}>();

export function OwnerSessionProvider(props: ParentProps) {
  const [session, setSession] = createSignal<SessionState>('loading');
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal('');
  let sessionRequest: AbortController | undefined;
  let activeViews = 0;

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
      // Failed checks leave the workspace unavailable; ignore superseded requests.
    }
    if (!request.signal.aborted) setSession(next);
  }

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

  onSettled(() => {
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted && activeViews > 0 && !busy()) void loadSession(true);
    };
    const focus = () => {
      if (activeViews > 0 && !busy()) void loadSession();
    };
    window.addEventListener('pageshow', restore);
    window.addEventListener('focus', focus);
    return () => {
      sessionRequest?.abort();
      window.removeEventListener('pageshow', restore);
      window.removeEventListener('focus', focus);
    };
  });

  const value = {
    session,
    workspace: () => {
      const current = session();
      return typeof current === 'object' ? current : undefined;
    },
    busy,
    error,
    attach: () => {
      activeViews += 1;
      if (!sessionRequest) void loadSession();
      return () => {
        activeViews -= 1;
      };
    },
    retry: () => void loadSession(true),
    sessionLost,
    signOut: () => void signOut(),
  };

  return <OwnerSession value={value}>{props.children}</OwnerSession>;
}

export function useOwnerSession() {
  const owner = useContext(OwnerSession);
  onSettled(owner.attach);
  return owner;
}
