import React from 'react';
import { View, StyleSheet, Image } from 'react-native';
import Svg, { Path, Rect, Circle } from 'react-native-svg';
import Text from './Text';
import { colors } from '../theme';
import { t as i18nT } from '../i18n';

// 놀이 말(조각) — 동그라미 대신 전통 소품 모양을 쓴다.
// shape: 'seal'(네모 도장) | 'flag'(깃발) | 'tile'(활자 조각) | 'coin'(엽전)
// 번호나 글자(label)를 가운데에 먹으로 쓴다.
// 2026-12-29: 'face' — 번호 동그라미 대신 풍이·결이 얼굴 말(파스텔 동그라미 + 얼굴 + 모서리 번호표).
// 번호가 홀수면 풍이, 짝수면 결이. 바탕색도 번호마다 돌아가며 바뀐다.
const FACE_IMG = [require('../../assets/characters/pung_badge.png'), require('../../assets/characters/gyeol_badge.png')];
const FACE_BG = () => [colors.pink, colors.sky, colors.honey, colors.mint, colors.lilac].filter(Boolean);
export function FacePiece({ size = 44, label, ring, selected, style }) {
  const n = Number(label);
  const idx = Number.isFinite(n) ? n - 1 : 0;
  const bgs = FACE_BG();
  const bg = bgs.length ? bgs[((idx % bgs.length) + bgs.length) % bgs.length] : colors.accentSoft;
  const tag = Math.max(16, Math.round(size * 0.42));
  return (
    <View style={[{ width: size, height: size }, style]}>
      <View
        style={{
          width: size, height: size, borderRadius: size / 2, backgroundColor: bg, overflow: 'hidden',
          alignItems: 'center', justifyContent: 'flex-end',
          borderWidth: selected ? 3.5 : 2.5, borderColor: selected ? colors.green : ring || colors.paper,
        }}
      >
        <Image source={FACE_IMG[((idx % 2) + 2) % 2]} style={{ width: size * 0.92, height: size * 0.92 }} resizeMode="contain" />
      </View>
      {label !== undefined && label !== null ? (
        <View style={{ position: 'absolute', right: -tag * 0.22, bottom: -tag * 0.18, minWidth: tag, height: tag, borderRadius: tag / 2,
          backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3, borderWidth: 1.5, borderColor: colors.paper }}>
          <Text style={{ color: colors.baek, fontSize: Math.round(tag * 0.62), fontWeight: '700', lineHeight: Math.round(tag * 0.8) }}>{i18nT(String(label))}</Text>
        </View>
      ) : null}
    </View>
  );
}

export default function Piece({ shape = 'seal', size = 40, label, color = colors.accent, textColor, selected, style }) {
  if (shape === 'face') return <FacePiece size={size} label={label} ring={color} selected={selected} style={style} />;
  const tc = textColor || (shape === 'tile' ? colors.ink : colors.baek);
  const fs = Math.round(size * 0.46);
  return (
    <View style={[{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }, style]}>
      {shape === 'flag' ? (
        <Svg width={size} height={size} viewBox="0 0 40 40" style={StyleSheet.absoluteFill}>
          <Rect x="6" y="2" width="2.6" height="37" fill={colors.ink} />
          <Path d="M8.6 4 L36 4 L30 12 L36 20 L8.6 20 Z" fill={color} stroke={colors.ink} strokeWidth="1.2" />
        </Svg>
      ) : shape === 'coin' ? (
        <Svg width={size} height={size} viewBox="0 0 40 40" style={StyleSheet.absoluteFill}>
          <Circle cx="20" cy="20" r="18" fill={colors.gold} stroke={colors.ink} strokeWidth="1.5" />
          <Rect x="14" y="14" width="12" height="12" fill={colors.paper} stroke={colors.ink} strokeWidth="1.5" />
        </Svg>
      ) : (
        <View
          style={[
            styles.sq,
            {
              width: size,
              height: size,
              backgroundColor: shape === 'tile' ? colors.paper : color,
              // 2026-12-29: 사탕 같은 말 — 흰 테두리 + 둥근 모서리
              borderColor: shape === 'tile' ? colors.border : '#ffffff',
              borderWidth: shape === 'tile' ? 2 : 2.5,
              borderRadius: Math.round(size * 0.3),
              transform: [{ rotate: shape === 'seal' ? '-3deg' : '0deg' }],
            },
            selected && { borderColor: colors.hwang, borderWidth: 3 },
          ]}
        />
      )}
      {label !== undefined && label !== null && shape !== 'coin' ? (
        <Text
          brush={shape === 'seal'}
          style={{
            color: tc,
            fontSize: fs,
            fontWeight: '700',
            marginLeft: shape === 'flag' ? size * 0.12 : 0,
            marginTop: shape === 'flag' ? -size * 0.2 : 0,
          }}
        >
          {i18nT(label)}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({ sq: { position: 'absolute', borderRadius: 10 } });
