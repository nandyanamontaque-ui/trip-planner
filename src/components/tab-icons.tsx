import Svg, { Circle, Path, Rect } from 'react-native-svg';

/** Sendera's own tab icons: 24px line drawings with round ends, like the dotted trail in the logo. */
export type TabIcon = 'route' | 'days' | 'ideas' | 'bookings' | 'money' | 'map' | 'crew' | 'spark' | 'recap' | 'photo' | 'todo';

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
      {name === 'todo' && <>
        {/* a clipboard with one ticked line */}
        <Rect x={4.5} y={4.5} width={15} height={16.5} rx={3} {...p} />
        <Path d="M9 3.5h6v2.5H9Z" {...p} fill={accent} />
        <Path d="M8 11.5l1.6 1.6 2.9-3M14.5 12h2M8 17h8.5" {...p} />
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
        <Circle cx={12} cy={12} r={8.5} {...p} fill={accent} />
        <Path d="M12 6.8v10.4M14.6 9c-.5-.8-1.4-1.3-2.6-1.3-1.5 0-2.5.8-2.5 1.9 0 2.7 5.1 1.3 5.1 4 0 1.2-1.1 1.9-2.6 1.9-1.2 0-2.2-.5-2.8-1.3" {...p} strokeWidth={1.6} />
      </>}
      {name === 'map' && <>
        <Path d="M3.5 6.5 9 4l6 2.5L20.5 4v13.5L15 20l-6-2.5L3.5 20Z" {...p} />
        <Path d="M9 4v13.5M15 6.5V20" {...p} />
        <Circle cx={12} cy={11} r={1.8} fill={accent} stroke={color} strokeWidth={1.4} />
      </>}
      {name === 'crew' && <>
        {/* three pins together, like the app icon */}
        <Path d="M12 3c2 0 3.4 1.5 3.4 3.3 0 2.4-3.4 5.2-3.4 5.2s-3.4-2.8-3.4-5.2C8.6 4.5 10 3 12 3Z" {...p} fill={accent} />
        <Path d="M5.5 9.5c1.6 0 2.7 1.2 2.7 2.6 0 1.9-2.7 4.1-2.7 4.1s-2.7-2.2-2.7-4.1c0-1.4 1.1-2.6 2.7-2.6Z" {...p} />
        <Path d="M18.5 9.5c1.6 0 2.7 1.2 2.7 2.6 0 1.9-2.7 4.1-2.7 4.1s-2.7-2.2-2.7-4.1c0-1.4 1.1-2.6 2.7-2.6Z" {...p} />
        <Path d="M3 20.5c3-1.6 6-2.2 9-2.2s6 .6 9 2.2" {...p} />
      </>}
      {name === 'spark' && <>
        <Path d="M10 3.5c.6 3.6 2.4 5.4 6 6-3.6.6-5.4 2.4-6 6-.6-3.6-2.4-5.4-6-6 3.6-.6 5.4-2.4 6-6Z" {...p} fill={accent} />
        <Path d="M18 14.5c.3 1.6 1 2.3 2.6 2.6-1.6.3-2.3 1-2.6 2.6-.3-1.6-1-2.3-2.6-2.6 1.6-.3 2.3-1 2.6-2.6Z" {...p} />
      </>}
      {name === 'photo' && <>
        {/* a picture frame with the logo's sun and ridge */}
        <Rect x={3} y={4.5} width={18} height={15} rx={3} {...p} />
        <Circle cx={15.5} cy={9.5} r={2} fill={accent} stroke={color} strokeWidth={1.4} />
        <Path d="M3.5 17l5-5.2 3.6 3.6 2.2-2 4.4 4.1" {...p} />
      </>}
      {name === 'recap' && <>
        {/* a stack of story cards with a sun on the front one */}
        <Rect x={7} y={3.5} width={12.5} height={17} rx={2.5} {...p} />
        <Path d="M4.5 6.5v12a2.5 2.5 0 0 0 2.5 2.5" {...p} />
        <Circle cx={13.25} cy={10} r={2.4} fill={accent} stroke={color} strokeWidth={1.4} />
        <Path d="M9.5 17.5l2.6-2.6 2 1.6 2.4-2.6 1.5 1.6" {...p} />
      </>}
    </Svg>
  );
}
