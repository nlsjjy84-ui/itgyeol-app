import React from 'react';
import { View, StyleSheet, Pressable } from 'react-native';
import Text from './Text';
import { colors, fonts } from '../theme';
import { play } from '../utils/sound';
import { t } from '../i18n';

// 3분 둘러보기 — 처음 온 사람(면접관·전시 관람객)이 질문·그림책을 건너뛰고
// 놀이 한 판 → 예시 작품 → 전통 자료실 순서로 핵심만 빠르게 보게 한다.
// 순서를 정해 줄 뿐 점수·순위는 없다.
export function QuickTourStart({ onStart }) {
  return (
    <Pressable
      onPress={() => { play('tap'); onStart(); }}
      style={({ pressed }) => [st.start, pressed && { opacity: 0.85 }]}
      accessibilityRole="button"
    >
      <Text style={st.startKicker}>{t('처음이라면')}</Text>
      <Text style={st.startTitle}>{t('3분 둘러보기')} →</Text>
      <Text style={st.startSub}>{t('이야기 영상을 건너뛰고 놀이 한 판, 첫 유물 보따리, 나의 박물관을 차례로 봐요.')}</Text>
    </Pressable>
  );
}

// boardsAbove: 넓은 화면의 홈에서는 놀이 판이 이 칸보다 위에 있다
export function QuickTourCard({ navigation, onClose, style, boardsAbove }) {
  const steps = [
    { n: '1', title: t('놀이 한 판'), sub: t('전래놀이 하나를 짧게 해 봐요'), go: () => navigation.navigate('Play') },
    { n: '2', title: t('첫 유물 보따리'), sub: t('처음 주는 보따리를 열어 진짜 박물관 유물을 받아요'), go: () => navigation.navigate('Pack') },
    { n: '3', title: t('나의 박물관'), sub: t('받은 유물을 전시하고, 그 쓰임과 뜻으로 오늘의 물건을 만들어요'), go: () => navigation.navigate('Museum') },
  ];
  return (
    <View style={[st.card, style]}>
      <View style={st.head}>
        <Text style={st.title}>{t('3분 둘러보기')}</Text>
        <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('닫기')}>
          <Text style={st.close}>×</Text>
        </Pressable>
      </View>
      {steps.map((s) => (
        <Pressable
          key={s.n}
          onPress={() => { play('tap'); s.go(); }}
          style={({ pressed }) => [st.step, pressed && { opacity: 0.8 }]}
          accessibilityRole="button"
        >
          <View style={st.num}><Text style={st.numTxt}>{s.n}</Text></View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={st.stepTitle}>{s.title}</Text>
            <Text style={st.stepSub}>{s.sub}</Text>
          </View>
          <Text style={st.arrow}>›</Text>
        </Pressable>
      ))}
      <Text style={st.note}>{boardsAbove ? t('다 보고 나면 위 여섯 개의 판에서 마음대로 골라 놀아요.') : t('다 보고 나면 아래 여섯 개의 판에서 마음대로 골라 놀아요.')}</Text>
    </View>
  );
}

const st = StyleSheet.create({
  start: { borderRadius: 14, borderWidth: 1.5, borderColor: colors.accent, backgroundColor: colors.accentSoft, padding: 14, gap: 4, marginBottom: 14 },
  startKicker: { fontSize: 11, fontWeight: '800', letterSpacing: 1, color: colors.accent },
  startTitle: { fontSize: 18, color: colors.ink, fontFamily: fonts.serifBold },
  startSub: { fontSize: 13, color: colors.muted, lineHeight: 19 },
  card: { borderRadius: 14, borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.paper, padding: 14, gap: 8, marginTop: 14 },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: 18, color: colors.ink, fontFamily: fonts.serifBold },
  close: { fontSize: 22, color: colors.muted, paddingHorizontal: 4 },
  step: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 10, borderRadius: 14, backgroundColor: colors.accentSoft },
  num: { width: 26, height: 26, borderRadius: 10, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  numTxt: { color: '#fff', fontWeight: '800', fontSize: 13 },
  stepTitle: { fontSize: 15, color: colors.ink, fontFamily: fonts.serifBold },
  stepSub: { fontSize: 12.5, color: colors.muted, lineHeight: 17 },
  arrow: { fontSize: 22, color: colors.accent },
  note: { fontSize: 12, color: colors.muted, lineHeight: 17 },
});
