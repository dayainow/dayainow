import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { STARS_PER_CAPSULE, lastStarStage, opponentFor } from '../campaign/league';
import { hasCrown } from '../campaign/rivalry';
import type { StarChallenge } from '../campaign/stages';
import { useStrings } from '../i18n/LanguageProvider';
import type { Progress } from '../storage/progress';
import { palette } from '../theme';
import { Text } from '../ui/Text';
import { RivalSticker } from './RivalSticker';

type Props = {
  pick: StarChallenge;
  progress: Pick<Progress, 'shiny' | 'rivals' | 'campaign'>;
  onPress: () => void;
  compact?: boolean;
};

// 앨범과 승리 화면에서 같은 스티커, 최단 기록, 다음 별의 목표를 보여 준다.
export function StarChallengeButton({ pick, progress, onPress, compact }: Props) {
  const strings = useStrings();
  const { stage, stars, target } = pick;
  const name = strings.league.opponents[opponentFor(stage).index];
  const best = strings.campaign.bestMoves(pick.best);
  const goal = strings.stickers.nextStar(target, stars);
  const gold = lastStarStage(progress.campaign, stage.world)?.id === stage.id;
  const prize = gold ? strings.league.capsule(stage.world) + ' · ' + strings.league.goldBadge : '';
  return (
    <Pressable accessibilityRole="button" onPress={onPress}
      accessibilityLabel={[name, best, goal].join(' · ')}
      accessibilityHint={[prize, gold && `★ ${STARS_PER_CAPSULE - 1}/${STARS_PER_CAPSULE}`,
        strings.battle.goalHint(stars, target), strings.stickers.noHelp].filter(Boolean).join(' ')}
      style={({ pressed }) => [styles.button, gold && styles.gold, compact && styles.compact, pressed && styles.pressed]}>
      <RivalSticker stage={stage} earned size={compact ? 36 : 42} shiny={!!progress.shiny[stage.id]}
        crowned={hasCrown(progress.rivals[stage.id])} />
      <View style={styles.body}>
        {gold && <Text style={styles.prize}>{prize}</Text>}
        <View style={styles.caption}>
          <Text style={styles.name}>{name}</Text>
          <Text style={styles.best}>{best}</Text>
        </View>
        <Text style={[styles.goal, compact && styles.small]}>{goal}</Text>
      </View>
      <Text style={styles.arrow}>›</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', gap: 10,
    backgroundColor: palette.mintLight, borderColor: palette.ink, borderWidth: 3, borderBottomWidth: 5,
    borderRadius: 16, paddingHorizontal: 12, paddingVertical: 8 },
  compact: { paddingHorizontal: 8, paddingVertical: 5, gap: 6 },
  gold: { backgroundColor: palette.sunLight },
  prize: { fontSize: 13, color: '#835300' },
  body: { flex: 1 },
  caption: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 7 },
  name: { fontSize: 14, color: palette.inkSoft },
  best: { color: palette.mintDark, fontSize: 13 },
  goal: { fontSize: 18, marginTop: 2 },
  small: { fontSize: 16 },
  arrow: { color: palette.ink, fontSize: 24 },
  pressed: { opacity: 0.75 },
});
