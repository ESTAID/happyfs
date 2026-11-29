'use client';

import { useState, type ReactNode } from 'react';
import { Button } from './button';
import { Sheet } from './sheet';

interface Props {
  label: string;
  /** 줄 오른쪽에 보이는 현재 값 */
  value?: string;
  title?: string;
  /** cta: 화면 아래에 고정한 큰 버튼 */
  trigger?: 'row' | 'cta';
  children: (close: () => void) => ReactNode;
}

/** 누르면 시트가 열리는 줄 또는 버튼. */
export function SheetTrigger({ label, value, title = label, trigger = 'row', children }: Props) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <>
      {trigger === 'cta' ? (
        <Button variant="primary" size="large" block onClick={() => setOpen(true)}>
          {label}
        </Button>
      ) : (
        <button type="button" className="ui-row" onClick={() => setOpen(true)}>
          <span className="grow">{label}</span>
          {value ? <span className="font-normal text-muted">{value}</span> : null}
        </button>
      )}
      <Sheet title={title} open={open} onClose={close}>
        {children(close)}
      </Sheet>
    </>
  );
}
