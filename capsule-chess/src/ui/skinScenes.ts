import type { ImageSourcePropType } from 'react-native';
import type { COLLECTION, PieceSkin } from '../campaign/skins';

// 진화 화면 위아래로 이어지는 색은 design/stages.mjs의 첫 줄과 끝 줄에 맞춘다.
type Scene = {
  stage: ImageSourcePropType;
  spark: ImageSourcePropType;
  ring: string;
  sky: string;
  ground: string;
};

const scenes: Partial<Record<PieceSkin, Scene>> = {
  dragon: {
    stage: require('../../assets/pieces/dragon/stage.png'),
    spark: require('../../assets/pieces/dragon/spark.png'),
    ring: '#FFA060',
    sky: '#FFEBBF',
    ground: '#FADE98',
  },
  fox: {
    stage: require('../../assets/pieces/fox/stage.png'),
    spark: require('../../assets/pieces/fox/spark.png'),
    ring: '#F992AB',
    sky: '#DBD6FC',
    ground: '#F1D7EC',
  },
  mech: {
    stage: require('../../assets/pieces/mech/stage.png'),
    spark: require('../../assets/pieces/mech/spark.png'),
    ring: '#F8C64B',
    sky: '#C9EFED',
    ground: '#B9E2D9',
  },
} satisfies Record<typeof COLLECTION[number], Scene>;

export const skinScene = (id: PieceSkin): Scene | undefined => scenes[id];
