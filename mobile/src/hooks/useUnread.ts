import { Notifications } from '../api/endpoints';
import { useApi } from './useApi';
import { useReloadOnFocus } from './useReloadOnFocus';

/** Unread inbox count for the bell badge; refreshed whenever the screen regains focus. */
export function useUnread() {
  const inbox = useApi(() => Notifications.list());
  useReloadOnFocus(inbox.reload);
  return inbox.data?.unread ?? 0;
}
