import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Svg, { G, Circle } from 'react-native-svg';
import { colors } from '../constants/theme';

export interface PieSlice {
  label: string;
  value: number;
  color: string;
  valueLabel: string;
}

/** Donut chart built from stacked SVG circle strokes (the classic
 * strokeDasharray/strokeDashoffset trick) — no arc-path math needed for a
 * handful of slices. Slices are shares of `total` (not necessarily the sum
 * of `data`, so an "unallocated" remainder can be implied by leaving a gap).
 * The legend sits below the donut, full-width, instead of squeezed beside
 * it — a side column is too narrow on a real phone for a label like
 * "Gastos móviles" to fit without wrapping. */
export function PieChart({
  data,
  total,
  size = 160,
  strokeWidth = 26,
}: {
  data: PieSlice[];
  total: number;
  size?: number;
  strokeWidth?: number;
}) {
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const safeTotal = Math.max(total, 1);
  const pct = (value: number) => Math.round((value / safeTotal) * 100);

  let cumulative = 0;
  const arcs = data
    .filter((d) => d.value > 0)
    .map((d) => {
      const fraction = Math.min(1, d.value / safeTotal);
      const len = fraction * circumference;
      const offset = -cumulative;
      cumulative += len;
      return { ...d, len, offset };
    });

  return (
    <View style={styles.wrap}>
      <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <G rotation={-90} origin={`${size / 2}, ${size / 2}`}>
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke={colors.divider}
            strokeWidth={strokeWidth}
            fill="none"
          />
          {arcs.map((a, i) => (
            <Circle
              key={i}
              cx={size / 2}
              cy={size / 2}
              r={radius}
              stroke={a.color}
              strokeWidth={strokeWidth}
              strokeDasharray={`${a.len} ${circumference - a.len}`}
              strokeDashoffset={a.offset}
              strokeLinecap="butt"
              fill="none"
            />
          ))}
        </G>
      </Svg>

      <View style={styles.legend}>
        {data.map((d, i) => (
          <View key={i} style={[styles.legendRow, i === data.length - 1 && styles.legendRowLast]}>
            <View style={styles.legendLeft}>
              <View style={[styles.dot, { backgroundColor: d.color }]} />
              <Text style={styles.legendLabel} numberOfLines={1}>
                {d.label}
              </Text>
            </View>
            <Text style={styles.legendValue} numberOfLines={1}>
              {d.valueLabel} · {pct(d.value)}%
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    gap: 16,
  },
  legend: {
    width: '100%',
  },
  legendRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  legendRowLast: {
    borderBottomWidth: 0,
  },
  legendLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 1,
    minWidth: 0,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 99,
  },
  legendLabel: {
    fontSize: 13,
    fontFamily: 'Nunito_700Bold',
    color: colors.secondary,
    flexShrink: 1,
    minWidth: 0,
  },
  legendValue: {
    fontSize: 13,
    fontFamily: 'Nunito_900Black',
    color: colors.ink,
    flexShrink: 0,
  },
});
