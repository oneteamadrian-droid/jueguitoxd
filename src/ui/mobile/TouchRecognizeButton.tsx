import React, { useEffect, useRef } from 'react';

interface TouchRecognizeButtonProps {
  onHold: (held: boolean) => void;
}

/** Touch counterpart of holding [E]: only mounted while a wavering echo is in reach. */
export const TouchRecognizeButton: React.FC<TouchRecognizeButtonProps> = ({ onHold }) => {
  const onHoldRef = useRef(onHold);
  onHoldRef.current = onHold;
  useEffect(() => () => onHoldRef.current(false), []);

  const release = (): void => onHold(false);
  return (
    <button
      type="button"
      data-testid="touch-recognize"
      onPointerDown={(e) => {
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        onHold(true);
      }}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}
      onContextMenu={(e) => e.preventDefault()}
      className="pointer-events-auto self-end y2k-cut-sm min-h-[44px] px-3 py-1 bg-[#1b150a]/92 border-2 border-[#c9973e] text-[#fbbf24] font-mono text-[11px] font-bold uppercase"
      style={{ touchAction: 'none' }}
    >
      Reconocer
    </button>
  );
};
