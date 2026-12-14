'use client';

import { postJson } from '@/lib/api';
import { ROLE_LABEL, type Actor } from '@/lib/status';
import { useMutation, useQueryClient } from '@tanstack/react-query';

/** Demo switcher between registered approvers; hidden when the deployment turns it off. */
export function ActorSwitcher({ actor }: { actor: Actor | undefined }) {
  const qc = useQueryClient();
  const switchUser = useMutation({
    mutationFn: (userName: string) => postJson('/api/me', { userName }),
    onSuccess: () => qc.invalidateQueries(),
  });

  if (!actor) return <div className="h-9 w-48 animate-pulse rounded-md bg-muted" aria-hidden />;

  if (!actor.canSwitch) {
    return (
      <p className="text-right text-xs leading-tight">
        <span className="block font-medium">{actor.displayName}</span>
        <span className="text-muted-foreground">{ROLE_LABEL[actor.role]}</span>
      </p>
    );
  }

  return (
    <div className="min-w-0">
      <label htmlFor="act-as" className="block text-[11px] leading-none text-muted-foreground">
        Acting as
      </label>
      <select
        id="act-as"
        value={actor.userName}
        disabled={switchUser.isPending}
        onChange={(e) => switchUser.mutate(e.target.value)}
        className="mt-1 h-9 max-w-[13rem] truncate rounded-md border border-input bg-background px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring sm:max-w-none"
      >
        {actor.users.map((u) => (
          <option key={u.userName} value={u.userName}>
            {u.displayName} · {ROLE_LABEL[u.role]}
          </option>
        ))}
        {!actor.users.some((u) => u.userName === actor.userName) && (
          <option value={actor.userName}>{actor.displayName} · not registered</option>
        )}
      </select>
    </div>
  );
}
