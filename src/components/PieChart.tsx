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
 * of `data`, so an "unallocated" remainder can be implied by leaving a gap). */
export function PieChart({
  data,
  total,
  size = 180,
  strokeWidth = 28,
}: {
  data: PieSlice[];
  total: number;
  size?: number;
  strokeWidth?: number;
}) {
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const safeTotal = Math.max(total, 1);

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
          <View key={i} style={styles.legendRow}>
            <View style={[styles.dot, { backgroundColor: d.color }]} />
            <Text style={styles.legendLabel}>{d.label}</Text>
            <Text style={styles.legendValue}>{d.valueLabel}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 20,
  },
  legend: {
    flex: 1,
    gap: 8,
    minWidth: 0,
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 99,
  },
  legendLabel: {
    fontSize: 12.5,
    fontFamily: 'Nunito_700Bold',
    color: colors.secondary,
    flex: 1,
    minWidth: 0,
  },
  legendValue: {
    fontSize: 12.5,
    fontFamily: 'Nunito_900Black',
    color: colors.ink,
  },
});
