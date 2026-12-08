import { describe, expect, test } from 'vitest';
import { effectivePlan, workspaceLimit, type WorkspacePlan } from './index.ts';

const cases = [
  { plan: 'free', status: 'active', access: 'free', limits: [20, 30, 20] },
  { plan: 'pro', status: 'active', access: 'pro', limits: [null, null, null] },
  { plan: 'pro', status: 'comped', access: 'pro', limits: [null, null, null] },
  { plan: 'pro', status: 'past_due', access: 'free', limits: [20, 30, 20] },
  { plan: 'pro', status: 'canceled', access: 'free', limits: [20, 30, 20] },
] satisfies (WorkspacePlan & { access: string; limits: (number | null)[] })[];

describe('workspace entitlements', () => {
  test.each(cases)('$plan · $status gets $access access', ({ plan, status, access, limits }) => {
    const workspace = { plan, status };
    expect(effectivePlan(workspace)).toBe(access);
    expect([
      workspaceLimit(workspace, 'plans'),
      workspaceLimit(workspace, 'people'),
      workspaceLimit(workspace, 'activeShareLinks'),
    ]).toEqual(limits);
  });
});
