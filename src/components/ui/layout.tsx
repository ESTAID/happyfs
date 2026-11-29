import type { ReactNode } from 'react';

export function PageTitle({ children }: { children: ReactNode }) {
  return <h1 className="pt-8 pb-4 text-2xl font-bold">{children}</h1>;
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="border-t-2 border-black py-6">
      <h2 className="mb-3 text-lg font-bold">{title}</h2>
      {children}
    </section>
  );
}

/** 저장하지 못한 이유처럼 바로 알려야 하는 글. */
export function Notice({ children }: { children: string | null }) {
  return children ? (
    <p role="alert" className="mt-2 border-l-4 border-danger pl-3 text-sm font-bold text-danger">
      {children}
    </p>
  ) : null;
}

export function NameList({ title, names, ordered }: { title: string; names: string[]; ordered?: boolean }) {
  return (
    <div className="mt-3 grid grid-cols-[4rem_1fr] gap-2">
      <span className="text-sm text-muted">
        {title} {names.length}
      </span>
      <ul aria-label={title} className="flex flex-wrap gap-x-3 gap-y-1">
        {names.length ? (
          names.map((name, i) => <li key={`${name}-${i}`}>{ordered ? `${i + 1}. ${name}` : name}</li>)
        ) : (
          <li className="text-muted">없음</li>
        )}
      </ul>
    </div>
  );
}
