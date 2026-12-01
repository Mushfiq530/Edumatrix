import { useCallback, useRef } from 'react';
import { useFocusEffect } from '@react-navigation/native';

/** Calls `reload` each time the screen regains focus (e.g. coming back from the video player),
 *  but not on first mount - useApi already fetched then. Replaces passing callbacks through
 *  navigation params, which are not serializable. */
export function useReloadOnFocus(reload: () => void) {
  const first = useRef(true);
  useFocusEffect(useCallback(() => {
    if (first.current) { first.current = false; return; }
    reload();
  }, [reload]));
}
