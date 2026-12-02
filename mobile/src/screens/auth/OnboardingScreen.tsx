import React, { useRef, useState } from 'react';
import { Animated, Dimensions, FlatList, StyleSheet, View } from 'react-native';
import Feather from 'react-native-vector-icons/Feather';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, Hero, Logo, Txt } from '../../components/ui';
import { Key, setLang, useLang, useT } from '../../i18n';
import { useColors } from '../../theme';
import { savePrefs } from '../../prefs/prefs';

const { width } = Dimensions.get('window');
const SLIDES: { icon: string; title: Key; body: Key }[] = [
  { icon: 'users', title: 'onboardingOne', body: 'onboardingOneBody' },
  { icon: 'sunrise', title: 'onboardingTwo', body: 'onboardingTwoBody' },
  { icon: 'award', title: 'onboardingThree', body: 'onboardingThreeBody' },
];

export default function OnboardingScreen({ navigation }: any) {
  const t = useT();
  const c = useColors();
  const lang = useLang();
  const insets = useSafeAreaInsets();
  const x = useRef(new Animated.Value(0)).current;
  const list = useRef<FlatList>(null);
  const [page, setPage] = useState(0);
  const finish = () => { savePrefs({ onboarded: true }); navigation.replace('Login'); };
  const next = () => (page < SLIDES.length - 1 ? list.current?.scrollToIndex({ index: page + 1 }) : finish());

  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top + 12 }}>
      <View style={s.top}>
        <Logo size={20} />
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Button small variant="ghost" title={lang === 'en' ? 'বাংলা' : 'English'} onPress={() => setLang(lang === 'en' ? 'bn' : 'en')} />
          <Button small variant="ghost" title={t('skip')} onPress={finish} />
        </View>
      </View>
      <Animated.FlatList ref={list} data={SLIDES} horizontal pagingEnabled showsHorizontalScrollIndicator={false} keyExtractor={(i) => i.title}
        // JS driver: the page dots animate `width`, which the native driver cannot animate (it blanked the app).
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { x } } }], { useNativeDriver: false })} scrollEventThrottle={16}
        getItemLayout={(_, index) => ({ length: width, offset: width * index, index })}
        onMomentumScrollEnd={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / width))}
        renderItem={({ item, index }) => {
          const r = [(index - 1) * width, index * width, (index + 1) * width];
          return (
            <View style={{ width, paddingHorizontal: 20, justifyContent: 'center' }}>
              <Animated.View style={{ transform: [{ scale: x.interpolate({ inputRange: r, outputRange: [0.88, 1, 0.88], extrapolate: 'clamp' }) }],
                opacity: x.interpolate({ inputRange: r, outputRange: [0.4, 1, 0.4], extrapolate: 'clamp' }) }}>
                <Hero style={{ height: 300, justifyContent: 'center', alignItems: 'center' }}>
                  <View style={[s.bigIcon, { backgroundColor: c.accent }]}><Feather name={item.icon} size={44} color={c.accentInk} /></View>
                </Hero>
              </Animated.View>
              <Txt w={800} size={28} style={{ marginTop: 18 }}>{t(item.title)}</Txt>
              <Txt muted size={16} style={{ marginTop: 8 }}>{t(item.body)}</Txt>
            </View>
          );
        }} />
      <View style={[s.footer, { paddingBottom: insets.bottom + 20 }]}>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {SLIDES.map((_, i) => (
            <Animated.View key={i} style={{ height: 8, borderRadius: 4, backgroundColor: c.dark ? c.accent : c.brand1,
              width: x.interpolate({ inputRange: [(i - 1) * width, i * width, (i + 1) * width], outputRange: [8, 26, 8], extrapolate: 'clamp' }),
              opacity: x.interpolate({ inputRange: [(i - 1) * width, i * width, (i + 1) * width], outputRange: [0.3, 1, 0.3], extrapolate: 'clamp' }) }} />
          ))}
        </View>
        <Button title={page === SLIDES.length - 1 ? t('getStarted') : t('next')} icon={page === SLIDES.length - 1 ? 'arrow-right' : undefined} onPress={next} style={{ minWidth: 150 }} />
      </View>
    </View>
  );
}
const s = StyleSheet.create({
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, marginBottom: 10 },
  bigIcon: { width: 104, height: 104, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
  footer: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingTop: 12 },
});
