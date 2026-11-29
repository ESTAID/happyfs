import type { ReactNode } from 'react';

export function PageTitle({ children }: { children: ReactNode }) {
  return <h1 className="px-1 pt-4 pb-4 text-[1.625rem] leading-snug font-bold text-balance">{children}</h1>;
}

/** 흰 카드. 제목이 없으면 내용만 담는다. */
export function Section({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <section className="mb-3 rounded-card bg-surface p-5">
      {title ? <h2 className="mb-3 text-lg font-bold">{title}</h2> : null}
      {children}
    </section>
  );
}

/** 엄지가 닿는 화면 아래에 가장 중요한 버튼을 고정한다. */
export function BottomAction({ children }: { children: ReactNode }) {
  return <div className="ui-bottom">{children}</div>;
}

/** 저장하지 못한 이유처럼 바로 알려야 하는 글. */
export function Notice({ children }: { children: string | null }) {
  return children ? (
    <p role="alert" className="mt-3 rounded-control bg-[#fdecec] px-4 py-3 text-[0.9375rem] font-semibold text-[#b02323]">
      {children}
    </p>
  ) : null;
}

export function NameList({ title, names, ordered }: { title: string; names: string[]; ordered?: boolean }) {
  return (
    <div className="mt-3 grid grid-cols-[4rem_1fr] gap-2">
      <span className="text-muted">
        {title} {names.length}
      </span>
      <ul aria-label={title} className="flex flex-wrap gap-x-3 gap-y-1 font-medium">
        {names.length ? (
          names.map((name, i) => <li key={`${name}-${i}`}>{ordered ? `${i + 1}. ${name}` : name}</li>)
        ) : (
          <li className="font-normal text-muted">없음</li>
        )}
      </ul>
    </div>
  );
}
