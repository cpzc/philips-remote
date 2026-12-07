import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

/** iOS "Reduce Transparency": glass falls back to an opaque fill. */
export function useReduceTransparency() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    AccessibilityInfo.isReduceTransparencyEnabled?.().then(setOn, () => {});
    const sub = AccessibilityInfo.addEventListener('reduceTransparencyChanged', setOn);
    return () => sub.remove();
  }, []);
  return on;
}
