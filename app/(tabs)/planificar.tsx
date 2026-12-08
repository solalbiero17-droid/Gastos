import React, { useMemo } from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useData } from '../../src/context/DataContext';
import { DualProgressBar } from '../../src/components/ProgressBar';
import { CategoryAvatar } from '../../src/components/CategoryAvatar';
import { PieChart } from '../../src/components/PieChart';
import { colors, radii, shadow } from '../../src/constants/theme';
import { categoryColor, categorySoft } from '../../src/utils/oklch';
import { fmtArs, fmtSigned, monthKey as monthKeyOf, monthTitle } from '../../src/utils/format';
import {
  categoryInitial,
  incomeForMonth,
  overallLimit,
  plannedByCategory,
  plannedTotal,
  spentByCategory,
  spentTotalForMonth,
} from '../../src/utils/derived';
import type { Category, PlannedExpense } from '../../src/types';

export default function PlanificarScreen() {
  const insets = useSafeAreaInsets();
  const { categories, limits, transactions, plannedExpenses } = useData();

  const currentMonth = useMemo(() => monthKeyOf(new Date()), []);
  const spent = useMemo(() => spentByCategory(transactions, currentMonth), [transactions, currentMonth]);
  const totalSpent = useMemo(() => spentTotalForMonth(transactions, currentMonth), [transactions, currentMonth]);

  const fixedPlans = plannedExpenses.filter((p) => p.fixed);
  const mobilePlans = plannedExpenses.filter((p) => !p.fixed);
  const totalFixed = useMemo(() => fixedPlans.reduce((sum, p) => sum + p.amount, 0), [fixedPlans]);
  const totalMobile = useMemo(() => mobilePlans.reduce((sum, p) => sum + p.amount, 0), [mobilePlans]);

  // A gasto fijo already confirmed this month is already inside totalSpent —
  // counting it again here as "still planned" would subtract it twice from
  // what's left. Only what's genuinely still pending feeds the projections.
  const pendingPlans = useMemo(
    () => plannedExpenses.filter((p) => !(p.fixed && p.lastConfirmedMonth === currentMonth)),
    [plannedExpenses, currentMonth]
  );
  const plannedByCat = useMemo(() => plannedByCategory(pendingPlans), [pendingPlans]);
  const totalPlanned = useMemo(() => plannedTotal(pendingPlans), [pendingPlans]);
  const overall = useMemo(() => overallLimit(limits), [limits]);

  // Sums the "Ingreso" transactions she's already logged this month, rather than
  // asking her to type the same number in a second time.
  const income = useMemo(() => incomeForMonth(transactions, currentMonth), [transactions, currentMonth]);
  const incomeRemaining = income - totalSpent - totalPlanned;

  const projectedTotal = totalSpent + totalPlanned;
  const projectedRemaining = overall - projectedTotal;
  const spentPct = overall ? Math.min(1, totalSpent / overall) : 0;
  const plannedPct = overall ? Math.min(1, totalPlanned / overall) : 0;

  // Pie: how this month's income splits across fijos / móviles / lo que queda
  // libre — a budget allocation, not a reconciliation of actual spending (the
  // dark cards above already cover that in detail).
  const freeMoney = income - totalFixed - totalMobile;
  const pieTotal = Math.max(income, totalFixed + totalMobile);
  const pieData = [
    { label: 'Gastos fijos', value: totalFixed, color: colors.violet, valueLabel: fmtArs(totalFixed) },
    { label: 'Gastos móviles', value: totalMobile, color: colors.warn, valueLabel: fmtArs(totalMobile) },
    { label: 'Plata libre', value: Math.max(0, freeMoney), color: colors.green, valueLabel: fmtArs(Math.max(0, freeMoney)) },
  ];

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.appBg }}
      contentContainerStyle={[styles.container, { paddingTop: insets.top + 16 }]}
    >
      <Text style={styles.title}>Planificar</Text>
      <Text style={styles.subtitle}>Así quedaría el mes si confirmás todos tus gastos planeados.</Text>

      <Text style={styles.sectionLabel}>Tu ingreso de {monthTitle(currentMonth)}</Text>
      <Text style={styles.sectionHint}>Es la suma de los ingresos que ya anotaste este mes.</Text>
      <View style={[styles.card, shadow.card]}>
        <View style={styles.incomeRow}>
          <Text style={styles.incomeRowLabel}>Total ingresado</Text>
          <Text style={styles.incomeValue}>{fmtArs(income)}</Text>
        </View>
      </View>

      <Text style={styles.sectionTitle}>Cómo se reparte tu ingreso</Text>
      <View style={[styles.pieCard, shadow.card]}>
        <PieChart data={pieData} total={pieTotal} />
        {freeMoney < 0 && (
          <Text style={styles.pieWarning}>
            Tus gastos fijos y móviles superan tu ingreso por {fmtArs(-freeMoney)}.
          </Text>
        )}
      </View>

      <View style={styles.darkCard}>
        <View style={styles.darkCardTop}>
          <Text style={styles.darkCardLabel}>Te queda de tu ingreso</Text>
          <Text style={styles.darkCardLimit}>Ingreso {fmtArs(income)}</Text>
        </View>
        <Text style={[styles.remaining, { color: incomeRemaining < 0 ? colors.redLight : '#fff' }]}>
          {fmtSigned(incomeRemaining, 'ARS')}
        </Text>
        <Text style={styles.spentLine}>
          Gastado {fmtArs(totalSpent)} + planeado {fmtArs(totalPlanned)}
        </Text>
      </View>

      <View style={styles.darkCard}>
        <View style={styles.darkCardTop}>
          <Text style={styles.darkCardLabel}>Te quedaría según tus límites</Text>
          <Text style={styles.darkCardLimit}>Límite {fmtArs(overall)}</Text>
        </View>
        <Text style={[styles.remaining, { color: projectedRemaining < 0 ? colors.redLight : '#fff' }]}>
          {fmtSigned(projectedRemaining, 'ARS')}
        </Text>
        <DualProgressBar pct={spentPct} projPct={plannedPct} color={colors.ok} height={10} />
        <Text style={styles.spentLine}>
          Ya gastaste {fmtArs(totalSpent)} · tenés planeados {fmtArs(totalPlanned)}
        </Text>
      </View>

      <Text style={styles.sectionTitle}>Categorías</Text>
      <View style={styles.grid}>
        {categories.map((c) => {
          const sp = spent[c.id] || 0;
          const pl = plannedByCat[c.id] || 0;
          const lim = limits[c.id] ?? 0;
          const projRemaining = lim - sp - pl;
          const spPct = lim ? Math.min(1, sp / lim) : 0;
          const plPct = lim ? Math.min(1, pl / lim) : 0;
          const color = categoryColor(c.hue);
          const soft = categorySoft(c.hue);
          return (
            <View key={c.id} style={[styles.catCard, shadow.card]}>
              <View style={styles.catCardHeader}>
                <CategoryAvatar initial={categoryInitial(c.name)} color={color} soft={soft} />
                <Text style={styles.catName}>{c.name}</Text>
              </View>
              <Text style={[styles.catRemaining, { color: projRemaining < 0 ? colors.red : colors.ink }]}>
                {fmtSigned(projRemaining, 'ARS')}
              </Text>
              <DualProgressBar pct={spPct} projPct={plPct} color={color} />
              <Text style={styles.catSpentLine}>
                {pl > 0
                  ? `${fmtArs(sp)} gastado + ${fmtArs(pl)} planeado de ${fmtArs(lim)}`
                  : `${fmtArs(sp)} de ${fmtArs(lim)}`}
              </Text>
            </View>
          );
        })}
      </View>

      {totalPlanned === 0 && (
        <Text style={styles.emptyText}>
          Todavía no anotaste gastos planeados. Agregalos desde Inicio para ver cómo te quedaría el mes con ellos.
        </Text>
      )}

      {fixedPlans.length > 0 && (
        <>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionTitle}>Gastos fijos</Text>
            <Text style={styles.sectionTotal}>{fmtArs(totalFixed)}</Text>
          </View>
          <View style={[styles.card, shadow.card]}>
            {fixedPlans.map((p, i) => renderPlanRow(p, i === fixedPlans.length - 1, categories))}
          </View>
        </>
      )}

      {mobilePlans.length > 0 && (
        <>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionTitle}>Gastos móviles</Text>
            <Text style={styles.sectionTotal}>{fmtArs(totalMobile)}</Text>
          </View>
          <View style={[styles.card, shadow.card]}>
            {mobilePlans.map((p, i) => renderPlanRow(p, i === mobilePlans.length - 1, categories))}
          </View>
        </>
      )}
    </ScrollView>
  );
}

function renderPlanRow(p: PlannedExpense, isLast: boolean, categories: Category[]) {
  const cat = p.categoryId ? categories.find((c) => c.id === p.categoryId) ?? null : null;
  return (
    <View key={p.id} style={[styles.planRow, isLast && styles.planRowLast]}>
      <View style={styles.planRowLeft}>
        <CategoryAvatar
          initial={cat ? categoryInitial(cat.name) : '$'}
          color={cat ? categoryColor(cat.hue) : colors.secondary}
          soft={cat ? categorySoft(cat.hue) : colors.pageBg}
          size={26}
          radius={8}
          fontSize={12}
        />
        <View style={{ flexShrink: 1 }}>
          <Text style={styles.planDesc}>{p.description}</Text>
          {cat && <Text style={styles.planSub}>{cat.name}</Text>}
        </View>
      </View>
      <Text style={styles.planAmount}>{fmtArs(p.amount)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 20,
    paddingBottom: 20,
    gap: 16,
  },
  title: {
    fontSize: 24,
    fontFamily: 'Nunito_900Black',
    color: colors.ink,
  },
  subtitle: {
    fontSize: 13,
    fontFamily: 'Nunito_600SemiBold',
    color: colors.secondary,
    marginTop: -10,
  },
  sectionLabel: {
    fontSize: 13,
    fontFamily: 'Nunito_800ExtraBold',
    color: colors.secondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  sectionHint: {
    fontSize: 12.5,
    fontFamily: 'Nunito_600SemiBold',
    color: colors.secondary,
    marginTop: -10,
  },
  incomeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 11,
  },
  incomeRowLabel: {
    fontSize: 14,
    fontFamily: 'Nunito_700Bold',
    color: colors.ink,
  },
  incomeValue: {
    fontSize: 16,
    fontFamily: 'Nunito_900Black',
    color: colors.ink,
  },
  darkCard: {
    backgroundColor: colors.ink,
    borderRadius: radii.cardLg,
    padding: 20,
    gap: 10,
  },
  darkCardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
  },
  darkCardLabel: {
    fontSize: 13,
    fontFamily: 'Nunito_700Bold',
    color: colors.white65,
  },
  darkCardLimit: {
    fontSize: 12,
    fontFamily: 'Nunito_600SemiBold',
    color: colors.white50,
  },
  remaining: {
    fontSize: 36,
    fontFamily: 'Nunito_900Black',
    letterSpacing: -0.5,
  },
  spentLine: {
    fontSize: 12.5,
    fontFamily: 'Nunito_600SemiBold',
    color: colors.white55,
  },
  emptyText: {
    fontSize: 12.5,
    fontFamily: 'Nunito_600SemiBold',
    color: colors.secondary,
    lineHeight: 17,
  },
  sectionTitle: {
    fontSize: 16,
    fontFamily: 'Nunito_800ExtraBold',
    color: colors.ink,
    marginTop: 2,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 2,
  },
  sectionTotal: {
    fontSize: 14,
    fontFamily: 'Nunito_900Black',
    color: colors.secondary,
  },
  pieCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    padding: 16,
    gap: 10,
  },
  pieWarning: {
    fontSize: 12,
    fontFamily: 'Nunito_700Bold',
    color: colors.redSoftText,
    textAlign: 'center',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  catCard: {
    width: '47.5%',
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    padding: 14,
    gap: 8,
  },
  catCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  catName: {
    fontSize: 13.5,
    fontFamily: 'Nunito_800ExtraBold',
    color: colors.ink,
    flexShrink: 1,
  },
  catRemaining: {
    fontSize: 19,
    fontFamily: 'Nunito_900Black',
  },
  catSpentLine: {
    fontSize: 11,
    fontFamily: 'Nunito_600SemiBold',
    color: colors.secondary,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    paddingHorizontal: 16,
  },
  planRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  planRowLast: {
    borderBottomWidth: 0,
  },
  planRowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
    minWidth: 0,
  },
  planDesc: {
    fontSize: 13.5,
    fontFamily: 'Nunito_800ExtraBold',
    color: colors.ink,
  },
  planSub: {
    fontSize: 11.5,
    fontFamily: 'Nunito_600SemiBold',
    color: colors.secondary,
  },
  planAmount: {
    fontSize: 14,
    fontFamily: 'Nunito_900Black',
    color: colors.secondary,
  },
});
