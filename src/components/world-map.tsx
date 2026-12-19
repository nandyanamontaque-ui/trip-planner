import { memo } from 'react';
import Svg, { Circle, G, Path } from 'react-native-svg';

import { MAP_H, MAP_SHAPES, MAP_W } from '@/lib/world-map-data';
import { useColors, useScheme } from '@/lib/theme';

/** A world map with the given countries filled in. Countries too small to see get a dot. */
export const WorldMap = memo(function WorldMap({ visited, both, label }: { visited: string[]; both?: string[]; label: string }) {
  const c = useColors();
  const on = new Set(visited);
  const shared = new Set(both ?? []);
  const land = c.line;
  const fill = useScheme() === 'dark' ? c.sage : c.hero;
  return (
    <Svg viewBox={`0 0 ${MAP_W} ${MAP_H}`} width="100%" style={{ aspectRatio: MAP_W / MAP_H }} accessibilityLabel={label} role="img">
      <G>
        {Object.entries(MAP_SHAPES).map(([code, [d]]) => (
          <Path key={code} d={d} fill={shared.has(code) ? c.sun : on.has(code) ? fill : land} stroke={c.bg} strokeWidth={0.6} />
        ))}
        {Object.entries(MAP_SHAPES).map(([code, [, dot]]) => (dot && on.has(code) ? (
          <Circle key={`d${code}`} cx={dot[0]} cy={dot[1]} r={5} fill={shared.has(code) ? c.sun : fill} stroke={c.bg} strokeWidth={1.5} />
        ) : null))}
      </G>
    </Svg>
  );
});
