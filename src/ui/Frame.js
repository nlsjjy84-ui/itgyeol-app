import React from 'react';
import { View, StyleSheet, Platform } from 'react-native';
import { colors } from '../theme';

// 2026-12-29: 네모난 이중 테두리·모서리 장식 대신, 둥글고 말랑한 카드(한지 파스텔).
// accent를 주면 카드 왼쪽 위에 그 색의 작은 리본 점을 단다(판마다 색 구분은 그대로).
export default function Frame({ children, style, tone = 'light', accent }) {
  const dark = tone === 'dark';
  return (
    <View
      style={[
        styles.card,
        { backgroundColor: dark ? colors.night : colors.paper, borderColor: dark ? colors.nightSoft : colors.borderSoft },
        style,
      ]}
    >
      {accent ? <View pointerEvents="none" style={[styles.dot, { backgroundColor: accent }]} /> : null}
      <View style={styles.content}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderRadius: 26,
    ...(Platform.OS === 'web'
      ? { boxShadow: '0 8px 22px rgba(120,80,50,0.10)' }
      : { shadowColor: '#7a5032', shadowOpacity: 0.1, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 3 }),
  },
  content: { padding: 16 },
  dot: { position: 'absolute', top: 14, right: 16, width: 10, height: 10, borderRadius: 14, opacity: 0.9 },
});
