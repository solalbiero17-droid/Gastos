import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useData } from '../../src/context/DataContext';
import { useToast } from '../../src/context/ToastContext';
import { Toast } from '../../src/components/Toast';
import { ProgressBar } from '../../src/components/ProgressBar';
import { CategoryAvatar } from '../../src/components/CategoryAvatar';
import { TextField } from '../../src/components/TextField';
import { colors, radii, shadow } from '../../src/constants/theme';
import { categoryColor, categorySoft } from '../../src/utils/oklch';
import { fmt, fmtArs, fmtSigned, monthTitle } from '../../src/utils/format';
import { monthKey as monthKeyOf } from '../../src/utils/format';
import { categoryInitial, incomeForMonth, spentTotalForMonth } from '../../src/utils/derived';
import type { Category, PlannedExpense } from '../../src/types';

function PlannedExpenseCard({
  plan,
  category,
  currentMonth,
  onConfirm,
  onRemove,
  onViewHistory,
}: {
  plan: PlannedExpense;
  category: Category | null;
  currentMonth: string;
  onConfirm: (id: string, amount: number) => void;
  onRemove: (id: string) => void;
  onViewHistory: (id: string) => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const [amountStr, setAmountStr] = useState(String(plan.amount));
  const confirmedThisMonth = plan.fixed && plan.lastConfirmedMonth === currentMonth;

  const color = category ? categoryColor(category.hue) : colors.secondary;
  const soft = category ? categorySoft(category.hue) : colors.pageBg;

  return (
    <View style={[styles.planCard, shadow.card]}>
      <View style={styles.planRow}>
        <View style={styles.planLeft}>
          <CategoryAvatar initial={category ? categoryInitial(category.name) : '$'} color={color} soft={soft} />
          <View style={{ flexShrink: 1 }}>
            <Text style={styles.planDesc}>{plan.description}</Text>
            {category && <Text style={styles.planSub}>{category.name}</Text>}
          </View>
        </View>
        <Text style={styles.planAmount}>{fmt(plan.amount, plan.currency)}</Text>
      </View>

      {plan.fixed && (
        <Pressable onPress={() => onViewHistory(plan.id)}>
          <Text style={styles.planHistoryLink}>📈 Ver evolución mes a mes</Text>
        </Pressable>
      )}

      {confirmedThisMonth ? (
        <View style={styles.planActions}>
          <Pressable onPress={() => onRemove(plan.id)} style={styles.planRemoveButton}>
            <Text style={styles.planRemoveLabel}>✕</Text>
          </Pressable>
          <Text style={styles.planConfirmedLabel}>✓ Pagado este mes</Text>
        </View>
      ) : confirming ? (
        <View style={styles.planConfirmBlock}>
          <TextField
            value={amountStr}
            onChangeText={(v) => setAmountStr(v.replace(/[^\d]/g, ''))}
            keyboardType="numeric"
            align="center"
            bg={colors.appBg}
            style={styles.planConfirmInput}
          />
          <View style={styles.planActions}>
            <Pressable onPress={() => setConfirming(false)} style={styles.planCancelLink}>
              <Text style={styles.planCancelLinkLabel}>Cancelar</Text>
            </Pressable>
            <Pressable
              onPress={() => onConfirm(plan.id, parseInt(amountStr || '0', 10) || plan.amount)}
              style={styles.planConfirmButton}
            >
              <Text style={styles.planConfirmButtonLabel}>Confirmar gasto</Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <View style={styles.planActions}>
          <Pressable onPress={() => onRemove(plan.id)} style={styles.planRemoveButton}>
            <Text style={styles.planRemoveLabel}>✕</Text>
          </Pressable>
          <Pressable onPress={() => setConfirming(true)} style={styles.planConfirmButton}>
            <Text style={styles.planConfirmButtonLabel}>Confirmar</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { categories, transactions, plannedExpenses, confirmPlannedExpense, removePlannedExpense } = useData();
  const { toast, showToast } = useToast();
  const [menuOpen, setMenuOpen] = useState(false);

  const currentMonth = useMemo(() => monthKeyOf(new Date()), []);
  const income = useMemo(() => incomeForMonth(transactions, currentMonth), [transactions, currentMonth]);
  // Includes gastos with no category (e.g. a balance-reconciliation adjustment),
  // so money known to be spent but not attributed to any one category still
  // counts against what's available — unlike a per-category breakdown.
  const totalSpent = useMemo(() => spentTotalForMonth(transactions, currentMonth), [transactions, currentMonth]);
  const available = income - totalSpent;
  const spentPct = income ? Math.min(1, totalSpent / income) : 0;
  const barColor = available < 0 ? colors.over : spentPct >= 0.8 ? colors.warn : colors.ok;

  const fixedPlans = plannedExpenses.filter((p) => p.fixed);
  const mobilePlans = plannedExpenses.filter((p) => !p.fixed);

  const renderPlanCard = (p: PlannedExpense) => (
    <PlannedExpenseCard
      key={p.id}
      plan={p}
      category={p.categoryId ? categories.find((c) => c.id === p.categoryId) ?? null : null}
      currentMonth={currentMonth}
      onConfirm={async (id, amount) => {
        await confirmPlannedExpense(id, amount);
        showToast(`Gasto de ${fmtArs(amount)} confirmado.`);
      }}
      onRemove={async (id) => {
        await removePlannedExpense(id);
      }}
      onViewHistory={(id) => router.push(`/plan-history?id=${id}`)}
    />
  );

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.appBg }}
      contentContainerStyle={[styles.container, { paddingTop: insets.top + 16 }]}
    >
      <View style={styles.header}>
        <View>
          <Text style={styles.monthLabel}>{monthTitle(currentMonth)}</Text>
          <Text style={styles.appTitle}>Mis Gastos</Text>
        </View>
        <View>
          <Pressable onPress={() => setMenuOpen((v) => !v)} style={[styles.gearButton, shadow.card]}>
            <Text style={styles.gearIcon}>⚙︎</Text>
          </Pressable>
          {menuOpen && (
            <View style={styles.menu}>
              <Pressable
                onPress={() => {
                  setMenuOpen(false);
                  router.push('/limits');
                }}
                style={styles.menuItem}
              >
                <Text style={styles.menuItemLabel}>Configurar límites</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  setMenuOpen(false);
                  router.push('/accounts');
                }}
                style={styles.menuItem}
              >
                <Text style={styles.menuItemLabel}>Tu plata y categorías</Text>
              </Pressable>
            </View>
          )}
        </View>
      </View>

      {toast ? <Toast message={toast} /> : null}

      <View style={styles.darkCard}>
        <Text style={styles.darkCardLabel}>Disponible para gastar este mes</Text>
        <Text style={[styles.remaining, { color: available < 0 ? colors.redLight : '#fff' }]}>
          {fmtSigned(available, 'ARS')}
        </Text>
        <ProgressBar pct={spentPct} color={barColor} height={10} trackColor={colors.white15} />
        <Text style={styles.spentLine}>
          Ingresaste {fmtArs(income)} · gastaste {fmtArs(totalSpent)}
        </Text>
      </View>

      <View style={styles.sectionHeaderRow}>
        <Text style={styles.sectionTitle}>Gastos fijos</Text>
        <Pressable onPress={() => router.push('/plan')} style={styles.addPlanButton}>
          <Text style={styles.addPlanButtonLabel}>+ Agregar</Text>
        </Pressable>
      </View>
      {fixedPlans.length === 0 ? (
        <Text style={styles.emptyPlanText}>
          Los que ya sabés que vas a tener todos los meses (ej: alquiler, cuotas) — una vez cargados, se repiten solos.
        </Text>
      ) : (
        <View style={{ gap: 10 }}>{fixedPlans.map(renderPlanCard)}</View>
      )}

      <Text style={styles.sectionTitle}>Gastos móviles</Text>
      {mobilePlans.length === 0 ? (
        <Text style={styles.emptyPlanText}>
          Los que vas sumando mes a mes, puntuales (ej: un regalo, un arreglo) — confirmalos cuando los pagues.
        </Text>
      ) : (
        <View style={{ gap: 10 }}>{mobilePlans.map(renderPlanCard)}</View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 20,
    paddingBottom: 12,
    gap: 16,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    zIndex: 20,
  },
  monthLabel: {
    fontSize: 14,
    fontFamily: 'Nunito_600SemiBold',
    color: colors.secondary,
  },
  appTitle: {
    fontSize: 24,
    fontFamily: 'Nunito_900Black',
    color: colors.ink,
  },
  gearButton: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gearIcon: {
    fontSize: 15,
    fontFamily: 'Nunito_800ExtraBold',
    color: colors.secondary,
  },
  menu: {
    position: 'absolute',
    top: 46,
    right: 0,
    backgroundColor: colors.surface,
    borderRadius: 14,
    padding: 6,
    gap: 2,
    minWidth: 170,
    zIndex: 30,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.14,
    shadowRadius: 24,
    elevation: 8,
  },
  menuItem: {
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 10,
  },
  menuItemLabel: {
    fontSize: 13.5,
    fontFamily: 'Nunito_800ExtraBold',
    color: colors.ink,
  },
  darkCard: {
    backgroundColor: colors.ink,
    borderRadius: radii.cardLg,
    padding: 20,
    gap: 10,
  },
  darkCardLabel: {
    fontSize: 13,
    fontFamily: 'Nunito_700Bold',
    color: colors.white65,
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
  addPlanButton: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: radii.pill,
    backgroundColor: colors.divider,
  },
  addPlanButtonLabel: {
    fontSize: 12.5,
    fontFamily: 'Nunito_800ExtraBold',
    color: colors.ink,
  },
  emptyPlanText: {
    fontSize: 12.5,
    fontFamily: 'Nunito_600SemiBold',
    color: colors.secondary,
    lineHeight: 17,
  },
  planCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    padding: 14,
    gap: 10,
  },
  planRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  planLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
    minWidth: 0,
  },
  planDesc: {
    fontSize: 14,
    fontFamily: 'Nunito_800ExtraBold',
    color: colors.ink,
  },
  planSub: {
    fontSize: 11.5,
    fontFamily: 'Nunito_600SemiBold',
    color: colors.secondary,
  },
  planAmount: {
    fontSize: 15,
    fontFamily: 'Nunito_900Black',
    color: colors.secondary,
  },
  planHistoryLink: {
    fontSize: 12,
    fontFamily: 'Nunito_700Bold',
    color: colors.violet,
  },
  planActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: 8,
  },
  planRemoveButton: {
    width: 30,
    height: 30,
    borderRadius: 10,
    backgroundColor: colors.divider,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 'auto',
  },
  planRemoveLabel: {
    fontSize: 12,
    fontFamily: 'Nunito_900Black',
    color: colors.secondary,
  },
  planConfirmedLabel: {
    fontSize: 12.5,
    fontFamily: 'Nunito_800ExtraBold',
    color: colors.greenSoftText,
  },
  planConfirmButton: {
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: radii.pill,
    backgroundColor: colors.ink,
  },
  planConfirmButtonLabel: {
    fontSize: 12.5,
    fontFamily: 'Nunito_800ExtraBold',
    color: '#fff',
  },
  planConfirmBlock: {
    gap: 8,
  },
  planConfirmInput: {
    fontSize: 15,
    fontFamily: 'Nunito_800ExtraBold',
  },
  planCancelLink: {
    marginRight: 'auto',
    paddingVertical: 8,
    paddingHorizontal: 4,
  },
  planCancelLinkLabel: {
    fontSize: 12.5,
    fontFamily: 'Nunito_800ExtraBold',
    color: colors.secondary,
  },
});
