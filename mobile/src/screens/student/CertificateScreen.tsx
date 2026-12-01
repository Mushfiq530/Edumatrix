import React from 'react';
import { Share, View } from 'react-native';
import Feather from 'react-native-vector-icons/Feather';
import { Certificates } from '../../api/endpoints';
import type { Certificate } from '../../api/types';
import { useApi } from '../../hooks/useApi';
import { Button, DataView, Eyebrow, FadeIn, Hero, LogoMark, Screen, Skeleton, Txt } from '../../components/ui';
import { useT } from '../../i18n';
import { useColors } from '../../theme';
import { shortDate } from '../../utils/format';

// Issued by the server on first view (only for a completed course) and shown straight from the
// API - nothing is stored on the phone (ADR-006). The PDF is GET /api/certificates/:courseId/pdf;
// for now the app shares the verification code, which anyone can check without an account.
export default function CertificateScreen({ route }: any) {
  const t = useT();
  const c = useColors();
  const state = useApi(() => Certificates.get(route.params.courseId), [route.params.courseId]);
  return (
    <Screen>
      <DataView state={state} skeleton={<Skeleton height={420} r={28} />}>
        {(ce: Certificate) => (
          <FadeIn>
            <Hero style={{ paddingVertical: 30 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <LogoMark size={10} onDark />
                <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center' }}>
                  <Feather name="award" size={26} color={c.accentInk} />
                </View>
              </View>
              <View style={{ marginTop: 22 }}><Eyebrow color={c.accent}>{t('certOfCompletion')}</Eyebrow></View>
              <Txt size={14} color={c.heroMuted} style={{ marginTop: 18 }}>{t('certifies')}</Txt>
              <Txt w={800} size={28} color={c.heroText} style={{ marginTop: 4 }}>{ce.student_name}</Txt>
              <Txt size={14} color={c.heroMuted} style={{ marginTop: 10 }}>{t('completedCourse')}</Txt>
              <Txt w={700} size={20} color={c.heroText} style={{ marginTop: 4 }}>{ce.course_title}</Txt>
              <View style={{ height: 1, backgroundColor: 'rgba(200,236,88,0.3)', marginVertical: 22 }} />
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <View><Txt size={11} color={c.heroMuted}>{t('instructor')}</Txt><Txt w={700} size={14} color={c.heroText}>{ce.instructor_name}</Txt></View>
                <View style={{ alignItems: 'flex-end' }}><Txt size={11} color={c.heroMuted}>{t('completedOn')}</Txt><Txt w={700} size={14} color={c.heroText}>{shortDate(ce.completed_at)}</Txt></View>
              </View>
              <View style={{ marginTop: 18, padding: 12, borderRadius: 14, backgroundColor: 'rgba(200,236,88,0.12)', borderWidth: 1, borderColor: 'rgba(200,236,88,0.35)' }}>
                <Txt size={11} color={c.heroMuted}>{t('verifyCode')}</Txt>
                <Txt w={800} size={17} color={c.accent} style={{ letterSpacing: 1.5 }}>{ce.code}</Txt>
              </View>
            </Hero>
            <Button title={t('shareCert')} icon="share-2" onPress={() => Share.share({
              message: `I completed "${ce.course_title}" on EduMatrix. Verify my certificate: ${ce.code}`,
            })} />
          </FadeIn>
        )}
      </DataView>
    </Screen>
  );
}
