'use client';

import { useEffect, useId, useRef, type ReactNode } from 'react';

interface Props {
  title: string;
  open: boolean;
  onClose: () => void;
  children: ReactNode;
}

/** 배경을 눌러도 닫지 않는다. 입력하던 내용을 실수로 잃지 않게 하기 위해서다. */
export function Sheet({ title, open, onClose, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!open || !dialog) return;
    const scroll = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
    return () => {
      document.body.style.overflow = scroll;
      if (typeof dialog.close === 'function') dialog.close();
    };
  }, [open]);

  if (!open) return null;
  return (
    <dialog
      ref={ref}
      className="ui-sheet"
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 id={titleId} className="text-xl font-bold">
          {title}
        </h2>
        <button type="button" aria-label="닫기" className="-mr-2 flex size-11 shrink-0 items-center justify-center text-2xl text-muted" onClick={onClose}>
          ×
        </button>
      </div>
      {children}
    </dialog>
  );
}
