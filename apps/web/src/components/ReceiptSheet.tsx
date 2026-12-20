import { formatCivilDate } from '@duagop/core';
import {
  ReceiptPreviewSchema,
  ReceiptResultSchema,
  type Receipt,
  type ReceiptMethod,
  type ReceiptPreview,
  type Standing,
} from '@duagop/shared';
import { createEffect, createSignal, For, Show } from 'solid-js';
import { ChoiceChips } from './ChoiceChips';
import { PlanDialog, primary, readAmount, secondary } from './PlanDialog';
import { planMoney } from './plan-money';
import { Initial, StandingBadge, Tag } from './StandingBadge';

export const methodLabels: Record<ReceiptMethod, string> = {
  vietqr: 'VietQR',
  bank: 'Chuyển khoản',
  cash: 'Tiền mặt',
  other: 'Khác',
};
const chips = [1, 2, 3, 6, 12] as const;
type CountChoice = (typeof chips)[number] | 'custom';

export type Payer = { id: string; name: string; standing?: Standing };

function shortDate(date: string) {
  return formatCivilDate(date).slice(0, 5);
}

function editable(amountMinor: number, currency: 'VND' | 'USD') {
  return currency === 'VND'
    ? String(amountMinor)
    : (amountMinor / 100).toFixed(2).replace('.', ',');
}

/** Record money received for the oldest open Collection periods (v1 §5.4). */
export function ReceiptSheet(props: {
  planId: string;
  planName: string;
  currency: 'VND' | 'USD';
  today: string;
  payers: Payer[];
  memberId?: string;
  onSaved: (receipt: Receipt, payer: Payer) => void;
  onClose: () => void;
  onSessionLost: () => void;
}) {
  const idempotencyKey = crypto.randomUUID();
  const [chosenMember, chooseMember] = createSignal<string>();
  const [choice, setChoice] = createSignal<CountChoice>();
  const [customCount, setCustomCount] = createSignal('');
  const [preview, setPreview] = createSignal<ReceiptPreview>();
  const [previewFailed, setPreviewFailed] = createSignal(false);
  const [typedAmount, setTypedAmount] = createSignal<string>();
  const [receivedOn, setReceivedOn] = createSignal<string>();
  const [method, setMethod] = createSignal<ReceiptMethod>('bank');
  const [pending, setPending] = createSignal(false);
  const [error, setError] = createSignal('');

  const memberId = () => chosenMember() ?? props.memberId ?? props.payers[0]?.id ?? '';
  const payer = () => props.payers.find(({ id }) => id === memberId());
  const defaultCount = () => Math.max(1, payer()?.standing?.duePeriods ?? 1);
  const countChoice = (): CountChoice => {
    const picked = choice();
    if (picked) return picked;
    const count = defaultCount();
    return (chips as readonly number[]).includes(count) ? (count as CountChoice) : 'custom';
  };
  const count = () => {
    const picked = countChoice();
    if (picked !== 'custom') return picked;
    const typed = Number(customCount() || (choice() ? '' : String(defaultCount())));
    return Number.isInteger(typed) && typed >= 1 && typed <= 60 ? typed : 0;
  };
  const outstanding = () =>
    preview()?.periods.reduce((sum, { remainingMinor }) => sum + remainingMinor, 0) ?? 0;
  const amountText = () =>
    typedAmount() ?? (preview() ? editable(outstanding(), props.currency) : '');
  const amountMinor = () => readAmount(amountText().trim(), props.currency);
  const money = (value: number) => planMoney(value, props.currency);

  // Paid-through after this receipt: the selected periods are the oldest open
  // ones, so it advances across every period this amount fully covers.
  const projected = () => {
    const quote = preview();
    const received = amountMinor();
    if (!quote || !Number.isFinite(received)) return undefined;
    let left = received;
    let through = payer()?.standing?.paidThrough ?? null;
    for (const period of quote.periods) {
      if (left < period.remainingMinor) break;
      left -= period.remainingMinor;
      through = period.endsOn;
    }
    return through;
  };

  createEffect(
    () => [memberId(), count()] as const,
    ([member, periods]) => {
      setPreview(undefined);
      setPreviewFailed(false);
      if (!member || !periods) return;
      const controller = new AbortController();
      const query = new URLSearchParams({ count: String(periods), receivedMinor: '0' });
      void fetch(`/api/plans/${props.planId}/hosting/members/${member}/receipt-preview?${query}`, {
        cache: 'no-store',
        signal: controller.signal,
      })
        .then(async (response) => {
          if (response.status === 401) return props.onSessionLost();
          if (!response.ok) throw new Error('Preview failed');
          setPreview(ReceiptPreviewSchema.parse(await response.json()));
        })
        .catch(() => {
          if (!controller.signal.aborted) setPreviewFailed(true);
        });
      return () => controller.abort();
    },
  );

  async function save(event: SubmitEvent) {
    event.preventDefault();
    if (pending()) return;
    const received = amountMinor();
    if (!count()) return setError('Chọn số kỳ từ 1 đến 60.');
    if (!Number.isInteger(received) || received < 1)
      return setError(
        props.currency === 'VND'
          ? 'Nhập số tiền đã nhận, ví dụ 52000.'
          : 'Nhập số tiền đã nhận, ví dụ 19,99.',
      );
    if (received > outstanding())
      return setError(
        `Số tiền vượt ${count()} kỳ đã chọn (tối đa ${money(outstanding())}). Chọn thêm kỳ nhé.`,
      );
    setPending(true);
    setError('');
    try {
      const response = await fetch(
        `/api/plans/${props.planId}/hosting/members/${memberId()}/receipts`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            count: count(),
            receivedMinor: received,
            receivedOn: receivedOn() ?? props.today,
            method: method(),
            idempotencyKey,
          }),
        },
      );
      if (response.status === 401) return props.onSessionLost();
      if (response.status === 409) {
        const { error: reason }: { error?: string } = await response.json();
        if (reason === 'state_changed')
          return setError('Sổ góp vừa thay đổi ở nơi khác. Đóng rồi mở lại để xem số mới nhé.');
        if (reason === 'periods_unavailable')
          return setError('Không còn đủ kỳ mở để ghi. Chọn ít kỳ hơn nhé.');
        if (reason === 'excess_receipt')
          return setError('Số tiền vượt các kỳ đã chọn. Chọn thêm kỳ nhé.');
      }
      if (response.status === 400)
        return setError('Kiểm tra lại ngày nhận, không chọn ngày tương lai.');
      if (!response.ok) return setError('Chưa ghi được khoản này. Bạn thử lại nhé.');
      const { receipt } = ReceiptResultSchema.parse(await response.json());
      const current = payer();
      if (current) props.onSaved(receipt, current);
    } catch {
      setError('Chưa kết nối được. Kiểm tra kết nối rồi thử lại nhé.');
    } finally {
      setPending(false);
    }
  }

  return (
    <PlanDialog title="Ghi nhận tiền góp" pending={pending()} onClose={props.onClose}>
      <form class="plan-form receipt-form" onSubmit={(event) => void save(event)}>
        <fieldset disabled={pending()}>
          <Show
            when={props.memberId}
            fallback={
              <label>
                Người góp
                <select
                  value={memberId()}
                  onChange={(event) => {
                    chooseMember(event.currentTarget.value);
                    setChoice(undefined);
                    setTypedAmount(undefined);
                  }}
                >
                  <For each={props.payers}>
                    {(person) => <option value={person.id}>{person.name}</option>}
                  </For>
                </select>
              </label>
            }
          >
            <div class="receipt-payer">
              <Initial name={payer()?.name ?? ''} />
              <span>
                <strong>{payer()?.name}</strong>
                <small>{props.planName}</small>
              </span>
              <Show when={payer()?.standing}>
                {(standing) => <StandingBadge standing={standing()} />}
              </Show>
            </div>
          </Show>
          <div class="receipt-field">
            <span class="receipt-label">Góp mấy kỳ?</span>
            <ChoiceChips
              label="Góp mấy kỳ?"
              value={countChoice()}
              options={[
                ...chips.map((value) => ({ value, label: String(value) })),
                { value: 'custom' as const, label: 'Khác' },
              ]}
              onChange={(value) => {
                setChoice(value);
                setTypedAmount(undefined);
              }}
            />
          </div>
          <Show when={countChoice() === 'custom'}>
            <label>
              Số kỳ
              <input
                inputmode="numeric"
                maxlength={2}
                value={customCount() || (choice() ? '' : String(defaultCount()))}
                onInput={(event) => {
                  setCustomCount(event.currentTarget.value.trim());
                  setTypedAmount(undefined);
                }}
              />
            </label>
          </Show>
          <Show when={previewFailed()}>
            <p class="plan-error" role="alert">
              Chưa tải được các kỳ cần góp.
            </p>
          </Show>
          <Show
            when={preview()}
            fallback={
              <Show when={!previewFailed() && count()}>
                <p class="plan-muted" role="status">
                  Đang tính các kỳ…
                </p>
              </Show>
            }
          >
            {(quote) => (
              <>
                <ul class="receipt-periods" aria-label="Các kỳ sẽ ghi">
                  <For each={quote().periods}>
                    {(period) => (
                      <li>
                        <span>
                          {shortDate(period.startsOn)} – {formatCivilDate(period.endsOn)}
                        </span>
                        <span class="plan-money">
                          {money(period.remainingMinor)}
                          <Show when={period.remainingMinor < period.feeMinor}>
                            <small> còn lại</small>
                          </Show>
                        </span>
                      </li>
                    )}
                  </For>
                </ul>
                <Show when={quote().periods.length < count()}>
                  <p class="plan-muted">Chỉ còn {quote().periods.length} kỳ mở để ghi.</p>
                </Show>
              </>
            )}
          </Show>
          <label>
            Số tiền nhận
            <span class="receipt-amount">
              <input
                name="amount"
                inputmode={props.currency === 'VND' ? 'numeric' : 'decimal'}
                maxlength={16}
                value={amountText()}
                onInput={(event) => setTypedAmount(event.currentTarget.value)}
              />
              <span aria-hidden="true">{props.currency === 'VND' ? 'đ' : '$'}</span>
            </span>
          </label>
          <label>
            Ngày nhận
            <input
              type="date"
              value={receivedOn() ?? props.today}
              max={props.today}
              min="0001-01-01"
              onInput={(event) => setReceivedOn(event.currentTarget.value)}
            />
          </label>
          <div class="receipt-field">
            <span class="receipt-label">Hình thức</span>
            <ChoiceChips
              label="Hình thức"
              value={method()}
              options={(Object.keys(methodLabels) as ReceiptMethod[]).map((value) => ({
                value,
                label: methodLabels[value],
              }))}
              onChange={setMethod}
            />
          </div>
          <Show when={preview() && projected() !== undefined}>
            <p class="receipt-projection">
              <Show when={projected()} fallback={<>Sau lần này: vẫn còn thiếu kỳ đầu tiên</>}>
                {(date) => (
                  <>
                    Sau lần này: trả đến <strong>{formatCivilDate(date())}</strong>
                  </>
                )}
              </Show>
              <Show when={amountMinor() < outstanding() && amountMinor() > 0}>
                {' '}
                <Tag tone="due">còn thiếu {money(outstanding() - amountMinor())}</Tag>
              </Show>
            </p>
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
          <button
            type="submit"
            class={[primary, 'plan-primary']}
            disabled={pending() || !preview()}
          >
            {pending() ? 'Đang ghi…' : 'Đã nhận'}
          </button>
        </div>
      </form>
    </PlanDialog>
  );
}
