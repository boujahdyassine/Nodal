export type NodeId = string;
export type EdgeId = string;

export type NodeKind = 'text' | 'note' | 'checklist' | 'link' | 'image';
export type NodeShape = 'rounded' | 'pill' | 'sharp';
export type EdgeKind = 'Hierarchy' | 'CrossLink';
export type ConnectorStyle = 'bezier' | 'straight' | 'orthogonal';
export type LayoutMode = 'manual' | 'tree-lr' | 'tree-td' | 'radial';
export type PaletteId = 'studio' | 'ocean' | 'forest' | 'sunset' | 'mono';
export type ThemeMode = 'dark' | 'light';
export type ToolMode = 'select' | 'pan' | 'text' | 'add' | 'link';
export type HandleSide = 'left' | 'right' | 'top' | 'bottom';

export interface ChecklistItem {
  id: string;
  text: string;
  done: boolean;
}

export interface Point {
  x: number;
  y: number;
}

export interface Size {
  width: number;
  height: number;
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface NodeStyleOverride {
  color?: string;
  textColor?: string;
  shape?: NodeShape;
  fontSize?: number;
  cornerRadius?: number;
  paddingX?: number;
  paddingY?: number;
  filled?: boolean;
}

export interface NodeContent {
  title: string;
  body?: string;
  checklist?: ChecklistItem[];
  url?: string;
  imageUrl?: string;
  tags?: string[];
}

export interface MindNode {
  id: NodeId;
  kind: NodeKind;
  content: NodeContent;
  position: Point;
  size: Size;
  style: NodeStyleOverride;
  collapsed: boolean;
  junction?: boolean;
}

export interface EdgeStyleOverride {
  color?: string;
  thickness?: number;
  style?: ConnectorStyle;
  dashed?: boolean;
  arrow?: boolean;
}

export interface MindEdge {
  id: EdgeId;
  from: NodeId;
  to: NodeId;
  kind: EdgeKind;
  order: number;
  label?: string;
  fromSide?: HandleSide;
  toSide?: HandleSide;
  style?: EdgeStyleOverride;
}

export interface ViewSettings {
  palette: PaletteId;
  connectorStyle: ConnectorStyle;
  layoutMode: LayoutMode;
  lineThickness: number;
  arrowheads: boolean;
  showLabels: boolean;
  showGrid: boolean;
  snapToGrid: boolean;
  gridSize: number;
  nodeCornerRadius: number;
  nodePaddingX: number;
  nodePaddingY: number;
  horizontalSpacing: number;
  verticalSpacing: number;
  showMinimap: boolean;
  showOutlineStrip: boolean;
  reduceMotion: boolean;
  autoLayout: boolean;
  theme: ThemeMode;
}

export interface Camera {
  x: number;
  y: number;
  zoom: number;
}

export interface MapMetadata {
  formatVersion: number;
  title: string;
  createdAt: string;
  updatedAt: string;
}

export interface MindMap {
  id: string;
  metadata: MapMetadata;
  nextNodeId: number;
  nextEdgeId: number;
  nodes: Record<NodeId, MindNode>;
  edges: Record<EdgeId, MindEdge>;
  view: ViewSettings;
  camera: Camera;
}

export interface ClipboardData {
  nodes: MindNode[];
  edges: MindEdge[];
  rootIds: NodeId[];
}

export const FORMAT_VERSION = 1;
