import { useCallback, useEffect, useRef, useState } from 'react';
import { Copy, Minus, Square, X } from 'lucide-react';

interface TauriInternals {
  invoke?: <T = unknown>(cmd: string, args?: Record<string, unknown>) => Promise<T>;
}

function getTauriInvoke() {
  if (typeof window === 'undefined') return null;
  const internals = (window as unknown as { __TAURI_INTERNALS__?: TauriInternals }).__TAURI_INTERNALS__;
  return typeof internals?.invoke === 'function' ? internals.invoke.bind(internals) : null;
}

interface WindowControlsProps {
  visible: boolean;
  onVisibilityChange: (visible: boolean) => void;
}

/**
 * Zen Browser–style auto-hiding frameless window controls (Minimize, Maximize/Restore, Close).
 * Hidden at rest so the canvas reaches the very edge of the screen; glides in smoothly when
 * the cursor moves to the top edge or top-right corner, and supports dragging the window by
 * the top edge strip in the Windows desktop app (Tauri v2).
 */
export function WindowControls({ visible, onVisibilityChange }: WindowControlsProps) {
  const [isMaximized, setIsMaximized] = useState(false);
  const hideTimerRef = useRef<number | null>(null);
  const visibleRef = useRef(visible);
  visibleRef.current = visible;

  const clearHideTimer = useCallback(() => {
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  }, []);

  const showControls = useCallback(() => {
    clearHideTimer();
    if (!visibleRef.current) onVisibilityChange(true);
  }, [clearHideTimer, onVisibilityChange]);

  const scheduleHide = useCallback(() => {
    clearHideTimer();
    hideTimerRef.current = window.setTimeout(() => {
      onVisibilityChange(false);
    }, 180);
  }, [clearHideTimer, onVisibilityChange]);

  // Keep maximize/restore icon synced in both desktop (Tauri) and browser fullscreen preview
  const syncMaximized = useCallback(async () => {
    const invoke = getTauriInvoke();
    if (invoke) {
      try {
        const maxed = await invoke<boolean>('window_is_maximized');
        setIsMaximized(Boolean(maxed));
      } catch {
        // Ignore if unavailable
      }
      return;
    }
    setIsMaximized(Boolean(document.fullscreenElement));
  }, []);

  useEffect(() => {
    void syncMaximized();
    const onResize = () => void syncMaximized();
    const onFsChange = () => void syncMaximized();
    window.addEventListener('resize', onResize);
    document.addEventListener('fullscreenchange', onFsChange);
    return () => {
      window.removeEventListener('resize', onResize);
      document.removeEventListener('fullscreenchange', onFsChange);
    };
  }, [syncMaximized]);

  useEffect(() => {
    const onMouseMove = (e: MouseEvent) => {
      const vw = window.innerWidth;
      const inRevealZone =
        e.clientY <= 8 || (e.clientX >= vw - 190 && e.clientY <= 16);
      const inKeepZone =
        e.clientY <= 14 || (e.clientX >= vw - 196 && e.clientY <= 48);

      if (inRevealZone) {
        showControls();
      } else if (visibleRef.current) {
        if (inKeepZone) clearHideTimer();
        else scheduleHide();
      }
    };

    const onLeaveWindow = () => {
      clearHideTimer();
      if (visibleRef.current) onVisibilityChange(false);
    };

    window.addEventListener('mousemove', onMouseMove);
    document.addEventListener('mouseleave', onLeaveWindow);
    return () => {
      clearHideTimer();
      window.removeEventListener('mousemove', onMouseMove);
      document.removeEventListener('mouseleave', onLeaveWindow);
    };
  }, [clearHideTimer, onVisibilityChange, scheduleHide, showControls]);

  const handleMinimize = async () => {
    const invoke = getTauriInvoke();
    if (invoke) {
      try {
        await invoke('window_minimize');
      } catch {
        // Ignore
      }
      return;
    }
    onVisibilityChange(false);
  };

  const handleToggleMaximize = async () => {
    const invoke = getTauriInvoke();
    if (invoke) {
      try {
        await invoke('window_toggle_maximize');
        window.setTimeout(() => void syncMaximized(), 80);
      } catch {
        // Ignore
      }
      return;
    }
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      // Fullscreen may be blocked inside embedded preview iframes
    }
  };

  const handleClose = async () => {
    const invoke = getTauriInvoke();
    if (invoke) {
      try {
        await invoke('window_close');
      } catch {
        // Ignore
      }
      return;
    }
    onVisibilityChange(false);
  };

  const handleDragPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || e.detail === 2) return;
    const invoke = getTauriInvoke();
    if (invoke) {
      void invoke('window_start_dragging');
    }
  };

  return (
    <>
      {/* Thin invisible top drag strip for moving/maximizing the frameless desktop window */}
      <div
        data-tauri-drag-region
        aria-hidden="true"
        onMouseEnter={showControls}
        onPointerDown={handleDragPointerDown}
        onDoubleClick={() => void handleToggleMaximize()}
        className="fixed top-0 left-0 right-[138px] h-[10px] z-[65] select-none"
      />

      {/* Zen-style auto-hiding Minimize / Maximize / Close controls in top-right */}
      <div
        data-testid="zen-window-controls"
        data-visible={visible ? 'true' : 'false'}
        onMouseEnter={showControls}
        onMouseLeave={scheduleHide}
        className={`fixed top-0 right-0 z-[70] h-[34px] flex items-stretch overflow-hidden rounded-bl-[10px] border-b border-l border-[var(--border-hairline)] backdrop-blur-xl ${
          visible
            ? 'translate-y-0 opacity-100 pointer-events-auto shadow-[var(--shadow-2)]'
            : '-translate-y-full opacity-0 pointer-events-none'
        }`}
        style={{
          backgroundColor: 'var(--bg-surface-1)',
          transition: 'transform var(--ui-spring), opacity var(--ui-feedback)',
        }}
      >
        <button
          type="button"
          data-testid="window-minimize-btn"
          aria-label="Minimize window"
          title="Minimize"
          onClick={() => void handleMinimize()}
          className="w-[46px] h-[34px] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] active:opacity-80 transition-colors cursor-pointer"
        >
          <Minus className="w-[14px] h-[14px]" strokeWidth={1.75} />
        </button>

        <button
          type="button"
          data-testid="window-maximize-btn"
          aria-label={isMaximized ? 'Restore window' : 'Maximize window'}
          title={isMaximized ? 'Restore' : 'Maximize'}
          onClick={() => void handleToggleMaximize()}
          className="w-[46px] h-[34px] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] active:opacity-80 transition-colors cursor-pointer"
        >
          {isMaximized ? (
            <Copy className="w-[12px] h-[12px] -scale-x-100" strokeWidth={1.75} />
          ) : (
            <Square className="w-[11.5px] h-[11.5px]" strokeWidth={1.75} />
          )}
        </button>

        <button
          type="button"
          data-testid="window-close-btn"
          aria-label="Close window"
          title="Close"
          onClick={() => void handleClose()}
          className="w-[46px] h-[34px] flex items-center justify-center text-[var(--text-secondary)] hover:text-white hover:bg-[#E81123] active:bg-[#C50F1F] transition-colors cursor-pointer"
        >
          <X className="w-[14px] h-[14px]" strokeWidth={1.85} />
        </button>
      </div>
    </>
  );
}
