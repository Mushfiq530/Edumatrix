import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, Animated, Easing, Pressable, RefreshControl, ScrollView, StyleProp, StyleSheet,
  Text, TextInput, TextInputProps, TextStyle, View, ViewStyle,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import Feather from 'react-native-vector-icons/Feather';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fonts, radius, space, useColors, Weight } from '../theme';
import type { Palette } from '../theme';
import type { ApiState } from '../hooks/useApi';
import { useLang, useT } from '../i18n';

export type IconName = string;

/* ------------------------------------------------------------------ text */

export function Txt({ children, w = 400, size = 15, color, muted, center, style, lines }: {
  children: React.ReactNode; w?: Weight; size?: number; color?: string; muted?: boolean; center?: boolean;
  style?: StyleProp<TextStyle>; lines?: number;
}) {
  const c = useColors();
  const lang = useLang();
  return (
    <Text numberOfLines={lines}
      style={[{ fontFamily: fonts[lang][w], fontSize: size, color: color ?? (muted ? c.muted : c.text),
        lineHeight: Math.round(size * (lang === 'bn' ? 1.5 : 1.35)), letterSpacing: size >= 22 ? -0.6 : -0.15 },
        center && { textAlign: 'center' }, style]}>
      {children}
    </Text>
  );
}
export const H1 = ({ children, style }: { children: React.ReactNode; style?: StyleProp<TextStyle> }) => <Txt w={800} size={26} style={style}>{children}</Txt>;
export const H2 = ({ children, style }: { children: React.ReactNode; style?: StyleProp<TextStyle> }) => <Txt w={700} size={18} style={style}>{children}</Txt>;
export const Muted = ({ children, style, size = 14 }: { children: React.ReactNode; style?: StyleProp<TextStyle>; size?: number }) => <Txt muted size={size} style={style}>{children}</Txt>;
export function Eyebrow({ children, color }: { children: React.ReactNode; color?: string }) {
  const c = useColors();
  return <Txt w={800} size={11} color={color ?? (c.dark ? c.accent : c.brand3)} style={{ letterSpacing: 1.6, textTransform: 'uppercase' }}>{children}</Txt>;
}

export const Icon = ({ name, size = 20, color }: { name: IconName; size?: number; color?: string }) => {
  const c = useColors();
  return <Feather name={name} size={size} color={color ?? c.text} />;
};

/* ------------------------------------------------------------ motion */

/** Springy press feedback: the touch replacement for the web's hover lift. */
export function PressScale({ children, onPress, onLongPress, disabled, style, scaleTo = 0.97 }: {
  children: React.ReactNode; onPress?: () => void; onLongPress?: () => void; disabled?: boolean; style?: StyleProp<ViewStyle>; scaleTo?: number;
}) {
  const v = useRef(new Animated.Value(1)).current;
  const to = (n: number) => Animated.spring(v, { toValue: n, useNativeDriver: true, speed: 40, bounciness: n === 1 ? 6 : 0 }).start();
  return (
    <Pressable onPress={onPress} onLongPress={onLongPress} disabled={disabled || (!onPress && !onLongPress)}
      onPressIn={() => to(scaleTo)} onPressOut={() => to(1)}>
      <Animated.View style={[style, { transform: [{ scale: v }] }]}>{children}</Animated.View>
    </Pressable>
  );
}

/** Fade + rise on mount. `index` staggers list items. */
export function FadeIn({ children, index = 0, style }: { children: React.ReactNode; index?: number; style?: StyleProp<ViewStyle> }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: 1, duration: 380, delay: Math.min(index, 8) * 55, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [v, index]);
  return (
    <Animated.View style={[style, { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }] }]}>
      {children}
    </Animated.View>
  );
}

export function Skeleton({ width = '100%', height = 16, r = 8, style }: { width?: number | `${number}%`; height?: number; r?: number; style?: StyleProp<ViewStyle> }) {
  const c = useColors();
  const v = useRef(new Animated.Value(0.45)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(v, { toValue: 1, duration: 650, useNativeDriver: true }),
      Animated.timing(v, { toValue: 0.45, duration: 650, useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [v]);
  return <Animated.View style={[{ width, height, borderRadius: r, backgroundColor: c.line, opacity: v }, style]} />;
}

export function SkeletonCards({ count = 4, hero }: { count?: number; hero?: boolean }) {
  return (
    <View style={{ padding: space.md, gap: 14 }}>
      {hero && <Skeleton height={150} r={radius.xl} />}
      {Array.from({ length: count }).map((_, i) => (
        <View key={i} style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
          <Skeleton width={72} height={72} r={radius.md} />
          <View style={{ flex: 1, gap: 8 }}><Skeleton width="80%" /><Skeleton width="50%" height={12} /><Skeleton width="30%" height={12} /></View>
        </View>
      ))}
    </View>
  );
}

/* ----------------------------------------------------------- controls */

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'soft' | 'onHero';
function variantColors(c: Palette, v: Variant) {
  switch (v) {
    case 'secondary': return { bg: c.secondaryBg, fg: c.secondaryFg, border: 'transparent' };
    case 'ghost': return { bg: 'transparent', fg: c.text, border: c.line };
    case 'danger': return { bg: c.dangerBg, fg: c.danger, border: 'transparent' };
    case 'soft': return { bg: c.raised, fg: c.text, border: c.line };
    case 'onHero': return { bg: 'rgba(200,236,88,0.14)', fg: '#eaf6d6', border: 'rgba(200,236,88,0.42)' };
    default: return { bg: c.primaryBg, fg: c.primaryFg, border: 'transparent' };
  }
}

export function Button({ title, onPress, disabled, loading, variant = 'primary', icon, style, small }: {
  title: string; onPress: () => void; disabled?: boolean; loading?: boolean; variant?: Variant; icon?: IconName;
  style?: StyleProp<ViewStyle>; small?: boolean;
}) {
  const c = useColors();
  const k = variantColors(c, variant);
  return (
    <PressScale onPress={onPress} disabled={disabled || loading} style={style}>
      <View style={[s.btn, small && s.btnSmall, { backgroundColor: k.bg, borderColor: k.border, opacity: disabled ? 0.5 : 1 }]}>
        {loading ? <ActivityIndicator color={k.fg} /> : (
          <>
            {icon && <Feather name={icon} size={small ? 15 : 17} color={k.fg} style={{ marginRight: title ? 8 : 0 }} />}
            {!!title && <Txt w={700} size={small ? 13 : 15} color={k.fg}>{title}</Txt>}
          </>
        )}
      </View>
    </PressScale>
  );
}

export function IconButton({ name, onPress, badge, color, style }: { name: IconName; onPress: () => void; badge?: number; color?: string; style?: StyleProp<ViewStyle> }) {
  const c = useColors();
  return (
    <PressScale onPress={onPress} scaleTo={0.9} style={style}>
      <View style={[s.iconBtn, { backgroundColor: c.raised, borderColor: c.line }]}>
        <Feather name={name} size={19} color={color ?? c.text} />
        {!!badge && badge > 0 && (
          <View style={[s.badge, { backgroundColor: c.danger, borderColor: c.bg }]}>
            <Txt w={800} size={10} color="#fff">{badge > 9 ? '9+' : badge}</Txt>
          </View>
        )}
      </View>
    </PressScale>
  );
}

export function Field(props: TextInputProps & { label: string; icon?: IconName; hint?: string }) {
  const { label, icon, hint, style, secureTextEntry, onFocus, onBlur, ...rest } = props;
  const c = useColors();
  const lang = useLang();
  const [focus, setFocus] = useState(false);
  const [hidden, setHidden] = useState(!!secureTextEntry);
  const ring = c.dark ? c.accent : c.brand3;
  return (
    <View style={{ marginBottom: space.md }}>
      <Txt w={600} size={13} style={{ marginBottom: 7 }}>{label}</Txt>
      <View style={[s.inputWrap, { backgroundColor: c.raised, borderColor: focus ? ring : c.line },
        props.multiline && { alignItems: 'flex-start', paddingTop: 12 }]}>
        {icon && <Feather name={icon} size={18} color={focus ? ring : c.muted} style={{ marginRight: 10, marginTop: props.multiline ? 2 : 0 }} />}
        <TextInput placeholderTextColor={c.muted} autoCapitalize="none" secureTextEntry={hidden} selectionColor={ring}
          onFocus={(e) => { setFocus(true); onFocus?.(e); }} onBlur={(e) => { setFocus(false); onBlur?.(e); }}
          style={[{ flex: 1, color: c.text, fontFamily: fonts[lang][400], fontSize: 15, paddingVertical: 12 },
            props.multiline && { minHeight: 90, textAlignVertical: 'top', paddingTop: 0 }, style]} {...rest} />
        {secureTextEntry && (
          <Pressable onPress={() => setHidden((h) => !h)} hitSlop={10}>
            <Feather name={hidden ? 'eye' : 'eye-off'} size={18} color={c.muted} />
          </Pressable>
        )}
      </View>
      {hint && <Muted size={12} style={{ marginTop: 6 }}>{hint}</Muted>}
    </View>
  );
}

export function Chip({ label, active, onPress, icon }: { label: string; active?: boolean; onPress: () => void; icon?: IconName }) {
  const c = useColors();
  return (
    <PressScale onPress={onPress} scaleTo={0.94}>
      <View style={[s.chip, { backgroundColor: active ? c.selected : c.raised, borderColor: active ? c.selected : c.line }]}>
        {icon && <Feather name={icon} size={14} color={active ? c.selectedFg : c.muted} style={{ marginRight: 6 }} />}
        <Txt w={active ? 700 : 600} size={13} color={active ? c.selectedFg : c.muted}>{label}</Txt>
      </View>
    </PressScale>
  );
}

/** Two-to-four way toggle with a sliding thumb (teal in light mode, lime in dark). */
export function Segmented<T extends string>({ options, value, onChange }: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  const c = useColors();
  const [w, setW] = useState(0);
  const idx = Math.max(0, options.findIndex((o) => o.value === value));
  const x = useRef(new Animated.Value(idx)).current;
  useEffect(() => { Animated.spring(x, { toValue: idx, useNativeDriver: true, speed: 18, bounciness: 4 }).start(); }, [idx, x]);
  const seg = w / options.length;
  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width - 10)} style={[s.segment, { backgroundColor: c.dark ? c.surface : '#e3ebe4', borderColor: c.line }]}>
      {w > 0 && <Animated.View style={[s.segThumb, { width: seg, backgroundColor: c.selected, transform: [{ translateX: x.interpolate({ inputRange: [0, 1], outputRange: [0, seg] }) }] }]} />}
      {options.map((o) => (
        <Pressable key={o.value} onPress={() => onChange(o.value)} style={s.segItem}>
          <Txt w={700} size={13} color={o.value === value ? c.selectedFg : c.muted}>{o.label}</Txt>
        </Pressable>
      ))}
    </View>
  );
}

/* ------------------------------------------------------------ surfaces */

export function Card({ children, onPress, style }: { children: React.ReactNode; onPress?: () => void; style?: StyleProp<ViewStyle> }) {
  const c = useColors();
  const body = <View style={[s.card, { backgroundColor: c.raised, borderColor: c.line, shadowColor: c.shadow }, style]}>{children}</View>;
  return onPress ? <PressScale onPress={onPress}>{body}</PressScale> : body;
}

/** The web app's signature hero: deep teal gradient with the lime ring motif. */
export function Hero({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const c = useColors();
  return (
    <LinearGradient colors={c.hero} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[s.hero, style]}>
      <View pointerEvents="none" style={s.ringWrap}>
        <View style={[s.ring, { width: 340, height: 340, borderColor: 'rgba(200,236,88,0.05)', borderWidth: 30 }]} />
        <View style={[s.ring, { width: 270, height: 270, borderColor: 'rgba(200,236,88,0.08)', borderWidth: 26 }]} />
        <View style={[s.ring, { width: 220, height: 220, borderColor: 'rgba(200,236,88,0.5)', borderWidth: 1 }]} />
      </View>
      {children}
    </LinearGradient>
  );
}

export function LogoMark({ size = 9, onDark }: { size?: number; onDark?: boolean }) {
  const c = useColors();
  const base = onDark ? 'rgba(233,246,214,0.7)' : c.brand2;
  const cells = [c.accent, base, base, onDark ? 'rgba(233,246,214,0.45)' : c.brand3];
  return (
    <View style={{ width: size * 2 + 3, flexDirection: 'row', flexWrap: 'wrap', gap: 3 }}>
      {cells.map((bg, i) => <View key={i} style={{ width: size, height: size, borderRadius: size * 0.3, backgroundColor: bg, opacity: i === 3 && !onDark ? 0.6 : 1 }} />)}
    </View>
  );
}
export function Logo({ onDark, size = 20 }: { onDark?: boolean; size?: number }) {
  const c = useColors();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <LogoMark size={Math.round(size / 2.2)} onDark={onDark} />
      <Text style={{ fontFamily: fonts.en[800], fontSize: size, letterSpacing: -0.6, color: onDark ? '#f3fbe4' : c.text }}>
        Edu<Text style={{ color: onDark || c.dark ? c.accent : c.brand3 }}>Matrix</Text>
      </Text>
    </View>
  );
}

export function Avatar({ name, size = 44 }: { name?: string; size?: number }) {
  const c = useColors();
  const initials = (name ?? '?').split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join('');
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: c.dark ? '#23414a' : c.brand1 }}>
      <Txt w={800} size={size * 0.38} color={c.dark ? '#e7f3d4' : c.accent}>{initials}</Txt>
    </View>
  );
}

const ART: [string, string][] = [['#12333c', '#245966'], ['#1b4b55', '#2f7f8a'], ['#173f48', '#3d7a52'], ['#245966', '#6f8f2a'], ['#12333c', '#4b6b2a']];
const ART_ICONS = ['book-open', 'code', 'pen-tool', 'globe', 'cpu', 'music', 'bar-chart-2', 'feather'];
const hash = (str: string) => { let h = 0; for (const ch of str) h = (h * 31 + (ch.codePointAt(0) ?? 0)) | 0; return Math.abs(h); };
/** Generated cover art for a course or book (the API has no images). */
export function CoverArt({ seed, size = 72, height, r = radius.md, icon, fill }: { seed: string; size?: number; height?: number; r?: number; icon?: IconName; fill?: boolean }) {
  const h = hash(seed);
  const box = Math.min(size, height ?? size);
  return (
    <LinearGradient colors={ART[h % ART.length]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
      style={{ width: fill ? '100%' : size, height: height ?? size, borderRadius: r, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
      <View style={{ position: 'absolute', right: -box * 0.3, top: -box * 0.3, width: box * 0.9, height: box * 0.9, borderRadius: box, borderWidth: 1, borderColor: 'rgba(200,236,88,0.45)' }} />
      <Feather name={icon ?? ART_ICONS[h % ART_ICONS.length]} size={box * 0.36} color="#d8f37a" />
    </LinearGradient>
  );
}

export function ProgressBar({ value, height = 8, style }: { value: number; height?: number; style?: StyleProp<ViewStyle> }) {
  const c = useColors();
  const pct = Math.max(0, Math.min(100, Number(value) || 0));
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => { Animated.timing(v, { toValue: pct, duration: 700, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start(); }, [pct, v]);
  return (
    <View style={[{ height, borderRadius: height, backgroundColor: c.dark ? '#22343a' : '#dde7df', overflow: 'hidden' }, style]}>
      <Animated.View style={{ height, width: v.interpolate({ inputRange: [0, 100], outputRange: ['0%', '100%'] }) }}>
        <LinearGradient colors={[c.brand3, c.accent]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ flex: 1, borderRadius: height }} />
      </Animated.View>
    </View>
  );
}

export type Tone = 'success' | 'warning' | 'danger' | 'info' | 'neutral' | 'accent';
export function Pill({ label, tone = 'neutral', icon }: { label: string; tone?: Tone; icon?: IconName }) {
  const c = useColors();
  const map: Record<Tone, [string, string]> = {
    success: [c.successBg, c.success], warning: [c.warningBg, c.warning], danger: [c.dangerBg, c.danger],
    info: [c.dark ? '#16323a' : '#e2f0f2', c.info], neutral: [c.dark ? c.surface : '#e8eee9', c.muted], accent: [c.accent, c.accentInk],
  };
  const [bg, fg] = map[tone];
  return (
    <View style={[s.pill, { backgroundColor: bg }]}>
      {icon && <Feather name={icon} size={11} color={fg} style={{ marginRight: 4 }} />}
      <Txt w={700} size={11} color={fg}>{label}</Txt>
    </View>
  );
}

export function StatTile({ icon, value, label, style }: { icon: IconName; value: string | number; label: string; style?: StyleProp<ViewStyle> }) {
  const c = useColors();
  return (
    <View style={[s.stat, { backgroundColor: c.raised, borderColor: c.line, shadowColor: c.shadow }, style]}>
      <View style={[s.statIcon, { backgroundColor: c.tabActiveBg }]}><Feather name={icon} size={18} color={c.dark ? c.accent : c.brand1} /></View>
      <Txt w={800} size={24} lines={1} style={{ letterSpacing: -1 }}>{value}</Txt>
      <Muted size={12}>{label}</Muted>
    </View>
  );
}

export function SectionHeader({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  const c = useColors();
  return (
    <View style={s.section}>
      <H2>{title}</H2>
      {action && onAction && <Pressable onPress={onAction} hitSlop={8}><Txt w={700} size={13} color={c.dark ? c.accent : c.brand3}>{action}</Txt></Pressable>}
    </View>
  );
}

/** Settings-style row (profile, menus). Pressed rows tint with the brand's soft green. */
export function Row({ icon, label, onPress, right, danger, last }: { icon: IconName; label: string; onPress?: () => void; right?: React.ReactNode; danger?: boolean; last?: boolean }) {
  const c = useColors();
  const [down, setDown] = useState(false);
  return (
    <Pressable onPress={onPress} disabled={!onPress} onPressIn={() => setDown(true)} onPressOut={() => setDown(false)}
      style={[s.row, { borderBottomColor: c.line, borderBottomWidth: last ? 0 : StyleSheet.hairlineWidth, backgroundColor: down ? c.pressed : 'transparent' }]}>
      <View style={[s.rowIcon, { backgroundColor: danger ? c.dangerBg : (c.dark ? '#22343a' : '#e7efe8') }]}>
        <Feather name={icon} size={17} color={danger ? c.danger : c.dark ? c.accent : c.brand2} />
      </View>
      <Txt w={600} size={15} color={danger ? c.danger : c.text} style={{ flex: 1 }}>{label}</Txt>
      {right ?? (onPress ? <Feather name="chevron-right" size={18} color={c.muted} /> : null)}
    </Pressable>
  );
}

/** A group of Rows in one rounded card. */
export function RowGroup({ title, children }: { title?: string; children: React.ReactNode }) {
  const c = useColors();
  return (
    <View style={{ marginBottom: 18 }}>
      {title && <Eyebrow>{title}</Eyebrow>}
      <View style={{ marginTop: title ? 8 : 0, borderRadius: radius.lg, borderWidth: 1, borderColor: c.line, backgroundColor: c.raised, overflow: 'hidden' }}>{children}</View>
    </View>
  );
}

/* ---------------------------------------------------------- page frames */

/** Large-title header used by every tab (the native-app top area). */
export function TabHeader({ title, subtitle, right }: { title: string; subtitle?: string; right?: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ paddingTop: insets.top + 14, paddingHorizontal: space.md, paddingBottom: 6, flexDirection: 'row', alignItems: 'flex-end' }}>
      <View style={{ flex: 1 }}>
        {subtitle && <Muted size={13}>{subtitle}</Muted>}
        <H1>{title}</H1>
      </View>
      {right}
    </View>
  );
}

export function Screen({ children, scroll = true, onRefresh, refreshing = false, padded = true, style }: {
  children: React.ReactNode; scroll?: boolean; onRefresh?: () => void; refreshing?: boolean; padded?: boolean; style?: StyleProp<ViewStyle>;
}) {
  const c = useColors();
  if (!scroll) return <View style={[{ flex: 1, backgroundColor: c.bg }, padded && { padding: space.md }, style]}>{children}</View>;
  return (
    <ScrollView style={{ flex: 1, backgroundColor: c.bg }} contentContainerStyle={[padded && { padding: space.md, paddingBottom: 110 }, style]}
      keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}
      refreshControl={onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[c.brand3]} progressBackgroundColor={c.raised} /> : undefined}>
      {children}
    </ScrollView>
  );
}

export function StateView({ icon = 'inbox', title, body, action, onAction, error }: {
  icon?: IconName; title: string; body?: string; action?: string; onAction?: () => void; error?: boolean;
}) {
  const c = useColors();
  return (
    <FadeIn style={s.center}>
      <View style={[s.stateIcon, { backgroundColor: error ? c.dangerBg : c.tabActiveBg }]}>
        <Feather name={error ? 'wifi-off' : icon} size={28} color={error ? c.danger : c.dark ? c.accent : c.brand1} />
      </View>
      <Txt w={700} size={17} center style={{ marginTop: 16 }}>{title}</Txt>
      {body && <Muted style={{ textAlign: 'center', marginTop: 6, maxWidth: 300 }}>{body}</Muted>}
      {action && onAction && <Button title={action} onPress={onAction} variant={error ? 'primary' : 'soft'} icon={error ? 'refresh-cw' : undefined} style={{ marginTop: 18 }} small />}
    </FadeIn>
  );
}

/** Loading (skeleton) / error / empty / data, so no screen ships happy-path only. */
export function DataView<T>({ state, isEmpty, children, empty, skeleton }: {
  state: ApiState<T>; isEmpty?: (d: T) => boolean; children: (d: T) => React.ReactNode;
  empty?: { icon?: IconName; title: string; body?: string; action?: string; onAction?: () => void };
  skeleton?: React.ReactNode;
}) {
  const t = useT();
  if (state.loading && !state.data) return <>{skeleton ?? <SkeletonCards />}</>;
  if (state.error && !state.data) return <StateView error title={state.error} action={t('retry')} onAction={state.reload} />;
  if (state.data === null) return null;
  if (isEmpty?.(state.data)) return <StateView icon={empty?.icon} title={empty?.title ?? t('empty')} body={empty?.body ?? t('emptyBody')} action={empty?.action} onAction={empty?.onAction} />;
  return <>{children(state.data)}</>;
}

const s = StyleSheet.create({
  btn: { minHeight: 50, paddingHorizontal: 20, borderRadius: 14, borderWidth: 1, alignItems: 'center', justifyContent: 'center', flexDirection: 'row' },
  btnSmall: { minHeight: 38, paddingHorizontal: 14, borderRadius: 11 },
  iconBtn: { width: 44, height: 44, borderRadius: 14, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: -4, right: -4, minWidth: 19, height: 19, borderRadius: 10, borderWidth: 2, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3 },
  inputWrap: { flexDirection: 'row', alignItems: 'center', borderWidth: 1.5, borderRadius: 14, paddingHorizontal: 14 },
  chip: { flexDirection: 'row', alignItems: 'center', height: 36, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1 },
  segment: { flexDirection: 'row', borderRadius: 14, padding: 5, borderWidth: 1 },
  segThumb: { position: 'absolute', top: 5, left: 5, bottom: 5, borderRadius: 10 },
  segItem: { flex: 1, height: 38, alignItems: 'center', justifyContent: 'center' },
  card: { borderRadius: radius.lg, borderWidth: 1, padding: space.md, marginBottom: 12, elevation: 2, shadowOpacity: 0.12, shadowRadius: 14, shadowOffset: { width: 0, height: 8 } },
  hero: { borderRadius: radius.xl, padding: 22, overflow: 'hidden', marginBottom: space.md },
  ringWrap: { position: 'absolute', right: -60, top: -90, width: 340, height: 340, alignItems: 'center', justifyContent: 'center' },
  ring: { position: 'absolute', borderRadius: 999 },
  pill: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999 },
  stat: { flex: 1, borderRadius: radius.lg, borderWidth: 1, padding: 14, elevation: 2, shadowOpacity: 0.1, shadowRadius: 12, shadowOffset: { width: 0, height: 6 } },
  statIcon: { width: 36, height: 36, borderRadius: 11, alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  section: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 10, marginBottom: 12 },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 13, paddingHorizontal: 14, gap: 12 },
  rowIcon: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space.lg, minHeight: 320 },
  stateIcon: { width: 68, height: 68, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
});
