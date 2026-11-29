'use client';

import { useState } from 'react';
import type { Place } from '@/lib/place';
import { searchPlaces } from '@/server/actions';
import { Button, Field, Notice, Sheet } from '../ui';

interface Props {
  placeId: string;
  venue: string;
  onPick: (placeId: string) => void;
}

/** 고른 장소의 ID만 넘긴다. 이름과 주소는 카카오 정책 때문에 저장하지 않으므로 채우지 않는다. */
export function PlacePicker({ placeId, venue, onPick }: Props) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <input type="hidden" name="placeId" value={placeId} />
      {placeId ? (
        <div className="flex items-center justify-between gap-2">
          <p className="font-semibold">카카오맵 장소를 연결했어요</p>
          <Button size="small" onClick={() => onPick('')}>
            연결 해제
          </Button>
        </div>
      ) : (
        <Button block onClick={() => setOpen(true)}>
          카카오맵에서 찾기
        </Button>
      )}
      <Sheet title="카카오맵에서 찾기" open={open} onClose={() => setOpen(false)}>
        <Search
          initial={venue}
          onPick={(id) => {
            onPick(id);
            setOpen(false);
          }}
        />
      </Sheet>
    </div>
  );
}

function Search({ initial, onPick }: { initial: string; onPick: (id: string) => void }) {
  const [query, setQuery] = useState(initial);
  const [places, setPlaces] = useState<Place[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function search() {
    if (busy) return;
    setBusy(true);
    try {
      const result = await searchPlaces(query);
      setError(result.ok ? null : result.message);
      setPlaces(result.ok ? result.places : null);
    } catch {
      setError('카카오맵을 검색하지 못했어요. 연결을 확인해 주세요');
      setPlaces(null);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Field label="구장 이름이나 주소">
        {(props) => (
          <input
            {...props}
            type="search"
            value={query}
            maxLength={50}
            autoComplete="off"
            enterKeyHint="search"
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              // 매칭 form 안에 있으므로 Enter가 저장으로 이어지지 않게 막는다. 한글 조합 중의 Enter는 무시한다.
              if (event.key !== 'Enter') return;
              event.preventDefault();
              if (!event.nativeEvent.isComposing) void search();
            }}
          />
        )}
      </Field>
      <Button variant="primary" size="large" block className="mt-3" busy={busy} onClick={search}>
        {busy ? '찾는 중' : '검색'}
      </Button>
      <Notice>{error}</Notice>
      {places && !places.length ? <p className="mt-4 text-muted">찾은 장소가 없어요. 이름을 바꿔 다시 검색해 주세요.</p> : null}
      {places?.length ? (
        <>
          <p className="mt-4 text-sm text-muted">고르면 지도 링크만 저장돼요. 구장 이름과 주소는 직접 적어 주세요.</p>
          <ul>
            {places.map((place) => (
              <li key={place.id} className="border-b border-line last:border-0">
                <button type="button" className="ui-row" onClick={() => onPick(place.id)}>
                  <span className="min-w-0">
                    <span className="block">{place.name}</span>
                    <span className="block font-normal text-muted">{place.address}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </>
  );
}
