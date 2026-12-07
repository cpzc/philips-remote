// Text in the app's type scale. Hierarchy comes from size, weight and the label grays.
import { Text, type TextProps } from 'react-native';

import { color, type, type TypeStyle } from './theme';

type Tint = 'label' | 'label2' | 'label3' | 'accent' | 'red' | 'onAccent';

export function T({ v = 'body', tint = 'label', style, ...rest }: TextProps & { v?: TypeStyle; tint?: Tint }) {
  return <Text {...rest} style={[type[v], { color: color[tint] }, style]} />;
}
