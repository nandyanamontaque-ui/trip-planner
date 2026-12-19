import { geoGraticule10, geoOrthographic, geoPath } from 'd3-geo';
import type { MultiPolygon } from 'geojson';
import { memo, useMemo, useRef, useState } from 'react';
import { PanResponder, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { GLOBE_SHAPES } from '@/lib/globe-data';
import { useColors, useScheme } from '@/lib/theme';

import type { MapColors } from './world-map';

// Country outlines as lon/lat shapes, built once.
let FEATURES: { code: string; geo: MultiPolygon }[] | null = null;
function features() {
  if (!FEATURES) {
    FEATURES = Object.entries(GLOBE_SHAPES).map(([code, s]) => ({
      code,
      geo: {
        type: 'MultiPolygon',
        coordinates: s.split('|').map((ring) => [ring.split(' ').map((p) => p.split(',').map((n) => Number(n) / 10))]),
      },
    }));
  }
  return FEATURES;
}
const GRID = geoGraticule10();

/** A globe you can spin by dragging, with the same colors as the flat map. Starts facing your countries. */
export const Globe = memo(function Globe({ visited, wish, both, colors, label, zoom = 1, center }: {
  visited: string[]; wish?: string[]; both?: string[]; colors: MapColors; label: string; zoom?: number; center?: [number, number];
}) {
  const c = useColors();
  const dark = useScheme() === 'dark';
  const [size, setSize] = useState(300);
  const [rot, setRot] = useState<[number, number]>(() => [-(center?.[0] ?? 0), -(center?.[1] ?? 20)]);
  const start = useRef(rot);
  const live = useRef(rot);
  live.current = rot;
  const pan = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: () => { start.current = live.current; },
    onPanResponderMove: (_e, g) => {
      const k = 0.35 / zoom;
      setRot([start.current[0] + g.dx * k, Math.max(-85, Math.min(85, start.current[1] - g.dy * k))]);
    },
  }), [zoom]);

  const on = new Set(visited), want = new Set(wish ?? []), shared = new Set(both ?? []);
  const r = size / 2;
  const proj = geoOrthographic().scale(r * 0.96 * zoom).translate([r, r]).rotate([rot[0], rot[1]]).clipAngle(90);
  const path = geoPath(proj);
  const fillOf = (code: string) => (shared.has(code) ? colors.both : on.has(code) ? colors.been : want.has(code) ? colors.wish : c.line);
  return (
    <View onLayout={(e: LayoutChangeEvent) => setSize(Math.min(e.nativeEvent.layout.width, 420) || 300)} {...pan.panHandlers}
      style={{ width: '100%', alignItems: 'center', cursor: 'grab' } as any}>
      <View style={{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden' }}>
        <Svg width={size} height={size} accessibilityLabel={label} role="img">
          <Circle cx={r} cy={r} r={r * 0.96 * zoom} fill={dark ? '#1b2b33' : '#dfeaf0'} stroke={c.line} strokeWidth={1} />
          <Path d={path(GRID) ?? ''} fill="none" stroke={c.line} strokeWidth={0.5} opacity={0.7} />
          {features().map((f) => {
            const d = path(f.geo);
            return d ? <Path key={f.code} d={d} fill={fillOf(f.code)} stroke={c.bg} strokeWidth={0.5} /> : null;
          })}
        </Svg>
      </View>
    </View>
  );
});
