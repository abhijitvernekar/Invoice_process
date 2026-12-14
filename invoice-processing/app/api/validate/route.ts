import { SCHEMA } from '@/lib/constants';
import { failure, getActor } from '@/lib/server';
import { snowflake } from '@/lib/snowflake';

export const dynamic = 'force-dynamic';

type Row = Record<string, string | null>;

/** Re-runs the validation checks on submitted and failed invoices. */
export async function POST() {
  try {
    const actor = await getActor();
    if (actor.role === 'VIEWER' || actor.role === 'NONE') {
      return Response.json({ error: 'Your role cannot run validation.' }, { status: 403 });
    }
    await snowflake.query(`CALL ${SCHEMA}.VALIDATE_INVOICES()`);
    const { rows } = await snowflake.query<Row>(
      `SELECT COUNT_IF(STATUS = 'VALIDATION_FAILED') AS FAILED FROM ${SCHEMA}.INVOICES`,
    );
    return Response.json({ stillFailing: Number(rows[0]?.FAILED ?? 0) });
  } catch (e) {
    return failure(e, 'run validation');
  }
}
