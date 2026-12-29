/** The line icons of the app (lucide, ISC licence), by what they stand for. */
import {
  Check, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Clock, Copy, Download, GraduationCap, Info, Keyboard,
  Map, Maximize2, Minimize2, Minus, Play, Plus, Server, Settings, Square, SquareTerminal, Star, SunMoon, Trash2,
  TriangleAlert, Trophy, Undo2, Redo2, Wrench, X, Zap, type LucideIcon,
} from 'lucide-react';

const ICONS = {
  close: X,
  plus: Plus,
  check: Check,
  left: ChevronLeft,
  right: ChevronRight,
  down: ChevronDown,
  up: ChevronUp,
  star: Star,
  play: Play,
  minus: Minus,
  square: Minimize2,
  box: Star,
  fill: Square,
  trash: Trash2,
  copy: Copy,
  download: Download,
  grow: Maximize2,
  gear: Settings,
  keys: Keyboard,
  wrench: Wrench,
  map: Map,
  rack: Server,
  cap: GraduationCap,
  zap: Zap,
  sun: SunMoon,
  terminal: SquareTerminal,
  warning: TriangleAlert,
  clock: Clock,
  trophy: Trophy,
  info: Info,
  undo: Undo2,
  redo: Redo2,
} satisfies Record<string, LucideIcon>;

export type IconName = keyof typeof ICONS;

/** Solid shapes: an earned star is told from a missing one by its fill, not only by its colour. */
const SOLID: ReadonlySet<IconName> = new Set<IconName>(['star', 'fill', 'play']);

interface UiIconProps {
  name: IconName;
  /** Width and height in pixels; 18 unless the place is tight. */
  size?: number;
  className?: string;
  /** Read aloud instead of hiding the sign. */
  label?: string;
}

export function UiIcon({ name, size = 18, className, label }: UiIconProps) {
  const Drawing = ICONS[name];
  return (
    <Drawing
      size={size}
      strokeWidth={1.5}
      fill={SOLID.has(name) ? 'currentColor' : 'none'}
      className={className}
      style={{ flex: 'none' }}
      {...(label === undefined ? { 'aria-hidden': true } : { role: 'img', 'aria-label': label })}
    />
  );
}
