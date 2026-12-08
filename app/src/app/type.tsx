// "Type on TV" sheet. Two ways to reach the TV:
// - field: the TV has a native text field focused (/input/textentry is requested) → mirror the
//   whole string into it, and Send presses OK.
// - keys: an app draws its own keyboard (e.g. YouTube) → send what was typed, in order, over the
//   Titan `keyboard` topic when the TV is paired for app access (the only way YouTube takes text),
//   else as JointSpace unicode key events (ignored by YouTube on the 40PFS6000). Deletions send
//   backspaces. Send just closes, because OK would press whatever key is focused on the app's own
//   keyboard.
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTv } from '@/tv/store';
import { TitanKeyboard } from '@/tv/titan';
import { GlassButton } from '@/ui/glass';
import { Icon } from '@/ui/icon';
import { T } from '@/ui/text';
import { color, icon, radius, space, type } from '@/ui/theme';

type Mode = 'field' | 'keys';
const BACKSPACE = '\b';

const NOTES: Record<Mode, string> = {
  field: 'Letters appear on the TV as you type',
  keys: 'Typing into the app on the TV',
};
// Without app access only the old per-letter keys are left, which YouTube and Netflix ignore.
const NO_APP_ACCESS = 'To type into YouTube or Netflix, set up App Access in TVs';

export default function TypeSheet() {
  const insets = useSafeAreaInsets();
  const { client, current, titanReady, sendKey } = useTv();
  const [text, setText] = useState('');
  const [mode, setMode] = useState<Mode>('keys');
  const [error, setError] = useState<string | null>(null);
  const sent = useRef(''); // what the TV has received so far (keys mode)
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const fieldTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const keyboard = useRef<TitanKeyboard | null>(null);

  // One keyboard session per TV login; other TV changes (e.g. the Wi-Fi wake flag) don't reconnect.
  const titan = titanReady ? current?.titan : undefined;
  const ip = current?.ip;
  const titanUser = titan?.username;
  useEffect(() => {
    if (!titan || !ip) return;
    const kb = new TitanKeyboard(ip, titan);
    keyboard.current = kb;
    return () => {
      kb.close();
      keyboard.current = null;
    };
    // Reconnect only when the TV or its login changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ip, titanUser]);

  useEffect(() => {
    client?.textEntryState().then(
      (s) => {
        if (s.textentry && s.textentry !== 'not requested') {
          setMode('field');
          if (s.currentstring) {
            setText(s.currentstring);
            sent.current = s.currentstring;
          }
        }
      },
      () => {},
    );
  }, [client]);

  // Keys mode: send the difference between what the TV has and what is typed, strictly in order.
  const sendDiff = (next: string) => {
    if (!client) return;
    queue.current = queue.current.then(async () => {
      const prev = sent.current;
      let same = 0;
      while (same < prev.length && same < next.length && prev[same] === next[same]) same++;
      try {
        const kb = keyboard.current;
        if (kb) {
          if (prev.length > same) await kb.backspace(prev.length - same);
          sent.current = prev.slice(0, same);
          await kb.type(next.slice(same));
          sent.current = next;
        } else {
          for (let i = prev.length; i > same; i--) {
            await client.sendUnicode(BACKSPACE);
            sent.current = sent.current.slice(0, -1);
          }
          for (const ch of next.slice(same)) {
            await client.sendUnicode(ch);
            sent.current += ch;
          }
        }
        setError(null);
      } catch (e) {
        setError(`The TV didn’t take a letter (${(e as Error).message}).`);
      }
    });
  };

  const sendField = (value: string, now = false) => {
    if (fieldTimer.current) clearTimeout(fieldTimer.current);
    const go = () =>
      client?.textEntry(value).then(
        () => setError(null),
        () => {
          // The field went away (or never accepted text): continue letter by letter.
          setMode('keys');
          sent.current = '';
          sendDiff(value);
        },
      );
    if (now) return go();
    fieldTimer.current = setTimeout(go, 200);
  };

  const onChange = (v: string) => {
    setText(v);
    if (mode === 'field') sendField(v);
    else sendDiff(v);
  };

  const send = async () => {
    if (mode === 'field') {
      await sendField(text, true);
      sendKey('Confirm');
    } else {
      await queue.current;
    }
    router.back();
  };

  return (
    // In landscape the sheet spans the width: keep clear of the Dynamic Island side.
    <View style={[styles.root, { paddingLeft: Math.max(insets.left, space.l), paddingRight: Math.max(insets.right, space.l) }]}>
      <View style={styles.header}>
        <GlassButton icon="xmark" label="Close" onPress={() => router.back()} />
        <T v="headline">Type on TV</T>
        <GlassButton
          icon={mode === 'field' ? 'arrow.up' : 'checkmark'}
          label={mode === 'field' ? 'Send' : 'Done'}
          onPress={send}
          tint={color.accentFill}
          iconColor={color.onAccent}
        />
      </View>
      <View style={styles.field}>
        <Icon name="keyboard" size={icon.s} color={color.label3} />
        <TextInput
          autoFocus
          value={text}
          onChangeText={onChange}
          onSubmitEditing={send}
          returnKeyType={mode === 'field' ? 'send' : 'done'}
          autoCorrect={false}
          autoCapitalize="none"
          spellCheck={false}
          keyboardAppearance="dark"
          placeholder="Search or type"
          placeholderTextColor={color.label3}
          selectionColor={color.accent}
          style={styles.input}
          accessibilityLabel="Text to send to the TV"
        />
        {text.length > 0 && (
          <Pressable accessibilityRole="button" accessibilityLabel="Clear" hitSlop={10} onPress={() => onChange('')}>
            <Icon name="xmark.circle.fill" size={icon.m} color={color.label3} />
          </Pressable>
        )}
      </View>
      <View style={styles.noteRow} accessibilityLiveRegion="polite">
        <Icon name={error ? 'exclamationmark.triangle.fill' : mode === 'field' ? 'tv' : 'keyboard'} size={icon.xs} color={error ? color.red : color.label3} />
        <T v="footnote" style={{ color: error ? color.red : color.label2, flexShrink: 1 }}>{error ?? (mode === 'keys' && !titan ? NO_APP_ACCESS : NOTES[mode])}</T>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.sheet, paddingHorizontal: space.l, paddingTop: space.xl, gap: space.l },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s,
    borderRadius: radius.pill,
    height: 48,
    paddingHorizontal: space.l,
    backgroundColor: color.surfaceRaised,
    boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.05)',
  },
  input: { flex: 1, ...type.body, color: color.label, height: 48 },
  noteRow: { flexDirection: 'row', alignItems: 'center', gap: space.s, paddingHorizontal: space.s },
});
