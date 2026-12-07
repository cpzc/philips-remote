import { SymbolView, type SFSymbol, type SymbolWeight } from 'expo-symbols';
import type { ColorValue } from 'react-native';

export function Icon({ name, size = 22, color = '#FFFFFF', weight = 'medium' }: { name: SFSymbol; size?: number; color?: ColorValue; weight?: SymbolWeight }) {
  return <SymbolView name={name} size={size} tintColor={color} weight={weight} />;
}
