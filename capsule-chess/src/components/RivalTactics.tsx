import React, { useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { RivalStyle } from '../engine/rivalStyle';
import { useStrings } from '../i18n/LanguageProvider';
import { rivalExample } from '../rules/rivalExample';
import { palette } from '../theme';
import { Panel } from '../ui/Panel';
import { Text } from '../ui/Text';
import { useModalPresence } from '../ui/modalPresence';
import { MiniBoard } from './MiniBoard';

const colors = { attack: palette.coralLight, trap: '#DCC9FF', guard: palette.mintLight };
const stylesList: RivalStyle[] = ['attack', 'trap', 'guard'];

export function RivalTag({ kind, onPress, disabled }: { kind: RivalStyle; onPress?: () => void; disabled?: boolean }) {
  const s = useStrings().tactics;
  const tag = (
    <View style={[styles.tag, { backgroundColor: colors[kind] }]}>
      <Text style={styles.tagText}>{s.names[kind]}{onPress ? ' ›' : ''}</Text>
    </View>
  );
  return onPress ? (
    <Pressable accessibilityRole="button" accessibilityLabel={s.names[kind] + ' · ' + s.title}
      onPress={onPress} disabled={disabled} hitSlop={{ top: 10, bottom: 10, left: 4, right: 6 }}>
      {tag}
    </Pressable>
  ) : tag;
}

export function RivalTactics({ kind, onClose }: { kind: RivalStyle; onClose: () => void }) {
  const strings = useStrings();
  const s = strings.tactics;
  const [selected, setSelected] = useState(kind);
  const [after, setAfter] = useState(true);
  const diagram = useMemo(() => rivalExample(selected, after), [selected, after]);
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const size = Math.min(260, width - 80, Math.max(150, height - 370 - insets.top - insets.bottom));
  useModalPresence(true);

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <ScrollView style={styles.overlay} contentContainerStyle={[styles.center, {
        paddingTop: insets.top + 10, paddingBottom: insets.bottom + 10,
      }]}>
        <Panel style={styles.card}>
          <View style={styles.header}>
            <Text style={styles.title}>{s.title}</Text>
            <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={strings.rules.close}
              style={styles.close} hitSlop={6}>
              <Text style={styles.cross}>✕</Text>
            </Pressable>
          </View>
          <View style={styles.row}>
            {stylesList.map(style => (
              <Pressable key={style} accessibilityRole="button" accessibilityState={{ selected: selected === style }}
                onPress={() => setSelected(style)}
                style={[styles.tab, selected === style && { backgroundColor: colors[style], borderColor: palette.ink }]}>
                <Text style={styles.tabLabel}>{s.names[style]}</Text>
              </Pressable>
            ))}
          </View>
          <MiniBoard {...diagram} size={size} />
          <View style={styles.toggle}>
            {[false, true].map(value => (
              <Pressable key={String(value)} accessibilityRole="button" accessibilityState={{ selected: value === after }}
                onPress={() => setAfter(value)} style={[styles.step, value === after && styles.active]}>
                <Text style={styles.tabLabel}>{value ? s.after : s.before}</Text>
              </Pressable>
            ))}
          </View>
          <Text style={styles.example} accessibilityLiveRegion="polite">{after ? s.examples[selected] : s.guess}</Text>
          <View style={styles.tip}><Text style={styles.advice}>{s.tips[selected]}</Text></View>
        </Panel>
      </ScrollView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  tag: { alignSelf: 'center', borderWidth: 1.5, borderColor: palette.ink, paddingHorizontal: 7, paddingVertical: 2, borderRadius: 9 },
  tagText: { fontSize: 13 },
  overlay: { backgroundColor: 'rgba(46,42,58,0.56)' },
  center: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14 },
  card: { alignItems: 'center', paddingHorizontal: 13, paddingVertical: 14, gap: 11, width: '100%', maxWidth: 360 },
  header: { alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  title: { fontSize: 21, flexShrink: 1 },
  close: { borderWidth: 2, borderColor: palette.ink, borderRadius: 18, width: 34, height: 34, alignItems: 'center', justifyContent: 'center' },
  cross: { fontSize: 15 },
  row: { alignSelf: 'stretch', flexDirection: 'row', gap: 5 },
  tab: { flex: 1, borderRadius: 11, alignItems: 'center', justifyContent: 'center', minHeight: 40, borderWidth: 2, borderBottomWidth: 4, borderColor: palette.line },
  tabLabel: { fontSize: 15, textAlign: 'center' },
  toggle: { flexDirection: 'row', backgroundColor: palette.panelInner, padding: 3, borderRadius: 14 },
  step: { minWidth: 86, minHeight: 35, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: 'transparent', borderRadius: 12 },
  active: { backgroundColor: palette.sun, borderColor: palette.ink },
  example: { textAlign: 'center', fontSize: 16, lineHeight: 20, minHeight: 40, textAlignVertical: 'center' },
  tip: { backgroundColor: palette.panelInner, alignSelf: 'stretch', padding: 10, borderRadius: 12 },
  advice: { fontSize: 15, textAlign: 'center', color: '#26466A' },
});
