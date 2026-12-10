import { formatCivilDate, formatVnd } from '@duagop/core';
import {
  ContactSchema,
  HostedTermsSchema,
  HostingDetailSchema,
  type Contact,
  type HostedTerms,
  type HostingDetail,
  type Plan,
} from '@duagop/shared';
import { createMemo, createSignal, For, onSettled, Show } from 'solid-js';
import { PlanDialog, primary, readAmount, secondary } from './PlanDialog';

const usd = new Intl.NumberFormat('vi-VN', {
  style: 'currency',
  currency: 'USD',
  currencyDisplay: 'narrowSymbol',
});
const money = (amount: number, currency: Plan['currency']) =>
  currency === 'VND' ? formatVnd(amount) : usd.format(amount / 100);

const shareLabels = { equal: 'Chia đều', fixed: 'Cố định', exempt: 'Miễn góp' };
const stopLabels = { paused: 'Tạm dừng', cancelled: 'Hủy gói' };

function shiftDate(date: string, days: number) {
  const utc = new Date(`${date}T00:00:00Z`);
  utc.setUTCDate(utc.getUTCDate() + days);
  return utc.toISOString().slice(0, 10);
}

export function HostedPlan(props: {
  plan: Plan;
  today: string;
  ownerName: string;
  contacts: Contact[];
  onContact: (contact: Contact) => void;
  onChange: () => void;
  onSessionLost: () => void;
}) {
  const [detail, setDetail] = createSignal<HostingDetail>();
  const [error, setError] = createSignal(false);
  const [editing, setEditing] = createSignal(false);
  const [stopping, setStopping] = createSignal<'paused' | 'cancelled'>();
  const controller = new AbortController();
  const path = () => `/api/plans/${props.plan.id}/hosting`;
  const quote = createMemo(() => {
    const periods = detail()?.periods ?? [];
    return periods.find(({ startsOn }) => startsOn >= props.today) ?? periods.at(-1);
  });
  const members = () => detail()?.members ?? [];
  const available = () =>
    props.contacts.filter(({ id }) => !members().some(({ contact }) => contact.id === id));
  const amount = (value: number) => money(value, props.plan.currency);

  async function load() {
    setError(false);
    try {
      const from = shiftDate(props.today, -365);
      const query = new URLSearchParams({
        from,
        to: shiftDate(props.today, 366),
      });
      const response = await fetch(`${path()}?${query}`, {
        cache: 'no-store',
        signal: controller.signal,
      });
      if (response.status === 401) return props.onSessionLost();
      if (!response.ok) throw new Error('Hosting read failed');
      const current = HostingDetailSchema.parse(await response.json());
      if (current.stoppedOn && !current.periods.length && current.stoppedOn < from) {
        const history = new URLSearchParams({
          from: shiftDate(current.stoppedOn, -731),
          to: current.stoppedOn,
        });
        const archived = await fetch(`${path()}?${history}`, {
          cache: 'no-store',
          signal: controller.signal,
        });
        if (archived.status === 401) return props.onSessionLost();
        if (!archived.ok) throw new Error('Hosting history read failed');
        setDetail(HostingDetailSchema.parse(await archived.json()));
      } else setDetail(current);
    } catch {
      if (!controller.signal.aborted) setError(true);
    }
  }

  onSettled(() => {
    void load();
    return () => controller.abort();
  });

  const post = (url: string, input: object) =>
    fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
      signal: controller.signal,
    });

  async function createContact(name: string) {
    const response = await post('/api/contacts', { name });
    if (response.status === 401) {
      props.onSessionLost();
      return;
    }
    if (response.status === 409) return 'Danh bạ Free đã đủ 30 người. Chọn liên hệ có sẵn nhé.';
    if (!response.ok) return 'Chưa lưu được liên hệ. Bạn thử lại nhé.';
    const contact = ContactSchema.parse(await response.json());
    props.onContact(contact);
    return contact;
  }

  async function addMember(contactId: string, values: HostedTerms) {
    const response = await post(`${path()}/members`, { contactId, ...values });
    if (response.status === 401) return props.onSessionLost();
    if (response.status === 409) {
      const { error, fixedOverBudgetMinor }: { error: string; fixedOverBudgetMinor?: number } =
        await response.json();
      if (error === 'fixed_over_budget' && typeof fixedOverBudgetMinor === 'number')
        return `Tổng suất cố định vượt giá nhà cung cấp ${amount(fixedOverBudgetMinor)} mỗi chu kỳ. Giảm số tiền rồi thử lại nhé.`;
      if (error === 'contact_already_member')
        return 'Người này đã có trong gói. Chọn liên hệ khác nhé.';
      if (error === 'hosting_stopped') return 'Gói đã dừng thu góp. Hủy rồi tải lại trang.';
    }
    if (!response.ok) return 'Chưa thêm được người góp. Bạn thử lại nhé.';
    setEditing(false);
    void load();
  }

  async function stop(status: 'paused' | 'cancelled') {
    const response = await post(`${path()}/stop`, { status });
    if (response.status === 401) return props.onSessionLost();
    if (!response.ok) return 'Chưa dừng được lịch góp. Bạn thử lại nhé.';
    setStopping(undefined);
    void load();
    props.onChange();
  }

  return (
    <section class="hosted-section" aria-labelledby="contributors-title">
      <div class="plan-section-heading">
        <h2 id="contributors-title">Người góp</h2>
        <Show when={detail()?.status === 'active' && !error()}>
          <button type="button" class={secondary} onClick={() => setEditing(true)}>
            Thêm người
          </button>
        </Show>
      </div>
      <Show when={error()}>
        <div class="plan-card plan-pad">
          <p role="alert">Chưa tải được danh sách người góp.</p>
          <button type="button" class={secondary} onClick={() => void load()}>
            Thử lại
          </button>
        </div>
      </Show>
      <Show when={!error() && !detail()}>
        <p role="status" class="plan-muted">
          Đang tải người góp…
        </p>
      </Show>
      <Show when={!error() && detail()}>
        {(hosting) => (
          <>
            <p class="plan-muted hosted-schedule">
              {hosting().cadence === 'monthly' ? 'Góp hàng tháng' : 'Góp theo chu kỳ nhà cung cấp'}{' '}
              · Bắt đầu {formatCivilDate(hosting().collectionAnchor)}
              <Show when={hosting().stoppedOn}>
                {(date) => (
                  <>
                    {' '}
                    · {hosting().status === 'paused' ? 'Tạm dừng' : 'Đã hủy'} từ{' '}
                    {formatCivilDate(date())}
                  </>
                )}
              </Show>
            </p>
            <Show
              when={quote()}
              fallback={<p class="plan-muted">Chưa có kỳ góp trong khoảng hai năm đang xem.</p>}
            >
              {(period) => (
                <p class="hosted-period">
                  Phần góp kỳ{' '}
                  <time datetime={period().startsOn}>{formatCivilDate(period().startsOn)}</time>
                </p>
              )}
            </Show>
            <ul class="plan-card plan-rows">
              <li class="plan-row hosted-seat">
                <span class="plan-initial" aria-hidden="true">
                  {Array.from(props.ownerName)[0]?.toLocaleUpperCase('vi-VN')}
                </span>
                <span class="plan-row-title">
                  <strong>{props.ownerName}</strong>
                  <small>Chủ gói</small>
                </span>
                <strong class="plan-money">
                  {(() => {
                    const row = quote();
                    return row && 'hostMinor' in row ? amount(row.hostMinor) : '—';
                  })()}
                </strong>
              </li>
              <For each={members()}>
                {(member) => (
                  <li class="plan-row hosted-seat">
                    <span class="plan-initial" aria-hidden="true">
                      {Array.from(member.contact.name)[0]?.toLocaleUpperCase('vi-VN')}
                    </span>
                    <span class="plan-row-title">
                      <strong>{member.contact.name}</strong>
                      <small>
                        {shareLabels[member.share]} · Từ {formatCivilDate(member.joinedOn)}
                      </small>
                    </span>
                    <strong class="plan-money">
                      {(() => {
                        const row = quote();
                        const owed = row && 'dues' in row ? row.dues[member.id] : undefined;
                        return owed === undefined ? '—' : amount(owed);
                      })()}
                    </strong>
                  </li>
                )}
              </For>
            </ul>
            <Show when={!members().length && hosting().status === 'active'}>
              <p class="plan-muted">Chưa có người góp. Thêm liên hệ để chia tiền gói này.</p>
            </Show>
            <Show when={hosting().status === 'active'}>
              <div class="hosted-stop-actions">
                <button type="button" class={secondary} onClick={() => setStopping('paused')}>
                  Tạm dừng thu góp
                </button>
                <button type="button" class={secondary} onClick={() => setStopping('cancelled')}>
                  Hủy gói
                </button>
              </div>
            </Show>
          </>
        )}
      </Show>
      <Show when={editing()}>
        <MemberEditor
          today={props.today}
          contacts={available()}
          currency={props.plan.currency}
          onCreateContact={createContact}
          onAdd={addMember}
          onClose={() => setEditing(false)}
        />
      </Show>
      <Show when={stopping()} keyed>
        {(status) => (
          <StopDialog
            status={status}
            onStop={() => stop(status)}
            onClose={() => setStopping(undefined)}
          />
        )}
      </Show>
    </section>
  );
}

function MemberEditor(props: {
  today: string;
  contacts: Contact[];
  currency: Plan['currency'];
  onCreateContact: (name: string) => Promise<Contact | string | void>;
  onAdd: (contactId: string, values: HostedTerms) => Promise<string | void>;
  onClose: () => void;
}) {
  const [choice, choose] = createSignal<string>();
  const [share, setShare] = createSignal<keyof typeof shareLabels>('equal');
  const [joinDate, setJoinDate] = createSignal<string>();
  const [pending, setPending] = createSignal(false);
  const [error, setError] = createSignal('');
  const contact = () => choice() ?? props.contacts[0]?.id ?? 'new';

  async function save(event: SubmitEvent & { currentTarget: HTMLFormElement }) {
    event.preventDefault();
    if (pending()) return;
    const form = new FormData(event.currentTarget);
    const text = (field: string) => {
      const value = form.get(field);
      return typeof value === 'string' ? value : '';
    };
    let id = contact();
    const mode = share();
    const values = {
      joinedOn: text('joinedOn'),
      share: mode,
      ...(mode === 'fixed'
        ? { amountMinor: readAmount(text('amount').trim(), props.currency) }
        : {}),
    };
    // Validate the share before writing a new contact as a separate operation.
    const validated = HostedTermsSchema.safeParse(values);
    if (!validated.success) {
      setError('Kiểm tra lại ngày tham gia và số tiền mỗi kỳ góp.');
      return;
    }
    const name = text('contactName').trim();
    if (id === 'new' && !name) {
      setError('Nhập tên người góp.');
      return;
    }
    setPending(true);
    setError('');
    try {
      if (id === 'new') {
        const created = await props.onCreateContact(name);
        if (typeof created === 'string') {
          setError(created);
          return;
        }
        if (!created) return;
        id = created.id;
        choose(id);
      }
      const message = await props.onAdd(id, validated.data);
      if (message) setError(message);
    } catch {
      setError('Chưa kết nối được. Kiểm tra kết nối rồi thử lại nhé.');
    } finally {
      setPending(false);
    }
  }

  return (
    <PlanDialog title="Thêm người góp" pending={pending()} onClose={props.onClose}>
      <form class="plan-form" onSubmit={(event) => void save(event)}>
        <fieldset disabled={pending()}>
          <label>
            Liên hệ
            <select value={contact()} onChange={(event) => choose(event.currentTarget.value)}>
              <For each={props.contacts}>
                {(person) => <option value={person.id}>{person.name}</option>}
              </For>
              <option value="new">Thêm liên hệ mới</option>
            </select>
          </label>
          <Show when={contact() === 'new'}>
            <label>
              Tên người góp
              <input name="contactName" required maxlength={100} placeholder="Ví dụ: Chị Lan" />
            </label>
          </Show>
          <label>
            Cách góp
            <select
              value={share()}
              onChange={(event) => setShare(event.currentTarget.value as keyof typeof shareLabels)}
            >
              <option value="equal">Chia đều</option>
              <option value="fixed">Cố định</option>
              <option value="exempt">Miễn góp</option>
            </select>
          </label>
          <Show when={share() === 'fixed'}>
            <label>
              Số tiền mỗi kỳ góp
              <input
                name="amount"
                required
                maxlength={16}
                inputmode={props.currency === 'VND' ? 'numeric' : 'decimal'}
                aria-describedby="hosted-amount-hint"
              />
              <small class="plan-field-hint" id="hosted-amount-hint">
                {props.currency === 'VND'
                  ? 'VND · Nhập số nguyên, ví dụ 52000.'
                  : 'USD · Tối đa hai chữ số thập phân, ví dụ 19,99.'}
              </small>
            </label>
          </Show>
          <label>
            Ngày tham gia
            <input
              name="joinedOn"
              type="date"
              value={joinDate() ?? props.today}
              onInput={(event) => setJoinDate(event.currentTarget.value)}
              required
              min="0001-01-01"
              max="9999-12-31"
            />
          </label>
          <p class="plan-field-hint">Chỉ góp từ kỳ bắt đầu vào hoặc sau ngày tham gia.</p>
        </fieldset>
        <Show when={error()}>
          <p class="plan-error" role="alert">
            {error()}
          </p>
        </Show>
        <div class="plan-dialog-actions">
          <button
            type="button"
            class={secondary}
            disabled={pending()}
            onClick={() => props.onClose()}
          >
            Hủy
          </button>
          <button type="submit" class={[primary, 'plan-primary']} disabled={pending()}>
            {pending() ? 'Đang thêm…' : 'Thêm người góp'}
          </button>
        </div>
      </form>
    </PlanDialog>
  );
}

function StopDialog(props: {
  status: 'paused' | 'cancelled';
  onStop: () => Promise<string | void>;
  onClose: () => void;
}) {
  const [pending, setPending] = createSignal(false);
  const [error, setError] = createSignal('');
  async function confirm() {
    setPending(true);
    setError('');
    try {
      const message = await props.onStop();
      if (message) setError(message);
    } catch {
      setError('Chưa kết nối được. Kiểm tra kết nối rồi thử lại nhé.');
    } finally {
      setPending(false);
    }
  }
  return (
    <PlanDialog title={`${stopLabels[props.status]}?`} pending={pending()} onClose={props.onClose}>
      <p>
        Từ hôm nay, gói không mở kỳ góp mới. Các kỳ trước vẫn được giữ. Để thu góp lại, bạn cần tạo
        gói mới.
      </p>
      <Show when={error()}>
        <p class="plan-error" role="alert">
          {error()}
        </p>
      </Show>
      <div class="plan-dialog-actions">
        <button
          type="button"
          class={secondary}
          disabled={pending()}
          onClick={() => props.onClose()}
        >
          Quay lại
        </button>
        <button
          type="button"
          class={[primary, 'plan-danger']}
          disabled={pending()}
          onClick={() => void confirm()}
        >
          {pending() ? 'Đang lưu…' : stopLabels[props.status]}
        </button>
      </div>
    </PlanDialog>
  );
}
