'use client';

import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';

interface Props {
  label: string;
  tabs: { id: string; label: string; content: ReactNode }[];
}

/** 보이지 않는 탭도 지우지 않고 감춰 입력하던 값을 남긴다. */
export function Tabs({ label, tabs }: Props) {
  const [active, setActive] = useState(tabs[0]?.id);
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const base = useId();

  function onKeyDown(event: KeyboardEvent, index: number) {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    const next = (index + step + tabs.length) % tabs.length;
    setActive(tabs[next]!.id);
    buttons.current[next]?.focus();
  }

  return (
    <>
      <div role="tablist" aria-label={label} className="mb-3 grid auto-cols-fr grid-flow-col gap-1 rounded-control bg-line p-1">
        {tabs.map((tab, i) => (
          <button
            key={tab.id}
            ref={(el) => {
              buttons.current[i] = el;
            }}
            type="button"
            role="tab"
            id={`${base}-${tab.id}`}
            aria-controls={`${base}-${tab.id}-panel`}
            aria-selected={tab.id === active}
            tabIndex={tab.id === active ? 0 : -1}
            className={`min-h-11 rounded-xl font-semibold ${tab.id === active ? 'bg-surface text-ink' : 'text-muted'}`}
            onClick={() => setActive(tab.id)}
            onKeyDown={(event) => onKeyDown(event, i)}
          >
            {tab.label}
          </button>
        ))}
      </div>
      {tabs.map((tab) => (
        <div key={tab.id} role="tabpanel" id={`${base}-${tab.id}-panel`} aria-labelledby={`${base}-${tab.id}`} hidden={tab.id !== active}>
          {tab.content}
        </div>
      ))}
    </>
  );
}
