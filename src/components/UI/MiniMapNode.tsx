import type { CSSProperties } from 'react';

type MiniMapNodeProps = {
  x: number;
  y: number;
  width: number;
  height: number;
  id: string;
  data?: any;
  style?: CSSProperties;
};

/**
 * A device in the minimap: a block on the floor with an ink frame and its name.
 * The minimap draws at about a tenth of the size of the map, so frame and name are large.
 */
export default function MiniMapNode({ x, y, width, height, id, data }: MiniMapNodeProps) {
  const label = String(data?.hostname || id);
  const linked = data?.ports?.some((port: { status?: string }) => port.status === 'up');
  const fill = data?.isActive ? 'var(--select)' : 'var(--panel)';
  const stroke = data?.isActive || data?.ospfEnabled ? 'var(--accent)' : linked ? 'var(--ok)' : 'var(--line-strong)';
  const fontSize = Math.min(height * 0.4, width / (label.length * 0.66 + 0.6));
  return (
    <g transform={`translate(${x},${y})`} shapeRendering="crispEdges">
      <rect width={width} height={height} fill={fill} stroke={stroke} strokeWidth={14} />
      <text
        x={width / 2}
        y={height / 2}
        textAnchor="middle"
        dominantBaseline="central"
        fontSize={fontSize}
        fontWeight={700}
        fill="var(--text)"
        style={{ pointerEvents: 'none' }}
      >
        {label}
      </text>
    </g>
  );
}
