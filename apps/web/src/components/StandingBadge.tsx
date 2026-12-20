import { formatCivilDate } from '@duagop/core';
import type { Standing } from '@duagop/shared';
import type { JSX } from '@solidjs/web';
import { Match, Switch } from 'solid-js';
import { badge } from '../../styled-system/recipes';

type Tone = 'paid' | 'due' | 'overdue' | 'host' | 'muted';

/** A Park UI badge in one of the ledger tones. */
export function Tag(props: { tone: Tone; children: JSX.Element }) {
  return (
    <span
      class={[
        badge({ size: 'sm', variant: props.tone === 'muted' ? 'outline' : 'subtle' }),
        'plan-badge',
      ]}
      data-tone={props.tone === 'muted' ? undefined : props.tone}
    >
      {props.children}
    </span>
  );
}

/** Paid / due soon / due today / overdue, as in the plan and person drafts. */
export function StandingBadge(props: { standing: Standing }) {
  return (
    <Switch>
      <Match when={props.standing.status === 'overdue'}>
        <Tag tone="overdue">Quá {props.standing.overdueDays} ngày</Tag>
      </Match>
      <Match when={props.standing.status === 'due_today'}>
        <Tag tone="due">Hạn hôm nay</Tag>
      </Match>
      <Match when={props.standing.status === 'due_soon' && props.standing.nextDue}>
        {(date) => <Tag tone="due">Hạn {formatCivilDate(date()).slice(0, 5)}</Tag>}
      </Match>
      <Match when={props.standing.status === 'paid'}>
        <Tag tone="paid">Đã góp</Tag>
      </Match>
    </Switch>
  );
}

export function initial(name: string) {
  return Array.from(name.trim())[0]?.toLocaleUpperCase('vi-VN') ?? '?';
}

/** The app's existing square initial, shared by plans and people. */
export function Initial(props: { name: string }) {
  return (
    <span class="plan-initial" aria-hidden="true">
      {initial(props.name)}
    </span>
  );
}
