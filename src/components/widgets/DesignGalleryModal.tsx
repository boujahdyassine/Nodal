import { useState } from 'react';
import { Layers, MousePointer2, Palette, Sliders, Sparkles, X } from 'lucide-react';
import { DESIGN_TOKENS, PALETTES, SWATCH_COLORS } from '../../core/theme';
import type { ThemeMode } from '../../core/types';
import {
  ColorSwatchGrid,
  IconButton,
  PillToggle,
  SegmentedControl,
  ThickSlider,
} from './CustomWidgets';

interface DesignGalleryModalProps {
  open: boolean;
  onClose: () => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
}

export function DesignGalleryModal({
  open,
  onClose,
  theme,
  onToggleTheme,
}: DesignGalleryModalProps) {
  const [toggleA, setToggleA] = useState(true);
  const [toggleB, setToggleB] = useState(false);
  const [seg, setSeg] = useState<'color' | 'shape' | 'text'>('color');
  const [radius, setRadius] = useState(14);
  const [padding, setPadding] = useState(16);
  const [thickness, setThickness] = useState(1.75);
  const [color, setColor] = useState<string | undefined>('#006FEE');

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-6 bg-black/45 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label="Design Gallery"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="glass-panel squircle-panel motion-enter w-full max-w-[760px] max-h-[86vh] flex flex-col rounded-[24px] overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border-hairline)]">
          <div>
            <h2 className="font-display text-[17px] font-semibold text-[var(--text-primary)]">
              Design Gallery
            </h2>
            <p className="text-[12px] text-[var(--text-muted)] mt-0.5">
              Interactive tokens and custom controls · Ctrl+Shift+G
            </p>
          </div>
          <div className="flex items-center gap-3">
            <PillToggle
              checked={theme === 'dark'}
              onChange={onToggleTheme}
              ariaLabel="Toggle dark theme"
              label={theme === 'dark' ? 'Dark' : 'Light'}
            />
            <IconButton label="Close gallery" size="sm" onClick={onClose} showTooltip={false}>
              <X className="w-4 h-4" />
            </IconButton>
          </div>
        </div>

        <div className="nodal-scroll overflow-y-auto p-6 space-y-6">
          <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-4">
              <div className="text-[12px] font-medium text-[var(--text-secondary)]">
                Segmented Control & Toggles
              </div>
              <SegmentedControl
                value={seg}
                onChange={setSeg}
                ariaLabel="Preview control mode"
                options={[
                  { value: 'color', label: 'Color', icon: <Palette className="w-3.5 h-3.5" /> },
                  { value: 'shape', label: 'Shape', icon: <Layers className="w-3.5 h-3.5" /> },
                  { value: 'text', label: 'Text', icon: <Sliders className="w-3.5 h-3.5" /> },
                ]}
              />
              <div className="space-y-3 pt-1">
                <PillToggle
                  checked={toggleA}
                  onChange={setToggleA}
                  label="Animated Transitions"
                  description="Spring interpolation for layout updates"
                />
                <PillToggle
                  checked={toggleB}
                  onChange={setToggleB}
                  label="Snap to Grid"
                  description="Align dragged nodes to 20 px intervals"
                />
              </div>
            </div>

            <div className="space-y-4">
              <div className="text-[12px] font-medium text-[var(--text-secondary)]">
                Thick Sliders
              </div>
              <ThickSlider label="Corner Radius" value={radius} min={4} max={28} unit=" px" onChange={setRadius} />
              <ThickSlider label="Padding" value={padding} min={8} max={28} unit=" px" onChange={setPadding} />
              <ThickSlider label="Line Thickness" value={thickness} min={1} max={5} step={0.25} unit=" px" onChange={setThickness} />
            </div>
          </section>

          <section className="border-t border-[var(--border-hairline)] pt-5 grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-3">
              <div className="text-[12px] font-medium text-[var(--text-secondary)]">
                Color Swatch Grid
              </div>
              <ColorSwatchGrid colors={SWATCH_COLORS.slice(0, 12)} value={color} onChange={setColor} />
            </div>
            <div className="space-y-3">
              <div className="text-[12px] font-medium text-[var(--text-secondary)]">
                Icon Buttons & Live Preview Node
              </div>
              <div className="flex items-center gap-2">
                <IconButton active label="Select tool" showTooltip={false}>
                  <MousePointer2 className="w-[18px] h-[18px]" strokeWidth={1.6} />
                </IconButton>
                <IconButton label="Style" showTooltip={false}>
                  <Palette className="w-[18px] h-[18px]" strokeWidth={1.6} />
                </IconButton>
                <IconButton label="Effects" showTooltip={false}>
                  <Sparkles className="w-[18px] h-[18px]" strokeWidth={1.6} />
                </IconButton>
                <div
                  className="ml-3 px-4 py-2.5 text-[14px] font-medium text-white nodal-node-shadow transition-all duration-150"
                  style={{
                    backgroundColor: color ?? '#162436',
                    borderRadius: radius,
                    paddingLeft: padding,
                    paddingRight: padding,
                    border: `${thickness}px solid rgba(255,255,255,0.22)`,
                  }}
                >
                  Sample Node
                </div>
              </div>
            </div>
          </section>

          <section className="border-t border-[var(--border-hairline)] pt-5 space-y-3">
            <div className="text-[12px] font-medium text-[var(--text-secondary)]">
              Depth Color Palettes & Radii Scale
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              {Object.values(PALETTES).map((p) => (
                <div
                  key={p.id}
                  className="squircle-control p-2.5 rounded-[12px] bg-[var(--bg-input)] space-y-2"
                >
                  <div className="flex gap-1">
                    {p.preview.map((hex) => (
                      <span
                        key={hex}
                        className="h-4 flex-1 rounded-md"
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                  <div className="text-[11px] font-medium text-[var(--text-primary)]">{p.name}</div>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap gap-4 text-[11px] font-mono-nums text-[var(--text-muted)] pt-1">
              <span>Panel {DESIGN_TOKENS.radii.panel}px</span>
              <span>Rail {DESIGN_TOKENS.radii.rail}px</span>
              <span>Node {DESIGN_TOKENS.radii.node}px</span>
              <span>Swatch {DESIGN_TOKENS.radii.swatch}px</span>
              <span>Motion {DESIGN_TOKENS.motion.fastMs}/{DESIGN_TOKENS.motion.baseMs}/{DESIGN_TOKENS.motion.slowMs}ms</span>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
