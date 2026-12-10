import { effectivePlan } from '@duagop/core';
import type { WorkspaceSession } from '@duagop/shared';
import { Title } from '@solidjs/meta';
import { For, Match, Show, Switch } from 'solid-js';
import { authUnavailable } from '../auth-api';
import { primaryButton, secondaryButton } from '../components/AuthLayout';
import { useOwnerSession } from '../owner-session';
import '../components/plans.css';

type Plan = WorkspaceSession['workspacePlan'];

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
  const { session, workspace, retry, busy, error, signOut } = useOwnerSession();
  const plan = () => workspace()?.workspacePlan;

  return (
    <main class="plan-main">
      <Title>Cài đặt · Dưa Góp</Title>
      <div class="plan-card plan-pad">
        <h1>Cài đặt</h1>
        <Switch>
          <Match when={session() === 'loading'}>
            <p role="status">Đang tải cài đặt…</p>
          </Match>
          <Match when={session() === 'signed-out'}>
            <p>Đăng nhập để xem gói workspace của bạn.</p>
            <a class={primaryButton} href="/signin">
              Đăng nhập
            </a>
          </Match>
          <Match when={session() === 'unavailable'}>
            <p role="alert">{authUnavailable}</p>
            <button class={primaryButton} type="button" onClick={retry}>
              Thử lại
            </button>
          </Match>
          <Match when={plan()}>
            {(current) => (
              <>
                <section aria-labelledby="settings-account">
                  <h2 id="settings-account">Tài khoản</h2>
                  <p>{workspace()?.user.email}</p>
                  <button class={secondaryButton} type="button" onClick={signOut} disabled={busy()}>
                    {busy() ? 'Đang đăng xuất…' : 'Đăng xuất'}
                  </button>
                  <Show when={error()}>
                    <p role="alert">{error()}</p>
                  </Show>
                </section>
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
    </main>
  );
}
