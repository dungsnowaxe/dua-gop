export type WorkspacePlan = {
  plan: 'free' | 'pro';
  status: 'active' | 'past_due' | 'canceled' | 'comped';
};

const freeLimits = { plans: 20, people: 30, activeShareLinks: 20 } as const;
export type CappedFeature = keyof typeof freeLimits;

export function effectivePlan(workspace: WorkspacePlan): WorkspacePlan['plan'] {
  return workspace.plan === 'pro' &&
    (workspace.status === 'active' || workspace.status === 'comped')
    ? 'pro'
    : 'free';
}

/** The workspace cap, or null when the workspace has uncapped access. */
export function workspaceLimit(workspace: WorkspacePlan, feature: CappedFeature): number | null {
  return effectivePlan(workspace) === 'pro' ? null : freeLimits[feature];
}
