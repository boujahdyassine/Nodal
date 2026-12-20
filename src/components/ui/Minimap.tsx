import React, { useMemo, useRef } from 'react';
import { getDepthMap, getHiddenNodeIds } from '../../core/graph';
import { computeBounds } from '../../core/layout';
import { getDepthColors } from '../../core/theme';
import type { Camera, MindMap } from '../../core/types';

interface MinimapProps {
  map: MindMap;
  onCameraChange: (cam: Camera) => void;
}

export function Minimap({ map, onCameraChange }: MinimapProps) {
  const ref = useRef<SVGSVGElement>(null);
  const w = 168;
  const h = 108;
  const pad = 40;

  const depths = useMemo(() => getDepthMap(map), [map]);
  const hidden = useMemo(() => getHiddenNodeIds(map), [map]);
  const bounds = useMemo(() => {
    const b = computeBounds(map);
    if (!b) return { x: -300, y: -200, width: 600, height: 400 };
    return {
      x: b.x - pad,
      y: b.y - pad,
      width: Math.max(400, b.width + pad * 2),
      height: Math.max(260, b.height + pad * 2),
    };
  }, [map]);

  const scale = Math.min((w - 16) / bounds.width, (h - 16) / bounds.height);
  const ox = (w - bounds.width * scale) / 2 - bounds.x * scale;
  const oy = (h - bounds.height * scale) / 2 - bounds.y * scale;

  const vpW = (window.innerWidth / map.camera.zoom) * scale;
  const vpH = (window.innerHeight / map.camera.zoom) * scale;
  const vpX = (map.camera.x * scale + ox) - vpW / 2;
  const vpY = (map.camera.y * scale + oy) - vpH / 2;

  const handleJump = (e: React.PointerEvent<SVGSVGElement>) => {
    const rect = ref.current?.getBoundingClientRect();
    if (!rect) return;
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    onCameraChange({
      ...map.camera,
      x: (mx - ox) / scale,
      y: (my - oy) / scale,
    });
  };

  return (
    <div
      className="glass-bar squircle-card fixed right-4 bottom-4 z-30 rounded-[16px] overflow-hidden hidden sm:block"
      style={{ width: w, height: h }}
      aria-label="Canvas minimap"
    >
      <svg
        ref={ref}
        width={w}
        height={h}
        className="block cursor-pointer"
        onPointerDown={(e) => {
          handleJump(e);
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (e.buttons === 1) handleJump(e);
        }}
      >
        {Object.values(map.edges).map((edge) => {
          if (hidden.has(edge.from) || hidden.has(edge.to)) return null;
          const f = map.nodes[edge.from];
          const t = map.nodes[edge.to];
          if (!f || !t) return null;
          return (
            <line
              key={edge.id}
              x1={(f.position.x + f.size.width / 2) * scale + ox}
              y1={(f.position.y + f.size.height / 2) * scale + oy}
              x2={(t.position.x + t.size.width / 2) * scale + ox}
              y2={(t.position.y + t.size.height / 2) * scale + oy}
              stroke={map.view.theme === 'dark' ? 'rgba(255,255,255,0.22)' : 'rgba(0,0,0,0.22)'}
              strokeWidth={1}
            />
          );
        })}
        {Object.values(map.nodes).map((node) => {
          if (hidden.has(node.id)) return null;
          const dc = getDepthColors(map.view.palette, depths[node.id] ?? 0, map.view.theme);
          return (
            <rect
              key={node.id}
              x={node.position.x * scale + ox}
              y={node.position.y * scale + oy}
              width={Math.max(4, node.size.width * scale)}
              height={Math.max(3, node.size.height * scale)}
              rx={2}
              fill={node.style.color ?? dc.border}
              opacity={0.9}
            />
          );
        })}
        <rect
          x={vpX}
          y={vpY}
          width={Math.max(8, vpW)}
          height={Math.max(8, vpH)}
          rx={3}
          fill="rgba(0,111,238,0.12)"
          stroke="#006FEE"
          strokeWidth={1.2}
        />
      </svg>
    </div>
  );
}
