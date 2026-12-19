import { formatCivilDate } from '@duagop/core';
import type { Standing } from '@duagop/shared';
import { Match, Switch } from 'solid-js';
import { Badge } from './ui';

/** Paid / due soon / due today / overdue, as in the plan and person drafts. */
export function StandingBadge(props: { standing: Standing }) {
  return (
    <Switch>
      <Match when={props.standing.status === 'overdue'}>
        <Badge variant="destructive">Quá {props.standing.overdueDays} ngày</Badge>
      </Match>
      <Match when={props.standing.status === 'due_today'}>
        <Badge variant="warning">Hạn hôm nay</Badge>
      </Match>
      <Match when={props.standing.status === 'due_soon' && props.standing.nextDue}>
        {(date) => <Badge variant="warning">Hạn {formatCivilDate(date()).slice(0, 5)}</Badge>}
      </Match>
      <Match when={props.standing.status === 'paid'}>
        <Badge variant="success">Đã góp</Badge>
      </Match>
    </Switch>
  );
}
