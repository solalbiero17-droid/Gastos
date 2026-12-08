import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useData } from '../src/context/DataContext';
import { useToast } from '../src/context/ToastContext';
import { NumericKeypad } from '../src/components/NumericKeypad';
import { PrimaryButton } from '../src/components/Buttons';
import { TextField } from '../src/components/TextField';
import { colors, radii } from '../src/constants/theme';
import { categoryColor, categorySoft } from '../src/utils/oklch';
import { fmt } from '../src/utils/format';
import type { Currency } from '../src/types';

export default function PlanExpenseScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { categories, accounts, addPlannedExpense } = useData();
  const { showToast } = useToast();

  const [description, setDescription] = useState('');
  const [currency, setCurrency] = useState<Currency>('ARS');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const [fixed, setFixed] = useState(false);
  const [amountStr, setAmountStr] = useState('');

  const isUsd = currency === 'USD';
  const showCats = !isUsd;
  const amount = parseInt(amountStr || '0', 10);
  const selectedCategory = selectedCategoryId ? categories.find((c) => c.id === selectedCategoryId) ?? null : null;
  const accountId = accounts.find((a) => a.currency === currency)?.id;

  const goHome = () => router.replace('/(tabs)');

  const canConfirm = description.trim().length > 0 && amount > 0 && (!showCats || !!selectedCategory) && !!accountId;

  const handleKey = (k: string) => {
    setAmountStr((prev) => {
      if (k === '⌫') return prev.slice(0, -1);
      if (prev.length >= 8) return prev;
      return (prev + k).replace(/^0+(?=\d)/, '');
    });
  };

  const handleConfirm = async () => {
    if (!canConfirm || !accountId) return;
    await addPlannedExpense({
      description: description.trim(),
      amount,
      currency,
      categoryId: isUsd ? null : selectedCategoryId,
      accountId,
      fixed,
    });
    showToast(`Guardamos "${description.trim()}" como gasto ${fixed ? 'fijo' : 'móvil'}.`);
    goHome();
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 8 }]}>
      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <Pressable onPress={goHome} style={styles.backButton}>
              <Text style={styles.backIcon}>←</Text>
            </Pressable>
            <Text style={styles.title}>Gasto planeado</Text>
          </View>
          <Pressable onPress={goHome}>
            <Text style={styles.cancel}>Cancelar</Text>
          </Pressable>
        </View>

        <TextField
          value={description}
          onChangeText={setDescription}
          placeholder="¿Qué gasto es? (ej: Alquiler)"
          style={styles.descInput}
        />

        <View style={styles.currencyRow}>
          <Pressable
            onPress={() => setCurrency('ARS')}
            style={[styles.currencyChip, { backgroundColor: !isUsd ? colors.ink : colors.pageBg }]}
          >
            <Text style={[styles.currencyLabel, { color: !isUsd ? '#fff' : '#5c574d' }]}>$ Pesos</Text>
          </Pressable>
          <Pressable
            onPress={() => setCurrency('USD')}
            style={[styles.currencyChip, { backgroundColor: isUsd ? colors.violet : colors.pageBg }]}
          >
            <Text style={[styles.currencyLabel, { color: isUsd ? '#fff' : '#5c574d' }]}>US$ Dólares</Text>
          </Pressable>
        </View>

        <Text style={[styles.amount, { color: isUsd ? colors.violet : colors.ink }]}>{fmt(amount, currency)}</Text>

        {showCats && (
          <View style={styles.chipsWrap}>
            {categories.map((c) => {
              const sel = selectedCategoryId === c.id;
              const color = categoryColor(c.hue);
              const soft = categorySoft(c.hue);
              return (
                <Pressable
                  key={c.id}
                  onPress={() => setSelectedCategoryId(c.id)}
                  style={[
                    styles.catChip,
                    { backgroundColor: sel ? color : soft, borderColor: sel ? color : 'transparent' },
                  ]}
                >
                  <Text style={[styles.catChipLabel, { color: sel ? '#fff' : color }]}>{c.name}</Text>
                </Pressable>
              );
            })}
          </View>
        )}

        <Text style={styles.fixedLabel}>¿Es un gasto fijo?</Text>
        <Text style={styles.fixedHint}>
          {fixed
            ? 'Un gasto fijo se repite todos los meses (ej: alquiler) — después de confirmarlo, vuelve a aparecer para el mes siguiente.'
            : 'Un gasto móvil es puntual — una vez confirmado, desaparece de la lista.'}
        </Text>
        <View style={styles.fixedRow}>
          <Pressable
            onPress={() => setFixed(false)}
            style={[styles.fixedChip, { backgroundColor: !fixed ? colors.ink : colors.pageBg }]}
          >
            <Text style={[styles.fixedChipLabel, { color: !fixed ? '#fff' : '#5c574d' }]}>Móvil</Text>
          </Pressable>
          <Pressable
            onPress={() => setFixed(true)}
            style={[styles.fixedChip, { backgroundColor: fixed ? colors.ink : colors.pageBg }]}
          >
            <Text style={[styles.fixedChipLabel, { color: fixed ? '#fff' : '#5c574d' }]}>Fijo</Text>
          </Pressable>
        </View>

        <View style={styles.bottomBlock}>
          <NumericKeypad onKeyPress={handleKey} />
          <PrimaryButton label="Guardar gasto planeado" onPress={handleConfirm} disabled={!canConfirm} bg={colors.secondary} />
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.appBg,
    paddingHorizontal: 20,
  },
  scrollContent: {
    gap: 12,
    flexGrow: 1,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  headerLeft: {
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
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.07,
    shadowRadius: 3,
    elevation: 1,
  },
  backIcon: {
    fontSize: 18,
    fontFamily: 'Nunito_900Black',
    color: colors.ink,
  },
  title: {
    fontSize: 20,
    fontFamily: 'Nunito_900Black',
    color: colors.ink,
  },
  cancel: {
    fontSize: 14,
    fontFamily: 'Nunito_800ExtraBold',
    color: colors.secondary,
    padding: 6,
  },
  descInput: {
    backgroundColor: colors.surface,
    fontSize: 15,
  },
  currencyRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
  },
  currencyChip: {
    paddingVertical: 7,
    paddingHorizontal: 16,
    borderRadius: radii.pill,
  },
  currencyLabel: {
    fontSize: 12.5,
    fontFamily: 'Nunito_800ExtraBold',
  },
  amount: {
    textAlign: 'center',
    fontSize: 44,
    fontFamily: 'Nunito_900Black',
    letterSpacing: -1,
    paddingVertical: 6,
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    justifyContent: 'center',
  },
  catChip: {
    paddingVertical: 8,
    paddingHorizontal: 13,
    borderRadius: radii.pill,
    borderWidth: 2,
  },
  catChipLabel: {
    fontSize: 13,
    fontFamily: 'Nunito_800ExtraBold',
  },
  fixedLabel: {
    fontSize: 13,
    fontFamily: 'Nunito_800ExtraBold',
    color: colors.secondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    textAlign: 'center',
  },
  fixedHint: {
    fontSize: 12,
    fontFamily: 'Nunito_600SemiBold',
    color: colors.secondary,
    textAlign: 'center',
    lineHeight: 16,
    marginTop: -6,
  },
  fixedRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
  },
  fixedChip: {
    paddingVertical: 8,
    paddingHorizontal: 20,
    borderRadius: radii.pill,
  },
  fixedChipLabel: {
    fontSize: 13,
    fontFamily: 'Nunito_800ExtraBold',
  },
  bottomBlock: {
    marginTop: 'auto',
    gap: 10,
    paddingTop: 12,
  },
});
