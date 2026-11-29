import 'server-only';
import { z } from 'zod';
import { PLACE_ID, type Place } from '@/lib/place';

export type PlaceResult = { ok: true; places: Place[] } | { ok: false; message: string };

const FAILED = '카카오맵을 검색하지 못했어요. 잠시 후 다시 시도해 주세요';
const response = z.object({
  documents: z.array(z.object({ id: z.string(), place_name: z.string(), road_address_name: z.string(), address_name: z.string() })),
});

/** 검색 결과는 고르는 화면에만 쓴다. 카카오 정책에 따라 장소 ID 말고는 저장하거나 캐시하지 않는다. */
export async function searchKakaoPlaces(input: string): Promise<PlaceResult> {
  const query = input.trim();
  if (query.length < 1 || query.length > 50) return { ok: false, message: '검색어를 1~50자로 입력해 주세요' };
  const key = process.env.KAKAO_REST_API_KEY;
  if (!key) return { ok: false, message: '카카오맵 검색이 설정되지 않았어요. 구장을 직접 입력해 주세요' };

  const url = new URL('/v2/local/search/keyword.json', process.env.KAKAO_LOCAL_URL ?? 'https://dapi.kakao.com');
  url.searchParams.set('query', query);
  url.searchParams.set('size', '10');
  try {
    const reply = await fetch(url, {
      headers: { Authorization: `KakaoAK ${key}` },
      cache: 'no-store',
      signal: AbortSignal.timeout(5000),
    });
    if (!reply.ok) throw new Error(`status ${reply.status}`);
    const { documents } = response.parse(await reply.json());
    const places = documents
      .filter((d) => PLACE_ID.test(d.id))
      .map((d) => ({ id: d.id, name: d.place_name, address: d.road_address_name || d.address_name }));
    return { ok: true, places };
  } catch (error) {
    console.error('kakao place search failed', error instanceof Error ? error.message : error);
    return { ok: false, message: FAILED };
  }
}
