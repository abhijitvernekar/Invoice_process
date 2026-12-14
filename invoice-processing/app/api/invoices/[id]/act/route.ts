import { SCHEMA } from '@/lib/constants';
import { failure, getActor, parseActResult } from '@/lib/server';
import { snowflake } from '@/lib/snowflake';

export const dynamic = 'force-dynamic';

const LEVELS = ['TRANSPORT', 'AP', 'ORACLE'];
const ACTIONS = ['APPROVE', 'REJECT', 'UPLOAD'];

/**
 * Approve, reject or mark an invoice uploaded. The ACT_ON_INVOICE procedure checks the
 * actor's role, any per-invoice assignment and the current stage, so a level cannot be skipped.
 */
export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await ctx.params;
    const body = (await request.json()) as { level?: string; action?: string; comment?: string };
    if (!/^\d+$/.test(id) || !LEVELS.includes(body.level ?? '') || !ACTIONS.includes(body.action ?? '')) {
      return Response.json({ error: 'Invalid request.' }, { status: 400 });
    }
    const actor = await getActor();
    const { rows } = await snowflake.query<Record<string, string | null>>(
      `CALL ${SCHEMA}.ACT_ON_INVOICE(?::NUMBER, ?, ?, ?, ?)`,
      { binds: [id, body.level as string, body.action as string, actor.userName, body.comment?.trim() ?? ''] },
    );
    const result = parseActResult(rows[0]);
    if (!result.ok) return Response.json({ error: result.message }, { status: 409 });
    return Response.json({ status: result.message });
  } catch (e) {
    return failure(e, 'record the decision');
  }
}
