import type { Account, Category, Goal, Limits, PlannedExpense, Transaction } from '../types';
import { categoryColor, colors } from '../constants/theme';
import { monthKey as monthKeyOf, monthKeyToDate } from './format';

export function spentByCategory(transactions: Transaction[], month: string): Record<string, number> {
  const map: Record<string, number> = {};
  for (const t of transactions) {
    if (t.type !== 'gasto' || t.currency !== 'ARS' || !t.categoryId) continue;
    if (monthKeyOf(new Date(t.createdAt)) !== month) continue;
    map[t.categoryId] = (map[t.categoryId] || 0) + t.amount;
  }
  return map;
}

export function incomeForMonth(transactions: Transaction[], month: string, currency: 'ARS' | 'USD' = 'ARS'): number {
  return transactions
    .filter((t) => t.type === 'ingreso' && t.currency === currency && monthKeyOf(new Date(t.createdAt)) === month)
    .reduce((sum, t) => sum + t.amount, 0);
}

export function spentTotalForMonth(transactions: Transaction[], month: string, currency: 'ARS' | 'USD' = 'ARS'): number {
  return transactions
    .filter((t) => t.type === 'gasto' && t.currency === currency && monthKeyOf(new Date(t.createdAt)) === month)
    .reduce((sum, t) => sum + t.amount, 0);
}

/** Same shape as spentByCategory, but for gastos that haven't happened yet —
 * lets the Planificar tab project what each category would look like if
 * every planned expense were confirmed as-is. */
export function plannedByCategory(planned: PlannedExpense[]): Record<string, number> {
  const map: Record<string, number> = {};
  for (const p of planned) {
    if (p.currency !== 'ARS' || !p.categoryId) continue;
    map[p.categoryId] = (map[p.categoryId] || 0) + p.amount;
  }
  return map;
}

export function plannedTotal(planned: PlannedExpense[]): number {
  return planned.filter((p) => p.currency === 'ARS').reduce((sum, p) => sum + p.amount, 0);
}

export function overallLimit(limits: Limits): number {
  return Object.values(limits).reduce((a, b) => a + b, 0);
}

export function barColorForPct(pct: number, warnThreshold: number): string {
  if (pct >= 1) return colors.over;
  if (pct >= warnThreshold) return colors.warn;
  return colors.ok;
}

export interface CategoryView {
  id: string;
  name: string;
  hue: number;
  spent: number;
  limit: number;
  remaining: number;
  pct: number;
  overLimit: boolean;
}

export function categoryViews(categories: Category[], limits: Limits, spent: Record<string, number>): CategoryView[] {
  return categories.map((c) => {
    const sp = spent[c.id] || 0;
    const lim = limits[c.id] ?? 0;
    const remaining = lim - sp;
    const pct = lim ? sp / lim : 0;
    return { id: c.id, name: c.name, hue: c.hue, spent: sp, limit: lim, remaining, pct, overLimit: remaining < 0 };
  });
}

export function accountBalance(account: Account, transactions: Transaction[]): number {
  let balance = account.baseBalance;
  for (const t of transactions) {
    balance += accountDelta(t, account.id);
  }
  return balance;
}

/** Account balance as of a point in time — e.g. the end of a past month — instead of "now". */
export function accountBalanceAsOf(account: Account, transactions: Transaction[], cutoffMs: number): number {
  let balance = account.baseBalance;
  for (const t of transactions) {
    if (t.createdAt > cutoffMs) continue;
    balance += accountDelta(t, account.id);
  }
  return balance;
}

/** How much a transaction moves a given account's balance — handles gasto/ingreso
 * (single account) and transferencia (debits accountId, credits toAccountId, possibly
 * in a different currency/amount via toAmount). */
export function accountDelta(t: Transaction, accountId: string): number {
  if (t.type === 'transferencia') {
    let delta = 0;
    if (t.accountId === accountId) delta -= t.amount;
    if (t.toAccountId === accountId) delta += t.toAmount ?? t.amount;
    return delta;
  }
  if (t.accountId !== accountId) return 0;
  return t.type === 'ingreso' ? t.amount : -t.amount;
}

export interface GoalView extends Goal {
  pct: number;
  projected: number;
}

export function goalViews(goals: Goal[], leftover: number): GoalView[] {
  const positiveLeftover = Math.max(0, leftover);
  const share = goals.length ? Math.floor(positiveLeftover / goals.length) : 0;
  return goals.map((g) => ({
    ...g,
    pct: g.target ? Math.min(1, g.saved / g.target) : 0,
    projected: Math.min(share, Math.max(0, g.target - g.saved)),
  }));
}

/** Every month from the earliest transaction through the current month, inclusive — even
 * months with no activity — so the stats screen can browse any past month, not just ones
 * that happen to have a transaction in them. */
export function allMonthKeys(transactions: Transaction[], currentMonth: string): string[] {
  let earliest = currentMonth;
  for (const t of transactions) {
    const key = monthKeyOf(new Date(t.createdAt));
    if (key < earliest) earliest = key;
  }

  const months: string[] = [];
  const cursor = monthKeyToDate(earliest);
  const end = monthKeyToDate(currentMonth);
  while (cursor <= end) {
    months.push(monthKeyOf(cursor));
    cursor.setMonth(cursor.getMonth() + 1);
  }
  return months;
}

export function categoryInitial(name: string): string {
  return name.trim().charAt(0).toUpperCase() || '?';
}

export { categoryColor };
