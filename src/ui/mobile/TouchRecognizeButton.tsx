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
      className="pointer-events-auto self-end y2k-cut-sm min-h-[44px] px-3 py-1.5 bg-[#131416]/94 border border-[#a47c43] text-[#c9973e] text-[13px] font-semibold"
      style={{ touchAction: 'none' }}
    >
      Reconocer
    </button>
  );
};
