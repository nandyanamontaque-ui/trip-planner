import Svg, { Circle, Path, Rect } from 'react-native-svg';

/** Sendera's own tab icons: 24px line drawings with round ends, like the dotted trail in the logo. */
export type TabIcon = 'route' | 'days' | 'ideas' | 'bookings' | 'money' | 'map';

export function TabGlyph({ name, color, accent, size = 22 }: { name: TabIcon; color: string; accent: string; size?: number }) {
  const p = { stroke: color, strokeWidth: 1.9, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, fill: 'none' };
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {name === 'route' && <>
        {/* a trail between two pins */}
        <Path d="M6 20c0-4 4-4 6-6s6-2 6-6" {...p} strokeDasharray="0.2 3.4" />
        <Circle cx={6} cy={20} r={1.8} fill={accent} stroke={color} strokeWidth={1.4} />
        <Path d="M18 2.8c1.9 0 3.2 1.4 3.2 3.1 0 2.3-3.2 5-3.2 5s-3.2-2.7-3.2-5c0-1.7 1.3-3.1 3.2-3.1Z" {...p} fill={accent} />
      </>}
      {name === 'days' && <>
        <Rect x={3.5} y={5} width={17} height={15.5} rx={3} {...p} />
        <Path d="M3.5 10h17M8 3v4M16 3v4" {...p} />
        <Circle cx={12} cy={15} r={2} fill={accent} stroke={color} strokeWidth={1.4} />
      </>}
      {name === 'ideas' && <>
        <Path d="M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.3 1.1 2.2h5c0-.9.4-1.6 1.1-2.2A6 6 0 0 0 12 3Z" {...p} fill={accent} />
        <Path d="M9.8 19h4.4M10.6 21.5h2.8" {...p} />
      </>}
      {name === 'bookings' && <>
        <Path d="M3.5 7.5a2 2 0 0 0 2-2h13a2 2 0 0 0 2 2v3a2 2 0 0 0 0 3v3a2 2 0 0 0-2 2h-13a2 2 0 0 0-2-2v-3a2 2 0 0 0 0-3Z" {...p} />
        <Path d="M14.5 6v12" {...p} strokeDasharray="0.2 3" />
        <Path d="M7.5 10.5h4M7.5 13.5h3" {...p} />
      </>}
      {name === 'money' && <>
        <Circle cx={9} cy={14} r={6} {...p} fill={accent} />
        <Path d="M14.5 4.6A6 6 0 1 1 19 15.4" {...p} />
        <Path d="M9 11v6M10.8 12.2c-.4-.6-1-.9-1.8-.9-1 0-1.7.5-1.7 1.3 0 1.8 3.5.9 3.5 2.7 0 .8-.8 1.3-1.8 1.3-.8 0-1.5-.3-1.9-.9" {...p} strokeWidth={1.4} />
      </>}
      {name === 'map' && <>
        <Path d="M3.5 6.5 9 4l6 2.5L20.5 4v13.5L15 20l-6-2.5L3.5 20Z" {...p} />
        <Path d="M9 4v13.5M15 6.5V20" {...p} />
        <Circle cx={12} cy={11} r={1.8} fill={accent} stroke={color} strokeWidth={1.4} />
      </>}
    </Svg>
  );
}
