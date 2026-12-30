import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { AppState } from 'react-native';
import { formatCountdown, msUntilNextDay, toDateKey } from './date';

// 화면을 계속 보고 있을 때는 자정에, 앱이나 화면으로 돌아오면 즉시 날짜를 맞춘다.
export function useLocalDay() {
  const [day, setDay] = useState(() => toDateKey(new Date()));
  useFocusEffect(useCallback(() => {
    let timer: ReturnType<typeof setTimeout>;
    const refresh = () => {
      clearTimeout(timer);
      const now = new Date();
      setDay(toDateKey(now));
      // 실행 중 기기 시각을 바꿔도 다음 자정까지 기다리지 않는다.
      timer = setTimeout(refresh, Math.min(msUntilNextDay(now), 60_000));
    };
    refresh();
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') refresh();
    });
    return () => {
      clearTimeout(timer);
      subscription.remove();
    };
  }, []));
  return day;
}

const countdown = () => formatCountdown(msUntilNextDay(new Date()));

export function useMidnightCountdown(visible: boolean) {
  const [remaining, setRemaining] = useState(countdown);
  useFocusEffect(useCallback(() => {
    if (!visible) return;
    setRemaining(countdown());
    const timer = setInterval(() => setRemaining(countdown()), 1000);
    return () => clearInterval(timer);
  }, [visible]));
  return remaining;
}
