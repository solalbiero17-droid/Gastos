import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { colors } from '../constants/theme';

export interface BarChartPoint {
  label: string;
  value: number;
  valueLabel: string;
}

/** A plain, dependency-free bar chart — no native charting lib, built from
 * Views so it works the same in Expo Go as on web, with zero risk of the
 * native-module version mismatches that have bitten this project before. */
export function BarChart({ data, color = colors.ink, height = 140 }: { data: BarChartPoint[]; color?: string; height?: number }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <View style={styles.row}>
      {data.map((d, i) => (
        <View key={i} style={styles.col}>
          <Text style={styles.valueLabel} numberOfLines={1}>
            {d.valueLabel}
          </Text>
          <View style={[styles.track, { height }]}>
            <View style={[styles.bar, { height: `${Math.max(4, (d.value / max) * 100)}%`, backgroundColor: color }]} />
          </View>
          <Text style={styles.label}>{d.label}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 10,
  },
  col: {
    flex: 1,
    alignItems: 'center',
    gap: 6,
    minWidth: 0,
  },
  valueLabel: {
    fontSize: 10.5,
    fontFamily: 'Nunito_800ExtraBold',
    color: colors.ink,
  },
  track: {
    width: '100%',
    justifyContent: 'flex-end',
  },
  bar: {
    width: '100%',
    borderRadius: 6,
    minHeight: 4,
  },
  label: {
    fontSize: 11,
    fontFamily: 'Nunito_700Bold',
    color: colors.secondary,
  },
});
