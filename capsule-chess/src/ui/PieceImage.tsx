import React, { createContext, useContext } from 'react';
import { Image, type ImageSourcePropType, type ImageStyle, type StyleProp } from 'react-native';
import type { PieceSkin } from '../campaign/skins';

export const SkinContext = createContext<{ skin: PieceSkin; setSkin: (skin: PieceSkin) => void }>({
  skin: 'classic', setSkin: () => {},
});
export const usePieceSkin = () => useContext(SkinContext);

// 기물 몬스터 그림 (scripts/build-pieces.mjs로 생성)
const classic = {
  wK: require('../../assets/pieces/wK.png'),
  wQ: require('../../assets/pieces/wQ.png'),
  wR: require('../../assets/pieces/wR.png'),
  wB: require('../../assets/pieces/wB.png'),
  wN: require('../../assets/pieces/wN.png'),
  wP: require('../../assets/pieces/wP.png'),
  bK: require('../../assets/pieces/bK.png'),
  bQ: require('../../assets/pieces/bQ.png'),
  bR: require('../../assets/pieces/bR.png'),
  bB: require('../../assets/pieces/bB.png'),
  bN: require('../../assets/pieces/bN.png'),
  bP: require('../../assets/pieces/bP.png'),
};

type Code = `${'w' | 'b'}${'K' | 'Q' | 'R' | 'N' | 'B' | 'P'}`;
const SOURCES: Record<PieceSkin, Record<Code, ImageSourcePropType>> = {
  classic,
  dragon: {
    wK: require('../../assets/pieces/dragon/wK.png'),
    wQ: require('../../assets/pieces/dragon/wQ.png'),
    wR: require('../../assets/pieces/dragon/wR.png'),
    wB: require('../../assets/pieces/dragon/wB.png'),
    wN: require('../../assets/pieces/dragon/wN.png'),
    wP: require('../../assets/pieces/dragon/wP.png'),
    bK: require('../../assets/pieces/dragon/bK.png'),
    bQ: require('../../assets/pieces/dragon/bQ.png'),
    bR: require('../../assets/pieces/dragon/bR.png'),
    bB: require('../../assets/pieces/dragon/bB.png'),
    bN: require('../../assets/pieces/dragon/bN.png'),
    bP: require('../../assets/pieces/dragon/bP.png'),
  },
  fox: {
    wK: require('../../assets/pieces/fox/wK.png'),
    wQ: require('../../assets/pieces/fox/wQ.png'),
    wR: require('../../assets/pieces/fox/wR.png'),
    wB: require('../../assets/pieces/fox/wB.png'),
    wN: require('../../assets/pieces/fox/wN.png'),
    wP: require('../../assets/pieces/fox/wP.png'),
    bK: require('../../assets/pieces/fox/bK.png'),
    bQ: require('../../assets/pieces/fox/bQ.png'),
    bR: require('../../assets/pieces/fox/bR.png'),
    bB: require('../../assets/pieces/fox/bB.png'),
    bN: require('../../assets/pieces/fox/bN.png'),
    bP: require('../../assets/pieces/fox/bP.png'),
  },
  mech: {
    wK: require('../../assets/pieces/mech/wK.png'),
    wQ: require('../../assets/pieces/mech/wQ.png'),
    wR: require('../../assets/pieces/mech/wR.png'),
    wB: require('../../assets/pieces/mech/wB.png'),
    wN: require('../../assets/pieces/mech/wN.png'),
    wP: require('../../assets/pieces/mech/wP.png'),
    bK: require('../../assets/pieces/mech/bK.png'),
    bQ: require('../../assets/pieces/mech/bQ.png'),
    bR: require('../../assets/pieces/mech/bR.png'),
    bB: require('../../assets/pieces/mech/bB.png'),
    bN: require('../../assets/pieces/mech/bN.png'),
    bP: require('../../assets/pieces/mech/bP.png'),
  },
  stellar: {
    wK: require('../../assets/pieces/stellar/wK.png'),
    wQ: require('../../assets/pieces/stellar/wQ.png'),
    wR: require('../../assets/pieces/stellar/wR.png'),
    wB: require('../../assets/pieces/stellar/wB.png'),
    wN: require('../../assets/pieces/stellar/wN.png'),
    wP: require('../../assets/pieces/stellar/wP.png'),
    bK: require('../../assets/pieces/stellar/bK.png'),
    bQ: require('../../assets/pieces/stellar/bQ.png'),
    bR: require('../../assets/pieces/stellar/bR.png'),
    bB: require('../../assets/pieces/stellar/bB.png'),
    bN: require('../../assets/pieces/stellar/bN.png'),
    bP: require('../../assets/pieces/stellar/bP.png'),
  },
  grove: {
    wK: require('../../assets/pieces/grove/wK.png'),
    wQ: require('../../assets/pieces/grove/wQ.png'),
    wR: require('../../assets/pieces/grove/wR.png'),
    wB: require('../../assets/pieces/grove/wB.png'),
    wN: require('../../assets/pieces/grove/wN.png'),
    wP: require('../../assets/pieces/grove/wP.png'),
    bK: require('../../assets/pieces/grove/bK.png'),
    bQ: require('../../assets/pieces/grove/bQ.png'),
    bR: require('../../assets/pieces/grove/bR.png'),
    bB: require('../../assets/pieces/grove/bB.png'),
    bN: require('../../assets/pieces/grove/bN.png'),
    bP: require('../../assets/pieces/grove/bP.png'),
  },
};

type Props = {
  piece: string; // 'wN' 같은 기물 코드
  size: number;
  skin?: PieceSkin; // 미리보기에서만 지정
  silhouette?: string; // 이 색 한 가지로 칠한 실루엣 (진화 연출, 받지 않은 배지)
  style?: StyleProp<ImageStyle>;
};

export function PieceImage({ piece, size, silhouette, style, skin }: Props) {
  const active = usePieceSkin();
  return (
    <Image
      source={SOURCES[skin ?? active.skin][piece as Code]}
      tintColor={silhouette}
      style={[{ width: size, height: size }, style]}
      accessibilityLabel={piece}
    />
  );
}
