export type Currency = 'ARS' | 'USD';
export type TxType = 'gasto' | 'ingreso' | 'transferencia';

export interface Category {
  id: string;
  name: string;
  hue: number;
}

export interface Account {
  id: string;
  name: string;
  currency: Currency;
  hue: number;
  /** Saldo base: balance before any recorded transactions, backed out at setup time. */
  baseBalance: number;
}

export interface Transaction {
  id: string;
  type: TxType;
  /** For gasto/ingreso: the transaction's currency. For transferencia: the origin account's currency. */
  currency: Currency;
  /** Category id — only set for ARS gastos. */
  categoryId: string | null;
  /** For gasto/ingreso: the account. For transferencia: the origin account (debited). */
  accountId: string;
  /** For gasto/ingreso: the amount. For transferencia: the amount debited from accountId. */
  amount: number;
  note: string;
  discount?: number;
  /** Millis timestamp, also used for ordering and month bucketing. */
  createdAt: number;
  /** transferencia only: destination account (credited). */
  toAccountId?: string;
  /** transferencia only: amount credited to toAccountId, in its own currency — equals
   * `amount` for a same-currency transfer, or the converted amount otherwise. */
  toAmount?: number;
  /** transferencia only: exchange rate applied when accountId/toAccountId currencies differ. */
  exchangeRate?: number;
  /** Set when this transaction came from confirming a gasto fijo — lets the
   * app chart how that fijo's amount has moved month to month (e.g. rent
   * paid in USD, re-priced in pesos as the exchange rate moves). */
  planId?: string;
}

export interface Goal {
  id: string;
  name: string;
  target: number;
  saved: number;
  hue: number;
}

/** A gasto you know is coming but hasn't happened yet — doesn't touch any
 * balance or spending total until confirmed, which turns it into a real
 * Transaction.
 *
 * Móvil (fixed: false): one-off, added as needed — confirming it removes it
 * from the planned list, same as before.
 * Fijo (fixed: true): recurs every month (rent, subscriptions) — confirming
 * it creates the transaction but keeps the plan around for next month,
 * stamping lastConfirmedMonth so it shows as already paid until the month
 * rolls over. */
export interface PlannedExpense {
  id: string;
  description: string;
  amount: number;
  currency: Currency;
  /** Category id — only set for ARS planned expenses, same as Transaction. */
  categoryId: string | null;
  accountId: string;
  createdAt: number;
  fixed: boolean;
  /** Only meaningful when fixed: true — month key (e.g. "2026-11") this was last confirmed in. */
  lastConfirmedMonth?: string;
}

export type Limits = Record<string, number>;

export interface UserProfile {
  setupComplete: boolean;
  warnThreshold: number;
}
