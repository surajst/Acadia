import { StyleSheet } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

/** The illustrations behind the headers. Decoration only: nothing here carries information. */

/** The school building on its lawn, darkened at the foot so white text reads over it. */
export function SchoolScene() {
  const windows = [70, 99, 157, 186].flatMap((x) => [150, 170].map((y) => [x, y] as const));
  return (
    <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" viewBox="16 88 242 118" preserveAspectRatio="xMidYMid slice">
      <Defs>
        <LinearGradient id="schoolSky" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#7FB7FF" /><Stop offset="1" stopColor="#CFE4FF" /></LinearGradient>
        <LinearGradient id="schoolShade" x1="0" y1="0" x2="0" y2="1"><Stop offset="0.3" stopColor="#101436" stopOpacity={0} /><Stop offset="0.8" stopColor="#101436" stopOpacity={0.78} /></LinearGradient>
      </Defs>
      <Rect x={-200} y={0} width={700} height={300} fill="url(#schoolSky)" />
      <Circle cx={218} cy={116} r={13} fill="#FFE4A3" />
      <Path d="M-200 186 C16 176 136 166 500 150 V300 H-200 Z" fill="#8FCB9B" />
      <Rect x={62} y={142} width={150} height={54} rx={2} fill="#F4E3C8" />
      <Rect x={114} y={126} width={46} height={70} rx={2} fill="#EBD3AE" />
      <Path d="M110 126 L137 110 L164 126 Z" fill="#E5675A" />
      <Path d="M58 142 H216" stroke="#C9534A" strokeWidth={4} strokeLinecap="round" />
      <Path d="M137 110 V96 L150 101 L137 105" fill="#5B5BD6" stroke="#5B5BD6" strokeWidth={1.6} strokeLinejoin="round" />
      {windows.map(([x, y]) => <Rect key={`${x}-${y}`} x={x} y={y} width={18} height={12} rx={2} fill="#6E8FCF" />)}
      <Rect x={128} y={172} width={18} height={24} rx={2} fill="#7A5A3A" />
      {[38, 232].map((x) => <Tree key={x} x={x} />)}
      <Rect x={-200} y={0} width={700} height={300} fill="url(#schoolShade)" />
    </Svg>
  );
}

function Tree({ x }: { x: number }) {
  return <><Rect x={x - 2} y={154} width={4} height={16} rx={1} fill="#6B4E33" /><Circle cx={x} cy={148} r={12} fill="#3E9A5B" /></>;
}

/** Dusk over the mountains, with a trail up to the flag. */
export function SummitScene() {
  return (
    <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" viewBox="0 40 274 222" preserveAspectRatio="xMidYMax slice">
      <Defs>
        <LinearGradient id="dusk" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#3A2E8F" /><Stop offset="0.62" stopColor="#6A50EA" /><Stop offset="1" stopColor="#F29A7A" />
        </LinearGradient>
      </Defs>
      <Rect x={-200} y={-200} width={700} height={470} fill="url(#dusk)" />
      {[[40, 60], [90, 96], [150, 52], [216, 84], [200, 130], [60, 160], [120, 76]].map(([x, y]) => (
        <Circle key={x} cx={x} cy={y} r={1.2} fill="#FFFFFF" fillOpacity={0.8} />
      ))}
      <Circle cx={244} cy={104} r={13} fill="#FFD8A8" fillOpacity={0.9} />
      <Path d="M-200 262 V206 L52 190 L100 206 L150 172 L210 150 L240 176 L500 196 V262 Z" fill="#2A2470" fillOpacity={0.55} />
      <Path d="M-200 262 V236 L70 206 L120 218 L168 178 L226 214 L274 196 L500 220 V262 Z" fill="#231E5E" fillOpacity={0.85} />
      <Path d="M210 150 L201 163 L210 159 L218 166 Z" fill="#FFFFFF" fillOpacity={0.85} />
      <Path d="M168 254 C180 232 172 212 188 198 C200 188 200 172 208 158" fill="none" stroke="#FFD27A" strokeWidth={2} strokeLinecap="round" />
      {[[171, 246], [177, 226], [188, 200], [200, 182], [207, 164]].map(([x, y]) => <Circle key={y} cx={x} cy={y} r={2.4} fill="#FFD27A" />)}
      <Path d="M210 150 V132" stroke="#FFFFFF" strokeWidth={2} strokeLinecap="round" />
      <Path d="M210 132 L226 137 L210 143 Z" fill="#F2A93B" />
    </Svg>
  );
}

/** The gold cup on the Rewards header. */
export function TrophyArt({ size = 118 }: { size?: number }) {
  return (
    <Svg width={size} height={size * 0.86} viewBox="164 32 104 90">
      <Defs><LinearGradient id="gold" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#FFD66B" /><Stop offset="1" stopColor="#E99A1F" /></LinearGradient></Defs>
      <Circle cx={216} cy={78} r={43} fill="#FFFFFF" fillOpacity={0.08} />
      <Path d="M192 56 C170 56 174 84 198 84 M240 56 C262 56 258 84 234 84" fill="none" stroke="#F6B73C" strokeWidth={6} strokeLinecap="round" />
      <Path d="M190 50 H242 V70 C242 90 228 98 216 98 C204 98 190 90 190 70 Z" fill="url(#gold)" />
      <Rect x={211} y={96} width={10} height={12} rx={2} fill="#E99A1F" />
      <Rect x={198} y={106} width={36} height={10} rx={3} fill="#C97E12" />
      <Path d="M216 58 L219.5 65.5 L227 66.5 L221.5 72 L223 79.5 L216 76 L209 79.5 L210.5 72 L205 66.5 L212.5 65.5 Z" fill="#FFFFFF" fillOpacity={0.9} />
      <Path d="M172 41 L173.5 44.5 L177 46 L173.5 47.5 L172 51 L170.5 47.5 L167 46 L170.5 44.5 Z M256 35 L257.5 38.5 L261 40 L257.5 41.5 L256 45 L254.5 41.5 L251 40 L254.5 38.5 Z M262 87 L263.5 90.5 L267 92 L263.5 93.5 L262 97 L260.5 93.5 L257 92 L260.5 90.5 Z" fill="#FFFFFF" fillOpacity={0.85} />
    </Svg>
  );
}

/** The page rising in a curve over the foot of a coloured header. */
export function CurvedFoot({ color, height = 26 }: { color: string; height?: number }) {
  return (
    <Svg style={{ position: 'absolute', left: 0, right: 0, bottom: -1 }} width="100%" height={height} viewBox="0 0 274 24" preserveAspectRatio="none">
      <Path d="M0 8 C82 24 192 22 274 2 V25 H0 Z" fill={color} />
    </Svg>
  );
}
