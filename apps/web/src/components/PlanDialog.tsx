import { maxPlanIntervalMonths, PlanInputSchema, type Plan, type PlanInput } from '@duagop/shared';
import type { JSX } from '@solidjs/web';
import { createSignal, onSettled, Show } from 'solid-js';
import { button } from '../../styled-system/recipes';

export const primary = button({ variant: 'solid', size: 'md' });
export const secondary = button({ variant: 'outline', size: 'md' });

type DialogProps = {
  title: string;
  pending: boolean;
  onClose: () => void;
  children: JSX.Element;
};

function PlanDialog(props: DialogProps) {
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

function readAmount(value: string, currency: string) {
  if (currency === 'VND') return /^\d+$/.test(value) ? Number(value) : NaN;
  const match = /^(\d+)(?:[,.](\d{1,2}))?$/.exec(value);
  return match ? Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0')) : NaN;
}

export function PlanEditor(props: {
  plan?: Plan;
  today: string;
  onSave: (input: PlanInput) => Promise<string | void>;
  onClose: () => void;
}) {
  const [pending, setPending] = createSignal(false);
  const [error, setError] = createSignal('');
  const [choice, setChoice] = createSignal<string>();
  const [selectedCurrency, setCurrency] = createSignal<string>();
  const interval = () => props.plan?.intervalMonths ?? 1;
  const cadence = () => choice() ?? ([1, 12].includes(interval()) ? String(interval()) : 'custom');
  const currency = () => selectedCurrency() ?? props.plan?.currency ?? 'VND';
  const initialAmount = () => {
    const plan = props.plan;
    return plan
      ? plan.currency === 'VND'
        ? String(plan.amountMinor)
        : (plan.amountMinor / 100).toFixed(2).replace('.', ',')
      : '';
  };
  async function save(event: SubmitEvent & { currentTarget: HTMLFormElement }) {
    event.preventDefault();
    if (pending()) return;
    const form = new FormData(event.currentTarget);
    const amount = form.get('amount');
    const amountMinor = readAmount(typeof amount === 'string' ? amount.trim() : '', currency());
    const parsed = PlanInputSchema.safeParse({
      name: form.get('name'),
      amountMinor,
      currency: currency(),
      intervalMonths: Number(cadence() === 'custom' ? form.get('months') : cadence()),
      renewalAnchor: form.get('renewal'),
      paymentMethod: form.get('method'),
    });
    if (!parsed.success) {
      setError(
        parsed.error.issues.some(({ path }) => path[0] === 'amountMinor')
          ? 'Số tiền không hợp lệ. Nhập số không có dấu phân cách hàng nghìn.'
          : 'Kiểm tra lại tên, chu kỳ, ngày gia hạn và phương thức thanh toán.',
      );
      return;
    }
    setPending(true);
    setError('');
    try {
      const message = await props.onSave(parsed.data);
      if (message) setError(message);
    } finally {
      setPending(false);
    }
  }
  return (
    <PlanDialog
      title={props.plan ? 'Sửa gói cá nhân' : 'Thêm gói cá nhân'}
      pending={pending()}
      onClose={props.onClose}
    >
      <form class="plan-form" onSubmit={(event) => void save(event)}>
        <fieldset disabled={pending()}>
          <label>
            Tên gói
            <input
              name="name"
              required
              maxlength={100}
              defaultValue={props.plan?.name ?? ''}
              placeholder="Ví dụ: Spotify Premium"
            />
          </label>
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
          <label>
            Ngày gia hạn
            <input
              name="renewal"
              type="date"
              required
              min="0001-01-01"
              max="9999-12-31"
              defaultValue={props.plan?.renewalAnchor ?? props.today}
            />
          </label>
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
  plan: Plan;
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
    <PlanDialog title="Xóa gói cá nhân?" pending={pending()} onClose={props.onClose}>
      <p>
        Gói <strong>{props.plan.name}</strong> sẽ bị xóa khỏi danh sách và khoản dự kiến. Bạn không
        thể hoàn tác.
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
