import AsyncStorage from '@react-native-async-storage/async-storage';

const PREFIX = 'misgastos.';

export async function readJson<T>(key: string, fallback: T): Promise<T> {
  try {
    const raw = await AsyncStorage.getItem(PREFIX + key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export async function writeJson<T>(key: string, value: T): Promise<void> {
  await AsyncStorage.setItem(PREFIX + key, JSON.stringify(value));
}

export const StorageKeys = {
  profile: 'profile',
  config: 'config',
  transactions: 'transactions',
  goals: 'goals',
  plannedExpenses: 'plannedExpenses',
  incomeByMonth: 'incomeByMonth',
  exchangeRate: 'exchangeRate',
} as const;
