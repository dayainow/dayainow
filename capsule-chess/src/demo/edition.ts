import { Platform } from 'react-native';
import { STAGES_PER_CAPSULE } from '../campaign/league';
import { PRACTICE_COUNT } from '../puzzles/practice';

// 앱은 유료 앱이라 처음부터 전체 게임, 웹은 앞부분만 여는 체험판.
// 스토어 이미지는 웹으로 찍으므로, 그때만 EXPO_PUBLIC_FULL_GAME=1 로 빌드해 앱과 같은 화면을 만든다 (공개 웹 배포에는 넣지 않음)
export const FULL_GAME = Platform.OS !== 'web' || process.env.EXPO_PUBLIC_FULL_GAME === '1';
export const DEMO_STAGES = STAGES_PER_CAPSULE;
export const DEMO_PUZZLES = 10;
export const AVAILABLE_PUZZLES = FULL_GAME ? PRACTICE_COUNT : DEMO_PUZZLES;
