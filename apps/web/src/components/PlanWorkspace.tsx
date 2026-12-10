import { formatCivilDate, formatVnd, providerRenewals } from '@duagop/core';
import {
  ContactSchema,
  HomeSchema,
  JoinedPlanSchema,
  PlanSchema,
  type Contact,
  type HomeSnapshot,
  type JoinedPlan,
  type Plan,
  type PlanCreate,
  type WorkspaceSession,
} from '@duagop/shared';
import { useNavigate } from '@solidjs/router';
import { createMemo, createSignal, For, Match, onSettled, Show, Switch } from 'solid-js';
import { HostedPlan } from './HostedPlan';
import { JoinedPlanDraft, PlanDeletion, PlanEditor, primary, secondary } from './PlanDialog';
import './plans.css';

const usd = new Intl.NumberFormat('vi-VN', {
  style: 'currency',
  currency: 'USD',
  currencyDisplay: 'narrowSymbol',
});
const money = (amount: number, currency: 'VND' | 'USD') =>
  currency === 'VND' ? formatVnd(amount) : usd.format(amount / 100);
const cadenceLabel = (months: number) =>
  months === 1 ? 'Hàng tháng' : months === 12 ? 'Hàng năm' : `Mỗi ${months} tháng`;
const planHref = (id: string) => `/plans/${id}`;

function daysAfter(date: string, days: number) {
  const utc = new Date(`${date}T00:00:00Z`);
  utc.setUTCDate(utc.getUTCDate() + days);
  return utc.toISOString().slice(0, 10);
}

const iconPaths = {
  home: 'M3 10.5 12 3l9 7.5M5 9v11h5v-6h4v6h5V9',
  plans: 'm12 3 9 5-9 5-9-5 9-5ZM3 12l9 5 9-5M3 16l9 5 9-5',
  add: 'M12 5v14M5 12h14',
  back: 'm15 18-6-6 6-6',
  options: 'M5 12h.01M12 12h.01M19 12h.01',
  settings: 'M4 7h5m4 0h7M4 17h9m4 0h3M9 4v6m8 4v6',
};

function Icon(props: { name: keyof typeof iconPaths }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill="none"
      stroke="currentColor"
      stroke-width={props.name === 'options' ? '3' : '1.8'}
      stroke-linecap="round"
      stroke-linejoin="round"
    >
      <path d={iconPaths[props.name]} />
    </svg>
  );
}

function EmptyPlans(props: { onAdd: () => void }) {
  return (
    <div class="plan-card plan-empty">
      <img src="/bat-dua.svg" alt="" width="76" height="76" />
      <h2>Bát còn trống</h2>
      <p>Thêm gói để theo dõi tiền mình trả hoặc chia phần góp với mọi người.</p>
      <button type="button" class={[primary, 'plan-primary']} onClick={() => props.onAdd()}>
        <Icon name="add" />
        Thêm gói đầu tiên
      </button>
    </div>
  );
}

type PlanRow = {
  id: string;
  name: string;
  detail: string;
  amountMinor: number;
  currency: 'VND' | 'USD';
};

function planRows(snapshot: HomeSnapshot): PlanRow[] {
  return [
    ...snapshot.plans.map((plan) => ({
      id: plan.id,
      name: plan.name,
      detail: `${cadenceLabel(plan.intervalMonths)} · ${planKind(plan)}`,
      amountMinor: plan.amountMinor,
      currency: plan.currency,
    })),
    ...snapshot.joinedPlans.map((plan) => ({
      id: plan.id,
      name: plan.name,
      detail: `${cadenceLabel(plan.intervalMonths)} · Góp với ${plan.recipient.name}`,
      amountMinor: plan.amountMinor,
      currency: plan.currency,
    })),
  ];
}

function PlanList(props: { rows: PlanRow[] }) {
  return (
    <ul class="plan-card plan-rows">
      <For each={props.rows}>
        {(row) => (
          <li>
            <a class="plan-row" href={planHref(row.id)} aria-label={row.name}>
              <span class="plan-initial" aria-hidden="true">
                {Array.from(row.name)[0]?.toLocaleUpperCase('vi-VN')}
              </span>
              <span class="plan-row-title">
                <strong>{row.name}</strong>
                <small>{row.detail}</small>
              </span>
              <b class="plan-money">{money(row.amountMinor, row.currency)}</b>
            </a>
          </li>
        )}
      </For>
    </ul>
  );
}

function HomePlans(props: { snapshot: HomeSnapshot; onAdd: () => void }) {
  const rows = createMemo(() => planRows(props.snapshot));
  const upcoming = createMemo(() => {
    const { plans, joinedPlans, today } = props.snapshot;
    const end = daysAfter(today, 30);
    const schedules = [
      ...plans.map((plan) => ({ plan, anchor: plan.renewalAnchor })),
      ...joinedPlans.map((plan) => ({
        plan: {
          id: plan.id,
          name: plan.name,
          amountMinor: plan.amountMinor,
          currency: plan.currency,
          intervalMonths: plan.intervalMonths,
        },
        anchor: plan.dueAnchor,
      })),
    ];
    return schedules
      .flatMap(({ plan, anchor }) =>
        providerRenewals(
          { renewalAnchor: anchor, intervalMonths: plan.intervalMonths },
          today,
          end,
        ).map((date) => ({ plan, date })),
      )
      .sort((a, b) => a.date.localeCompare(b.date));
  });
  return (
    <Show when={rows().length} fallback={<EmptyPlans onAdd={props.onAdd} />}>
      <div class="plan-dashboard">
        <section class="plan-home-list" aria-labelledby="home-plans">
          <div class="plan-section-heading">
            <h2 id="home-plans">Các gói</h2>
            <a href="/plans">Xem tất cả</a>
          </div>
          <PlanList rows={rows().slice(0, 6)} />
        </section>
        <section class="plan-card plan-total" aria-labelledby="provider-total">
          <h2 id="provider-total">Tháng này mình trả</h2>
          <p class="plan-muted">Dự kiến trả nhà cung cấp và phần góp</p>
          <dl>
            <div>
              <dt>VND</dt>
              <dd>{money(props.snapshot.totals.VND, 'VND')}</dd>
            </div>
            <div>
              <dt>USD</dt>
              <dd>{money(props.snapshot.totals.USD, 'USD')}</dd>
            </div>
          </dl>
        </section>
        <section class="plan-upcoming" aria-labelledby="upcoming-plans">
          <h2 id="upcoming-plans">30 ngày tới</h2>
          <Show
            when={upcoming().length}
            fallback={<p class="plan-card plan-pad plan-muted">Không có gói đến hạn gia hạn.</p>}
          >
            <ul class="plan-card plan-rows">
              <For each={upcoming()}>
                {({ plan, date }) => (
                  <li class="plan-row plan-charge">
                    <time datetime={date}>{formatCivilDate(date).slice(0, 5)}</time>
                    <a href={planHref(plan.id)}>{plan.name}</a>
                    <b class="plan-money">{money(plan.amountMinor, plan.currency)}</b>
                  </li>
                )}
              </For>
            </ul>
          </Show>
        </section>
      </div>
    </Show>
  );
}

function planKind(plan: Plan) {
  if (plan.hostedStatus === 'paused') return 'Mình chủ trì · Tạm dừng';
  if (plan.hostedStatus === 'cancelled') return 'Mình chủ trì · Đã hủy';
  return plan.hostedStatus ? 'Mình chủ trì' : 'Cá nhân';
}

function PlanDetails(props: { plan: Plan; onEdit: () => void; onDelete: () => void }) {
  let options!: HTMLDetailsElement;
  return (
    <>
      <a href="/plans" class="plan-back">
        <Icon name="back" />
        Các gói
      </a>
      <header class="plan-heading">
        <div>
          <h1>{props.plan.name}</h1>
          <p class="plan-muted">{props.plan.hostedStatus ? planKind(props.plan) : 'Gói cá nhân'}</p>
        </div>
        <Show when={!props.plan.hostedStatus}>
          <details class="plan-options" ref={options}>
            <summary class={secondary} aria-label="Tùy chọn gói" role="button">
              <Icon name="options" />
            </summary>
            <div>
              <button
                type="button"
                class="plan-delete-action"
                onClick={() => {
                  options.open = false;
                  options.querySelector('summary')?.focus();
                  props.onDelete();
                }}
              >
                Xóa gói
              </button>
            </div>
          </details>
        </Show>
      </header>
      <dl class="plan-card plan-facts">
        <div>
          <dt>{props.plan.hostedStatus ? 'Giá nhà cung cấp' : 'Số tiền mỗi kỳ'}</dt>
          <dd class="plan-money">
            {money(props.plan.amountMinor, props.plan.currency)}{' '}
            <small>{props.plan.currency}</small>
          </dd>
        </div>
        <div>
          <dt>{props.plan.hostedStatus ? 'Chu kỳ nhà cung cấp' : 'Chu kỳ'}</dt>
          <dd>{cadenceLabel(props.plan.intervalMonths)}</dd>
        </div>
        <div>
          <dt>Mốc gia hạn</dt>
          <dd>
            <time datetime={props.plan.renewalAnchor}>
              {formatCivilDate(props.plan.renewalAnchor)}
            </time>
          </dd>
        </div>
        <div>
          <dt>Phương thức thanh toán</dt>
          <dd>{props.plan.paymentMethod}</dd>
        </div>
      </dl>
      <button type="button" class={secondary} onClick={() => props.onEdit()}>
        Sửa gói
      </button>
    </>
  );
}

// Expected dues only: no ledger of money sent, so no confirmation button.
function JoinedPlanDetails(props: { plan: JoinedPlan; onEdit: () => void; onDelete: () => void }) {
  let options!: HTMLDetailsElement;
  return (
    <>
      <a href="/plans" class="plan-back">
        <Icon name="back" />
        Các gói
      </a>
      <header class="plan-heading">
        <div>
          <h1>{props.plan.name}</h1>
          <p class="plan-muted">Góp với {props.plan.recipient.name}</p>
        </div>
        <details class="plan-options" ref={options}>
          <summary class={secondary} aria-label="Tùy chọn gói" role="button">
            <Icon name="options" />
          </summary>
          <div>
            <button
              type="button"
              class="plan-delete-action"
              onClick={() => {
                options.open = false;
                options.querySelector('summary')?.focus();
                props.onDelete();
              }}
            >
              Xóa gói
            </button>
          </div>
        </details>
      </header>
      <dl class="plan-card plan-facts">
        <div>
          <dt>Phần mình góp mỗi kỳ</dt>
          <dd class="plan-money">
            {money(props.plan.amountMinor, props.plan.currency)}{' '}
            <small>{props.plan.currency}</small>
          </dd>
        </div>
        <div>
          <dt>Chu kỳ</dt>
          <dd>{cadenceLabel(props.plan.intervalMonths)}</dd>
        </div>
        <div>
          <dt>Hạn góp đầu tiên</dt>
          <dd>
            <time datetime={props.plan.dueAnchor}>{formatCivilDate(props.plan.dueAnchor)}</time>
          </dd>
        </div>
        <div>
          <dt>Người nhận</dt>
          <dd>{props.plan.recipient.name}</dd>
        </div>
      </dl>
      <button type="button" class={secondary} onClick={() => props.onEdit()}>
        Sửa gói
      </button>
    </>
  );
}

export default function PlanWorkspace(props: {
  session: WorkspaceSession;
  view: 'home' | 'list' | 'detail';
  planId?: string;
  signingOut: boolean;
  authError: string;
  onSignOut: () => void;
  onSessionLost: () => void;
}) {
  const navigate = useNavigate();
  const [snapshot, setSnapshot] = createSignal<HomeSnapshot>();
  const [contacts, setContacts] = createSignal<Contact[]>([]);
  const [loadFailed, setLoadFailed] = createSignal(false);
  const [dialog, setDialog] = createSignal<'add' | 'edit' | 'delete'>();
  const controller = new AbortController();
  const activePlan = () => snapshot()?.plans.find(({ id }) => id === props.planId);
  const activeJoined = () => snapshot()?.joinedPlans.find(({ id }) => id === props.planId);
  const close = () => setDialog(undefined);
  const add = () => setDialog('add');

  async function load() {
    setLoadFailed(false);
    try {
      const [home, book] = await Promise.all([
        fetch('/api/home', { cache: 'no-store', signal: controller.signal }),
        fetch('/api/contacts', { cache: 'no-store', signal: controller.signal }),
      ]);
      if (home.status === 401 || book.status === 401) return props.onSessionLost();
      if (!home.ok || !book.ok) throw new Error('Workspace request failed');
      setSnapshot(HomeSchema.parse(await home.json()));
      setContacts(
        ContactSchema.array()
          .parse(await book.json())
          .sort((a, b) => a.name.localeCompare(b.name, 'vi')),
      );
    } catch {
      if (!controller.signal.aborted) setLoadFailed(true);
    }
  }

  onSettled(() => {
    void load();
    return () => controller.abort();
  });

  function rememberContact(contact: Contact) {
    setContacts((current) =>
      [...current, contact].sort((a, b) => a.name.localeCompare(b.name, 'vi')),
    );
  }

  async function save(input: PlanCreate, id?: string): Promise<string | void> {
    try {
      const response = await fetch(id ? `/api${planHref(id)}` : '/api/plans', {
        method: id ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
        signal: controller.signal,
      });
      if (response.status === 401) return props.onSessionLost();
      if (!id && response.status === 409) {
        const { limit }: { limit?: number } = await response.json();
        const maximum = typeof limit === 'number' ? ` ${limit} gói` : '';
        return `Bạn đã đạt giới hạn${maximum} của Free. Xóa một gói không dùng trước khi thêm gói mới.`;
      }
      if (response.status === 404)
        return 'Gói này không còn trong danh sách. Hủy rồi tải lại trang.';
      if (!response.ok) return 'Chưa lưu được gói. Bạn thử lại nhé.';
      const saved = PlanSchema.parse(await response.json());
      close();
      if (saved.id === props.planId) void load();
      else navigate(planHref(saved.id));
    } catch {
      return 'Chưa kết nối được. Kiểm tra kết nối rồi thử lại nhé.';
    }
  }

  async function saveJoined(draft: JoinedPlanDraft, id?: string): Promise<string | void> {
    try {
      let recipientContactId = draft.recipientContactId;
      if (!recipientContactId && draft.recipientName) {
        const created = await fetch('/api/contacts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: draft.recipientName }),
          signal: controller.signal,
        });
        if (created.status === 401) return props.onSessionLost();
        if (created.status === 409) {
          const { limit }: { limit?: number } = await created.json();
          const maximum = typeof limit === 'number' ? ` ${limit} người` : '';
          return `Danh bạ đã đủ${maximum} của Free. Chọn một người nhận có sẵn nhé.`;
        }
        if (!created.ok) return 'Chưa lưu được người nhận. Bạn thử lại nhé.';
        const contact = ContactSchema.parse(await created.json());
        rememberContact(contact);
        recipientContactId = contact.id;
      }
      const response = await fetch(id ? `/api/joined-plans/${id}` : '/api/joined-plans', {
        method: id ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...draft, recipientContactId }),
        signal: controller.signal,
      });
      if (response.status === 401) return props.onSessionLost();
      if (response.status === 409) {
        const { limit }: { limit?: number } = await response.json();
        const maximum = typeof limit === 'number' ? ` ${limit} gói` : '';
        return `Bạn đã đạt giới hạn${maximum} của Free. Xóa một gói không dùng trước khi thêm gói mới.`;
      }
      if (response.status === 404)
        return 'Gói hoặc người nhận này không còn trong danh sách. Hủy rồi tải lại trang.';
      if (!response.ok) return 'Chưa lưu được gói. Bạn thử lại nhé.';
      const saved = JoinedPlanSchema.parse(await response.json());
      close();
      if (saved.id === props.planId) void load();
      else navigate(planHref(saved.id));
    } catch {
      return 'Chưa kết nối được. Kiểm tra kết nối rồi thử lại nhé.';
    }
  }

  async function removeJoined(id: string) {
    try {
      const response = await fetch(`/api/joined-plans/${id}`, {
        method: 'DELETE',
        signal: controller.signal,
      });
      if (response.status === 401) return props.onSessionLost();
      if (!response.ok && response.status !== 404) return 'Chưa xóa được gói. Bạn thử lại nhé.';
      close();
      navigate('/plans', { replace: true });
    } catch {
      return 'Chưa kết nối được. Kiểm tra kết nối rồi thử lại nhé.';
    }
  }

  async function remove(id: string) {
    try {
      const response = await fetch(`/api${planHref(id)}`, {
        method: 'DELETE',
        signal: controller.signal,
      });
      if (response.status === 401) return props.onSessionLost();
      if (!response.ok && response.status !== 404) return 'Chưa xóa được gói. Bạn thử lại nhé.';
      close();
      navigate('/plans', { replace: true });
    } catch {
      return 'Chưa kết nối được. Kiểm tra kết nối rồi thử lại nhé.';
    }
  }

  return (
    <div class="plan-workspace">
      <aside class="plan-sidebar">
        <a class="plan-brand" href="/">
          <img src="/bat-dua.svg" alt="" width="32" height="32" />
          Dưa Góp
        </a>
        <nav aria-label="Không gian làm việc">
          <a href="/" aria-current={props.view === 'home' ? 'page' : undefined}>
            <Icon name="home" />
            Trang chủ
          </a>
          <a href="/plans" aria-current={props.view !== 'home' ? 'page' : undefined}>
            <Icon name="plans" />
            Các gói
          </a>
          <a href="/settings">
            <Icon name="settings" />
            Cài đặt
          </a>
          <button
            class={['plan-quick-add', secondary]}
            type="button"
            aria-label="Thêm gói"
            disabled={!snapshot() || loadFailed()}
            onClick={add}
          >
            <Icon name="add" />
          </button>
        </nav>
        <div class="plan-account">
          <p class="plan-muted">{props.session.user.email}</p>
          <button
            type="button"
            class={secondary}
            disabled={props.signingOut}
            onClick={() => props.onSignOut()}
          >
            {props.signingOut ? 'Đang đăng xuất…' : 'Đăng xuất'}
          </button>
          <Show when={props.authError}>
            <p class="plan-error" role="alert">
              {props.authError}
            </p>
          </Show>
        </div>
      </aside>
      <main class="plan-main">
        <Switch>
          <Match when={loadFailed()}>
            <div class="plan-card plan-pad">
              <p role="alert">Chưa tải được các gói. Kiểm tra kết nối rồi thử lại nhé.</p>
              <button type="button" class={secondary} onClick={() => void load()}>
                Thử lại
              </button>
            </div>
          </Match>
          <Match when={!snapshot()}>
            <p role="status" class="plan-card plan-pad">
              Đang tải các gói…
            </p>
          </Match>
          <Match when={snapshot()}>
            {(data) => (
              <>
                <Switch>
                  <Match when={props.view === 'detail'}>
                    <Show
                      when={activeJoined()}
                      fallback={
                        <Show
                          when={activePlan()}
                          fallback={
                            <div class="plan-card plan-pad">
                              <h1>Không tìm thấy gói</h1>
                              <a class="plan-back" href="/plans">
                                Về các gói
                              </a>
                            </div>
                          }
                        >
                          {(plan) => (
                            <>
                              <PlanDetails
                                plan={plan()}
                                onEdit={() => setDialog('edit')}
                                onDelete={() => setDialog('delete')}
                              />
                              <Show when={plan().hostedStatus && plan().id} keyed>
                                {(_id) => (
                                  <HostedPlan
                                    plan={plan()}
                                    today={data().today}
                                    ownerName={props.session.user.name || 'Bạn'}
                                    contacts={contacts()}
                                    onContact={rememberContact}
                                    onSessionLost={props.onSessionLost}
                                    onChange={() => void load()}
                                  />
                                )}
                              </Show>
                            </>
                          )}
                        </Show>
                      }
                    >
                      {(plan) => (
                        <JoinedPlanDetails
                          plan={plan()}
                          onEdit={() => setDialog('edit')}
                          onDelete={() => setDialog('delete')}
                        />
                      )}
                    </Show>
                  </Match>
                  <Match when={props.view !== 'detail'}>
                    <header class="plan-heading">
                      <div>
                        <h1>
                          {props.view === 'home'
                            ? `Chào ${props.session.user.name || props.session.user.email}`
                            : 'Các gói'}
                        </h1>
                        <Show when={props.view === 'home'}>
                          <p class="plan-muted">
                            Tháng {Number(data().month.slice(5))}/{data().month.slice(0, 4)}
                          </p>
                        </Show>
                      </div>
                      <Show when={data().plans.length + data().joinedPlans.length}>
                        <button
                          class={[primary, 'plan-primary plan-header-add']}
                          type="button"
                          onClick={add}
                        >
                          <Icon name="add" />
                          Thêm gói
                        </button>
                      </Show>
                    </header>
                    <Show
                      when={props.view === 'home'}
                      fallback={
                        <Show when={planRows(data()).length} fallback={<EmptyPlans onAdd={add} />}>
                          <PlanList rows={planRows(data())} />
                        </Show>
                      }
                    >
                      <HomePlans snapshot={data()} onAdd={add} />
                    </Show>
                  </Match>
                </Switch>
                <Show when={dialog() === 'add'}>
                  <PlanEditor
                    today={data().today}
                    contacts={contacts()}
                    onSave={(input) =>
                      'dueAnchor' in input ? saveJoined(input) : save(input as PlanCreate)
                    }
                    onClose={close}
                  />
                </Show>
                <Show when={dialog() === 'edit' && activePlan()}>
                  {(plan) => (
                    <PlanEditor
                      plan={plan()}
                      today={data().today}
                      contacts={contacts()}
                      onSave={(input) => save(input as PlanCreate, plan().id)}
                      onClose={close}
                    />
                  )}
                </Show>
                <Show when={dialog() === 'edit' && activeJoined()}>
                  {(plan) => (
                    <PlanEditor
                      joinedPlan={plan()}
                      today={data().today}
                      contacts={contacts()}
                      onSave={(input) => saveJoined(input as JoinedPlanDraft, plan().id)}
                      onClose={close}
                    />
                  )}
                </Show>
                <Show when={dialog() === 'delete' && activePlan()}>
                  {(plan) => (
                    <PlanDeletion
                      name={plan().name}
                      onDelete={() => remove(plan().id)}
                      onClose={close}
                    />
                  )}
                </Show>
                <Show when={dialog() === 'delete' && activeJoined()}>
                  {(plan) => (
                    <PlanDeletion
                      name={plan().name}
                      joined
                      onDelete={() => removeJoined(plan().id)}
                      onClose={close}
                    />
                  )}
                </Show>
              </>
            )}
          </Match>
        </Switch>
      </main>
    </div>
  );
}
