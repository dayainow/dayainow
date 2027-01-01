import { useState } from 'react';
import { track } from '../analytics';
import type { PieceSkin } from '../campaign/skins';
import { feedback } from '../feedback/feedback';
import { equipSkin } from '../storage/progress';
import { usePieceSkin } from './PieceImage';

// 메달 대국의 임시 스킨 바깥에서 호출해 평소 착용한 스킨과 다음 대국을 함께 갱신한다.
export function useSkinEquipment() {
  const { skin, setSkin } = usePieceSkin();
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState<PieceSkin>();

  const equip = async (selected: PieceSkin) => {
    if (saving || selected === skin) return;
    setSaving(true);
    setFailed(undefined);
    try {
      const saved = await equipSkin(selected);
      if (saved !== selected) {
        setFailed(selected);
        return;
      }
      setSkin(saved);
      track('skin_equip', { skin: saved });
      feedback.select();
    } finally {
      setSaving(false);
    }
  };
  return { skin, equip, saving, failed };
}

export type SkinEquipment = ReturnType<typeof useSkinEquipment>;
