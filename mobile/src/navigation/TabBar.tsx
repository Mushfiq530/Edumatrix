import React, { useEffect, useRef } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import Feather from 'react-native-vector-icons/Feather';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors } from '../theme';
import { Txt } from '../components/ui';

/** Floating tab bar (mirrors the web app's mobile-tabbar): the active tab grows a soft lime pill. */
export default function TabBar({ state, descriptors, navigation }: BottomTabBarProps) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  return (
    <View style={[s.wrap, { paddingBottom: Math.max(insets.bottom, 10) }]} pointerEvents="box-none">
      <View style={[s.bar, { backgroundColor: c.raised, borderColor: c.line, shadowColor: c.shadow }]}>
        {state.routes.map((route, i) => {
          const { options } = descriptors[route.key];
          const focused = state.index === i;
          const icon = (options as { tabBarIconName?: string }).tabBarIconName ?? 'circle';
          const onPress = () => {
            const e = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
            if (!focused && !e.defaultPrevented) navigation.navigate(route.name);
          };
          return <Tab key={route.key} label={String(options.title ?? route.name)} icon={icon} focused={focused} onPress={onPress} />;
        })}
      </View>
    </View>
  );
}

function Tab({ label, icon, focused, onPress }: { label: string; icon: string; focused: boolean; onPress: () => void }) {
  const c = useColors();
  const v = useRef(new Animated.Value(focused ? 1 : 0)).current;
  useEffect(() => { Animated.spring(v, { toValue: focused ? 1 : 0, useNativeDriver: true, speed: 20, bounciness: 8 }).start(); }, [focused, v]);
  return (
    <Pressable onPress={onPress} style={s.tab} accessibilityRole="tab" accessibilityState={{ selected: focused }} accessibilityLabel={label}>
      <Animated.View style={[s.pill, { backgroundColor: c.tabActiveBg, opacity: v, transform: [{ scaleX: v.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] }) }] }]} />
      <Animated.View style={{ transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, -1] }) }, { scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, 1.08] }) }] }}>
        <Feather name={icon} size={21} color={focused ? c.tabActiveFg : c.muted} />
      </Animated.View>
      <Txt w={focused ? 700 : 600} size={10.5} lines={1} color={focused ? c.tabActiveFg : c.muted} style={{ marginTop: 3 }}>{label}</Txt>
    </Pressable>
  );
}

const s = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 12 },
  bar: { flexDirection: 'row', borderRadius: 24, borderWidth: 1, paddingVertical: 7, paddingHorizontal: 6, elevation: 12, shadowOpacity: 0.18, shadowRadius: 20, shadowOffset: { width: 0, height: 10 } },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 6 },
  pill: { position: 'absolute', top: 2, bottom: 2, left: 4, right: 4, borderRadius: 16 },
});
