export type Stage =
  | 'VALIDATION_FAILED'
  | 'PENDING_TRANSPORT'
  | 'PENDING_AP'
  | 'READY_FOR_ORACLE'
  | 'UPLOADED_TO_ORACLE'
  | 'REJECTED';

export type AppRole = 'TRANSPORT_APPROVER' | 'AP_APPROVER' | 'VIEWER' | 'NONE';
export type Level = 'TRANSPORT' | 'AP' | 'ORACLE';
export type ActionKind = 'APPROVE' | 'REJECT' | 'UPLOAD';

export const STAGES: Stage[] = [
  'VALIDATION_FAILED',
  'PENDING_TRANSPORT',
  'PENDING_AP',
  'READY_FOR_ORACLE',
  'UPLOADED_TO_ORACLE',
  'REJECTED',
];

export const STAGE_LABEL: Record<Stage, string> = {
  VALIDATION_FAILED: 'Failed validation',
  PENDING_TRANSPORT: 'Transport review',
  PENDING_AP: 'Accounts Payable',
  READY_FOR_ORACLE: 'Ready for Oracle',
  UPLOADED_TO_ORACLE: 'Uploaded to Oracle',
  REJECTED: 'Rejected',
};

/** Stamp wording and color token for each status. */
export const STAGE_STAMP: Record<Stage, { text: string; tone: 'ok' | 'wait' | 'bad' | 'done' }> = {
  VALIDATION_FAILED: { text: 'Invalid', tone: 'bad' },
  PENDING_TRANSPORT: { text: 'Transport', tone: 'wait' },
  PENDING_AP: { text: 'A/P review', tone: 'wait' },
  READY_FOR_ORACLE: { text: 'Cleared', tone: 'ok' },
  UPLOADED_TO_ORACLE: { text: 'Posted', tone: 'done' },
  REJECTED: { text: 'Rejected', tone: 'bad' },
};

export const ROLE_LABEL: Record<AppRole, string> = {
  TRANSPORT_APPROVER: 'Transport approver',
  AP_APPROVER: 'Accounts Payable approver',
  VIEWER: 'Viewer',
  NONE: 'Not registered',
};

export const RULE_LABEL: Record<string, string> = {
  REQUIRED_FIELDS: 'Required fields present',
  AMOUNT_POSITIVE: 'Amount greater than zero',
  TOTAL_MATCHES: 'Net plus tax equals total',
  NO_DUPLICATE: 'No duplicate invoice number',
  VENDOR_ACTIVE: 'Vendor is active',
  TRIP_EXISTS: 'Trip reference exists',
  DATE_NOT_FUTURE: 'Invoice date not in the future',
};

export interface Actor {
  userName: string;
  displayName: string;
  role: AppRole;
  canSwitch: boolean;
  users: { userName: string; displayName: string; role: AppRole }[];
}

export interface StageSummary {
  stage: Stage;
  count: number;
  amount: number;
}

export interface Summary {
  stages: StageSummary[];
  failures: { rule: string; count: number }[];
  asOf: string;
}

export interface InvoiceRow {
  id: number;
  invoiceNumber: string;
  vendor: string;
  tripRef: string;
  invoiceDate: string;
  total: number;
  currency: string;
  status: Stage;
  assignedTransport: string | null;
  assignedAp: string | null;
}

export interface InvoiceList {
  rows: InvoiceRow[];
  total: number;
}

export interface InvoiceDetail {
  invoice: InvoiceRow & {
    net: number;
    tax: number;
    dueDate: string;
    rejectedAtLevel: string | null;
    rejectionReason: string | null;
    supplierNum: string | null;
    site: string | null;
  };
  checks: { rule: string; passed: boolean; message: string }[];
  timeline: {
    level: string;
    action: string;
    actedBy: string;
    actedRole: string;
    comment: string | null;
    actedAt: string;
  }[];
}

/** What the actor may do with an invoice in this status, given role and assignment. */
export function allowedLevel(
  actor: Pick<Actor, 'role' | 'userName'>,
  inv: Pick<InvoiceRow, 'status' | 'assignedTransport' | 'assignedAp'>,
): Level | null {
  const me = actor.userName.toUpperCase();
  const mine = (assigned: string | null) => !assigned || assigned.toUpperCase() === me;
  if (inv.status === 'PENDING_TRANSPORT' && actor.role === 'TRANSPORT_APPROVER' && mine(inv.assignedTransport)) {
    return 'TRANSPORT';
  }
  if (inv.status === 'PENDING_AP' && actor.role === 'AP_APPROVER' && mine(inv.assignedAp)) return 'AP';
  if (inv.status === 'READY_FOR_ORACLE' && actor.role === 'AP_APPROVER' && mine(inv.assignedAp)) return 'ORACLE';
  return null;
}
