import { router, type Href } from 'expo-router';

/** Go back when there is history (e.g. a deep link opened the screen directly); otherwise go home. */
export function goBack(fallback: Href = '/') {
  if (router.canGoBack()) router.back();
  else router.replace(fallback);
}
