import React, { useState } from 'react';
import { View, StyleSheet, Pressable, SafeAreaView } from 'react-native';
import Text from '../ui/Text';
import { colors } from '../theme';
import { t } from '../i18n';
import LangToggle from '../ui/LangToggle';
import { sensesSupported, setConsent } from '../utils/senses';

// 2026-12-29: 카메라·마이크 동의를 첫 판에 들어갈 때 따로 묻지 않고, 시작 동의 한 장에서 같이 고른다(놀이 직전에 창이 또 뜨지 않게).
function Pick({ on, onPress, title, desc }) {
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={onPress} style={[styles.pick, on && styles.pickOn]}>
      <View style={[styles.box, on && styles.boxOn]}>{on ? <Text style={styles.tick}>✓</Text> : null}</View>
      <View style={{ flex: 1 }}>
        <Text style={styles.pickTitle}>{title}</Text>
        <Text style={styles.pickDesc}>{desc}</Text>
      </View>
    </Pressable>
  );
}

export default function ConsentScreen({ onAgree }) {
  const can = sensesSupported();
  const [cam, setCam] = useState(true);
  const [mic, setMic] = useState(true);
  const agree = () => {
    if (can) setConsent({ camera: cam, mic });
    onAgree();
  };
  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.card}>
        <LangToggle style={{ alignSelf: 'flex-end', marginBottom: 6 }} />
        <Text style={styles.title}>{t('시작하기 전에')}</Text>
        <Text style={styles.body}>
          {t('이 앱은 놀이 기록(어떤 놀이를 했는지, 만든 모양)만 이 기기에 남겨요. 이름이나 연락처 같은 개인 정보는 모으지 않아요.')}
        </Text>
        <Text style={styles.body}>{t('내 작품을 전시할지는 결과 화면에서 작품마다 직접 골라요. 고르지 않으면 전시되지 않아요.')}</Text>
        {can ? (
          <>
            <Text style={styles.body}>{t('몸짓과 표정, 감탄사를 작품에 담을까요?')}</Text>
            <Pick on={cam} onPress={() => setCam((v) => !v)} title={t('카메라 — 몸짓과 표정')} desc={t('반응이 가장 큰 순간을 몇 장 찍어 두었다가 마지막에 깜짝 선물로 보여 드려요. 녹화하지 않고, 저장하지 않으면 사라져요.')} />
            <Pick on={mic} onPress={() => setMic((v) => !v)} title={t('마이크 — 감탄사')} desc={t('짧게 터지는 소리의 횟수만 세요. 녹음하지 않아요.')} />
            <Text style={styles.note}>{t('나중에 오른쪽 위 「몸짓·표정 담기」에서 언제든 바꿀 수 있어요.')}</Text>
          </>
        ) : null}
        <Text style={styles.body}>{t('동의하시면 체험을 시작할 수 있어요.')}</Text>
        <Pressable style={styles.btn} onPress={agree}>
          <Text style={styles.btnText}>{t('동의하고 시작하기')}</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  card: {
    backgroundColor: colors.paper,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 24,
    width: '100%',
  },
  title: { fontSize: 19, fontWeight: '700', color: colors.ink, marginBottom: 14 },
  body: { fontSize: 13.5, lineHeight: 21, color: colors.ink, marginBottom: 12 },
  strong: { fontWeight: '700', color: colors.accentDeep },
  btn: {
    marginTop: 10,
    backgroundColor: colors.accent,
    borderRadius: 16,
    paddingVertical: 14,
    alignItems: 'center',
  },
  btnText: { color: '#fff', fontWeight: '700' },
  pick: { flexDirection: 'row', gap: 10, borderWidth: 1, borderColor: colors.border, borderRadius: 12, padding: 12, marginBottom: 8 },
  pickOn: { borderColor: colors.accent },
  box: { width: 22, height: 22, borderRadius: 14, borderWidth: 2, borderColor: colors.border, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  boxOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  tick: { color: '#fff', fontWeight: '900', fontSize: 13 },
  pickTitle: { fontSize: 14, fontWeight: '700', color: colors.ink },
  pickDesc: { fontSize: 12.5, lineHeight: 18, color: colors.ink, opacity: 0.8, marginTop: 2 },
  note: { fontSize: 12, color: colors.ink, opacity: 0.7, marginBottom: 12, marginTop: 2 },
});
