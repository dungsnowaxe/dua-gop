import {
  HostingInputSchema,
  JoinedPlanInputSchema,
  maxPlanIntervalMonths,
  PlanInputSchema,
  type Contact,
  type JoinedPlan,
  type Plan,
  type PlanCreate,
} from '@duagop/shared';
import type { JSX } from '@solidjs/web';
import { createSignal, For, onSettled, Show } from 'solid-js';
import { button } from '../../styled-system/recipes';

export const primary = button({ variant: 'solid', size: 'md' });
export const secondary = button({ variant: 'outline', size: 'md' });

// A joined plan draft whose recipient may still need to be created.
const JoinedDraftSchema = JoinedPlanInputSchema.omit({ recipientContactId: true });
export type JoinedPlanDraft = {
  name: string;
  amountMinor: number;
  currency: 'VND' | 'USD';
  intervalMonths: number;
  dueAnchor: string;
  recipientContactId?: string;
  recipientName?: string;
};

type DialogProps = {
  title: string;
  pending: boolean;
  onClose: () => void;
  children: JSX.Element;
};

export function PlanDialog(props: DialogProps) {
  let dialog!: HTMLDialogElement;
  onSettled(() => {
    dialog.showModal();
    return () => dialog.close();
  });
  return (
    <dialog
      ref={dialog}
      class="plan-dialog"
      aria-labelledby="plan-dialog-title"
      onCancel={(event) => {
        event.preventDefault();
        if (!props.pending) props.onClose();
      }}
    >
      <div class="plan-dialog-inner">
        <h2 id="plan-dialog-title">{props.title}</h2>
        {props.children}
      </div>
    </dialog>
  );
}

export function readAmount(value: string, currency: string) {
  if (currency === 'VND') return /^\d+$/.test(value) ? Number(value) : NaN;
  const match = /^(\d+)(?:[,.](\d{1,2}))?$/.exec(value);
  return match ? Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0')) : NaN;
}

type EditorProps = {
  plan?: Plan;
  joinedPlan?: JoinedPlan;
  today: string;
  contacts: Contact[];
  onSave: (input: PlanCreate | JoinedPlanDraft) => Promise<string | void>;
  onClose: () => void;
};

export function PlanEditor(props: EditorProps) {
  const [pending, setPending] = createSignal(false);
  const [error, setError] = createSignal('');
  const [choice, setChoice] = createSignal<string>();
  const [selectedCurrency, setCurrency] = createSignal<string>();
  const [kindChoice, setKind] = createSignal<'personal' | 'hosted' | 'joined'>();
  const [collectionCadence, setCollectionCadence] = createSignal<string>();
  const [renewalDate, setRenewalDate] = createSignal<string>();
  const [collectionDate, setCollectionDate] = createSignal<string>();
  const hostedEdit = () => Boolean(props.plan?.hostedStatus);
  const [recipientChoice, setRecipient] = createSignal<string>();
  const joined = () => props.joinedPlan !== undefined;
  const kind = () =>
    props.plan || props.joinedPlan
      ? joined()
        ? 'joined'
        : props.plan?.hostedStatus
          ? 'hosted'
          : 'personal'
      : (kindChoice() ?? 'personal');
  const contacts = () => props.contacts;
  const recipient = () =>
    props.joinedPlan
      ? (recipientChoice() ?? props.joinedPlan.recipient.id)
      : (recipientChoice() ?? contacts()[0]?.id ?? 'new');
  const newRecipient = () => recipient() === 'new';
  const interval = () => props.plan?.intervalMonths ?? props.joinedPlan?.intervalMonths ?? 1;
  const cadence = () => choice() ?? ([1, 12].includes(interval()) ? String(interval()) : 'custom');
  const currency = () =>
    selectedCurrency() ?? props.plan?.currency ?? props.joinedPlan?.currency ?? 'VND';
  const edited = () => props.plan ?? props.joinedPlan;
  const initialAmount = () => {
    const plan = edited();
    return plan
      ? plan.currency === 'VND'
        ? String(plan.amountMinor)
        : (plan.amountMinor / 100).toFixed(2).replace('.', ',')
      : '';
  };
  const title = () =>
    props.joinedPlan
      ? 'Sửa gói mình tham gia'
      : hostedEdit()
        ? 'Sửa gói mình chủ trì'
        : props.plan
          ? 'Sửa gói cá nhân'
          : 'Thêm gói';

  async function save(event: SubmitEvent & { currentTarget: HTMLFormElement }) {
    event.preventDefault();
    if (pending()) return;
    const form = new FormData(event.currentTarget);
    const text = (key: string) => {
      const value = form.get(key);
      return typeof value === 'string' ? value : '';
    };
    const name = text('name');
    const amountMinor = readAmount(text('amount').trim(), currency());
    if (kind() !== 'joined') {
      const parsed = PlanInputSchema.safeParse(
        hostedEdit()
          ? { ...props.plan, name, paymentMethod: form.get('method') }
          : {
              name,
              amountMinor,
              currency: currency(),
              intervalMonths: Number(cadence() === 'custom' ? form.get('months') : cadence()),
              renewalAnchor: form.get('renewal'),
              paymentMethod: form.get('method'),
            },
      );
      if (!parsed.success) {
        setError(
          parsed.error.issues.some(({ path }) => path[0] === 'amountMinor')
            ? 'Số tiền không hợp lệ. Nhập số không có dấu phân cách hàng nghìn.'
            : 'Kiểm tra lại tên, chu kỳ, ngày gia hạn và phương thức thanh toán.',
        );
        return;
      }
      if (kind() === 'hosted' && !hostedEdit()) {
        const hosting = HostingInputSchema.safeParse({
          collectionAnchor: form.get('collectionAnchor'),
          cadence: form.get('collectionCadence'),
        });
        if (!hosting.success) {
          setError('Kiểm tra chu kỳ góp và ngày bắt đầu góp.');
          return;
        }
        await submit({ ...parsed.data, hosting: hosting.data });
      } else await submit(parsed.data);
      return;
    }
    const recipientName = text('recipientName').trim();
    if (newRecipient() && (recipientName.length < 1 || recipientName.length > 100)) {
      setError('Nhập tên người nhận, tối đa 100 ký tự.');
      return;
    }
    const parsed = JoinedDraftSchema.safeParse({
      name,
      amountMinor,
      currency: currency(),
      intervalMonths: Number(cadence() === 'custom' ? form.get('months') : cadence()),
      dueAnchor: form.get('due'),
    });
    if (!parsed.success) {
      setError(
        parsed.error.issues.some(({ path }) => path[0] === 'amountMinor')
          ? 'Số tiền không hợp lệ. Nhập số không có dấu phân cách hàng nghìn.'
          : 'Kiểm tra lại tên, chu kỳ và ngày đến hạn của gói.',
      );
      return;
    }
    await submit({
      ...parsed.data,
      recipientContactId: newRecipient() ? undefined : recipient(),
      recipientName: newRecipient() ? recipientName : undefined,
    });
  }

  async function submit(input: PlanCreate | JoinedPlanDraft) {
    setPending(true);
    setError('');
    try {
      const message = await props.onSave(input);
      if (message) setError(message);
    } finally {
      setPending(false);
    }
  }

  return (
    <PlanDialog title={title()} pending={pending()} onClose={props.onClose}>
      <form class="plan-form" onSubmit={(event) => void save(event)}>
        <fieldset disabled={pending()}>
          <Show when={!props.plan && !props.joinedPlan}>
            <label>
              Kiểu gói
              <select
                name="kind"
                value={kind()}
                onChange={(event) =>
                  setKind(event.currentTarget.value as 'personal' | 'hosted' | 'joined')
                }
              >
                <option value="personal">Cá nhân</option>
                <option value="hosted">Mình chủ trì</option>
                <option value="joined">Mình tham gia</option>
              </select>
            </label>
          </Show>
          <label>
            Tên gói
            <input
              name="name"
              required
              maxlength={100}
              defaultValue={edited()?.name ?? ''}
              placeholder="Ví dụ: Spotify Premium"
            />
          </label>
          <Show when={!hostedEdit()}>
            <div class="plan-form-pair plan-form-price">
              <label>
                Số tiền
                <input
                  name="amount"
                  required
                  inputmode={currency() === 'VND' ? 'numeric' : 'decimal'}
                  maxlength={16}
                  defaultValue={initialAmount()}
                  aria-describedby="amount-hint"
                />
              </label>
              <label>
                Tiền tệ
                <select
                  name="currency"
                  value={currency()}
                  onChange={(event) => setCurrency(event.currentTarget.value)}
                >
                  <option value="VND">VND</option>
                  <option value="USD">USD</option>
                </select>
              </label>
            </div>
            <p class="plan-field-hint" id="amount-hint">
              {currency() === 'VND'
                ? 'Nhập số nguyên, ví dụ 52000.'
                : 'Tối đa hai chữ số thập phân, ví dụ 19,99.'}
            </p>
            <div class="plan-form-pair">
              <label>
                Chu kỳ
                <select
                  name="cadence"
                  value={cadence()}
                  onChange={(event) => setChoice(event.currentTarget.value)}
                >
                  <option value="1">Hàng tháng</option>
                  <option value="12">Hàng năm</option>
                  <option value="custom">Mỗi N tháng</option>
                </select>
              </label>
              <Show when={cadence() === 'custom'}>
                <label>
                  Số tháng
                  <input
                    name="months"
                    type="number"
                    inputmode="numeric"
                    min="1"
                    max={maxPlanIntervalMonths}
                    step="1"
                    required
                    defaultValue={interval()}
                  />
                </label>
              </Show>
            </div>
          </Show>
          <Show
            when={kind() !== 'joined'}
            fallback={
              <>
                <label>
                  Ngày đến hạn
                  <input
                    name="due"
                    type="date"
                    required
                    min="0001-01-01"
                    max="9999-12-31"
                    defaultValue={props.joinedPlan?.dueAnchor ?? props.today}
                  />
                </label>
                <Show when={contacts().length}>
                  <label>
                    Người nhận
                    <select
                      name="recipient"
                      value={recipient()}
                      onChange={(event) => setRecipient(event.currentTarget.value)}
                    >
                      <option value="new">Thêm người nhận mới</option>
                      <For each={contacts()}>
                        {(contact) => <option value={contact.id}>{contact.name}</option>}
                      </For>
                    </select>
                  </label>
                </Show>
                <Show when={newRecipient()}>
                  <label>
                    Tên người nhận
                    <input
                      name="recipientName"
                      required
                      maxlength={100}
                      placeholder="Ví dụ: Chị Hằng"
                    />
                  </label>
                </Show>
              </>
            }
          >
            <Show when={!hostedEdit()}>
              <label>
                Ngày gia hạn
                <input
                  name="renewal"
                  type="date"
                  required
                  min="0001-01-01"
                  max="9999-12-31"
                  value={renewalDate() ?? props.plan?.renewalAnchor ?? props.today}
                  onInput={(event) => setRenewalDate(event.currentTarget.value)}
                />
              </label>
            </Show>
            <label>
              Phương thức thanh toán
              <input
                name="method"
                required
                maxlength={100}
                defaultValue={props.plan?.paymentMethod ?? ''}
                placeholder="Ví dụ: Thẻ Visa"
              />
            </label>
          </Show>
          <Show when={kind() === 'hosted' && !hostedEdit()}>
            <div class="plan-form-pair plan-form-collection">
              <label>
                Chu kỳ góp
                <select
                  name="collectionCadence"
                  value={collectionCadence() ?? (cadence() === '12' ? 'monthly' : 'match_billing')}
                  onChange={(event) => setCollectionCadence(event.currentTarget.value)}
                >
                  <option value="match_billing">Theo chu kỳ nhà cung cấp</option>
                  <option value="monthly">Hàng tháng</option>
                </select>
              </label>
              <label>
                Ngày bắt đầu góp
                <input
                  name="collectionAnchor"
                  type="date"
                  required
                  min="0001-01-01"
                  max="9999-12-31"
                  value={collectionDate() ?? renewalDate() ?? props.today}
                  onInput={(event) => setCollectionDate(event.currentTarget.value)}
                />
              </label>
            </div>
            <p class="plan-field-hint">Hạn góp theo ngày này, độc lập với lịch gia hạn.</p>
          </Show>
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
            {pending() ? 'Đang lưu…' : 'Lưu gói'}
          </button>
        </div>
      </form>
    </PlanDialog>
  );
}

export function PlanDeletion(props: {
  name: string;
  joined?: boolean;
  onDelete: () => Promise<string | void>;
  onClose: () => void;
}) {
  const [pending, setPending] = createSignal(false);
  const [error, setError] = createSignal('');
  async function remove() {
    if (pending()) return;
    setPending(true);
    setError('');
    try {
      const message = await props.onDelete();
      if (message) setError(message);
    } finally {
      setPending(false);
    }
  }
  return (
    <PlanDialog
      title={props.joined ? 'Xóa gói mình tham gia?' : 'Xóa gói cá nhân?'}
      pending={pending()}
      onClose={props.onClose}
    >
      <p>
        Gói <strong>{props.name}</strong> sẽ bị xóa khỏi danh sách và khoản dự kiến. Bạn không thể
        hoàn tác.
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
          Hủy
        </button>
        <button
          type="button"
          class={[primary, 'plan-danger']}
          disabled={pending()}
          onClick={() => void remove()}
        >
          {pending() ? 'Đang xóa…' : 'Xóa gói'}
        </button>
      </div>
    </PlanDialog>
  );
}
