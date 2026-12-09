import { Match, Show, Switch } from 'solid-js';
import { authUnavailable } from '../auth-api';
import { useOwnerSession } from '../owner-session';
import { primaryButton } from './AuthLayout';
import PlanWorkspace from './PlanWorkspace';
import SignIn from './SignIn';

export default function OwnerWorkspace(props: {
  view: 'home' | 'list' | 'detail';
  planId?: string;
}) {
  const { session, workspace, busy, error, retry, sessionLost, signOut } = useOwnerSession();

  return (
    <Switch>
      <Match when={session() === 'signed-out'}>
        <SignIn />
      </Match>
      <Match when={session() === 'loading'}>
        <main class="plan-main">
          <p role="status">Đang tải không gian làm việc…</p>
        </main>
      </Match>
      <Match when={session() === 'unavailable'}>
        <main class="plan-main">
          <p role="alert">{authUnavailable}</p>
          <button class={primaryButton} type="button" onClick={retry}>
            Thử lại
          </button>
        </main>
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
              onSignOut={signOut}
              onSessionLost={sessionLost}
            />
          </Show>
        )}
      </Match>
    </Switch>
  );
}
