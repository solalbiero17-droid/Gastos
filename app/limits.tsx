import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useData } from '../src/context/DataContext';
import { useToast } from '../src/context/ToastContext';
import { TextField } from '../src/components/TextField';
import { CategoryAvatar } from '../src/components/CategoryAvatar';
import { colors, radii, shadow, LIMIT_STEP } from '../src/constants/theme';
import { categoryColor, categorySoft } from '../src/utils/oklch';
import { fmt, fmtArs, monthKey as monthKeyOf } from '../src/utils/format';
import { accountBalance, categoryInitial, overallLimit } from '../src/utils/derived';

export default function LimitsScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { categories, limits, accounts, transactions, setLimit, addTransaction, markLimitsReviewed } = useData();
  const { showToast } = useToast();
  const overall = useMemo(() => overallLimit(limits), [limits]);

  useEffect(() => {
    markLimitsReviewed(monthKeyOf(new Date()));
  }, [markLimitsReviewed]);

  // Keyed by account id, empty/absent = "not checked yet" (shows the app's
  // computed balance as a placeholder rather than a value, so an untouched
  // field never looks like a confirmed match).
  const [realBalances, setRealBalances] = useState<Record<string, string>>({});

  const reconciliation = useMemo(
    () =>
      accounts.map((a) => {
        const computed = accountBalance(a, transactions);
        const raw = realBalances[a.id];
        const touched = !!raw;
        const actual = touched ? parseInt(raw, 10) || 0 : computed;
        return { account: a, computed, actual, diff: computed - actual, touched };
      }),
    [accounts, transactions, realBalances]
  );

  const arsShortfall = reconciliation
    .filter((r) => r.account.currency === 'ARS' && r.diff > 0)
    .reduce((sum, r) => sum + r.diff, 0);
  const hasCheckedDiffs = reconciliation.some((r) => r.touched && r.diff !== 0);

  const handleApplyDiffs = async () => {
    const toApply = reconciliation.filter((r) => r.touched && r.diff !== 0);
    for (const r of toApply) {
      await addTransaction({
        type: r.diff > 0 ? 'gasto' : 'ingreso',
        currency: r.account.currency,
        categoryId: null,
        accountId: r.account.id,
        amount: Math.abs(r.diff),
        note: r.diff > 0 ? 'Ajuste: gasto sin registrar' : 'Ajuste: ingreso sin registrar',
        createdAt: Date.now(),
      });
    }
    setRealBalances({});
    showToast(
      arsShortfall > 0
        ? `Registramos ${fmtArs(arsShortfall)} en gastos que no habías anotado.`
        : 'Saldos actualizados.'
    );
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.appBg }}
      contentContainerStyle={[styles.container, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 20 }]}
    >
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={[styles.backButton, shadow.card]}>
          <Text style={styles.backIcon}>←</Text>
        </Pressable>
        <Text style={styles.title}>Límites</Text>
      </View>
      <Text style={styles.subtitle}>Ajustá cuánto podés gastar por mes.</Text>

      <Text style={styles.sectionLabel}>Chequeo de saldos</Text>
      <Text style={styles.sectionHint}>
        Escribí cuánta plata tenés realmente en cada cuenta — si es menos de lo que la app calculó, seguramente
        te olvidaste de anotar algún gasto.
      </Text>
      <View style={styles.card}>
        {reconciliation.map((r, i) => (
          <View key={r.account.id} style={[styles.balRow, i === reconciliation.length - 1 && styles.rowLast]}>
            <View style={styles.balRowTop}>
              <View style={styles.rowLeft}>
                <View style={[styles.dot, { backgroundColor: categoryColor(r.account.hue) }]} />
                <Text style={styles.rowName}>{r.account.name}</Text>
              </View>
              <TextField
                value={realBalances[r.account.id] ?? ''}
                onChangeText={(v) =>
                  setRealBalances((prev) => ({ ...prev, [r.account.id]: v.replace(/[^\d]/g, '') }))
                }
                placeholder={fmt(r.computed, r.account.currency)}
                keyboardType="numeric"
                align="right"
                bg={colors.appBg}
                style={styles.balInput}
              />
            </View>
            {r.touched && r.diff !== 0 && (
              <Text style={[styles.diffText, { color: r.diff > 0 ? colors.redSoftText : colors.greenSoftText }]}>
                {r.diff > 0
                  ? `Te faltan ${fmt(r.diff, r.account.currency)} sin registrar`
                  : `Tenés ${fmt(-r.diff, r.account.currency)} de más sin registrar`}
              </Text>
            )}
          </View>
        ))}
      </View>

      {hasCheckedDiffs && (
        <View style={styles.reconcileBox}>
          <Text style={styles.reconcileText}>
            {arsShortfall > 0
              ? `Según tus cuentas, gastaste ${fmtArs(arsShortfall)} que no anotaste este mes.`
              : 'Hay diferencias entre lo que anotaste y tus saldos reales.'}
          </Text>
          <Pressable onPress={handleApplyDiffs} style={styles.reconcileButton}>
            <Text style={styles.reconcileButtonLabel}>Registrar diferencias</Text>
          </Pressable>
        </View>
      )}

      <View style={styles.overallCard}>
        <View>
          <Text style={styles.overallLabel}>Límite general</Text>
          <Text style={styles.overallSub}>Suma de tus categorías</Text>
        </View>
        <Text style={styles.overallValue}>{fmtArs(overall)}</Text>
      </View>

      <View style={styles.card}>
        {categories.map((c, i) => {
          const value = limits[c.id] ?? 0;
          return (
            <View key={c.id} style={[styles.row, i === categories.length - 1 && styles.rowLast]}>
              <View style={styles.rowLeft}>
                <CategoryAvatar
                  initial={categoryInitial(c.name)}
                  color={categoryColor(c.hue)}
                  soft={categorySoft(c.hue)}
                  size={26}
                  radius={8}
                  fontSize={12}
                />
                <Text style={styles.rowName}>{c.name}</Text>
              </View>
              <View style={styles.rowRight}>
                <Pressable onPress={() => setLimit(c.id, Math.max(0, value - LIMIT_STEP))} style={styles.stepButton}>
                  <Text style={styles.stepLabel}>−</Text>
                </Pressable>
                <TextField
                  value={fmtArs(value)}
                  onChangeText={(v) => setLimit(c.id, parseInt(v.replace(/[^\d]/g, '') || '0', 10))}
                  keyboardType="numeric"
                  align="center"
                  bg={colors.appBg}
                  style={styles.limitInput}
                />
                <Pressable onPress={() => setLimit(c.id, value + LIMIT_STEP)} style={styles.stepButton}>
                  <Text style={styles.stepLabel}>+</Text>
                </Pressable>
              </View>
            </View>
          );
        })}
      </View>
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
    fontSize: 24,
    fontFamily: 'Nunito_900Black',
    color: colors.ink,
  },
  subtitle: {
    fontSize: 13,
    fontFamily: 'Nunito_600SemiBold',
    color: colors.secondary,
    marginTop: -6,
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
    marginTop: -8,
    lineHeight: 17,
  },
  balRow: {
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
    gap: 6,
  },
  balRowTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  balInput: {
    fontSize: 13,
    fontFamily: 'Nunito_800ExtraBold',
    width: 120,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  diffText: {
    fontSize: 12,
    fontFamily: 'Nunito_700Bold',
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  reconcileBox: {
    backgroundColor: colors.redSoft,
    borderRadius: radii.card,
    padding: 16,
    gap: 10,
  },
  reconcileText: {
    fontSize: 13,
    fontFamily: 'Nunito_700Bold',
    color: colors.redSoftText,
    lineHeight: 18,
  },
  reconcileButton: {
    backgroundColor: colors.ink,
    borderRadius: radii.pill,
    paddingVertical: 10,
    alignItems: 'center',
  },
  reconcileButtonLabel: {
    fontSize: 13,
    fontFamily: 'Nunito_800ExtraBold',
    color: '#fff',
  },
  overallCard: {
    backgroundColor: colors.ink,
    borderRadius: radii.card,
    padding: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  overallLabel: {
    fontSize: 14,
    fontFamily: 'Nunito_800ExtraBold',
    color: '#fff',
  },
  overallSub: {
    fontSize: 11.5,
    fontFamily: 'Nunito_600SemiBold',
    color: colors.white55,
  },
  overallValue: {
    fontSize: 18,
    fontFamily: 'Nunito_900Black',
    color: '#fff',
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    paddingHorizontal: 16,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  rowLast: {
    borderBottomWidth: 0,
  },
  rowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  rowName: {
    fontSize: 14,
    fontFamily: 'Nunito_700Bold',
    color: colors.ink,
  },
  rowRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  stepButton: {
    width: 30,
    height: 30,
    borderRadius: 10,
    backgroundColor: colors.divider,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepLabel: {
    fontSize: 15,
    fontFamily: 'Nunito_900Black',
    color: '#5c574d',
  },
  limitInput: {
    fontSize: 13,
    fontFamily: 'Nunito_900Black',
    width: 96,
    paddingHorizontal: 4,
    paddingVertical: 7,
  },
});
