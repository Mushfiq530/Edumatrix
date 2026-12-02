import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StatusBar, StyleSheet, View, useWindowDimensions } from 'react-native';

// Opening animation, played every time the app starts:
//   1. the lime panel slides in from the top-left and the teal panel from the bottom-right,
//   2. "EduMatrix" is written in letter by letter, left to right,
//   3. once the word is complete, the intro gently fades and lifts away into the app
//      (the login / sign-up page, or the home screen if already signed in).
// Only transform and opacity are animated, so everything runs on the native driver
// (animating width/height with the native driver is what caused the blank screen before).
// A tap skips to the end. Total length is about 2.8 seconds.

const LIGHT = '#EEF3EE';
const TEAL = '#01323D';
const LIME = '#CBFA5F';

// Positions in the original 1024 px wide logo, so the layout matches it exactly.
const SRC = 1024;
const SPLIT = 343;
const LETTER_H = 166;
const LETTERS = [
  { src: require('../assets/intro/l0.png'), x: 50, w: 95 },   // E
  { src: require('../assets/intro/l1.png'), x: 145, w: 100 }, // d
  { src: require('../assets/intro/l2.png'), x: 248, w: 89 },  // u
  { src: require('../assets/intro/l3.png'), x: 366, w: 165 }, // M
  { src: require('../assets/intro/l4.png'), x: 538, w: 123 }, // a
  { src: require('../assets/intro/l5.png'), x: 666, w: 73 },  // t
  { src: require('../assets/intro/l6.png'), x: 747, w: 67 },  // r
  { src: require('../assets/intro/l7.png'), x: 816, w: 43 },  // i
  { src: require('../assets/intro/l8.png'), x: 859, w: 121 }, // x
];

const PANELS_MS = 700;   // both colour panels in place
const LETTER_MS = 260;   // one letter being written
const STAGGER_MS = 115;  // gap before the next letter starts
const HOLD_MS = 350;     // finished word stays still
const EXIT_MS = 700;     // fade into the app

type Props = { ready: boolean; onDone: () => void };

export default function IntroAnimation({ ready, onDone }: Props) {
  const { width: W, height: H } = useWindowDimensions();
  const s = W / SRC;
  const splitX = SPLIT * s;
  const top = H / 2 - (LETTER_H * s) / 2;

  const limeIn = useRef(new Animated.Value(0)).current;
  const tealIn = useRef(new Animated.Value(0)).current;
  const letters = useRef(LETTERS.map(() => new Animated.Value(0))).current;
  const exit = useRef(new Animated.Value(0)).current;
  const [introDone, setIntroDone] = useState(false);
  const exiting = useRef(false);
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  useEffect(() => {
    const nd = { useNativeDriver: true };
    const ease = Easing.bezier(0.22, 1, 0.36, 1); // soft "ease out quint"
    const anim = Animated.sequence([
      Animated.delay(100),
      Animated.parallel([
        Animated.timing(limeIn, { toValue: 1, duration: PANELS_MS - 100, easing: ease, ...nd }),
        Animated.sequence([
          Animated.delay(100),
          Animated.timing(tealIn, { toValue: 1, duration: PANELS_MS - 100, easing: ease, ...nd }),
        ]),
      ]),
      Animated.stagger(STAGGER_MS, letters.map(v =>
        Animated.timing(v, { toValue: 1, duration: LETTER_MS, easing: Easing.out(Easing.quad), ...nd }))),
      Animated.delay(HOLD_MS),
    ]);
    anim.start(() => setIntroDone(true));
    // Safety net: never keep the user behind the intro, even if an animation callback is lost.
    const t = setTimeout(() => setIntroDone(true), 4000);
    return () => { anim.stop(); clearTimeout(t); };
  }, [limeIn, tealIn, letters]);

  // Leave only when the word is complete and the app behind it is ready to show.
  useEffect(() => {
    if (!introDone || !ready || exiting.current) return;
    exiting.current = true;
    let finished = false;
    const finish = () => { if (!finished) { finished = true; onDoneRef.current(); } };
    Animated.timing(exit, { toValue: 1, duration: EXIT_MS, easing: Easing.inOut(Easing.cubic), useNativeDriver: true })
      .start(finish);
    const t = setTimeout(finish, EXIT_MS + 500);
    return () => clearTimeout(t);
  }, [introDone, ready, exit]);

  const skip = () => {
    [limeIn, tealIn, ...letters].forEach(v => { v.stopAnimation(); v.setValue(1); });
    setIntroDone(true);
  };

  const fly = (v: Animated.Value, dx: number, dy: number) => ({
    transform: [
      { translateX: v.interpolate({ inputRange: [0, 1], outputRange: [dx, 0] }) },
      { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [dy, 0] }) },
    ],
  });

  return (
    <Animated.View
      pointerEvents={introDone ? 'none' : 'auto'}
      style={[StyleSheet.absoluteFill, styles.root, {
        opacity: exit.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
        transform: [{ scale: exit.interpolate({ inputRange: [0, 1], outputRange: [1, 1.06] }) }],
      }]}
    >
      {/* Full-screen intro; re-mounted when the app is ready so it stays on top until the intro ends. */}
      <StatusBar key={ready ? 'app-ready' : 'loading'} hidden translucent backgroundColor="transparent" />
      <Pressable style={StyleSheet.absoluteFill} onPress={skip} accessibilityLabel="EduMatrix" accessibilityRole="image">
        <Animated.View style={[styles.panel, { left: 0, width: splitX + 1, height: H, backgroundColor: LIME },
          fly(limeIn, -(splitX + 1), -H)]} />
        <Animated.View style={[styles.panel, { left: splitX, width: W - splitX, height: H, backgroundColor: TEAL },
          fly(tealIn, W - splitX, H)]} />

        {LETTERS.map((l, i) => {
          const v = letters[i];
          const w = l.w * s;
          const h = LETTER_H * s;
          const edu = l.x < SPLIT;
          return (
            <View key={i} style={{ position: 'absolute', left: l.x * s, top, width: w, height: h, overflow: 'hidden' }}>
              <Animated.Image
                source={l.src}
                style={{ width: w, height: h, opacity: v.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 1, 1] }),
                  transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [10 * s, 0] }) }] }}
              />
              {/* A cover in the panel colour slides off to the right, so the letter appears as if being written. */}
              <Animated.View
                style={{ position: 'absolute', top: 0, left: 0, width: w + 2, height: h, backgroundColor: edu ? LIME : TEAL,
                  opacity: v.interpolate({ inputRange: [0, 0.02, 1], outputRange: [0, 1, 1] }),
                  transform: [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: [0, w + 2] }) }] }}
              />
            </View>
          );
        })}
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { backgroundColor: LIGHT, zIndex: 100, elevation: 100 },
  panel: { position: 'absolute', top: 0 },
});
