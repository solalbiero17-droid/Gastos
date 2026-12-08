import React, { useMemo } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable } from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useData } from '../src/context/DataContext';
import { BarChart } from '../src/components/BarChart';
import { colors, radii, shadow } from '../src/constants/theme';
import { fmt, monthAbbr, monthKey as monthKeyOf } from '../src/utils/format';

/**
 * Month-by-month history for a single gasto fijo — e.g. rent paid in USD,
 * whose peso cost moves with the exchange rate even though nothing else
 * about the plan changes. Built from the real transactions it produced
 * (matched via Transaction.planId), not a separate log, so it's always in
 * sync with what was actually confirmed each month.
 */
export default function PlanHistoryScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { plannedExpenses, transactions } = useData();

  const plan = plannedExpenses.find((p) => p.id === id);
  const currentMonth = useMemo(() => monthKeyOf(new Date()), []);

  const history = useMemo(() => {
    const byMonth = new Map<string, number>();
    transactions
      .filter((t) => t.planId === id)
      .sort((a, b) => a.createdAt - b.createdAt)
      .forEach((t) => byMonth.set(monthKeyOf(new Date(t.createdAt)), t.amount));
    return Array.from(byMonth.entries()).map(([month, amount]) => ({
      month,
      amount,
      value: amount,
      label: monthAbbr(month, currentMonth),
      valueLabel: fmt(amount, plan?.currency ?? 'ARS'),
    }));
  }, [transactions, id, plan, currentMonth]);

  const first = history[0];
  const last = history[history.length - 1];
  const pctChange = first && last && first !== last && first.amount > 0 ? ((last.amount - first.amount) / first.amount) * 100 : null;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.appBg }}
      contentContainerStyle={[styles.container, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 20 }]}
    >
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={[styles.backButton, shadow.card]}>
          <Text style={styles.backIcon}>←</Text>
        </Pressable>
        <Text style={styles.title}>{plan?.description ?? 'Evolución'}</Text>
      </View>
      <Text style={styles.subtitle}>Cómo fue cambiando este gasto fijo mes a mes.</Text>

      {history.length === 0 ? (
        <Text style={styles.emptyText}>
          Todavía no confirmaste este gasto ningún mes — cuando lo hagas, acá vas a ver cómo va cambiando.
        </Text>
      ) : (
        <>
          {pctChange !== null && (
            <View style={styles.summaryCard}>
              <Text style={styles.summaryLabel}>
                {pctChange >= 0 ? 'Subió' : 'Bajó'} desde {first.label}
              </Text>
              <Text style={[styles.summaryValue, { color: pctChange >= 0 ? colors.redLight : colors.greenLight }]}>
                {pctChange >= 0 ? '+' : '−'}
                {Math.abs(pctChange).toFixed(1)}%
              </Text>
            </View>
          )}

          <View style={[styles.chartCard, shadow.card]}>
            <BarChart data={history} color={colors.violet} />
          </View>
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 20,
    gap: 14,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  backButton: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backIcon: {
    fontSize: 18,
    fontFamily: 'Nunito_900Black',
    color: colors.ink,
  },
  title: {
    fontSize: 22,
    fontFamily: 'Nunito_900Black',
    color: colors.ink,
    flexShrink: 1,
  },
  subtitle: {
    fontSize: 13,
    fontFamily: 'Nunito_600SemiBold',
    color: colors.secondary,
    marginTop: -6,
  },
  emptyText: {
    fontSize: 12.5,
    fontFamily: 'Nunito_600SemiBold',
    color: colors.secondary,
    lineHeight: 17,
  },
  summaryCard: {
    backgroundColor: colors.ink,
    borderRadius: radii.card,
    padding: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  summaryLabel: {
    fontSize: 13,
    fontFamily: 'Nunito_700Bold',
    color: colors.white65,
  },
  summaryValue: {
    fontSize: 22,
    fontFamily: 'Nunito_900Black',
  },
  chartCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    padding: 16,
    paddingTop: 20,
  },
});
