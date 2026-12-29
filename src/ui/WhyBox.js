// 「왜 여기 있나요?」 — 화면·기능마다 무엇을 하는 곳이고 왜 필요한지 한두 줄로 알려 준다.
import React, { useState } from 'react';
import { View, StyleSheet, Pressable } from 'react-native';
import Text from './Text';
import { t } from '../i18n';

// 2026-12-29: 처음엔 작은 「? 왜 여기 있나요?」 단추로 접어 둔다 — 누르면 펼친다(글을 줄여 놀이판이 위로 오게).
export default function WhyBox({ text, style, testID = 'why-box', open: startOpen = false }) {
  const [open, setOpen] = useState(startOpen);
  if (!open) {
    return (
      <Pressable testID={testID} accessibilityRole="button" onPress={() => setOpen(true)} style={[st.chip, style, st.chipFix]}>
        <Text style={st.chipTxt}>? {t('왜 여기 있나요?')}</Text>
      </Pressable>
    );
  }
  return (
    <Pressable testID={testID} onPress={() => setOpen(false)} style={[st.box, style]}>
      <Text style={st.q}>{t('왜 여기 있나요?')}  ▴</Text>
      <Text style={st.a}>{text}</Text>
    </Pressable>
  );
}

const st = StyleSheet.create({
  chip: { alignSelf: 'flex-start', backgroundColor: '#fff3d9', borderRadius: 999, paddingVertical: 6, paddingHorizontal: 12 },
  chipFix: { width: undefined, flex: undefined },
  chipTxt: { fontSize: 12.5, fontWeight: '700', color: '#c98a1c' },
  // 2026-12-29: 파스텔 꿀빛 말풍선
  box: { backgroundColor: '#fff3d9', borderRadius: 20, padding: 14, borderLeftWidth: 0, gap: 3 },
  q: { fontSize: 13, fontWeight: '800', color: '#c98a1c' },
  a: { fontSize: 14, color: '#3b2f2a', lineHeight: 21 },
});
