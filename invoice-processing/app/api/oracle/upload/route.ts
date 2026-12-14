import { SCHEMA } from '@/lib/constants';
import { failure, getActor, parseActResult } from '@/lib/server';
import { snowflake } from '@/lib/snowflake';

export const dynamic = 'force-dynamic';

type Row = Record<string, string | null>;

/** Marks invoices as uploaded to Oracle (all ready invoices, or the given ids), one by one. */
export async function POST(request: Request) {
  try {
    const actor = await getActor();
    if (actor.role !== 'AP_APPROVER') {
      return Response.json({ error: 'Only Accounts Payable approvers can mark invoices uploaded.' }, { status: 403 });
    }
    const body = (await request.json().catch(() => ({}))) as { ids?: number[] };
    const ready = await snowflake.query<Row>(
      `SELECT INVOICE_ID FROM ${SCHEMA}.INVOICES WHERE STATUS = 'READY_FOR_ORACLE' ORDER BY INVOICE_ID LIMIT 200`,
    );
    const wanted = body.ids ? new Set(body.ids.map(Number)) : null;
    const ids = ready.rows.map((r) => Number(r.INVOICE_ID)).filter((id) => !wanted || wanted.has(id));

    let uploaded = 0;
    const errors: string[] = [];
    for (const id of ids) {
      const { rows } = await snowflake.query<Row>(
        `CALL ${SCHEMA}.ACT_ON_INVOICE(?::NUMBER, 'ORACLE', 'UPLOAD', ?, 'Uploaded to Oracle AP')`,
        { binds: [String(id), actor.userName] },
      );
      const result = parseActResult(rows[0]);
      if (result.ok) uploaded += 1;
      else errors.push(`#${id}: ${result.message}`);
    }
    return Response.json({ uploaded, skipped: errors.length, errors: errors.slice(0, 5) });
  } catch (e) {
    return failure(e, 'mark invoices uploaded');
  }
}
