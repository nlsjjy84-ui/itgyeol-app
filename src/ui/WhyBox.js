// 「왜 여기 있나요?」 — 화면·기능마다 무엇을 하는 곳이고 왜 필요한지 한두 줄로 알려 준다.
import React from 'react';
import { View, StyleSheet } from 'react-native';
import Text from './Text';
import { t } from '../i18n';

export default function WhyBox({ text, style, testID = 'why-box' }) {
  return (
    <View style={[st.box, style]} testID={testID}>
      <Text style={st.q}>{t('왜 여기 있나요?')}</Text>
      <Text style={st.a}>{text}</Text>
    </View>
  );
}

const st = StyleSheet.create({
  // 2026-12-29: 파스텔 꿀빛 말풍선
  box: { backgroundColor: '#fff3d9', borderRadius: 20, padding: 14, borderLeftWidth: 0, gap: 3 },
  q: { fontSize: 13, fontWeight: '800', color: '#c98a1c' },
  a: { fontSize: 14, color: '#3b2f2a', lineHeight: 21 },
});
