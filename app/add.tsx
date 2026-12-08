import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable } from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useData } from '../src/context/DataContext';
import { useToast } from '../src/context/ToastContext';
import { useExchangeRate } from '../src/hooks/useExchangeRate';
import { NumericKeypad } from '../src/components/NumericKeypad';
import { PrimaryButton } from '../src/components/Buttons';
import { TextField } from '../src/components/TextField';
import { colors, radii } from '../src/constants/theme';
import { categoryColor, categorySoft } from '../src/utils/oklch';
import { fmt, fmtArs, monthKey as monthKeyOf } from '../src/utils/format';
import { spentByCategory } from '../src/utils/derived';
import type { Currency, TxType } from '../src/types';

const DISCOUNTS = [0, 10, 20, 30, 50];

export default function AddScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { categories, accounts, limits, transactions, addTransaction, updateTransaction, removeTransaction, addPlannedExpense } =
    useData();
  const { showToast } = useToast();
  const { rate, error: rateError, refresh: refreshRate } = useExchangeRate();

  const existingTx = useMemo(() => transactions.find((t) => t.id === id), [transactions, id]);
  const isEditing = !!existingTx;

  const [type, setType] = useState<TxType>(existingTx?.type ?? 'gasto');
  const [currency, setCurrency] = useState<Currency>(existingTx?.currency ?? 'ARS');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(existingTx?.categoryId ?? null);
  const [selectedAccountId, setSelectedAccountId] = useState<string | null>(
    existingTx && existingTx.type !== 'transferencia' ? existingTx.accountId : null
  );
  const [discount, setDiscount] = useState(existingTx?.discount ?? 0);
  const [amountStr, setAmountStr] = useState(existingTx ? String(existingTx.amount) : '');
  const [description, setDescription] = useState(
    existingTx && existingTx.type !== 'transferencia' ? existingTx.note : ''
  );

  const [fromAccountId, setFromAccountId] = useState<string | null>(
    existingTx?.type === 'transferencia' ? existingTx.accountId : null
  );
  const [toAccountId, setToAccountId] = useState<string | null>(
    existingTx?.type === 'transferencia' ? existingTx.toAccountId ?? null : null
  );
  const [rateOverride, setRateOverride] = useState(
    existingTx?.type === 'transferencia' && existingTx.exchangeRate ? String(existingTx.exchangeRate) : ''
  );
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  // "Ya lo gasté" records it now, same as before; "Gasto fijo"/"Gasto móvil"
  // save it as a planned expense instead — only offered for a brand-new gasto.
  const [entryMode, setEntryMode] = useState<'now' | 'fixed' | 'mobile'>('now');

  const accountsForCurrency = useMemo(() => accounts.filter((a) => a.currency === currency), [accounts, currency]);

  useEffect(() => {
    if (!accountsForCurrency.some((a) => a.id === selectedAccountId)) {
      setSelectedAccountId(accountsForCurrency[0]?.id ?? null);
    }
  }, [accountsForCurrency, selectedAccountId]);

  const isTransfer = type === 'transferencia';
  const toAccountChoices = useMemo(() => accounts.filter((a) => a.id !== fromAccountId), [accounts, fromAccountId]);

  useEffect(() => {
    if (!isTransfer) return;
    if (!accounts.some((a) => a.id === fromAccountId)) {
      setFromAccountId(accounts[0]?.id ?? null);
    }
  }, [isTransfer, accounts, fromAccountId]);

  useEffect(() => {
    if (!isTransfer) return;
    if (!toAccountChoices.some((a) => a.id === toAccountId)) {
      setToAccountId(toAccountChoices[0]?.id ?? null);
    }
  }, [isTransfer, toAccountChoices, toAccountId]);

  const goHome = () => router.replace('/(tabs)');

  const isGasto = type === 'gasto';
  const isUsd = currency === 'USD';
  const showCats = isGasto && !isUsd;
  const isPlanning = isGasto && !isEditing && entryMode !== 'now';
  const amount = parseInt(amountStr || '0', 10);
  const finalAmount = showCats ? Math.round(amount * (1 - discount / 100)) : amount;
  const selectedCategory = selectedCategoryId ? categories.find((c) => c.id === selectedCategoryId) ?? null : null;

  const fromAccount = accounts.find((a) => a.id === fromAccountId) ?? null;
  const toAccount = accounts.find((a) => a.id === toAccountId) ?? null;
  const needsConversion = isTransfer && !!fromAccount && !!toAccount && fromAccount.currency !== toAccount.currency;
  // Selling dollars (USD → ARS) pays out at the bank's "compra" price; buying dollars
  // (ARS → USD) costs the bank's "venta" price — using the wrong one over/under-states
  // real money by the compra/venta spread.
  const suggestedRate = needsConversion ? (fromAccount!.currency === 'USD' ? rate?.compra : rate?.venta) : undefined;
  const rateStr = rateOverride || (suggestedRate ? String(suggestedRate) : '');
  const effectiveRate = parseFloat(rateStr.replace(',', '.')) || 0;
  const toAmount = !isTransfer
    ? 0
    : needsConversion
    ? Math.round(fromAccount!.currency === 'USD' ? amount * effectiveRate : amount / effectiveRate)
    : amount;

  const currentMonth = useMemo(() => monthKeyOf(new Date()), []);
  const spent = useMemo(() => spentByCategory(transactions, currentMonth), [transactions, currentMonth]);

  let warnText = '';
  if (showCats && selectedCategory && finalAmount > 0) {
    const remaining = (limits[selectedCategory.id] ?? 0) - (spent[selectedCategory.id] || 0);
    if (finalAmount > remaining) {
      warnText =
        remaining > 0
          ? `Ojo: esto supera lo que te queda en ${selectedCategory.name} (${fmtArs(remaining)}).`
          : `Ya estás pasada del límite de ${selectedCategory.name}.`;
    }
  }

  const canConfirm = isTransfer
    ? amount > 0 && !!fromAccount && !!toAccount && fromAccount.id !== toAccount.id && (!needsConversion || effectiveRate > 0)
    : isPlanning
    ? amount > 0 && (!showCats || !!selectedCategory) && description.trim().length > 0
    : amount > 0 && (!isGasto || isUsd || !!selectedCategory) && !!selectedAccountId;

  const handleKey = (k: string) => {
    setAmountStr((prev) => {
      if (k === '⌫') return prev.slice(0, -1);
      if (prev.length >= 8) return prev;
      return (prev + k).replace(/^0+(?=\d)/, '');
    });
  };

  const handleConfirm = async () => {
    if (!canConfirm) return;
    const createdAt = existingTx?.createdAt ?? Date.now();

    if (isTransfer) {
      if (!fromAccount || !toAccount) return;
      const payload = {
        type: 'transferencia' as const,
        currency: fromAccount.currency,
        categoryId: null,
        accountId: fromAccount.id,
        amount,
        toAccountId: toAccount.id,
        toAmount,
        exchangeRate: needsConversion ? effectiveRate : undefined,
        note: 'Transferencia',
        createdAt,
      };
      if (isEditing) {
        await updateTransaction(existingTx!.id, payload);
        showToast('Transferencia actualizada.');
      } else {
        await addTransaction(payload);
        showToast(`Transferiste ${fmt(amount, fromAccount.currency)} de ${fromAccount.name} a ${toAccount.name}.`);
      }
      goHome();
      return;
    }

    if (isPlanning) {
      const accountId = accounts.find((a) => a.currency === currency)?.id;
      if (!accountId) return;
      await addPlannedExpense({
        description: description.trim(),
        amount: finalAmount,
        currency,
        categoryId: isUsd ? null : selectedCategoryId,
        accountId,
        fixed: entryMode === 'fixed',
      });
      showToast(`Guardamos "${description.trim()}" como gasto ${entryMode === 'fixed' ? 'fijo' : 'móvil'}.`);
      goHome();
      return;
    }

    if (!selectedAccountId) return;
    const defaultNote = isUsd
      ? isGasto
        ? 'Gasto en dólares'
        : 'Ingreso en dólares'
      : isGasto
      ? discount > 0
        ? `${selectedCategory!.name} (${discount}% off)`
        : selectedCategory!.name
      : 'Ingreso';
    const note = description.trim() || defaultNote;

    const payload = {
      type,
      currency,
      categoryId: isUsd ? null : selectedCategoryId,
      accountId: selectedAccountId,
      amount: finalAmount,
      note,
      discount: showCats && discount > 0 ? discount : undefined,
      createdAt,
    };

    if (isEditing) {
      await updateTransaction(existingTx!.id, payload);
      showToast('Movimiento actualizado.');
    } else {
      await addTransaction(payload);
      const amtTxt = fmt(finalAmount, currency);
      showToast(
        isGasto
          ? isUsd
            ? `Gasto de ${amtTxt} anotado.`
            : `Gasto de ${amtTxt} en ${selectedCategory!.name} anotado.`
          : `Ingreso de ${amtTxt} registrado.`
      );
    }
    goHome();
  };

  const handleDelete = async () => {
    if (!existingTx) return;
    await removeTransaction(existingTx.id);
    showToast('Movimiento eliminado.');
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
            <Text style={styles.title}>{isEditing ? 'Editar movimiento' : 'Nuevo movimiento'}</Text>
          </View>
          <Pressable onPress={goHome}>
            <Text style={styles.cancel}>Cancelar</Text>
          </Pressable>
        </View>

        <View style={styles.segmented}>
          <Pressable onPress={() => setType('gasto')} style={[styles.segment, type === 'gasto' && styles.segmentActive]}>
            <Text style={[styles.segmentLabel, { color: type === 'gasto' ? colors.ink : colors.secondary }]}>Gasto</Text>
          </Pressable>
          <Pressable onPress={() => setType('ingreso')} style={[styles.segment, type === 'ingreso' && styles.segmentActive]}>
            <Text style={[styles.segmentLabel, { color: type === 'ingreso' ? colors.green : colors.secondary }]}>Ingreso</Text>
          </Pressable>
          <Pressable onPress={() => setType('transferencia')} style={[styles.segment, isTransfer && styles.segmentActive]}>
            <Text style={[styles.segmentLabel, { color: isTransfer ? colors.violet : colors.secondary }]}>Transferencia</Text>
          </Pressable>
        </View>

        {isGasto && !isEditing && (
          <View style={styles.segmented}>
            <Pressable onPress={() => setEntryMode('now')} style={[styles.segment, entryMode === 'now' && styles.segmentActive]}>
              <Text style={[styles.segmentLabel, { color: entryMode === 'now' ? colors.ink : colors.secondary }]}>
                Ya lo gasté
              </Text>
            </Pressable>
            <Pressable onPress={() => setEntryMode('fixed')} style={[styles.segment, entryMode === 'fixed' && styles.segmentActive]}>
              <Text style={[styles.segmentLabel, { color: entryMode === 'fixed' ? colors.violet : colors.secondary }]}>
                Gasto fijo
              </Text>
            </Pressable>
            <Pressable onPress={() => setEntryMode('mobile')} style={[styles.segment, entryMode === 'mobile' && styles.segmentActive]}>
              <Text style={[styles.segmentLabel, { color: entryMode === 'mobile' ? colors.warn : colors.secondary }]}>
                Gasto móvil
              </Text>
            </Pressable>
          </View>
        )}

        {!isTransfer && (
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
        )}

        <Text
          style={[
            styles.amount,
            {
              color: isTransfer
                ? fromAccount?.currency === 'USD'
                  ? colors.violet
                  : colors.ink
                : isUsd
                ? colors.violet
                : isGasto
                ? colors.ink
                : colors.green,
            },
          ]}
        >
          {fmt(amount, isTransfer ? fromAccount?.currency ?? 'ARS' : currency)}
        </Text>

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

        {showCats && !isPlanning && (
          <View style={styles.discountBlock}>
            <Text style={styles.discountTitle}>Descuento</Text>
            <View style={styles.chipsWrap}>
              {DISCOUNTS.map((d) => {
                const sel = discount === d;
                return (
                  <Pressable
                    key={d}
                    onPress={() => setDiscount(d)}
                    style={[
                      styles.discChip,
                      { backgroundColor: sel ? colors.green : colors.greenSoft },
                    ]}
                  >
                    <Text style={[styles.discChipLabel, { color: sel ? '#fff' : colors.greenSoftSub }]}>
                      {d === 0 ? 'Sin desc.' : `${d}%`}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            {discount > 0 && amount > 0 && (
              <Text style={styles.discLine}>Con {discount}% off pagás {fmtArs(finalAmount)}</Text>
            )}
          </View>
        )}

        {!isTransfer && (
          <TextField
            value={description}
            onChangeText={setDescription}
            placeholder={isPlanning ? '¿Qué gasto es? (ej: Alquiler)' : 'Descripción (opcional)'}
            style={styles.descInput}
          />
        )}

        {isTransfer ? (
          <>
            <Text style={styles.transferLabel}>Convertís</Text>
            <Pressable
              onPress={() => {
                setFromAccountId(toAccountId);
                setToAccountId(fromAccountId);
              }}
              style={styles.swapRow}
            >
              <Text style={styles.swapText}>{fromAccount?.name ?? ''}</Text>
              <Text style={styles.swapArrow}>⇄</Text>
              <Text style={styles.swapText}>{toAccount?.name ?? ''}</Text>
            </Pressable>

            {needsConversion && (
              <View style={styles.rateBlock}>
                <Text style={styles.transferLabel}>
                  Cotización ({fromAccount!.currency === 'USD' ? 'Compra' : 'Venta'} Banco Nación)
                </Text>
                <TextField
                  value={rateStr}
                  onChangeText={setRateOverride}
                  placeholder="$ por dólar"
                  keyboardType="numeric"
                  align="center"
                  style={styles.rateInput}
                />
                {rateError && !rateOverride && (
                  <Text style={styles.rateWarn}>
                    {rate
                      ? 'No pudimos traer la cotización del día — usando la última guardada. Podés escribir otra arriba.'
                      : 'No pudimos traer la cotización del día. Escribila manualmente arriba.'}
                  </Text>
                )}
                {rateError && !rateOverride && (
                  <Pressable onPress={refreshRate}>
                    <Text style={styles.rateRetry}>Reintentar</Text>
                  </Pressable>
                )}
                {amount > 0 && effectiveRate > 0 && (
                  <Text style={styles.toAmountLine}>Recibís {fmt(toAmount, toAccount!.currency)}</Text>
                )}
              </View>
            )}
          </>
        ) : null}

        {warnText ? (
          <View style={styles.warnBox}>
            <Text style={styles.warnText}>{warnText}</Text>
          </View>
        ) : null}

        <View style={styles.bottomBlock}>
          <NumericKeypad onKeyPress={handleKey} />
          <PrimaryButton
            label={
              isEditing
                ? 'Guardar cambios'
                : isTransfer
                ? 'Transferir'
                : isPlanning
                ? entryMode === 'fixed'
                  ? 'Guardar gasto fijo'
                  : 'Guardar gasto móvil'
                : isGasto
                ? 'Agregar gasto'
                : 'Agregar ingreso'
            }
            onPress={handleConfirm}
            disabled={!canConfirm}
            bg={isTransfer ? colors.violet : isPlanning && entryMode === 'mobile' ? colors.warn : undefined}
          />
          {isEditing && !confirmingDelete && (
            <Pressable onPress={() => setConfirmingDelete(true)} style={styles.deleteLink}>
              <Text style={styles.deleteLinkLabel}>Eliminar movimiento</Text>
            </Pressable>
          )}
          {isEditing && confirmingDelete && (
            <View style={styles.deleteConfirmBox}>
              <Text style={styles.deleteConfirmText}>¿Eliminar este movimiento? No se puede deshacer.</Text>
              <View style={styles.deleteConfirmRow}>
                <Pressable onPress={() => setConfirmingDelete(false)} style={styles.deleteCancelButton}>
                  <Text style={styles.deleteCancelLabel}>Cancelar</Text>
                </Pressable>
                <Pressable onPress={handleDelete} style={styles.deleteConfirmButton}>
                  <Text style={styles.deleteConfirmButtonLabel}>Eliminar</Text>
                </Pressable>
              </View>
            </View>
          )}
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
  segmented: {
    flexDirection: 'row',
    backgroundColor: colors.pageBg,
    borderRadius: 14,
    padding: 4,
    gap: 4,
  },
  segment: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 9,
    borderRadius: 11,
  },
  segmentActive: {
    backgroundColor: '#fff',
  },
  segmentLabel: {
    fontSize: 14,
    fontFamily: 'Nunito_800ExtraBold',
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
  discountBlock: {
    alignItems: 'center',
    gap: 6,
  },
  discountTitle: {
    fontSize: 11.5,
    fontFamily: 'Nunito_800ExtraBold',
    color: colors.secondary,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  discChip: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: radii.pill,
  },
  discChipLabel: {
    fontSize: 12,
    fontFamily: 'Nunito_800ExtraBold',
  },
  discLine: {
    fontSize: 13,
    fontFamily: 'Nunito_800ExtraBold',
    color: colors.green,
  },
  descInput: {
    backgroundColor: colors.surface,
    fontSize: 14,
  },
  swapRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: radii.pill,
    backgroundColor: colors.pageBg,
    alignSelf: 'center',
  },
  swapText: {
    fontSize: 14,
    fontFamily: 'Nunito_800ExtraBold',
    color: colors.ink,
  },
  swapArrow: {
    fontSize: 16,
    fontFamily: 'Nunito_800ExtraBold',
    color: colors.violet,
  },
  transferLabel: {
    fontSize: 11.5,
    fontFamily: 'Nunito_800ExtraBold',
    color: colors.secondary,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    textAlign: 'center',
  },
  rateBlock: {
    alignItems: 'center',
    gap: 6,
  },
  rateInput: {
    width: 140,
    backgroundColor: colors.surface,
    fontSize: 15,
  },
  rateWarn: {
    fontSize: 11.5,
    fontFamily: 'Nunito_600SemiBold',
    color: colors.secondary,
    textAlign: 'center',
    paddingHorizontal: 12,
  },
  rateRetry: {
    fontSize: 12.5,
    fontFamily: 'Nunito_800ExtraBold',
    color: colors.violet,
  },
  toAmountLine: {
    fontSize: 14,
    fontFamily: 'Nunito_800ExtraBold',
    color: colors.violetSoftText,
  },
  warnBox: {
    backgroundColor: colors.redSoft,
    borderRadius: 12,
    paddingVertical: 9,
    paddingHorizontal: 14,
  },
  warnText: {
    color: colors.redSoftText,
    fontSize: 12.5,
    fontFamily: 'Nunito_700Bold',
    textAlign: 'center',
  },
  bottomBlock: {
    marginTop: 'auto',
    gap: 10,
    paddingTop: 12,
  },
  deleteLink: {
    alignItems: 'center',
    paddingVertical: 6,
  },
  deleteLinkLabel: {
    fontSize: 13,
    fontFamily: 'Nunito_800ExtraBold',
    color: colors.redSoftText,
  },
  deleteConfirmBox: {
    backgroundColor: colors.redSoft,
    borderRadius: 14,
    padding: 14,
    gap: 10,
  },
  deleteConfirmText: {
    fontSize: 12.5,
    fontFamily: 'Nunito_700Bold',
    color: colors.redSoftText,
    textAlign: 'center',
  },
  deleteConfirmRow: {
    flexDirection: 'row',
    gap: 8,
  },
  deleteCancelButton: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: colors.surface,
    alignItems: 'center',
  },
  deleteCancelLabel: {
    fontSize: 13,
    fontFamily: 'Nunito_800ExtraBold',
    color: colors.ink,
  },
  deleteConfirmButton: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: colors.red,
    alignItems: 'center',
  },
  deleteConfirmButtonLabel: {
    fontSize: 13,
    fontFamily: 'Nunito_800ExtraBold',
    color: '#fff',
  },
});
