import React from 'react';
import { earnedBadges } from '../campaign/league';
import { goldCollection } from '../campaign/rivalry';
import type { Progress } from '../storage/progress';
import { GoldRematchButton } from './GoldRematchButton';
import { ShareCardModal } from './ShareCard';

type Props = {
  capsule: number; progress: Progress; limit: number;
  onClose: () => void; onPlay: (id: number) => void;
};

// 기념 카드에는 이 캡슐에서 실제로 받은 스티커와 왕관만 담는다.
export function GoldBadgeAlbum({ capsule, progress, limit, onClose, onPlay }: Props) {
  const collection = goldCollection(progress, capsule, limit);
  if (!collection) return null;
  const { stickers, next } = collection;
  return (
    <ShareCardModal visible onClose={onClose}
      rematch={next && <GoldRematchButton next={next} progress={progress} onPress={() => onPlay(next.stage.id)} />}
      content={{ kind: 'badge', capsule, earned: earnedBadges(progress.campaign).length, gold: true, stickers }} />
  );
}
