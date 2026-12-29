import { useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';

interface BloxTouchControlsProps {
  visible: boolean;
  onMove: (x: number, y: number) => void;
  onLook: (dx: number, dy: number) => void;
  onJump: (down: boolean) => void;
  onSprint: (down: boolean) => void;
}

const MAX_R = 42;

export function BloxTouchControls({ visible, onMove, onLook, onJump, onSprint }: BloxTouchControlsProps) {
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const [sprinting, setSprinting] = useState(false);
  const joyId = useRef<number | null>(null);
  const joyOrigin = useRef({ x: 0, y: 0 });
  const lookId = useRef<number | null>(null);
  const lookLast = useRef({ x: 0, y: 0 });

  if (!visible) return null;

  const updateJoy = (cx: number, cy: number) => {
    const dx = cx - joyOrigin.current.x;
    const dy = cy - joyOrigin.current.y;
    const d = Math.hypot(dx, dy);
    const c = Math.min(d, MAX_R);
    const a = d > 0.01 ? Math.atan2(dy, dx) : 0;
    const kx = Math.cos(a) * c;
    const ky = Math.sin(a) * c;
    setKnob({ x: kx, y: ky });
    onMove(kx / MAX_R, -ky / MAX_R);
  };

  return (
    <>
      {/* Right-side orbit touch area */}
      <div
        className="fixed top-16 right-0 bottom-20 left-1/3 z-[6] touch-none"
        onPointerDown={(e: ReactPointerEvent<HTMLDivElement>) => {
          if (lookId.current !== null) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          lookId.current = e.pointerId;
          lookLast.current = { x: e.clientX, y: e.clientY };
        }}
        onPointerMove={(e: ReactPointerEvent<HTMLDivElement>) => {
          if (lookId.current !== e.pointerId) return;
          const dx = e.clientX - lookLast.current.x;
          const dy = e.clientY - lookLast.current.y;
          lookLast.current = { x: e.clientX, y: e.clientY };
          onLook(dx, dy);
        }}
        onPointerUp={() => {
          lookId.current = null;
        }}
        onPointerCancel={() => {
          lookId.current = null;
        }}
      />

      {/* Left joystick */}
      <div className="fixed bottom-20 left-4 z-10 flex flex-col items-center gap-2 touch-none">
        <button
          type="button"
          onPointerDown={(e) => {
            e.stopPropagation();
            const next = !sprinting;
            setSprinting(next);
            onSprint(next);
          }}
          className={`rounded-md border px-3 py-1 text-[11px] font-bold ${
            sprinting ? 'border-amber-300 bg-amber-400 text-slate-950' : 'border-white/20 bg-slate-950/65 text-slate-100'
          }`}
        >
          Corri
        </button>
        <div
          className="relative flex h-[108px] w-[108px] items-center justify-center rounded-full border-2 border-white/25 bg-slate-950/50"
          onPointerDown={(e) => {
            e.stopPropagation();
            if (joyId.current !== null) return;
            const r = e.currentTarget.getBoundingClientRect();
            joyOrigin.current = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
            e.currentTarget.setPointerCapture(e.pointerId);
            joyId.current = e.pointerId;
            updateJoy(e.clientX, e.clientY);
          }}
          onPointerMove={(e) => {
            if (joyId.current !== e.pointerId) return;
            e.stopPropagation();
            updateJoy(e.clientX, e.clientY);
          }}
          onPointerUp={() => {
            joyId.current = null;
            setKnob({ x: 0, y: 0 });
            onMove(0, 0);
          }}
          onPointerCancel={() => {
            joyId.current = null;
            setKnob({ x: 0, y: 0 });
            onMove(0, 0);
          }}
        >
          <div
            className="h-10 w-10 rounded-full border-2 border-amber-200 bg-white/30"
            style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }}
          />
        </div>
      </div>

      {/* Right jump button */}
      <button
        type="button"
        onPointerDown={(e) => {
          e.stopPropagation();
          e.currentTarget.setPointerCapture(e.pointerId);
          onJump(true);
        }}
        onPointerUp={(e) => {
          e.stopPropagation();
          onJump(false);
        }}
        onPointerCancel={(e) => {
          e.stopPropagation();
          onJump(false);
        }}
        className="fixed right-5 bottom-24 z-10 flex h-16 w-16 items-center justify-center rounded-full border-2 border-white/25 bg-sky-500/75 text-xs font-extrabold text-white touch-none active:scale-95"
      >
        Salta
      </button>
    </>
  );
}
