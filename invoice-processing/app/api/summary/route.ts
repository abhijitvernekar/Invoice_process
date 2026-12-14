import { SCHEMA } from '@/lib/constants';
import { failure } from '@/lib/server';
import { snowflake } from '@/lib/snowflake';
import { STAGES, type Stage, type Summary } from '@/lib/status';

export const dynamic = 'force-dynamic';

type Row = Record<string, string | null>;

export async function GET() {
  try {
    const [stages, failures] = await Promise.all([
      snowflake.query<Row>(
        `SELECT STATUS, COUNT(*) AS N, COALESCE(SUM(TOTAL_AMOUNT), 0) AS AMT
         FROM ${SCHEMA}.INVOICES GROUP BY STATUS`,
      ),
      snowflake.query<Row>(
        `SELECT r.RULE_CODE, COUNT(DISTINCT r.INVOICE_ID) AS N
         FROM ${SCHEMA}.VALIDATION_RESULTS r
         JOIN ${SCHEMA}.INVOICES i ON i.INVOICE_ID = r.INVOICE_ID
         WHERE NOT r.PASSED AND i.STATUS = 'VALIDATION_FAILED'
         GROUP BY r.RULE_CODE ORDER BY N DESC`,
      ),
    ]);

    const byStatus = new Map(stages.rows.map((r) => [r.STATUS as Stage, r]));
    const body: Summary = {
      stages: STAGES.map((stage) => ({
        stage,
        count: Number(byStatus.get(stage)?.N ?? 0),
        amount: Number(byStatus.get(stage)?.AMT ?? 0),
      })),
      failures: failures.rows.map((r) => ({ rule: r.RULE_CODE ?? '', count: Number(r.N) })),
      asOf: new Date().toISOString(),
    };
    return Response.json(body);
  } catch (e) {
    return failure(e, 'load the summary');
  }
}
