import { effectivePlan } from '@duagop/core';
import { WorkspaceSessionSchema, type WorkspaceSession } from '@duagop/shared';
import { Title } from '@solidjs/meta';
import { createSignal, For, Match, onSettled, Show, Switch } from 'solid-js';
import { authUnavailable } from '../auth-api';
import AuthLayout, { primaryButton, secondaryButton } from '../components/AuthLayout';

type Plan = WorkspaceSession['workspacePlan'];
type State = 'loading' | 'signed-out' | 'unavailable' | Plan;

const limitLabels = {
  plans: 'Gói',
  people: 'Người góp',
  activeShareLinks: 'Link chỉ xem đang hoạt động',
};

function planLabel(plan: Plan) {
  if (effectivePlan(plan) === 'free') return 'Free';
  return plan.status === 'comped' ? 'Pro · được tặng' : 'Pro';
}

export default function Settings() {
  const [state, setState] = createSignal<State>('loading');
  const controller = new AbortController();
  const plan = () => {
    const current = state();
    return typeof current === 'object' ? current : undefined;
  };

  async function loadPlan() {
    setState('loading');
    try {
      const response = await fetch('/api/me', { signal: controller.signal, cache: 'no-store' });
      if (response.status === 401) setState('signed-out');
      else if (response.ok)
        setState(WorkspaceSessionSchema.parse(await response.json()).workspacePlan);
      else setState('unavailable');
    } catch {
      if (!controller.signal.aborted) setState('unavailable');
    }
  }

  onSettled(() => {
    void loadPlan();
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted) void loadPlan();
    };
    window.addEventListener('pageshow', restore);
    return () => {
      controller.abort();
      window.removeEventListener('pageshow', restore);
    };
  });

  return (
    <AuthLayout>
      <Title>Cài đặt · Dưa Góp</Title>
      <div class="auth-actions">
        <h2>Cài đặt</h2>
        <Switch>
          <Match when={state() === 'loading'}>
            <p role="status">Đang kiểm tra gói workspace…</p>
          </Match>
          <Match when={state() === 'signed-out'}>
            <p>Đăng nhập để xem gói workspace của bạn.</p>
            <a class={primaryButton} href="/signin">
              Đăng nhập
            </a>
          </Match>
          <Match when={state() === 'unavailable'}>
            <p role="alert">{authUnavailable}</p>
            <button class={primaryButton} type="button" onClick={() => void loadPlan()}>
              Thử lại
            </button>
          </Match>
          <Match when={plan()}>
            {(current) => (
              <>
                <p>
                  Gói workspace: <strong>{planLabel(current())}</strong>
                </p>
                <Show when={current().limits.length > 0}>
                  <ul aria-label="Giới hạn workspace">
                    <For each={current().limits}>
                      {(limit) => (
                        <li>
                          {limitLabels[limit.feature]}:{' '}
                          {limit.max === null ? 'Không giới hạn' : `tối đa ${limit.max}`}
                        </li>
                      )}
                    </For>
                  </ul>
                </Show>
              </>
            )}
          </Match>
        </Switch>
        <a class={secondaryButton} href="/">
          Trang chủ
        </a>
      </div>
    </AuthLayout>
  );
}
