import React, { memo, useEffect, useRef, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import Svg, { Circle, G, Path, Polygon, Rect } from 'react-native-svg';
import Text from '../../ui/Text';
import SealButton from '../../ui/SealButton';
import Mascot from '../Mascot';
import GamePad, { DECK_H } from '../controls/GamePad';
import { useRaf } from '../minigames/common';
import { play } from '../../utils/sound';
import { IS_TOUCH } from '../../utils/touchText';
import { faceSide, RIGHT } from '../../utils/faceSide';
import { nextBest, loadBest, saveBest } from '../../utils/bestScore';
import { BANG_HALF, BOSS_HP, MEN_MAX, newGame, snapshot, starsOf, step } from '../../utils/padStory';
import { colors } from '../../theme';
import { t as i18nT } from '../../i18n';

// 2027-01-01 「진으로 막아라 · 1판」 — 왼손으로 장수를 몰고 오른손으로 진을 펼친다. 훈련장 → 들판 → 적장이 끊기지 않고 이어진다.
// 기록: 조선 『오위진법』(1451)은 원진·직진·예진·방진·곡진 다섯 진형을 두고 상대의 진형에 따라 바꿔 가며 대처하게 했다.
// 놀이 규칙(기록 아님): 「방진은 버티고 예진은 뚫는다」. 규칙·숫자는 모두 utils/padStory.js에 있고 여기서는 그리기만 한다.

const BEST_KEY = 'jinbeop.padStory1';
const HINT_MS = 3000;
const SAY_MS = 2000;

// ── 그림 ── 군사 그림이 준비되면 assets/sprites/ps_gunsa.png 를 같은 이름으로 덮어쓰면 된다(정사각형, 투명 바탕). 적 그림도 같다.
const ART = {
  gen: require('../../../assets/sprites/hm_jangsu.png'),
  man: require('../../../assets/sprites/ps_gunsa.png'),
  mob: require('../../../assets/sprites/ps_jeok.png'),
  shield: require('../../../assets/sprites/ps_bangpae.png'),
  boss: require('../../../assets/sprites/ps_jeokjang.png'),
};
// 그림 크기(마당 너비에 대한 비율). 부딪힘 판정은 padStory.js의 반지름을 쓰므로 여기를 바꿔도 놀이는 그대로다.
const ART_W = { gen: 0.16, man: 0.085, mob: 0.085, shield: 0.095, boss: 0.16 };

const SCENE = {
  camp: { name: '훈련장', bg: '#efe4cf', edge: '#d9c7a4', who: 'gyeol', say: '흩어진 군사 여섯 명을 데려오자!' },
  field: { name: '들판', bg: '#e3ecd0', edge: '#b9c99a', who: 'pung', say: '들판이다! 적이 사방에서 와. 네모로 버텨!' },
  boss: { name: '적장', bg: '#ecdcd6', edge: '#cfa99d', who: 'gyeol', say: '적장이 보여. 뾰족하게 뚫어!' },
};
const FORM = {
  bang: { name: '방진', how: '누르고 있으면 네모로 막아요' },
  ye: { name: '예진', how: '누르면 세모로 돌진해요' },
};
const SOUND = { pick: 'tap', gather: 'gong', swap: 'tap', charge: 'drum', kill: 'clankWood', hurt: 'fail', strike: 'jing', clear: 'shine' };

const Art = memo(({ kind, size }) => <Image source={ART[kind]} style={{ width: size, height: size }} resizeMode="contain" />);

function At({ kind, p, size, side = 1, opacity = 1, spin = 0 }) {
  const w = ART_W[kind] * size;
  return (
    <View style={{ position: 'absolute', left: p.x * size - w / 2, top: p.y * size - w / 2, opacity, transform: [{ rotate: `${spin}deg` }, { scaleX: side }] }}>
      <Art kind={kind} size={w} />
    </View>
  );
}

/** 진 모양 그림 — 방진은 네모, 예진은 뾰족한 세모 */
function FormIcon({ form, size = 44 }) {
  const dots = form === 'bang' ? [[9, 9], [22, 9], [35, 9], [9, 35], [22, 35], [35, 35]] : [[22, 7], [15, 21], [29, 21], [8, 35], [22, 35], [36, 35]];
  return (
    <Svg width={size} height={size} viewBox="0 0 44 44">
      {form === 'bang'
        ? <Rect x={9} y={9} width={26} height={26} fill="none" stroke={colors.cheong} strokeWidth={2.5} />
        : <Polygon points="22,7 8,35 36,35" fill="none" stroke={colors.accent} strokeWidth={2.5} strokeLinejoin="round" />}
      {dots.map(([x, y], i) => <Circle key={i} cx={x} cy={y} r={4.2} fill={form === 'bang' ? colors.cheong : colors.accent} />)}
    </Svg>
  );
}

/** 떼가 올 쪽을 알리는 화살표(마당 안쪽을 가리킨다) */
function WarnArrow({ side, size, left }) {
  const pos = { n: [0.5, 0.07, 180], s: [0.5, 0.93, 0], w: [0.07, 0.5, 90], e: [0.93, 0.5, 270] }[side];
  const on = Math.floor(left * 6) % 2 === 0;
  return (
    <View testID={`ps-warn-${side}`} style={{ position: 'absolute', left: pos[0] * size - 22, top: pos[1] * size - 22, opacity: on ? 1 : 0.45, transform: [{ rotate: `${pos[2]}deg` }] }}>
      <Svg width={44} height={44} viewBox="0 0 44 44">
        <Path d="M22 4 L40 24 H29 V40 H15 V24 H4 Z" fill="#d64545" stroke="#fff" strokeWidth={2.5} strokeLinejoin="round" />
      </Svg>
    </View>
  );
}

/** 처음 3초 조작 안내 — 터치: 손 그림 / PC: 자판 이름 */
function HowTo({ size, t }) {
  const sway = Math.sin(t * 4) * 14;
  return (
    <View testID="ps-howto" style={[styles.howto, { width: size, height: size }]}>
      {IS_TOUCH ? (
        <>
          <Svg width={Math.min(280, size - 20)} height={130} viewBox="0 0 280 130">
            <Circle cx={72} cy={52} r={36} fill="rgba(255,255,255,0.6)" stroke="#3b2f2a" strokeWidth={2} />
            <Circle cx={72 + sway} cy={52} r={16} fill="#3b2f2a" opacity={0.55} />
            <Circle cx={212} cy={46} r={28} fill="#c9435d" stroke="#fff" strokeWidth={3} />
            {[72 + sway, 212].map((x, i) => (
              <G key={i} transform={`translate(${x}, ${i ? 50 : 56})`}>
                <Rect x={-7} y={0} width={14} height={32} rx={7} fill="#fffaf2" stroke="#3b2f2a" strokeWidth={2} />
                <Rect x={-17} y={24} width={34} height={28} rx={11} fill="#fffaf2" stroke="#3b2f2a" strokeWidth={2} />
              </G>
            ))}
          </Svg>
          <Text style={styles.howtoTxt}>{i18nT('왼쪽을 누르고 끌면 장수가 움직여요')}</Text>
          <Text style={styles.howtoTxt}>{i18nT('오른쪽 A로 진을 펼쳐요')}</Text>
        </>
      ) : (
        <>
          <Text style={styles.howtoKeys}>W A S D · Enter · Shift · Space</Text>
          <Text style={styles.howtoTxt}>{i18nT('움직이기 · 진 펼치기 · 진 바꾸기 · 모여!')}</Text>
        </>
      )}
    </View>
  );
}

const HUD_H = 48;
const GAP_H = 6;
const BOARD_MAX = 600;

/** maxH: 놀이가 쓸 수 있는 화면 높이 — 고른 진 표시 · 놀이판 · 버튼이 한 화면에 다 들어오게 한다 */
export default function PadStoryGame({ onSuccess, maxH = 600 }) {
  const [room, setRoom] = useState(330);
  const size = Math.round(Math.max(220, Math.min(room - 6, maxH - DECK_H - HUD_H - GAP_H * 3, BOARD_MAX)));
  const padW = Math.min(room, Math.max(size + 6, 358)); // 넓은 화면에서 버튼이 놀이판에서 멀어지지 않게
  const game = useRef(null);
  if (!game.current) game.current = newGame();
  const [view, setView] = useState(game.current);
  const [say, setSay] = useState(null);
  const [result, setResult] = useState(null);
  const [best, setBest] = useState(() => loadBest(BEST_KEY));
  const [now, setNow] = useState(0);
  const pad = useRef(null);
  const clock = useRef(0);
  const side = useRef(RIGHT);
  const sayEnd = useRef(0);
  const endTimer = useRef(null);

  const speak = (who, text) => {
    sayEnd.current = clock.current + SAY_MS / 1000;
    setSay({ who, text });
  };

  const start = () => {
    clearTimeout(endTimer.current);
    game.current = newGame();
    clock.current = 0;
    setNow(0);
    setView(game.current);
    setResult(null);
    speak(SCENE.camp.who, SCENE.camp.say);
  };

  useEffect(() => {
    start();
    return () => clearTimeout(endTimer.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const finish = (s) => {
    const left = s.men.length;
    const nb = nextBest(best, left);
    if (nb.isNew) {
      saveBest(BEST_KEY, nb.best);
      setBest(nb.best);
    }
    setResult({ left, stars: starsOf(left), isNew: nb.isNew });
    const ms = Math.round(clock.current * 1000);
    endTimer.current = setTimeout(() => onSuccess && onSuccess(ms), 1800);
  };

  useRaf((dt) => {
    if (!pad.current) return;
    clock.current += dt;
    const s = step(game.current, pad.current.read(), dt);
    game.current = s;
    side.current = faceSide(s.face.x, side.current);
    new Set(s.events).forEach((e) => SOUND[e] && play(SOUND[e]));
    if (s.events.includes('scene')) speak(SCENE[s.scene].who, SCENE[s.scene].say);
    else if (s.events.includes('retry')) speak('gyeol', '괜찮아, 여기서부터 다시 해 보자!');
    else if (s.events.includes('needGather')) speak('pung', '군사들이 흩어졌어. 「모여!」로 불러 봐!');
    else if (sayEnd.current && clock.current > sayEnd.current) {
      sayEnd.current = 0;
      setSay(null);
    }
    setNow(clock.current);
    setView(s);
    if (s.events.includes('clear')) finish(s);
  }, !result);

  const s = view;
  const sc = SCENE[s.scene];
  const open = s.charge > 0 ? 'ye' : s.open ? 'bang' : null;
  const blink = s.safe > 0 && s.scene !== 'camp' && Math.floor(s.safe * 10) % 2 === 1 ? 0.4 : 1;
  const faceDeg = (Math.atan2(s.face.y, s.face.x) * 180) / Math.PI + 90;
  const half = BANG_HALF * size;

  return (
    <View style={styles.wrap} onLayout={(e) => setRoom(Math.floor(e.nativeEvent.layout.width))}>
      {/* 지금 고른 진 — 모양 그림과 이름을 크게 */}
      <View style={[styles.hud, { width: size }]}>
        <FormIcon form={s.form} />
        <View style={styles.hudMid}>
          <Text style={styles.formName} testID="ps-form">{i18nT(FORM[s.form].name)}</Text>
          <Text style={styles.formHow} numberOfLines={1} adjustsFontSizeToFit>{i18nT(FORM[s.form].how)}</Text>
        </View>
        <View style={styles.hudEnd}>
          <Text style={styles.count} testID="ps-men">{i18nT('군사 {p0}/{p1}', { p0: s.men.length, p1: MEN_MAX })}</Text>
          <View style={styles.kiRow} accessibilityLabel={i18nT('기운')}>
            <Text style={styles.kiTxt}>{i18nT('기운')}</Text>
            <View style={styles.kiBar}>
              <View style={[styles.kiFill, { width: `${Math.round(s.ki * 100)}%`, backgroundColor: s.ki < 0.25 ? '#d64545' : colors.green }]} />
            </View>
          </View>
        </View>
      </View>

      {!result ? (
        <GamePad ref={pad} enabled labels={{ A: i18nT('진 펼치기'), B: i18nT('진 바꾸기'), C: i18nT('모여!') }} style={{ width: padW, alignSelf: 'center' }}>
          <View testID="ps-field" style={[styles.field, { width: size + 6, height: size + 6, backgroundColor: sc.bg, borderColor: sc.edge }]}>
            <Text style={styles.sceneName}>{i18nT(sc.name)}</Text>
            {s.spots.map((p, i) => (
              <View key={`sp${i}`}>
                <View style={[styles.ring, { left: p.x * size - size * 0.065, top: p.y * size - size * 0.065, width: size * 0.13, height: size * 0.13 }]} />
                <At kind="man" p={p} size={size} />
              </View>
            ))}
            {open === 'bang' ? <View testID="ps-bang" style={[styles.bang, { left: s.gen.x * size - half, top: s.gen.y * size - half, width: half * 2, height: half * 2 }]} /> : null}
            {s.boss ? (
              <>
                <At kind="boss" p={s.boss} size={size} opacity={s.boss.move ? 0.55 : 1} />
                <Text style={[styles.hp, { left: s.boss.x * size - 40, top: s.boss.y * size - ART_W.boss * size * 0.5 - 15 }]}>{'♥'.repeat(Math.max(0, s.boss.hp))}{'♡'.repeat(BOSS_HP - Math.max(0, s.boss.hp))}</Text>
              </>
            ) : null}
            {s.foes.map((f) => <At key={f.id} kind={f.kind} p={f} size={size} side={f.x > s.gen.x ? -1 : 1} />)}
            {s.men.map((m) => <At key={m.id} kind="man" p={m} size={size} opacity={m.mode === 'loose' ? 0.6 : blink} />)}
            {/* 예진을 고르면 어느 쪽으로 돌진할지 보여 준다 */}
            {s.form === 'ye' ? (
              <View style={{ position: 'absolute', left: (s.gen.x + s.face.x * 0.13) * size - 9, top: (s.gen.y + s.face.y * 0.13) * size - 9, transform: [{ rotate: `${faceDeg}deg` }] }}>
                <Svg width={18} height={18} viewBox="0 0 18 18"><Polygon points="9,1 17,16 1,16" fill={colors.accent} stroke="#fff" strokeWidth={1.5} /></Svg>
              </View>
            ) : null}
            <At kind="gen" p={{ x: s.gen.x, y: s.gen.y - 0.025 }} size={size} side={side.current} opacity={blink} />
            {s.gone.map((g) => <At key={`g${g.id}`} kind={g.kind} p={g} size={size} opacity={1 - g.t * 2} spin={g.how === 'fall' ? g.t * 180 : g.t * 720} />)}
            {s.warn ? s.warn.sides.map((d) => <WarnArrow key={d} side={d} size={size} left={s.warn.left} />) : null}
            {now < HINT_MS / 1000 ? <HowTo size={size} t={now} /> : null}
            {say ? (
              <View style={styles.say} testID="ps-say">
                <Mascot which={say.who} size={34} />
                <Text style={styles.sayTxt}>{i18nT(say.text)}</Text>
              </View>
            ) : null}
          </View>
        </GamePad>
      ) : (
        <View style={styles.result} testID="ps-result">
          <Text style={styles.stars}>{'★'.repeat(result.stars)}{'☆'.repeat(3 - result.stars)}</Text>
          <Text style={styles.resultBig}>{i18nT('적장을 물리쳤어요! 남은 군사 {p0}명', { p0: result.left })}</Text>
          {result.isNew ? <Text style={styles.newBest}>{i18nT('내 최고 기록!')}</Text> : <Text style={styles.small}>{i18nT('내 최고 {p0}명', { p0: best })}</Text>}
          <SealButton label={i18nT('한 판 더')} onPress={start} sound="drum" style={{ marginTop: 8, minWidth: 200 }} />
        </View>
      )}
      <Text style={styles.hidden} testID="ps-state">{JSON.stringify(snapshot(s))}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', width: '100%', gap: GAP_H },
  hud: { flexDirection: 'row', alignItems: 'center', gap: 10, height: HUD_H },
  hudMid: { flex: 1, minWidth: 0 },
  formName: { fontSize: 25, lineHeight: 30, fontWeight: '800', color: colors.ink },
  formHow: { fontSize: 12, lineHeight: 16, color: colors.muted },
  hudEnd: { alignItems: 'flex-end', gap: 4 },
  count: { fontSize: 15, fontWeight: '800', color: colors.ink },
  kiRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  kiTxt: { fontSize: 11, color: colors.muted, fontWeight: '700' },
  kiBar: { width: 64, height: 9, borderRadius: 5, backgroundColor: colors.borderSoft, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
  kiFill: { height: '100%', borderRadius: 5 },
  field: { alignSelf: 'center', borderRadius: 22, borderWidth: 3, overflow: 'hidden' },
  sceneName: { position: 'absolute', left: 10, bottom: 6, fontSize: 13, fontWeight: '800', color: 'rgba(59,47,42,0.45)' },
  ring: { position: 'absolute', borderRadius: 999, borderWidth: 2, borderStyle: 'dashed', borderColor: '#a8843c', backgroundColor: 'rgba(255,255,255,0.5)' },
  bang: { position: 'absolute', borderWidth: 3, borderColor: '#4fa3d1', backgroundColor: 'rgba(79,163,209,0.18)', borderRadius: 6 },
  hp: { position: 'absolute', width: 80, textAlign: 'center', fontSize: 13, lineHeight: 15, color: '#c0392b' },
  say: { position: 'absolute', top: 8, left: 8, right: 8, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: 'rgba(255,255,255,0.94)', borderWidth: 1, borderColor: '#eadccd', borderRadius: 14, paddingVertical: 5, paddingHorizontal: 8 },
  sayTxt: { flex: 1, fontSize: 14, lineHeight: 19, color: '#3b2f2a', fontWeight: '700' },
  howto: { position: 'absolute', left: 0, top: 0, alignItems: 'center', justifyContent: 'center', gap: 6, paddingTop: 40, backgroundColor: 'rgba(255,250,242,0.72)' },
  howtoKeys: { fontSize: 20, fontWeight: '800', color: '#3b2f2a', textAlign: 'center' },
  howtoTxt: { fontSize: 14, fontWeight: '700', color: '#3b2f2a', textAlign: 'center', paddingHorizontal: 10 },
  hidden: { display: 'none' },
  result: { alignItems: 'center', gap: 2, paddingVertical: 24 },
  stars: { fontSize: 34, color: colors.hwang, letterSpacing: 4 },
  resultBig: { fontSize: 19, fontWeight: '800', color: colors.ink, textAlign: 'center' },
  newBest: { fontSize: 15, fontWeight: '800', color: colors.accentDeep },
  small: { fontSize: 13, color: colors.muted, fontWeight: '700' },
});
