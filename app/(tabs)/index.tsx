import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useData } from '../../src/context/DataContext';
import { useToast } from '../../src/context/ToastContext';
import { Toast, AlertBanner } from '../../src/components/Toast';
import { ProgressBar } from '../../src/components/ProgressBar';
import { CategoryAvatar } from '../../src/components/CategoryAvatar';
import { TextField } from '../../src/components/TextField';
import { colors, radii, shadow } from '../../src/constants/theme';
import { categoryColor, categorySoft } from '../../src/utils/oklch';
import { fmt, fmtArs, fmtSigned, monthTitle } from '../../src/utils/format';
import { monthKey as monthKeyOf } from '../../src/utils/format';
import { categoryInitial, categoryViews, overallLimit, spentByCategory, spentTotalForMonth } from '../../src/utils/derived';
import type { Category, PlannedExpense } from '../../src/types';

function PlannedExpenseCard({
  plan,
  category,
  currentMonth,
  onConfirm,
  onRemove,
}: {
  plan: PlannedExpense;
  category: Category | null;
  currentMonth: string;
  onConfirm: (id: string, amount: number) => void;
  onRemove: (id: string) => void;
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
  const { categories, limits, transactions, warnThreshold, plannedExpenses, confirmPlannedExpense, removePlannedExpense } =
    useData();
  const { toast, showToast } = useToast();
  const [menuOpen, setMenuOpen] = useState(false);

  const currentMonth = useMemo(() => monthKeyOf(new Date()), []);
  const spent = useMemo(() => spentByCategory(transactions, currentMonth), [transactions, currentMonth]);
  const cats = useMemo(() => categoryViews(categories, limits, spent), [categories, limits, spent]);
  // Includes gastos with no category (e.g. a balance-reconciliation adjustment),
  // so money known to be spent but not attributed to any one category still
  // counts against the overall budget — unlike the per-category breakdown below.
  const totalSpent = useMemo(() => spentTotalForMonth(transactions, currentMonth), [transactions, currentMonth]);
  const overall = useMemo(() => overallLimit(limits), [limits]);
  const overallRemaining = overall - totalSpent;
  const overallPct = overall ? Math.min(1, totalSpent / overall) : 0;

  const overCats = cats.filter((c) => c.overLimit);
  const alertOn = overCats.length > 0 || totalSpent > overall;
  const alertText =
    totalSpent > overall
      ? `Superaste tu límite general del mes por ${fmtArs(totalSpent - overall)}.`
      : `Te pasaste del límite en ${overCats.map((c) => c.name).join(' y ')}.`;

  const barColor = overallPct >= 1 ? colors.over : overallPct >= warnThreshold ? colors.warn : colors.ok;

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
      {alertOn ? <AlertBanner message={alertText} /> : null}

      <View style={styles.darkCard}>
        <View style={styles.darkCardTop}>
          <Text style={styles.darkCardLabel}>Te queda este mes</Text>
          <Text style={styles.darkCardLimit}>Límite {fmtArs(overall)}</Text>
        </View>
        <Text style={[styles.remaining, { color: overallRemaining < 0 ? colors.redLight : '#fff' }]}>
          {fmtSigned(overallRemaining, 'ARS')}
        </Text>
        <ProgressBar pct={overallPct} color={barColor} height={10} trackColor={colors.white15} />
        <Text style={styles.spentLine}>
          Gastaste {fmtArs(totalSpent)} · {Math.round(overall ? (totalSpent / overall) * 100 : 0)}% del presupuesto
        </Text>
      </View>

      <Text style={styles.sectionTitle}>Categorías</Text>
      <View style={styles.grid}>
        {cats.map((c) => {
          const color = categoryColor(c.hue);
          const soft = categorySoft(c.hue);
          const barCol = c.pct >= 1 ? colors.over : c.pct >= warnThreshold ? colors.warn : color;
          return (
            <View key={c.id} style={[styles.catCard, shadow.card]}>
              <View style={styles.catCardHeader}>
                <CategoryAvatar initial={categoryInitial(c.name)} color={color} soft={soft} />
                <Text style={styles.catName}>{c.name}</Text>
              </View>
              <Text style={[styles.catRemaining, { color: c.overLimit ? colors.red : colors.ink }]}>
                {fmtSigned(c.remaining, 'ARS')}
              </Text>
              <ProgressBar pct={c.pct} color={barCol} />
              <Text style={styles.catSpentLine}>
                {c.overLimit
                  ? `Te pasaste ${fmtArs(c.spent - c.limit)} · límite ${fmtArs(c.limit)}`
                  : `${fmtArs(c.spent)} de ${fmtArs(c.limit)}`}
              </Text>
            </View>
          );
        })}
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
  sectionTitle: {
    fontSize: 16,
    fontFamily: 'Nunito_800ExtraBold',
    color: colors.ink,
    marginTop: 2,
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
