import React, { useMemo, useRef, useState } from 'react';
import { View, StyleSheet, Pressable, TextInput } from 'react-native';
import Text from '../ui/Text';
import SealButton from '../ui/SealButton';
import { colors } from '../theme';
import { play } from '../utils/sound';
import { t as i18nT } from '../i18n';
import { CHO, JUNG, JONG, compose, judgePrint, INK_ZONE, PRESS_ZONE, parseWord, wordOf, MAX_LETTERS, sealRows, SIZES_PUN, suggestSize, COIN_100_MM, STAMP_FONTS, canLongFirst, longLayout } from '../utils/stamp';
import { useFonts } from 'expo-font';
import { SongMyung_400Regular } from '@expo-google-fonts/song-myung';
import { BlackHanSans_400Regular } from '@expo-google-fonts/black-han-sans';
import { stampPrice, comma } from '../utils/order';
import TakeHome from './TakeHome';
import { useJourney } from '../context/JourneyContext';
import { useNavigation } from '@react-navigation/native';

// 2026-12-29 「내 도장 만들어 찍기」
// ① 자음·모음(·받침)을 골라 내 글자를 짓는다 → 도장에는 거울 글자로 새겨진다
// ② 인주를 꾹 눌러 먹을 묻힌다(너무 적으면 흐리고, 너무 많으면 번진다)
// ③ 종이를 꾹 눌러 찍는다(너무 약하면 연하고, 너무 오래 누르면 뭉개진다)
// 찍힌 자국은 먹·힘·우연에 따라 사람마다 다르게 나온다 — 그대로 「나만의 낙관 도장」 굿즈가 된다.

const SEAL = '#d6455a'; // 인주 빛
const FILL_MS = 1600; // 꾹 누르면 이만큼 지나 가득(1.0)
const MAX = 1.3;

function useHold(onRelease) {
  const [v, setV] = useState(0);
  const t0 = useRef(0);
  const raf = useRef(null);
  const holding = useRef(false);
  const loop = () => {
    if (!holding.current) return;
    const x = Math.min(MAX, (Date.now() - t0.current) / FILL_MS);
    setV(x);
    raf.current = requestAnimationFrame(loop);
  };
  return {
    v,
    reset: () => setV(0),
    onPressIn: () => {
      holding.current = true;
      t0.current = Date.now();
      setV(0);
      raf.current = requestAnimationFrame(loop);
    },
    onPressOut: () => {
      if (!holding.current) return;
      holding.current = false;
      if (raf.current) cancelAnimationFrame(raf.current);
      const x = Math.min(MAX, (Date.now() - t0.current) / FILL_MS);
      setV(x);
      onRelease && onRelease(x);
    },
  };
}

function Gauge({ v, zone, label }) {
  const pct = (x) => `${Math.max(0, Math.min(100, (x / MAX) * 100))}%`;
  return (
    <View style={st.gWrap}>
      <Text style={st.gLabel}>{label}</Text>
      <View style={st.gTrack}>
        <View style={[st.gZone, { left: pct(zone[0]), width: `${((zone[1] - zone[0]) / MAX) * 100}%` }]} />
        <View style={[st.gFill, { width: pct(v) }]} />
      </View>
      <Text style={st.gHint}>{i18nT('초록 칸에서 손을 떼요')}</Text>
    </View>
  );
}

function Row({ items, value, onPick, wide }) {
  return (
    <View style={st.row}>
      {items.map(([g, code]) => (
        <Pressable key={g + code} onPress={() => { play('tap'); onPick(code); }} style={[st.jamo, wide && st.jamoWide, value === code && st.jamoOn]}>
          <Text style={[st.jamoTxt, value === code && { color: '#fff' }]}>{g === '없음' ? i18nT('없음') : g}</Text>
        </Pressable>
      ))}
    </View>
  );
}

// 글씨체 → 실제 서체(명조·붓글씨·둥근 글씨는 앱 시작 때 이미 불러옴, 송명·고딕은 이 놀이를 열 때만 불러온다)
// scale: 서체마다 글자 몸집이 달라서 같은 칸에 비슷한 크기로 보이게 맞춘다
const FONT = {
  round: { family: 'Jua_400Regular', label: '둥근 글씨', scale: 1 },
  myeongjo: { family: 'NanumMyeongjo_800ExtraBold', label: '명조', scale: 0.95 },
  song: { family: 'SongMyung_400Regular', label: '옛 활자', scale: 0.98 },
  brush: { family: 'EastSeaDokdo_400Regular', label: '붓글씨', scale: 1.3 },
  gothic: { family: 'BlackHanSans_400Regular', label: '굵은 고딕', scale: 0.95 },
};

// 도장 글자 묶음: 가로(row)는 줄을 위→아래로, 세로(col)는 기둥을 오른쪽→왼쪽으로(옛 낙관 읽는 순서)
const BOX = { 5: 100, 6: 108, 7: 118, 8: 130, 9: 141, 10: 152 }; // 화면 속 도장 크기(px, 푼별) — 실제로 크면 화면에서도 크게
function Glyphs({ groups, layout, box, style, font = 'round', long = null }) {
  const f = FONT[font] || FONT.round;
  if (long) {
    // 첫 글자 길게: 세로 배치면 오른쪽 첫 기둥을 위아래로 길게, 가로 배치면 맨 윗줄을 좌우로 길게
    const inner = box * 0.8;
    const lines = long.rest.length + 1; // 긴 줄 + 나머지 줄
    const sz = Math.floor(Math.min(inner / long.span, inner / lines / (layout === 'col' ? 1 : 1.15)) * f.scale);
    const lh = Math.round(sz * (layout === 'col' ? 1.08 : 1.15));
    const t = (c, extra) => <Text style={[style, { fontSize: sz, lineHeight: lh, fontFamily: f.family }, extra]}>{c}</Text>;
    if (layout === 'col') {
      return (
        <View style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: sz * 0.12 }}>
          <View style={{ height: lh * long.span, justifyContent: 'center' }}>{t(long.long, { transform: [{ scaleY: long.span * 0.92 }] })}</View>
          {long.rest.map((g, i) => (
            <View key={i} style={{ alignItems: 'center' }}>{Array.from(g).map((c, j) => <View key={j}>{t(c)}</View>)}</View>
          ))}
        </View>
      );
    }
    return (
      <View style={{ alignItems: 'center' }}>
        <View style={{ width: sz * long.span, alignItems: 'center' }}>{t(long.long, { transform: [{ scaleX: long.span * 0.92 }] })}</View>
        {long.rest.map((g, i) => <View key={i}>{t(g)}</View>)}
      </View>
    );
  }
  const inner = box * 0.8;
  const most = Math.max(1, ...groups.map((g) => Array.from(g).length));
  const k = Math.max(1, groups.length);
  const size = Math.floor((layout === 'col' ? Math.min(inner / most / 1.12, inner / k) : Math.min(inner / most, inner / k / 1.15)) * f.scale);
  const lh = Math.round(size * (layout === 'col' ? 1.08 : 1.15));
  if (layout === 'col') {
    return (
      <View style={{ flexDirection: 'row-reverse', alignItems: 'flex-start', gap: size * 0.08 }}>
        {groups.map((g, i) => (
          <View key={i} style={{ alignItems: 'center' }}>
            {Array.from(g).map((c, j) => <Text key={j} style={[style, { fontSize: size, lineHeight: lh, fontFamily: f.family }]}>{c}</Text>)}
          </View>
        ))}
      </View>
    );
  }
  return (
    <View style={{ alignItems: 'center' }}>
      {groups.map((g, i) => <Text key={i} style={[style, { fontSize: size, lineHeight: lh, fontFamily: f.family }]}>{g}</Text>)}
    </View>
  );
}

// 크기 비교: 크기마다 찍힌 모양과 100원 동전(지름 24mm)을 같은 비율로 — 「이 크기면 이 정도」
const MM = 1.85; // 화면 px / 실제 mm (모두 같은 비율이라 서로 크기 비교가 정확하다)
function SizeCompare({ groups, layout, round, sizes, value, rec, onPick, font, long }) {
  return (
    <View style={st.cmpWrap} testID="stamp-size-compare">
      <Text style={st.cmpTitle}>{i18nT('크기 비교 — 100원 동전(지름 24mm)과 같은 비율이에요')}</Text>
      <View style={st.cmpRow}>
        <View style={st.cmpItem}>
          <View style={[st.coin, { width: COIN_100_MM * MM, height: COIN_100_MM * MM, borderRadius: (COIN_100_MM * MM) / 2 }]}>
            <Text style={st.coinTxt}>100</Text>
          </View>
          <Text style={st.cmpLab}>{i18nT('100원 동전')}</Text>
          <Text style={st.cmpMm}>24mm</Text>
        </View>
        {sizes.map((p) => {
          const px = p * 3 * MM;
          const on = p === value;
          return (
            <Pressable key={p} onPress={() => { play('tap'); onPick(p); }} style={st.cmpItem} accessibilityLabel={i18nT('{p0}푼', { p0: p })}>
              <View style={[st.cmpPrint, { width: px, height: px, borderRadius: round ? px / 2 : px * 0.14, borderWidth: Math.max(2, px * 0.05) }, on && st.cmpOn]}>
                <Glyphs groups={groups} layout={layout} box={px * 0.92} style={st.cmpGlyph} font={font} long={long} />
              </View>
              <Text style={[st.cmpLab, on && { color: colors.accentDeep, fontWeight: '800' }]}>{i18nT('{p0}푼', { p0: p })}{p === rec ? ' ★' : ''}</Text>
              <Text style={st.cmpMm}>{`${p * 3}mm`}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export default function StampPlay({ onDone }) {
  const [step, setStep] = useState('carve'); // carve | ink | press | result
  // 2026-12-29 넓힘: 한글 11,172자 · 1~3글자 · 네모/동그라미 — 직접 써도 되고 자모를 골라도 된다
  const [letters, setLetters] = useState([{ cho: 18, jung: 0, jong: 4 }]); // 「한」
  const [active, setActive] = useState(0); // 지금 고치는 글자
  const [typed, setTyped] = useState('한');
  const [shape, setShape] = useState('square'); // square | round
  const [layout, setLayout] = useState('row'); // row(가로) | col(세로, 옛 낙관)
  const [pickedSize, setPickedSize] = useState(null); // null이면 글자 수에 맞춘 추천 크기
  const [font, setFont] = useState('round'); // 글씨체는 사용자가 고른다
  const [longFirst, setLongFirst] = useState(false); // 3·5·7자: 첫 글자(성) 길게
  useFonts({ SongMyung_400Regular, BlackHanSans_400Regular });
  const [ink, setInk] = useState(0);
  const [result, setResult] = useState(null);
  const [ordering, setOrdering] = useState(false); // 「이 도장 그대로 굿즈로 받기」를 펼쳤는지
  const { exhibit, setExhibit } = useJourney();
  const navigation = useNavigation();
  const mistakes = useRef(0);
  const seed = useRef(Math.random());
  const glyph = wordOf(letters) || '한';
  const cur = letters[Math.min(active, letters.length - 1)];
  const setLetter = (field, code) => {
    const next = letters.map((l, i) => (i === Math.min(active, letters.length - 1) ? { ...l, [field]: code } : l));
    setLetters(next);
    setTyped(wordOf(next));
  };
  const onType = (v) => {
    setTyped(v);
    const L = parseWord(v);
    if (L.length) {
      setLetters(L);
      setActive((a) => Math.min(a, L.length - 1));
    }
  };
  const addLetter = () => {
    if (letters.length >= MAX_LETTERS) return;
    const next = [...letters, { cho: 11, jung: 0, jong: 0 }]; // 새 글자는 「아」부터
    setLetters(next);
    setActive(next.length - 1);
    setTyped(wordOf(next));
  };
  const removeLetter = () => {
    if (letters.length <= 1) return;
    const i = Math.min(active, letters.length - 1);
    const next = letters.filter((_, k) => k !== i);
    setLetters(next);
    setActive(Math.max(0, i - 1));
    setTyped(wordOf(next));
  };
  const nameLen = Array.from(glyph).length;
  const sealWord = glyph;
  const n = Array.from(sealWord).length;
  const groups = sealRows(sealWord);
  const long = longFirst && canLongFirst(n) ? longLayout(sealWord) : null;
  const recSize = suggestSize(n);
  const sizePun = pickedSize || recSize;
  const box = BOX[sizePun] || 118;
  const price = stampPrice(sizePun);
  const round = shape === 'round';

  const inkHold = useHold((x) => {
    setInk(x);
    play('tap');
    setStep('press');
  });
  const pressHold = useHold((x) => {
    const r = judgePrint(ink, x);
    seed.current = Math.random();
    setResult({ ...r, ink, press: x });
    setStep('result');
    if (r.ok) {
      setOrdering(false);
      play('stamp');
      onDone && onDone({ mistakes: mistakes.current, glyph: sealWord, shape, layout, sizePun, font, clarity: r.clarity });
    } else {
      mistakes.current += 1;
      play('fail');
    }
  });

  // 찍힌 자국의 빈 점(먹이 안 묻은 자리) — 먹·힘에 따라 수가 달라지고, 자리는 매번 다르다
  const specks = useMemo(() => {
    if (!result) return [];
    let s = Math.floor(seed.current * 2147483646) + 1;
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const n = Math.round(6 + (1 - result.clarity) * 40 + (result.why === 'faint' ? 30 : 0));
    return Array.from({ length: n }, () => ({ x: rnd() * 100, y: rnd() * 100, r: 2 + rnd() * 5 }));
  }, [result]);

  const why = result && result.why;
  // 주문 번호용 이름: 글자 + 이번에 찍힌 자국(우연 값) — 같은 자국이면 같은 주문으로 묶인다
  const code = result && result.ok ? `stamp-${Array.from(sealWord).map((c) => c.charCodeAt(0).toString(16)).join('')}-${shape}-${layout}-${sizePun}p-${font}${long ? '-L' : ''}-${Math.floor(seed.current * 1e6)}` : null;
  const msg = !result ? '' : result.ok
    ? i18nT('세상에 하나뿐인 내 도장 자국이에요! 이 모양 그대로 낙관 도장 굿즈로 만들 수 있어요.')
    : why === 'faint' ? i18nT('먹이 모자라 흐리게 찍혔어요. 인주를 조금 더 오래 눌러 봐요.')
    : why === 'blot' ? i18nT('먹이 너무 많아 번졌어요. 인주를 조금 짧게 눌러 봐요.')
    : why === 'light' ? i18nT('너무 살짝 눌러 연하게 찍혔어요. 종이를 조금 더 꾹 눌러 봐요.')
    : i18nT('너무 오래 눌러 글자가 뭉개졌어요. 조금 짧게 눌러 봐요.');

  return (
    <View style={st.wrap}>
      {/* 도장(거울 글자)과 종이 */}
      <View style={st.stage}>
        <View style={st.sealCol}>
          <Text style={st.cap}>{i18nT('내 도장 (거울 글자)')}</Text>
          <View style={[st.seal, { width: box, height: box, borderRadius: round ? box / 2 : 22 }, step === 'press' && { borderColor: SEAL }]}>
            <View style={{ transform: [{ scaleX: -1 }] }}>
              <Glyphs groups={groups} layout={layout} box={box} style={st.sealGlyph} font={font} long={long} />
            </View>
            {ink > 0 && step !== 'carve' ? <View style={[st.inked, { opacity: Math.min(0.55, ink * 0.5) }]} /> : null}
          </View>
        </View>
        <View style={st.sealCol}>
          <Text style={st.cap}>{i18nT('종이에 찍힌 모양')}</Text>
          <View style={[st.paper, { width: box + 10, height: box + 10 }]}>
            {result ? (
              <View style={[st.print, { width: box - 14, height: box - 14, borderRadius: round ? (box - 14) / 2 : 16 }, {
                opacity: Math.max(0.25, Math.min(1, 0.35 + result.clarity * 0.65)),
                transform: [{ rotate: `${(seed.current - 0.5) * 8}deg` }, { scale: result.why === 'smudge' || result.why === 'blot' ? 1.06 : 1 }],
              }]}>
                <Glyphs groups={groups} layout={layout} box={box - 14} font={font} long={long} style={[st.printGlyph, (why === 'blot' || why === 'smudge') && st.blur]} />
                {specks.map((p, i) => (
                  <View key={i} style={{ position: 'absolute', left: `${p.x}%`, top: `${p.y}%`, width: p.r, height: p.r, borderRadius: p.r, backgroundColor: '#fffaf2' }} />
                ))}
              </View>
            ) : (
              <Text style={st.paperHint}>{i18nT('여기에 찍혀요')}</Text>
            )}
          </View>
        </View>
      </View>

      {step === 'carve' ? (
        <>
          <Text style={st.stepT}>{i18nT('① 도장에 새길 내 글자를 지어요')}</Text>
          <Text style={st.lab}>{i18nT('바로 쓰기 (한글 1~8글자, 예: 주영 · 크리스토퍼)')}</Text>
          <TextInput
            value={typed}
            onChangeText={onType}
            maxLength={30}
            placeholder={i18nT('이름이나 좋아하는 글자')}
            placeholderTextColor={colors.muted}
            style={st.input}
            testID="stamp-input"
            accessibilityLabel={i18nT('도장 글자 바로 쓰기')}
          />
          <Text style={st.lab}>{i18nT('또는 글자를 하나씩 골라 고쳐요')}</Text>
          <View style={st.row}>
            {letters.map((l, i) => (
              <Pressable key={i} onPress={() => { play('tap'); setActive(i); }} style={[st.letter, i === Math.min(active, letters.length - 1) && st.letterOn]}>
                <Text style={[st.letterTxt, i === Math.min(active, letters.length - 1) && { color: '#fff' }]}>{compose(l.cho, l.jung, l.jong)}</Text>
              </Pressable>
            ))}
            {letters.length < MAX_LETTERS ? (
              <Pressable onPress={() => { play('tap'); addLetter(); }} style={[st.letter, st.letterAdd]} accessibilityLabel={i18nT('글자 더하기')}>
                <Text style={st.letterAddTxt}>{i18nT('+ 글자')}</Text>
              </Pressable>
            ) : null}
            {letters.length > 1 ? (
              <Pressable onPress={() => { play('tap'); removeLetter(); }} style={[st.letter, st.letterAdd]} accessibilityLabel={i18nT('고르는 글자 빼기')}>
                <Text style={st.letterAddTxt}>{i18nT('− 빼기')}</Text>
              </Pressable>
            ) : null}
          </View>
          <Text style={st.lab}>{i18nT('첫소리(자음)')}</Text>
          <Row items={CHO} value={cur.cho} onPick={(c) => setLetter('cho', c)} />
          <Text style={st.lab}>{i18nT('가운뎃소리(모음)')}</Text>
          <Row items={JUNG} value={cur.jung} onPick={(c) => setLetter('jung', c)} />
          <Text style={st.lab}>{i18nT('받침')}</Text>
          <Row items={JONG} value={cur.jong} onPick={(c) => setLetter('jong', c)} wide />
          <Text style={st.lab}>{i18nT('글씨체')}</Text>
          <View style={st.row} testID="stamp-fonts">
            {STAMP_FONTS.map((id) => (
              <Pressable key={id} onPress={() => { play('tap'); setFont(id); }} style={[st.fontBtn, font === id && st.fontOn]} accessibilityLabel={i18nT(FONT[id].label)}>
                <View style={st.fontSample}>
                  <Glyphs groups={sealRows(sealWord)} layout="row" box={58} font={id} long={long ? longLayout(sealWord) : null} style={[st.fontSampleTxt, font === id && { color: '#fff' }]} />
                </View>
                <Text style={[st.fontLab, font === id && { color: '#fff' }]}>{i18nT(FONT[id].label)}</Text>
              </Pressable>
            ))}
          </View>
          {canLongFirst(n) ? (
            <>
              <Text style={st.lab}>{i18nT('홀수 글자 채우기')}</Text>
              <View style={st.row}>
                {[[false, i18nT('고르게')], [true, i18nT('첫 글자 길게')]].map(([v, label]) => (
                  <Pressable key={String(v)} onPress={() => { play('tap'); setLongFirst(v); }} style={[st.shapeBtn, longFirst === v && st.jamoOn]}>
                    <Text style={[st.jamoTxt, { fontSize: 15 }, longFirst === v && { color: '#fff' }]}>{label}</Text>
                  </Pressable>
                ))}
              </View>
              <Text style={st.note}>{i18nT('도장집에서는 세 글자 이름이면 성을 길게 새기고 이름을 옆에 새겨 빈칸 없이 채워요.')}</Text>
            </>
          ) : null}
          <Text style={st.lab}>{i18nT('도장 모양')}</Text>
          <View style={st.row}>
            {[['square', i18nT('네모')], ['round', i18nT('동그라미')]].map(([id, label]) => (
              <Pressable key={id} onPress={() => { play('tap'); setShape(id); }} style={[st.shapeBtn, shape === id && st.jamoOn]}>
                <View style={[st.shapeIcon, id === 'round' && { borderRadius: 10 }, shape === id && { borderColor: '#fff' }]} />
                <Text style={[st.jamoTxt, { fontSize: 15 }, shape === id && { color: '#fff' }]}>{label}</Text>
              </Pressable>
            ))}
          </View>
          <Text style={st.lab}>{i18nT('글자 배치')}</Text>
          <View style={st.row}>
            {[['row', i18nT('가로')], ['col', i18nT('세로 (옛 낙관)')]].map(([id, label]) => (
              <Pressable key={id} onPress={() => { play('tap'); setLayout(id); }} style={[st.shapeBtn, layout === id && st.jamoOn]}>
                <Text style={[st.jamoTxt, { fontSize: 15 }, layout === id && { color: '#fff' }]}>{label}</Text>
              </Pressable>
            ))}
          </View>
          <Text style={st.lab}>{i18nT('도장 크기 (한 변)')}</Text>
          <View style={st.row}>
            {SIZES_PUN.map((c) => (
              <Pressable key={c} onPress={() => { play('tap'); setPickedSize(c); }} style={[st.sizeBtn, sizePun === c && st.jamoOn]}>
                <Text style={[st.jamoTxt, { fontSize: 15 }, sizePun === c && { color: '#fff' }]}>{i18nT('{p0}푼', { p0: c })}{c === recSize ? ` · ${i18nT('추천')}` : ''}</Text>
                <Text style={[st.sizeSub, sizePun === c && { color: '#fff' }]}>{`${c * 3}mm · ${comma(stampPrice(c))}${i18nT('원')}`}</Text>
              </Pressable>
            ))}
          </View>
          <Text style={st.note}>{i18nT('{p0}글자라 {p1}푼({p2}mm)을 추천해요. 글자가 많을수록 크게 해야 찍었을 때 또렷해요.', { p0: n, p1: recSize, p2: recSize * 3 })}</Text>
          <SizeCompare groups={groups} layout={layout} round={round} sizes={SIZES_PUN} value={sizePun} rec={recSize} onPick={setPickedSize} font={font} long={long} />
          <Text style={st.note}>{i18nT('도장에는 거울에 비친 모양으로 새겨요. 찍으면 바로 읽혀요.')}</Text>
          <SealButton label={i18nT('「{p0}」 새기기', { p0: sealWord })} onPress={() => { play('clankWood'); setStep('ink'); }} />
        </>
      ) : null}

      {step === 'ink' ? (
        <>
          <Text style={st.stepT}>{i18nT('② 인주를 꾹 눌러 먹을 묻혀요')}</Text>
          <Pressable onPressIn={inkHold.onPressIn} onPressOut={inkHold.onPressOut} style={st.pad} accessibilityRole="button" accessibilityLabel={i18nT('인주 누르기')}>
            <Text style={st.padTxt}>{i18nT('인주 — 꾹 누르고 있다가 떼기')}</Text>
          </Pressable>
          <Gauge v={inkHold.v} zone={INK_ZONE} label={i18nT('먹 양')} />
        </>
      ) : null}

      {step === 'press' ? (
        <>
          <Text style={st.stepT}>{i18nT('③ 종이를 꾹 눌러 찍어요')}</Text>
          <Pressable onPressIn={pressHold.onPressIn} onPressOut={pressHold.onPressOut} style={[st.pad, st.padPaper]} accessibilityRole="button" accessibilityLabel={i18nT('도장 찍기')}>
            <Text style={[st.padTxt, { color: colors.ink }]}>{i18nT('종이 — 꾹 누르고 있다가 떼기')}</Text>
          </Pressable>
          <Gauge v={pressHold.v} zone={PRESS_ZONE} label={i18nT('누르는 힘')} />
        </>
      ) : null}

      {step === 'result' ? (
        <>
          <Text style={[st.msg, { color: result.ok ? colors.green : colors.accentDeep }]}>{msg}</Text>
          {result.ok ? (
            ordering ? (
              <View style={st.order} testID="stamp-order">
                <TakeHome
                  code={code}
                  shapeLabel={round ? i18nT('「{p0}」 동그란 낙관 도장', { p0: sealWord }) : i18nT('「{p0}」 낙관 도장', { p0: sealWord })}
                  product="stamp"
                  printable
                  prices={{ stamp: price }}
                  desc={{ stamp: i18nT('방금 찍은 「{p0}」 그대로, {p1}푼({p2}mm) 도장으로 만들어요. 도장면은 거울 글자라 찍으면 바로 읽혀요. 인주 한 통이 함께 가요.', { p0: sealWord, p1: sizePun, p2: sizePun * 3 }) }}
                  entry={(exhibit || []).find((e) => e.code === code) || null}
                  onExhibit={(patch) => setExhibit && setExhibit(code, patch ? { ...patch, glyph: sealWord, shape, layout, sizePun, font, longFirst: !!long } : null)}
                  onHall={() => navigation && navigation.navigate('Exhibit')}
                />
              </View>
            ) : (
              <SealButton label={i18nT('이 도장 그대로 굿즈로 받기')} onPress={() => { play('tap'); setOrdering(true); }} />
            )
          ) : null}
          <View style={st.btns}>
            {result.ok ? null : (
              <SealButton label={i18nT('다시 찍기')} onPress={() => { inkHold.reset(); pressHold.reset(); setInk(0); setResult(null); setStep('ink'); }} />
            )}
            <SealButton variant="paper" label={i18nT('다른 글자 새기기')} onPress={() => { inkHold.reset(); pressHold.reset(); setInk(0); setResult(null); setStep('carve'); }} />
          </View>
        </>
      ) : null}
    </View>
  );
}

const st = StyleSheet.create({
  wrap: { gap: 10, alignItems: 'stretch' },
  stage: { flexDirection: 'row', gap: 12, justifyContent: 'center' },
  sealCol: { alignItems: 'center', gap: 6, flex: 1 },
  cap: { fontSize: 12, color: colors.muted, fontWeight: '700' },
  seal: { width: 110, height: 110, borderRadius: 22, backgroundColor: '#f6e3c4', borderWidth: 3, borderColor: '#e8cfa5', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  sealGlyph: { fontSize: 64, lineHeight: 74, color: '#8a5a2b', fontWeight: '700' },
  inked: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: SEAL },
  paper: { width: 120, height: 120, borderRadius: 18, backgroundColor: '#fffaf2', borderWidth: 1, borderColor: colors.borderSoft, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  paperHint: { fontSize: 12, color: colors.muted },
  print: { width: 96, height: 96, borderRadius: 16, borderWidth: 5, borderColor: SEAL, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  printGlyph: { fontSize: 58, lineHeight: 68, color: SEAL, fontWeight: '700' },
  blur: { textShadowColor: SEAL, textShadowRadius: 6, textShadowOffset: { width: 0, height: 0 } },
  stepT: { fontSize: 16, fontWeight: '800', color: colors.ink, marginTop: 4 },
  lab: { fontSize: 12.5, color: colors.muted, fontWeight: '700' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  jamo: { width: 40, height: 40, borderRadius: 14, backgroundColor: colors.paper, borderWidth: 1.5, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  jamoWide: { width: 48 },
  jamoOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  jamoTxt: { fontSize: 18, fontWeight: '700', color: colors.ink },
  input: { height: 48, borderRadius: 16, borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.paper, paddingHorizontal: 14, fontSize: 20, color: colors.ink },
  letter: { minWidth: 48, height: 48, borderRadius: 16, backgroundColor: colors.paper, borderWidth: 1.5, borderColor: colors.border, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  letterOn: { backgroundColor: colors.accentDeep || colors.accent, borderColor: colors.accentDeep || colors.accent },
  letterTxt: { fontSize: 24, fontWeight: '700', color: colors.ink },
  letterAdd: { borderStyle: 'dashed' },
  letterAddTxt: { fontSize: 14, fontWeight: '700', color: colors.muted },
  shapeBtn: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 44, paddingHorizontal: 16, borderRadius: 16, backgroundColor: colors.paper, borderWidth: 1.5, borderColor: colors.border },
  sizeBtn: { alignItems: 'center', justifyContent: 'center', minWidth: 86, paddingVertical: 7, paddingHorizontal: 12, borderRadius: 16, backgroundColor: colors.paper, borderWidth: 1.5, borderColor: colors.border },
  sizeSub: { fontSize: 11.5, color: colors.muted, marginTop: 1 },
  fontBtn: { width: 76, alignItems: 'center', paddingVertical: 8, borderRadius: 16, backgroundColor: colors.paper, borderWidth: 1.5, borderColor: colors.border, gap: 4 },
  fontOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  fontSample: { width: 58, height: 46, alignItems: 'center', justifyContent: 'center' },
  fontSampleTxt: { color: SEAL },
  fontLab: { fontSize: 11.5, fontWeight: '700', color: colors.ink },
  cmpWrap: { backgroundColor: '#fffaf2', borderRadius: 20, padding: 12, gap: 8, borderWidth: 1, borderColor: colors.borderSoft },
  cmpTitle: { fontSize: 12.5, fontWeight: '700', color: colors.ink },
  cmpRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', gap: 6, rowGap: 12 },
  cmpItem: { alignItems: 'center', gap: 2 },
  cmpPrint: { borderColor: SEAL, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', backgroundColor: '#fff' },
  cmpOn: { shadowColor: SEAL, shadowOpacity: 0.45, shadowRadius: 6, shadowOffset: { width: 0, height: 0 }, backgroundColor: '#fff1f1' },
  cmpGlyph: { color: SEAL, fontWeight: '700' },
  cmpLab: { fontSize: 11.5, color: colors.ink, fontWeight: '700', marginTop: 3 },
  cmpMm: { fontSize: 10.5, color: colors.muted },
  coin: { backgroundColor: '#d9d6cf', borderWidth: 2, borderColor: '#b9b5ac', alignItems: 'center', justifyContent: 'center' },
  coinTxt: { fontSize: 15, fontWeight: '800', color: '#8b877e' },
  shapeIcon: { width: 20, height: 20, borderRadius: 5, borderWidth: 2.5, borderColor: SEAL },
  note: { fontSize: 12.5, color: colors.muted, lineHeight: 18 },
  pad: { height: 110, borderRadius: 26, backgroundColor: SEAL, alignItems: 'center', justifyContent: 'center' },
  padPaper: { backgroundColor: '#fff3d9', borderWidth: 2, borderColor: '#f0d49a' },
  padTxt: { color: '#fff', fontSize: 17, fontWeight: '800' },
  gWrap: { gap: 4 },
  gLabel: { fontSize: 12.5, fontWeight: '700', color: colors.ink },
  gTrack: { height: 16, borderRadius: 8, backgroundColor: colors.borderSoft, overflow: 'hidden', position: 'relative' },
  gZone: { position: 'absolute', top: 0, bottom: 0, backgroundColor: '#bfe5c6' },
  gFill: { position: 'absolute', left: 0, top: 4, bottom: 4, borderRadius: 4, backgroundColor: colors.accent },
  gHint: { fontSize: 11.5, color: colors.muted },
  msg: { fontSize: 14.5, fontWeight: '800', textAlign: 'center', lineHeight: 21 },
  btns: { gap: 8 },
  order: { marginTop: 4 },
});
