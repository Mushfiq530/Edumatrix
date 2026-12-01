import React, { useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import { WebView } from 'react-native-webview';
import Feather from 'react-native-vector-icons/Feather';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Watch } from '../../api/endpoints';
import { errorMessage } from '../../api/client';
import { Button, Muted, Txt } from '../../components/ui';
import { useT } from '../../i18n';

// Covers youtu.be/ID, /watch?v=ID (v= may follow other params), /embed/, /shorts/, /live/ and the
// youtube-nocookie host. The ID must be exactly 11 id-characters, which also makes it safe to place in HTML.
const YT_ID = /(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:embed\/|shorts\/|live\/|v\/|watch\?(?:[^#]*&)?v=))([\w-]{11})(?![\w-])/;

/** Turns a YouTube watch/share URL into an embeddable one; any other http(s) URL is loaded as-is. */
export function toEmbedUrl(url: string): string {
  const m = url.match(YT_ID);
  return m ? `https://www.youtube.com/embed/${m[1]}?playsinline=1&rel=0` : url;
}

// YouTube refuses to play an embed whose page has no matching origin (player errors 101/150/153), and a
// WebView pointed straight at an /embed/ URL has none. So YouTube videos are wrapped in a tiny inline page
// served from a fixed origin, and the same origin is passed to the player. (Needs an on-device check.)
const PLAYER_ORIGIN = 'https://localhost';
export function playerSource(url: string): { uri: string } | { html: string; baseUrl: string } {
  const m = url.match(YT_ID);
  if (!m) return { uri: url };
  const src = `${toEmbedUrl(url)}&origin=${encodeURIComponent(PLAYER_ORIGIN)}`;
  const html = '<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width, initial-scale=1">'
    + '<style>html,body{margin:0;height:100%;background:#000}iframe{border:0;width:100%;height:100%}</style></head><body>'
    + `<iframe src="${src}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe></body></html>`;
  return { html, baseUrl: `${PLAYER_ORIGIN}/` };
}

/** Dark, cinema-style player (the web player is dark too). */
export default function VideoPlayerScreen({ route, navigation }: any) {
  const { video, track, courseTitle } = route.params;
  const t = useT();
  const insets = useSafeAreaInsets();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(Number(video.watched_progress) >= 95);

  // The DB keeps the furthest value and recomputes enrollments.progress (bug #19 fix).
  const markWatched = async () => {
    setBusy(true);
    try { await Watch.record(video.id, 100); setDone(true); setTimeout(() => navigation.goBack(), 500); }
    catch (e) { Alert.alert(t('markWatched'), errorMessage(e)); }
    finally { setBusy(false); }
  };
  return (
    <View style={{ flex: 1, backgroundColor: '#0b1214', paddingTop: insets.top }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 }}>
        <Pressable onPress={() => navigation.goBack()} hitSlop={10} style={{ width: 40, height: 40, borderRadius: 14, backgroundColor: '#1b2c30', alignItems: 'center', justifyContent: 'center' }}>
          <Feather name="chevron-down" size={22} color="#e7efec" />
        </Pressable>
        <View style={{ flex: 1 }}>
          {courseTitle ? <Txt w={600} size={12} color="#9aadaa" lines={1}>{courseTitle}</Txt> : null}
          <Txt w={700} size={15} color="#f3fbe4" lines={1}>{video.lesson_order}. {video.title}</Txt>
        </View>
      </View>
      <View style={{ width: '100%', aspectRatio: 16 / 9, backgroundColor: '#000' }}>
        <WebView source={playerSource(video.video_url)} allowsFullscreenVideo javaScriptEnabled mediaPlaybackRequiresUserAction={false} style={{ flex: 1, backgroundColor: '#000' }} />
      </View>
      <View style={{ flex: 1, padding: 18 }}>
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
          <Feather name="clock" size={14} color="#9aadaa" />
          <Muted size={13} style={{ color: '#9aadaa' }}>{video.duration_min} {t('min')}</Muted>
        </View>
        {track && (
          <Button title={done ? t('watched') : t('markWatched')} icon={done ? 'check-circle' : 'check'} variant={done ? 'onHero' : 'secondary'}
            onPress={markWatched} loading={busy} disabled={done} style={{ marginTop: 20 }} />
        )}
      </View>
      <View style={{ height: insets.bottom }} />
    </View>
  );
}
