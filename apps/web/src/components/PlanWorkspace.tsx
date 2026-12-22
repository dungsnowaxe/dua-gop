import { formatCivilDate, providerRenewals } from '@duagop/core';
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
import { useNavigate, useSearchParams } from '@solidjs/router';
import { createMemo, createSignal, For, Match, onSettled, Show, Switch } from 'solid-js';
import { HostedPlan } from './HostedPlan';
import { JoinedPlanDraft, PlanDeletion, PlanEditor, primary, secondary } from './PlanDialog';
import { planMoney as money } from './plan-money';
import { ChoiceChips } from './ChoiceChips';
import { Tag } from './StandingBadge';
import './plans.css';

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
  settings:
    'M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM9 3h6l.75 2.6 2.55.7 2.2 3.8-1.8 1.9 1.8 1.9-2.2 3.8-2.55.7L15 21H9l-.75-2.6-2.55-.7-2.2-3.8L5.3 12 3.5 10.1l2.2-3.8 2.55-.7L9 3Z',
  ledger: 'M6 3h13v18H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Zm-2 14h15M8 7h7m-7 4h5',
  check: 'm5 12.5 4.5 4.5L19 7.5',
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

const planMarks = [
  { match: /^netflix\b/i, letters: 'N', tone: 'noir' },
  { match: /^icloud\b/i, letters: 'i', tone: 'sky' },
  { match: /^spotify\b/i, letters: 'S', tone: 'lime' },
  { match: /^youtube\b/i, letters: 'Y', tone: 'red' },
  { match: /^chatgpt\b/i, letters: 'C', tone: 'jade' },
  { match: /^cursor\b/i, letters: 'Cu', tone: 'stone' },
];

function PlanMark(props: { name: string; compact?: boolean }) {
  const brand = () => planMarks.find(({ match }) => match.test(props.name));
  return (
    <span
      class={['plan-initial', { 'plan-initial-compact': props.compact }]}
      data-tone={brand()?.tone}
      aria-hidden="true"
    >
      {brand()?.letters ?? Array.from(props.name)[0]?.toLocaleUpperCase('vi-VN')}
    </span>
  );
}

type Collection = HomeSnapshot['collection'];
type ContributionStatus = Collection['plans'][string][number];

function collectedLabel(statuses: ContributionStatus[] | undefined) {
  if (!statuses?.length) return undefined;
  const paid = statuses.filter((status) => status === 'paid').length;
  return `${paid}/${statuses.length} đã góp`;
}

function planRows(snapshot: HomeSnapshot) {
  return [
    ...snapshot.plans.map((plan) => ({
      ...plan,
      dueLabel: 'Gia hạn',
      kindLabel: plan.hostedStatus
        ? (plan.hostedStatus === 'active' && collectedLabel(snapshot.collection.plans[plan.id])) ||
          planKind(plan)
        : 'Của riêng',
      statuses: snapshot.collection.plans[plan.id] ?? [],
    })),
    ...snapshot.joinedPlans.map((plan) => ({
      ...plan,
      renewalAnchor: plan.dueAnchor,
      dueLabel: 'Hạn góp',
      kindLabel: `Góp với ${plan.recipient.name}`,
      statuses: [] as ContributionStatus[],
    })),
  ];
}

function StatusDots(props: { statuses: ContributionStatus[] }) {
  return (
    <Show when={props.statuses.length}>
      <span class="plan-dots" aria-hidden="true">
        <For each={props.statuses}>{(status) => <i data-status={status} />}</For>
      </span>
    </Show>
  );
}

function OverdueCard(props: { overdue: Collection['overdue'] }) {
  const totals = () =>
    props.overdue.reduce(
      (sum, { currency, owedMinor }) => ({ ...sum, [currency]: sum[currency] + owedMinor }),
      { VND: 0, USD: 0 },
    );
  return (
    <section class="plan-card plan-overdue" aria-labelledby="overdue-title">
      <header>
        <h2 id="overdue-title">
          Quá hạn <Tag tone="overdue">{props.overdue.length}</Tag>
        </h2>
        <span class="plan-money">
          Tổng <Show when={totals().VND || !totals().USD}>{money(totals().VND, 'VND')}</Show>
          <Show when={totals().VND && totals().USD}> + </Show>
          <Show when={totals().USD}>{money(totals().USD, 'USD')}</Show>
        </span>
      </header>
      <ul class="plan-rows">
        <For each={props.overdue}>
          {(entry) => (
            <li>
              <a
                class="plan-row"
                href={`${planHref(entry.planId)}?pay=${entry.memberId}`}
                aria-label={`Ghi nhận ${entry.name}, ${entry.planName}`}
              >
                <PlanMark name={entry.planName} />
                <span class="plan-row-title">
                  <strong>{entry.name}</strong>
                  <small>{entry.planName}</small>
                </span>
                <span class="plan-overdue-amount">
                  <b class="plan-money">{money(entry.owedMinor, entry.currency)}</b>
                  <small>Quá {entry.overdueDays} ngày</small>
                </span>
              </a>
            </li>
          )}
        </For>
      </ul>
    </section>
  );
}

type PlanRow = ReturnType<typeof planRows>[number];

function nextRenewal(plan: PlanRow, today: string) {
  if (plan.renewalAnchor >= today) return plan.renewalAnchor;
  return providerRenewals(plan, today, daysAfter(today, plan.intervalMonths * 31 + 1))[0];
}

const filters = [
  { value: 'all', label: 'Tất cả' },
  { value: 'overdue', label: 'Quá hạn' },
  { value: 'personal', label: 'Của riêng' },
  { value: 'stopped', label: 'Tạm dừng' },
] as const;
type Filter = (typeof filters)[number]['value'];

function FilteredPlans(props: { plans: PlanRow[]; today: string }) {
  const [filter, setFilter] = createSignal<Filter>('all');
  const visible = () =>
    props.plans.filter((plan) => {
      const status = 'hostedStatus' in plan ? plan.hostedStatus : undefined;
      if (filter() === 'overdue') return plan.statuses.includes('overdue');
      if (filter() === 'personal') return !status && !('recipient' in plan);
      if (filter() === 'stopped') return status === 'paused' || status === 'cancelled';
      return true;
    });
  return (
    <>
      <ChoiceChips label="Lọc gói" value={filter()} options={filters} onChange={setFilter} />
      <Show
        when={visible().length}
        fallback={<p class="plan-card plan-pad plan-muted">Không có gói nào trong mục này.</p>}
      >
        <PlanList plans={visible()} today={props.today} />
      </Show>
    </>
  );
}

function PlanList(props: { plans: PlanRow[]; today: string }) {
  return (
    <ul class="plan-card plan-rows">
      <For each={props.plans}>
        {(plan) => (
          <li>
            <a
              class="plan-row"
              href={planHref(plan.id)}
              aria-label={plan.name}
              aria-describedby={`plan-${plan.id}-timing plan-${plan.id}-price`}
            >
              <PlanMark name={plan.name} />
              <span class="plan-row-title">
                <strong>{plan.name}</strong>
                <small id={`plan-${plan.id}-timing`}>
                  <Show
                    when={nextRenewal(plan, props.today)}
                    fallback={cadenceLabel(plan.intervalMonths)}
                  >
                    {(date) => (
                      <>
                        {plan.dueLabel}{' '}
                        <time datetime={date()}>{formatCivilDate(date()).slice(0, 5)}</time>
                      </>
                    )}
                  </Show>
                  {' · '}
                  {plan.kindLabel}
                </small>
              </span>
              <span class="plan-row-end">
                <b id={`plan-${plan.id}-price`} class="plan-money">
                  {money(plan.amountMinor, plan.currency)}
                </b>
                <StatusDots statuses={plan.statuses} />
              </span>
            </a>
          </li>
        )}
      </For>
    </ul>
  );
}

function HomePlans(props: { snapshot: HomeSnapshot; onAdd: () => void }) {
  // The preview emphasizes larger charges without ranking VND against USD.
  const rows = createMemo(() => planRows(props.snapshot));
  const collection = () => props.snapshot.collection;
  // Statuses exist once a hosted plan has at least one contributing member.
  const tracking = () => Object.values(collection().plans).some((statuses) => statuses.length);
  const featuredPlans = createMemo(() =>
    rows()
      .toSorted((a, b) =>
        a.currency === b.currency ? b.amountMinor - a.amountMinor : a.currency === 'VND' ? -1 : 1,
      )
      .slice(0, 6),
  );
  const upcoming = createMemo(() => {
    const { today } = props.snapshot;
    const end = daysAfter(today, 30);
    return rows()
      .flatMap((plan) => providerRenewals(plan, today, end).map((date) => ({ plan, date })))
      .sort((a, b) => a.date.localeCompare(b.date));
  });
  return (
    <Show when={rows().length} fallback={<EmptyPlans onAdd={props.onAdd} />}>
      <div class="plan-dashboard">
        <div class="plan-home-primary">
          <Switch>
            <Match when={props.snapshot.collection.overdue.length}>
              <div class="plan-home-status plan-home-alert">
                <OverdueCard overdue={props.snapshot.collection.overdue} />
              </div>
            </Match>
            <Match when={tracking()}>
              <div class="plan-home-status" data-tone="success">
                <Icon name="check" />
                <p>Cả nhà góp đủ rồi.</p>
              </div>
            </Match>
            <Match when={!tracking()}>
              <div class="plan-home-status">
                <Icon name="ledger" />
                <p>Chưa theo dõi khoản góp.</p>
              </div>
            </Match>
          </Switch>
          <section class="plan-home-list" aria-labelledby="home-plans">
            <div class="plan-section-heading">
              <h2 id="home-plans">Các gói</h2>
              <a href="/plans">Xem hết</a>
            </div>
            <PlanList plans={featuredPlans()} today={props.snapshot.today} />
          </section>
        </div>
        <div class="plan-home-secondary">
          <div class="plan-card plan-totals">
            <section class="plan-metric" aria-labelledby="provider-total">
              <h2 id="provider-total">Tháng này mình trả</h2>
              <Show
                when={props.snapshot.totals.VND || !props.snapshot.totals.USD}
                fallback={
                  <p class="plan-metric-value">{money(props.snapshot.totals.USD, 'USD')}</p>
                }
              >
                <p class="plan-metric-value">{money(props.snapshot.totals.VND, 'VND')}</p>
                <Show when={props.snapshot.totals.USD}>
                  <p class="plan-metric-sub plan-money">
                    + {money(props.snapshot.totals.USD, 'USD')}
                  </p>
                </Show>
              </Show>
            </section>
            <section class="plan-metric" aria-labelledby="collection-total">
              <h2 id="collection-total">Còn phải thu</h2>
              <Show
                when={tracking()}
                fallback={
                  <>
                    <p class="plan-metric-value" aria-hidden="true">
                      —
                    </p>
                    <p class="plan-metric-sub">Chưa có sổ góp</p>
                  </>
                }
              >
                <p class="plan-metric-value plan-money">
                  {money(
                    collection().owed.USD && !collection().owed.VND
                      ? collection().owed.USD
                      : collection().owed.VND,
                    collection().owed.USD && !collection().owed.VND ? 'USD' : 'VND',
                  )}
                </p>
                <Show when={collection().owed.VND && collection().owed.USD}>
                  <p class="plan-metric-sub plan-money">+ {money(collection().owed.USD, 'USD')}</p>
                </Show>
                <p class="plan-metric-sub plan-money">
                  Đã thu {money(collection().collected.VND, 'VND')}
                  <Show when={collection().collected.USD}>
                    {' '}
                    + {money(collection().collected.USD, 'USD')}
                  </Show>
                </p>
              </Show>
            </section>
          </div>
          <section class="plan-upcoming" aria-labelledby="upcoming-plans">
            <h2 id="upcoming-plans">30 ngày tới</h2>
            <Show
              when={upcoming().length}
              fallback={<p class="plan-card plan-pad plan-muted">Không có gói đến hạn gia hạn.</p>}
            >
              <ul class="plan-card plan-rows">
                <For each={upcoming()}>
                  {({ plan, date }) => (
                    <li>
                      <a
                        class="plan-row plan-charge"
                        href={planHref(plan.id)}
                        aria-label={plan.name}
                        aria-describedby={`due-${plan.id}-${date} cost-${plan.id}-${date}`}
                      >
                        <time id={`due-${plan.id}-${date}`} datetime={date}>
                          {formatCivilDate(date).slice(0, 5)}
                        </time>
                        <span class="plan-row-title">
                          <span class="plan-agenda-title">
                            <PlanMark name={plan.name} compact />
                            <strong>{plan.name}</strong>
                          </span>
                          <small>{plan.dueLabel}</small>
                        </span>
                        <b id={`cost-${plan.id}-${date}`} class="plan-money">
                          {money(plan.amountMinor, plan.currency)}
                        </b>
                      </a>
                    </li>
                  )}
                </For>
              </ul>
            </Show>
          </section>
        </div>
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
  onSessionLost: () => void;
}) {
  const navigate = useNavigate();
  const [search] = useSearchParams();
  const payMemberId = () => (typeof search.pay === 'string' ? search.pay : undefined);
  const greetingName = () => {
    const { name, email } = props.session.user;
    return name && name !== email ? name : email.split('@')[0] || 'bạn';
  };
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
        <div class="plan-dock">
          <nav class="plan-tabs" aria-label="Không gian làm việc">
            <a
              href="/"
              aria-label="Trang chủ"
              aria-current={props.view === 'home' ? 'page' : undefined}
            >
              <Icon name="home" />
              <span>Trang chủ</span>
            </a>
            <a
              href="/plans"
              aria-label="Các gói"
              aria-current={props.view !== 'home' ? 'page' : undefined}
            >
              <Icon name="plans" />
              <span>Các gói</span>
            </a>
            <a href="/settings" aria-label="Cài đặt">
              <Icon name="settings" />
              <span>Cài đặt</span>
            </a>
          </nav>
          <button
            class={['plan-quick-add', secondary]}
            type="button"
            aria-label="Thêm gói"
            disabled={!snapshot() || loadFailed()}
            onClick={add}
          >
            <Icon name="add" />
          </button>
        </div>
        <a class="plan-account" href="/settings" aria-label="Tài khoản">
          <span class="plan-account-avatar" aria-hidden="true">
            {Array.from(greetingName())[0]?.toLocaleUpperCase('vi-VN')}
          </span>
          <span class="plan-account-label">
            <strong>{greetingName()}</strong>
            <small>{props.session.user.email}</small>
          </span>
        </a>
      </aside>
      <main class={['plan-main', { 'plan-main-home': props.view === 'home' }]}>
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
                                    payMemberId={payMemberId()}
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
                        <h1>{props.view === 'home' ? `Chào ${greetingName()}` : 'Các gói'}</h1>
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
                          <FilteredPlans plans={planRows(data())} today={data().today} />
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
