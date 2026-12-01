import React from 'react';
import { View } from 'react-native';
import Feather from 'react-native-vector-icons/Feather';
import type { Course } from '../api/types';
import { useColors } from '../theme';
import { CoverArt, PressScale, Pill, ProgressBar, Txt } from './ui';
import { levelLabel, priceLabel, ratingOf, isFree } from '../utils/format';

/** Big carousel card (Popular now). */
export function CourseTile({ course, onPress, width = 240 }: { course: Course; onPress: () => void; width?: number }) {
  const c = useColors();
  const r = ratingOf(course);
  return (
    <PressScale onPress={onPress} style={{ width }}>
      <View style={{ borderRadius: 22, borderWidth: 1, borderColor: c.line, backgroundColor: c.raised, overflow: 'hidden', elevation: 3, shadowColor: c.shadow, shadowOpacity: 0.14, shadowRadius: 14, shadowOffset: { width: 0, height: 8 } }}>
        <CoverArt seed={course.title + (course.category ?? '')} fill size={width} height={120} r={0} />
        <View style={{ position: 'absolute', top: 10, left: 10 }}><Pill tone={isFree(course) ? 'accent' : 'neutral'} label={priceLabel(course)} /></View>
        <View style={{ padding: 14 }}>
          {course.category ? <Txt w={700} size={11} color={c.dark ? c.accent : c.brand3} style={{ textTransform: 'uppercase', letterSpacing: 1 }}>{course.category}</Txt> : null}
          <Txt w={700} size={16} lines={2} style={{ marginTop: 4, minHeight: 42 }}>{course.title}</Txt>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 8, gap: 10 }}>
            <Txt muted size={12} lines={1} style={{ flex: 1 }}>{course.instructor_name ?? ''}</Txt>
            {r && <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}><Feather name="star" size={12} color={c.warning} /><Txt w={700} size={12}>{r}</Txt></View>}
          </View>
        </View>
      </View>
    </PressScale>
  );
}

/** Compact list row (All courses / search results / teacher lists). */
export function CourseRow({ course, onPress, right, progress }: { course: Course; onPress: () => void; right?: React.ReactNode; progress?: number }) {
  const c = useColors();
  const r = ratingOf(course);
  return (
    <PressScale onPress={onPress}>
      <View style={{ flexDirection: 'row', gap: 12, padding: 10, borderRadius: 20, borderWidth: 1, borderColor: c.line, backgroundColor: c.raised, marginBottom: 10 }}>
        <CoverArt seed={course.title + (course.category ?? '')} size={78} r={14} />
        <View style={{ flex: 1, justifyContent: 'center' }}>
          <Txt w={700} size={15} lines={2}>{course.title}</Txt>
          <Txt muted size={12} lines={1} style={{ marginTop: 2 }}>
            {[course.instructor_name, levelLabel(course.difficulty)].filter(Boolean).join(' · ')}
          </Txt>
          {progress !== undefined ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 }}>
              <ProgressBar value={progress} height={6} style={{ flex: 1 }} />
              <Txt w={700} size={12}>{Math.round(progress)}%</Txt>
            </View>
          ) : (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 6 }}>
              <Txt w={800} size={13} color={isFree(course) ? c.success : c.text}>{priceLabel(course)}</Txt>
              {r && <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}><Feather name="star" size={12} color={c.warning} /><Txt w={600} size={12} muted>{r}</Txt></View>}
            </View>
          )}
        </View>
        {right}
      </View>
    </PressScale>
  );
}
