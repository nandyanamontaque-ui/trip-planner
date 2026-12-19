import { memo, useMemo, useRef, useState } from 'react';
import { PanResponder, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, G, Path } from 'react-native-svg';

import { MAP_H, MAP_SHAPES, MAP_W } from '@/lib/world-map-data';
import { useColors } from '@/lib/theme';

export type MapColors = { been: string; wish: string; both: string };

/**
 * A world map with the given countries filled in: been, want to go (bucket list) and, on someone else's profile,
 * the ones you've both been to. Countries too small to see get a dot. Zoom with the buttons, drag to move around.
 */
export const WorldMap = memo(function WorldMap({ visited, wish, both, colors, label, zoom = 1 }: {
  visited: string[]; wish?: string[]; both?: string[]; colors: MapColors; label: string; zoom?: number;
}) {
  const c = useColors();
  const on = new Set(visited);
  const want = new Set(wish ?? []);
  const shared = new Set(both ?? []);
  // The view is kept as a center point, so zooming in and out stays centered without extra state.
  const [mid, setMid] = useState({ x: MAP_W / 2, y: MAP_H / 2 });
  const [width, setWidth] = useState(1);
  const w = MAP_W / zoom, h = MAP_H / zoom;
  const box = {
    x: Math.min(Math.max(mid.x - w / 2, 0), MAP_W - w),
    y: Math.min(Math.max(mid.y - h / 2, 0), MAP_H - h),
  };
  const start = useRef(box);
  const live = useRef(box);
  live.current = box;
  const pan = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => zoom > 1,
    onMoveShouldSetPanResponder: (_e, g) => zoom > 1 && Math.abs(g.dx) + Math.abs(g.dy) > 4,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: () => { start.current = live.current; },
    onPanResponderMove: (_e, g) => {
      const k = w / width;
      const x = Math.min(Math.max(start.current.x - g.dx * k, 0), MAP_W - w);
      const y = Math.min(Math.max(start.current.y - g.dy * k, 0), MAP_H - h);
      setMid({ x: x + w / 2, y: y + h / 2 });
    },
  }), [zoom, w, h, width]);

  const fillOf = (code: string) => (shared.has(code) ? colors.both : on.has(code) ? colors.been : want.has(code) ? colors.wish : c.line);
  return (
    <View onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width || 1)} {...pan.panHandlers}
      style={{ width: '100%', aspectRatio: MAP_W / MAP_H, overflow: 'hidden', borderRadius: 12, cursor: zoom > 1 ? 'grab' : undefined } as any}>
      <Svg viewBox={`${box.x} ${box.y} ${w} ${h}`} width="100%" height="100%" accessibilityLabel={label} role="img">
        <G>
          {Object.entries(MAP_SHAPES).map(([code, [d]]) => (
            <Path key={code} d={d} fill={fillOf(code)} stroke={c.bg} strokeWidth={0.6 / Math.sqrt(zoom)} />
          ))}
          {Object.entries(MAP_SHAPES).map(([code, [, dot]]) => (dot && (on.has(code) || want.has(code)) ? (
            <Circle key={`d${code}`} cx={dot[0]} cy={dot[1]} r={5 / Math.sqrt(zoom)} fill={fillOf(code)} stroke={c.bg} strokeWidth={1.5 / Math.sqrt(zoom)} />
          ) : null))}
        </G>
      </Svg>
    </View>
  );
});
