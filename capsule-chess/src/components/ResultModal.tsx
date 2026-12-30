import React from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { palette } from '../theme';
import { GameButton } from '../ui/GameButton';
import { Panel } from '../ui/Panel';
import { Text } from '../ui/Text';
import { Confetti } from './Confetti';
import { useModalPresence } from '../ui/modalPresence';

type Action = { label: string; onPress: () => void };

type Props = {
  visible: boolean;
  art: React.ReactNode; // 위쪽 그림 (마스코트 표정, 몬스터 등)
  title: string;
  detail?: string;
  detailColor?: string;
  extra?: React.ReactNode; // 배지 획득 같은 추가 내용
  primary: Action | React.ReactElement;
  secondary?: Action | React.ReactElement;
  link?: Action | Action[]; // 버튼 아래 작은 글자 버튼 (복기 등)
  footer?: React.ReactNode;
  celebrate?: boolean; // 승리했을 때 색종이
  compact?: boolean;
};

// 게임 결과 창: RPG 창 모양 + 장난감 버튼
export function ResultModal({ visible, art, title, detail, detailColor = palette.inkSoft, extra, primary, secondary, link, footer, celebrate = false, compact }: Props) {
  useModalPresence(visible);
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent navigationBarTranslucent>
      <View style={styles.overlay}>
        <ScrollView style={styles.scroll} contentContainerStyle={[styles.center, {
          paddingTop: insets.top + 12, paddingBottom: insets.bottom + 12,
        }]} showsVerticalScrollIndicator={false}>
          <Panel style={[styles.content, compact && styles.tight]}>
            <View style={styles.art}>{art}</View>
            <Text style={[styles.title, compact && styles.smallTitle]}>{title}</Text>
            {detail ? <Text style={[styles.detail, { color: detailColor }]}>{detail}</Text> : null}
            {extra}
            <View style={[styles.actions, compact && styles.tightActions]}>
              {'label' in primary ? <GameButton {...primary} /> : primary}
              {secondary && ('label' in secondary ? <GameButton {...secondary} variant="white" size="sm" /> : secondary)}
            </View>
            {footer}
            {link ? (
              <View style={styles.links}>
                {(Array.isArray(link) ? link : [link]).map(action => (
                  <Pressable key={action.label} onPress={action.onPress} hitSlop={8} style={styles.link} accessibilityRole="button">
                    <Text style={styles.linkText}>{action.label}</Text>
                  </Pressable>
                ))}
              </View>
            ) : null}
          </Panel>
        </ScrollView>
        <Confetti run={visible && celebrate} />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(46, 42, 58, 0.5)' },
  scroll: { flex: 1 },
  center: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 16 },
  content: { alignItems: 'center', width: '100%', maxWidth: 320, paddingHorizontal: 22, paddingTop: 18, paddingBottom: 20 },
  tight: { paddingHorizontal: 15, paddingTop: 10, paddingBottom: 10 },
  art: { marginBottom: 6 },
  title: { fontSize: 27, textAlign: 'center' },
  smallTitle: { fontSize: 23 },
  detail: { fontSize: 18, marginTop: 4, textAlign: 'center' },
  actions: { alignSelf: 'stretch', gap: 10, marginTop: 18 },
  tightActions: { marginTop: 10, gap: 7 },
  links: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap', columnGap: 20, rowGap: 10, marginTop: 12 },
  link: { paddingVertical: 2 },
  linkText: { fontSize: 16, color: palette.blueDark },
});
