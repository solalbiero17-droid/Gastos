import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { readJson, writeJson, StorageKeys } from '../storage';
import type { Account, Category, Goal, Limits, PlannedExpense, Transaction } from '../types';
import { DEFAULT_CATEGORY_LIMIT, DEFAULT_WARN_THRESHOLD, NEW_CATEGORY_HUES } from '../constants/theme';
import { monthKey } from '../utils/format';
import { accountDelta } from '../utils/derived';

export const DEFAULT_CATEGORIES: Category[] = [
  { id: 'ropa', name: 'Ropa', hue: 25 },
  { id: 'comida', name: 'Comida', hue: 145 },
  { id: 'delivery', name: 'Delivery', hue: 60 },
  { id: 'diversion', name: 'Diversión', hue: 320 },
  { id: 'deportes', name: 'Deportes', hue: 250 },
  { id: 'higiene', name: 'Higiene', hue: 200 },
  { id: 'sube', name: 'Sube', hue: 100 },
  { id: 'uber', name: 'Uber', hue: 285 },
];

/** Only two buckets, ever — no named banks/wallets. Any screen that used to
 * let the user pick "which account" now just picks a currency, since there's
 * exactly one account per currency. */
export const DEFAULT_ACCOUNTS: Account[] = [
  { id: 'ars', name: 'Pesos', currency: 'ARS', hue: 145, baseBalance: 0 },
  { id: 'usd', name: 'Dólares', currency: 'USD', hue: 285, baseBalance: 0 },
];

const FIXED_ACCOUNT_IDS = new Set(['ars', 'usd']);

/** One-time migration for accounts created before the app collapsed everything
 * into two currency buckets: folds every old named account's balance into
 * the matching fixed one (ars/usd), and remaps every transaction's/planned
 * expense's accountId so historical data keeps adding up correctly. Each old
 * account's baseBalance carries over (summed by currency); transactions are
 * never double-counted since their deltas against the new fixed ids are the
 * same deltas they always had. */
function migrateToFixedAccounts(
  config: ConfigDoc,
  transactions: Transaction[],
  plannedExpenses: PlannedExpense[]
): { config: ConfigDoc; transactions: Transaction[]; plannedExpenses: PlannedExpense[] } {
  const needsMigration = config.accounts.length > 0 && config.accounts.some((a) => !FIXED_ACCOUNT_IDS.has(a.id));
  if (!needsMigration) return { config, transactions, plannedExpenses };

  const oldAccounts = config.accounts;
  const remap = (id: string): string => (oldAccounts.find((a) => a.id === id)?.currency === 'USD' ? 'usd' : 'ars');
  const arsBase = oldAccounts.filter((a) => a.currency === 'ARS').reduce((s, a) => s + a.baseBalance, 0);
  const usdBase = oldAccounts.filter((a) => a.currency === 'USD').reduce((s, a) => s + a.baseBalance, 0);

  const nextAccounts: Account[] = [
    { id: 'ars', name: 'Pesos', currency: 'ARS', hue: 145, baseBalance: arsBase },
    { id: 'usd', name: 'Dólares', currency: 'USD', hue: 285, baseBalance: usdBase },
  ];

  return {
    config: { ...config, accounts: nextAccounts },
    transactions: transactions.map((t) => ({
      ...t,
      accountId: remap(t.accountId),
      toAccountId: t.toAccountId ? remap(t.toAccountId) : t.toAccountId,
    })),
    plannedExpenses: plannedExpenses.map((p) => ({ ...p, accountId: remap(p.accountId) })),
  };
}

interface ConfigDoc {
  categories: Category[];
  accounts: Account[];
  limits: Limits;
}

interface ProfileDoc {
  setupComplete: boolean;
  warnThreshold: number;
  /** Month key (e.g. "2026-09") the user last opened the limits screen in —
   * used to nudge a review of limits at the start of a new month. */
  limitsReviewedMonth: string;
}

const EMPTY_CONFIG: ConfigDoc = { categories: [], accounts: [], limits: {} };
const DEFAULT_PROFILE: ProfileDoc = { setupComplete: false, warnThreshold: DEFAULT_WARN_THRESHOLD, limitsReviewedMonth: '' };

interface DataContextValue {
  loading: boolean;
  setupComplete: boolean;
  warnThreshold: number;
  limitsReviewedMonth: string;
  categories: Category[];
  accounts: Account[];
  limits: Limits;
  transactions: Transaction[];
  goals: Goal[];
  plannedExpenses: PlannedExpense[];
  /** Keyed by month (e.g. "2026-11") — income varies month to month and is
   * entered manually, since the app has no reliable way to know total
   * income otherwise (ingreso transactions are per-account, not a summary). */
  incomeByMonth: Record<string, number>;
  completeSetup: (accounts: Account[], categories: Category[], limits: Limits) => Promise<void>;
  addCategory: (name: string) => Promise<void>;
  removeCategory: (id: string) => Promise<void>;
  setLimit: (categoryId: string, amount: number) => Promise<void>;
  setAccountBalance: (accountId: string, currentBalance: number) => Promise<void>;
  markLimitsReviewed: (month: string) => Promise<void>;
  addTransaction: (tx: Omit<Transaction, 'id'>) => Promise<void>;
  updateTransaction: (id: string, tx: Omit<Transaction, 'id'>) => Promise<void>;
  removeTransaction: (id: string) => Promise<void>;
  addGoal: (name: string, target: number) => Promise<void>;
  contributeToGoal: (goalId: string, amount: number) => Promise<void>;
  addPlannedExpense: (plan: Omit<PlannedExpense, 'id' | 'createdAt'>) => Promise<void>;
  removePlannedExpense: (id: string) => Promise<void>;
  confirmPlannedExpense: (id: string, finalAmount: number) => Promise<void>;
  setMonthlyIncome: (month: string, amount: number) => Promise<void>;
}

const DataContext = createContext<DataContextValue | null>(null);

export function DataProvider({ children }: { children: React.ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<ProfileDoc>(DEFAULT_PROFILE);
  const [config, setConfig] = useState<ConfigDoc>(EMPTY_CONFIG);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [plannedExpenses, setPlannedExpenses] = useState<PlannedExpense[]>([]);
  const [incomeByMonth, setIncomeByMonth] = useState<Record<string, number>>({});

  useEffect(() => {
    (async () => {
      const [p, c, t, g, pe, inc] = await Promise.all([
        readJson(StorageKeys.profile, DEFAULT_PROFILE),
        readJson(StorageKeys.config, EMPTY_CONFIG),
        readJson(StorageKeys.transactions, [] as Transaction[]),
        readJson(StorageKeys.goals, [] as Goal[]),
        readJson(StorageKeys.plannedExpenses, [] as PlannedExpense[]),
        readJson(StorageKeys.incomeByMonth, {} as Record<string, number>),
      ]);
      // Older planned expenses predate the fijo/móvil split and have no `fixed` field.
      const normalizedPlanned = pe.map((plan) => ({ ...plan, fixed: plan.fixed ?? false }));
      const migrated = migrateToFixedAccounts(c, t, normalizedPlanned);

      setProfile(p);
      setConfig(migrated.config);
      setTransactions(migrated.transactions);
      setGoals(g);
      setPlannedExpenses(migrated.plannedExpenses);
      setIncomeByMonth(inc);
      setLoading(false);

      if (migrated.config !== c) {
        await Promise.all([
          writeJson(StorageKeys.config, migrated.config),
          writeJson(StorageKeys.transactions, migrated.transactions),
          writeJson(StorageKeys.plannedExpenses, migrated.plannedExpenses),
        ]);
      }
    })();
  }, []);

  const value = useMemo<DataContextValue>(
    () => ({
      loading,
      setupComplete: profile.setupComplete,
      warnThreshold: profile.warnThreshold ?? DEFAULT_WARN_THRESHOLD,
      limitsReviewedMonth: profile.limitsReviewedMonth ?? '',
      categories: config.categories,
      accounts: config.accounts,
      limits: config.limits,
      transactions,
      goals,
      plannedExpenses,
      incomeByMonth,
      completeSetup: async (accounts, categories, limits) => {
        const nextConfig = { accounts, categories, limits };
        const nextProfile: ProfileDoc = {
          setupComplete: true,
          warnThreshold: DEFAULT_WARN_THRESHOLD,
          limitsReviewedMonth: monthKey(new Date()),
        };
        setConfig(nextConfig);
        setProfile(nextProfile);
        await Promise.all([writeJson(StorageKeys.config, nextConfig), writeJson(StorageKeys.profile, nextProfile)]);
      },
      addCategory: async (name) => {
        const id = 'c' + Date.now();
        const hue = NEW_CATEGORY_HUES[config.categories.length % NEW_CATEGORY_HUES.length];
        const nextConfig: ConfigDoc = {
          ...config,
          categories: [...config.categories, { id, name, hue }],
          limits: { ...config.limits, [id]: DEFAULT_CATEGORY_LIMIT },
        };
        setConfig(nextConfig);
        await writeJson(StorageKeys.config, nextConfig);
      },
      removeCategory: async (id) => {
        const nextLimits = { ...config.limits };
        delete nextLimits[id];
        const nextConfig: ConfigDoc = {
          ...config,
          categories: config.categories.filter((c) => c.id !== id),
          limits: nextLimits,
        };
        setConfig(nextConfig);
        await writeJson(StorageKeys.config, nextConfig);
      },
      setLimit: async (categoryId, amount) => {
        const nextConfig: ConfigDoc = { ...config, limits: { ...config.limits, [categoryId]: Math.max(0, amount) } };
        setConfig(nextConfig);
        await writeJson(StorageKeys.config, nextConfig);
      },
      setAccountBalance: async (accountId, currentBalance) => {
        const net = transactions.reduce((sum, t) => sum + accountDelta(t, accountId), 0);
        const nextConfig: ConfigDoc = {
          ...config,
          accounts: config.accounts.map((a) =>
            a.id === accountId ? { ...a, baseBalance: currentBalance - net } : a
          ),
        };
        setConfig(nextConfig);
        await writeJson(StorageKeys.config, nextConfig);
      },
      markLimitsReviewed: async (month) => {
        if (profile.limitsReviewedMonth === month) return;
        const nextProfile: ProfileDoc = { ...profile, limitsReviewedMonth: month };
        setProfile(nextProfile);
        await writeJson(StorageKeys.profile, nextProfile);
      },
      addTransaction: async (tx) => {
        const next = [...transactions, { ...tx, id: 't' + Date.now() }];
        setTransactions(next);
        await writeJson(StorageKeys.transactions, next);
      },
      updateTransaction: async (id, tx) => {
        const next = transactions.map((t) => (t.id === id ? { ...tx, id } : t));
        setTransactions(next);
        await writeJson(StorageKeys.transactions, next);
      },
      removeTransaction: async (id) => {
        const next = transactions.filter((t) => t.id !== id);
        setTransactions(next);
        await writeJson(StorageKeys.transactions, next);
      },
      addGoal: async (name, target) => {
        const hues = [25, 60, 145, 200, 250, 285, 320];
        const hue = hues[goals.length % hues.length];
        const next = [...goals, { id: 'g' + Date.now(), name, target, saved: 0, hue }];
        setGoals(next);
        await writeJson(StorageKeys.goals, next);
      },
      contributeToGoal: async (goalId, amount) => {
        const next = goals.map((g) => (g.id === goalId ? { ...g, saved: Math.min(g.target, g.saved + amount) } : g));
        setGoals(next);
        await writeJson(StorageKeys.goals, next);
      },
      addPlannedExpense: async (plan) => {
        const next = [...plannedExpenses, { ...plan, id: 'p' + Date.now(), createdAt: Date.now() }];
        setPlannedExpenses(next);
        await writeJson(StorageKeys.plannedExpenses, next);
      },
      removePlannedExpense: async (id) => {
        const next = plannedExpenses.filter((p) => p.id !== id);
        setPlannedExpenses(next);
        await writeJson(StorageKeys.plannedExpenses, next);
      },
      confirmPlannedExpense: async (id, finalAmount) => {
        const plan = plannedExpenses.find((p) => p.id === id);
        if (!plan) return;
        const nextTransactions = [
          ...transactions,
          {
            id: 't' + Date.now(),
            type: 'gasto' as const,
            currency: plan.currency,
            categoryId: plan.categoryId,
            accountId: plan.accountId,
            amount: finalAmount,
            note: plan.description,
            createdAt: Date.now(),
          },
        ];
        // A gasto fijo recurs, so it stays in the list (ready for next month)
        // instead of being removed like a one-off gasto móvil.
        const nextPlans = plan.fixed
          ? plannedExpenses.map((p) =>
              p.id === id ? { ...p, amount: finalAmount, lastConfirmedMonth: monthKey(new Date()) } : p
            )
          : plannedExpenses.filter((p) => p.id !== id);
        setTransactions(nextTransactions);
        setPlannedExpenses(nextPlans);
        await Promise.all([
          writeJson(StorageKeys.transactions, nextTransactions),
          writeJson(StorageKeys.plannedExpenses, nextPlans),
        ]);
      },
      setMonthlyIncome: async (month, amount) => {
        const next = { ...incomeByMonth, [month]: Math.max(0, amount) };
        setIncomeByMonth(next);
        await writeJson(StorageKeys.incomeByMonth, next);
      },
    }),
    [loading, profile, config, transactions, goals, plannedExpenses, incomeByMonth]
  );

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}

export function useData(): DataContextValue {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error('useData must be used within DataProvider');
  return ctx;
}
