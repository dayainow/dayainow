import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { SKINS, type PieceSkin } from '../campaign/skins';
import { useStrings } from '../i18n/LanguageProvider';
import { palette } from '../theme';
import { PieceImage } from '../ui/PieceImage';
import { SkinMedal } from '../ui/SkinMedal';
import { Text } from '../ui/Text';
import { skinScene } from '../ui/skinScenes';

export type Photo = { kind: 'medals'; lead: PieceSkin; opponent: string; stars: PieceSkin[] };

export function photoScore(stars: PieceSkin[]) {
  return '★ ' + stars.length + '/' + SKINS.length;
}

function PhotoStar({ hero = false }: { hero?: boolean }) {
  return (
    <View pointerEvents="none" style={[styles.star, hero && styles.largeStar]}>
      <Text style={[styles.starText, hero && styles.largeText]}>★</Text>
    </View>
  );
}

// 가운데 킹 한 명과 앞줄의 폰 다섯 명. 선택 버튼은 사진 안의 기물 자체다.
export function MedalPhoto({ photo, onPick }: { photo: Photo; onPick?: (skin: PieceSkin) => void }) {
  const s = useStrings();
  const { lead, opponent, stars } = photo;
  const complete = stars.length === SKINS.length;
  const sky = skinScene(lead)?.sky ?? (lead === 'grove' ? palette.mintLight : lead === 'stellar' ? '#E6E0FF' : palette.bg);
  return (
    <View style={[styles.photo, { backgroundColor: sky }, complete && styles.golden]}>
      <View style={styles.halo} />
      <View style={styles.hill} />
      <Text style={styles.brand}>{s.shareCard.badgeBrand}</Text>
      <Text style={styles.title}>{complete ? s.skins.photoDone : s.skins.allMedals}</Text>
      <View style={styles.hero}>
        <Text style={styles.spark}>✦</Text>
        <PieceImage skin={lead} piece="wK" size={100} />
        <Text style={styles.spark}>✦</Text>
        <View style={styles.pin}><SkinMedal size={32} /></View>
        {stars.includes(lead) && <PhotoStar hero />}
      </View>
      <View style={styles.friends}>
        {SKINS.filter(skin => skin !== lead).map((skin, i) => (
          <Pressable key={skin} accessibilityRole="button" accessibilityLabel={s.skins.names[skin]}
            accessibilityHint={stars.includes(skin) ? '★' : s.skins.photoGoal}
            onPress={() => onPick?.(skin)} style={({ pressed }) => [styles.friend, { top: 6 - 3 * Math.abs(i - 2) }, pressed && styles.pressed]}>
            <View style={styles.shadow} />
            <PieceImage skin={skin} piece="wP" size={52} style={{ transform: [{ rotate: (2 - i) * 4 + 'deg' }] }} />
            {stars.includes(skin) && <PhotoStar />}
          </Pressable>
        ))}
      </View>
      <Text style={styles.name}>{s.skins.names[lead]} · {SKINS.length}/{SKINS.length}</Text>
      <Text style={styles.opponent}>{s.skins.firstOpponent(opponent)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  photo: { width: 300, height: 300, borderWidth: 3, borderBottomWidth: 6, borderRadius: 28,
    borderColor: palette.ink, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  golden: { borderColor: '#C17C10', backgroundColor: palette.sunLight },
  star: { position: 'absolute', bottom: 0, right: 0, width: 20, height: 20, alignItems: 'center',
    justifyContent: 'center', borderRadius: 10, borderWidth: 2, backgroundColor: palette.sun, borderColor: palette.ink },
  largeStar: { width: 30, height: 30, borderRadius: 15, left: 50, bottom: 9 },
  starText: { fontSize: 13, lineHeight: 16, color: '#704208' },
  largeText: { fontSize: 19, lineHeight: 24 },
  halo: { position: 'absolute', top: 54, width: 142, height: 142, borderRadius: 71, backgroundColor: palette.cream },
  hill: { position: 'absolute', width: 470, height: 300, borderRadius: 235, top: 151, backgroundColor: palette.white },
  brand: { fontSize: 14, color: palette.inkSoft, marginBottom: 1 },
  title: { fontSize: 23, textAlign: 'center' },
  hero: { alignItems: 'center', flexDirection: 'row', gap: 31, marginTop: 7 },
  spark: { fontSize: 26, color: '#AE6100' },
  pin: { position: 'absolute', right: 55, bottom: 8, transform: [{ rotate: '12deg' }] },
  friends: { flexDirection: 'row', gap: 2, marginTop: -8, marginBottom: 13 },
  friend: { alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.65 },
  shadow: { position: 'absolute', bottom: 0, width: 38, height: 8, borderRadius: 6, backgroundColor: palette.line },
  name: { fontSize: 17, paddingHorizontal: 12, paddingVertical: 3, borderRadius: 12, overflow: 'hidden', backgroundColor: palette.sunLight },
  opponent: { fontSize: 15, marginTop: 4, textAlign: 'center', paddingHorizontal: 8 },
});
