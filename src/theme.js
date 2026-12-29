// 잇결 테마 — 백자(白磁)처럼 맑은 바탕 + 먹·오방색(청·적·황·백·흑).
// 라이트(밝은 백자)와 다크(먹색) 두 가지가 있고, 기기 설정을 따르되 직접 고를 수도 있다.
// 색 이름(키)은 그대로 두고 값만 바꾸므로 모든 화면이 한 번에 바뀐다.
import { Appearance, Platform } from 'react-native';

export const THEME_KEY = 'itgyeol_theme_v1';

// 2026-12-29 「한지 파스텔 + 복주머니 팝」(A+B): 크림 한지 바탕, 오방색을 파스텔로 — 아이·여성·외국인이 좋아하는 부드러운 화면.
// 버튼·강조색은 흰 글자가 읽히도록 파스텔보다 한 단계 진하게 둔다.
const LIGHT = {
  bg: '#fbf6ee', // 크림 한지
  paper: '#ffffff', // 카드
  border: '#eadccd',
  borderSoft: '#f4ece2',
  ink: '#3b2f2a', // 따뜻한 먹색
  muted: '#8a7a6e',
  accent: '#e5637c', // 연지 분홍(적)
  accentDeep: '#b9455d',
  accentSoft: '#fde6eb',
  night: '#3b2f2a',
  nightSoft: '#4a3c35',
  cheong: '#4fa3d1', // 하늘(청)
  jeok: '#e5637c', // 연지(적)
  hwang: '#f0b33e', // 꿀빛(황)
  baek: '#ffffff', // 백
  heuk: '#3b2f2a', // 흑
  green: '#5fb27a', // 연두(녹)
  gold: '#e0a03a',
  fiber: '#c9b8a6', // 한지 섬유 무늬 선
  onNight: '#fff8ef',
  // 파스텔 판(배경·스티커용)
  pink: '#f9d0d8',
  sky: '#cfe8f5',
  honey: '#fde7b0',
  mint: '#d4ecd5',
  lilac: '#e4d8f4',
};

const DARK = {
  bg: '#10151a',
  paper: '#1a2128',
  border: '#3a4752',
  borderSoft: '#2a343d',
  ink: '#eef1ef',
  muted: '#9aa8ae',
  accent: '#e26a5e',
  accentDeep: '#f29a90',
  accentSoft: '#3b2624',
  night: '#0a0e11',
  nightSoft: '#151b20',
  cheong: '#6aa6da',
  jeok: '#e26a5e',
  hwang: '#e2b550',
  baek: '#eef1ef',
  heuk: '#46535e',
  green: '#52b99a',
  gold: '#d6a94c',
  fiber: '#9fb0b8',
  onNight: '#f3efe6',
};

export const palettes = { light: LIGHT, dark: DARK };

function systemMode() {
  try {
    return Appearance.getColorScheme() === 'dark' ? 'dark' : 'light';
  } catch (e) {
    return 'light';
  }
}

function webPref() {
  if (Platform.OS !== 'web') return null;
  try {
    const v = window.localStorage.getItem(THEME_KEY);
    return v === 'light' || v === 'dark' ? v : null;
  } catch (e) {
    return null;
  }
}

export const colors = { ...LIGHT };
export const OBANG = [];
let currentMode = 'light';

export function getThemeMode() {
  return currentMode;
}

// 모드를 적용한다. 화면 파일들이 불러와지기 "전에" 호출해야 모든 스타일에 반영된다.
export function applyThemeMode(mode) {
  currentMode = mode === 'dark' ? 'dark' : 'light';
  Object.assign(colors, palettes[currentMode]);
  OBANG.length = 0;
  OBANG.push(colors.cheong, colors.jeok, colors.hwang, colors.baek, colors.heuk);
}

// 2026-12-29: 웹은 기기 설정과 상관없이 처음엔 밝은 한지 파스텔 — 다크는 홈 단추로 고른다
applyThemeMode(webPref() || (Platform.OS === 'web' ? 'light' : systemMode()));

// 서체 — 명조는 본문·제목, 동해독도체(붓글씨 느낌)는 큰 제목·도장 글씨에 쓴다.
// 2026-12-29: 본문은 둥근 고운돋움, 굵은 글씨·제목은 동글동글한 주아(B안) — 명조·붓글씨 대신
export const fonts = {
  serif: 'GowunDodum_400Regular',
  serifBold: 'Jua_400Regular',
  serifHeavy: 'Jua_400Regular',
  brush: 'Jua_400Regular',
  classic: 'NanumMyeongjo_700Bold', // 유물 이름표 등 옛 느낌이 필요할 때만
};
