import { router } from 'expo-router';
import React from 'react';
import { medalMatch, type PieceSkin } from '../campaign/skins';
import { DEMO_STAGES, FULL_GAME } from '../demo/edition';
import { useStrings } from '../i18n/LanguageProvider';
import { rematchTarget } from '../puzzles/highlights';
import type { Progress } from '../storage/progress';
import { GameButton } from '../ui/GameButton';
import { ShareCardModal } from './ShareCard';

type Props = {
  progress: Progress;
  lead: PieceSkin;
  onPick: (skin: PieceSkin) => void;
  onClose: () => void;
};

// 홈과 옷장 모두 사진에는 첫 승 상대를 남기고, 체험판 범위를 벗어난 재대결만 숨긴다.
export function MedalPhotoModal({ progress, lead, onPick, onClose }: Props) {
  const s = useStrings();
  const match = medalMatch(progress, lead);
  if (!match) return null;
  const stage = match.stage.id;
  const label = s.skins.rematchWith(s.skins.names[lead]) + ' ›';
  const best = progress.photoRecords[lead]?.best;
  const target = best && rematchTarget(best);
  const recordLabel = best && s.stickers.sameSetup + ' · ' + (target === best ? s.campaign.bestMoves(best) : best + ' → ' + target);
  const play = (entry: 'medal' | 'photo-record') => {
    onClose();
    router.push({ pathname: '/campaign/[stage]', params: { stage, entry, skin: lead } });
  };
  return (
    <ShareCardModal visible onClose={onClose} onPickSkin={onPick}
      content={{ kind: 'medals', lead, opponent: s.league.opponents[stage - 1], stars: progress.photoStars }}
      rematch={(FULL_GAME || stage <= DEMO_STAGES) && (
        <>
          {recordLabel && <GameButton size="sm" style={{ minHeight: 44 }} label={recordLabel} accessibilityLabel={recordLabel}
            variant="blue" onPress={() => play('photo-record')} />}
          <GameButton size="sm" style={{ minHeight: 44 }} label={label} accessibilityLabel={label}
            variant="mint" onPress={() => play('medal')} />
        </>
      )} />
  );
}
