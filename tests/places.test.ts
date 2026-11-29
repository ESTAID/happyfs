import { mapUrl } from '@/lib/place';
import { searchKakaoPlaces } from '@/server/places';

const doc = (over = {}) => ({
  id: '27531028', place_name: '풋살파크 2구장', road_address_name: '인천 연수구 예시로 1', address_name: '인천 연수구 예시동 1',
  place_url: 'http://place.map.kakao.com/27531028', phone: '032-000-0000', ...over,
});
const reply = (documents: unknown[], status = 200) => vi.fn(async () => Response.json({ documents }, { status }));

beforeEach(() => vi.stubEnv('KAKAO_REST_API_KEY', 'key'));
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

test('고르는 데 필요한 값만 돌려준다', async () => {
  vi.stubGlobal('fetch', reply([doc()]));
  expect(await searchKakaoPlaces('풋살파크')).toEqual({
    ok: true, places: [{ id: '27531028', name: '풋살파크 2구장', address: '인천 연수구 예시로 1' }],
  });
});

test('도로명 주소가 없으면 지번 주소를 보여 준다', async () => {
  vi.stubGlobal('fetch', reply([doc({ road_address_name: '' })]));
  expect(await searchKakaoPlaces('풋살')).toMatchObject({ places: [{ address: '인천 연수구 예시동 1' }] });
});

test('검색어를 인코딩하고 키는 헤더로만 보낸다', async () => {
  const fetch = reply([]);
  vi.stubGlobal('fetch', fetch);
  await searchKakaoPlaces('A&size=45 구장');
  const [url, init] = fetch.mock.calls[0] as unknown as [URL, RequestInit];
  expect(url.origin + url.pathname).toBe('https://dapi.kakao.com/v2/local/search/keyword.json');
  expect(url.searchParams.get('query')).toBe('A&size=45 구장');
  expect(url.searchParams.get('size')).toBe('10');
  expect(String(url)).not.toContain('key=');
  expect(init.headers).toEqual({ Authorization: 'KakaoAK key' });
  expect(init.cache).toBe('no-store');
});

test.each(['', '   ', 'x'.repeat(51)])('검색어 %j는 카카오를 부르지 않는다', async (query) => {
  const fetch = reply([]);
  vi.stubGlobal('fetch', fetch);
  expect(await searchKakaoPlaces(query)).toMatchObject({ ok: false });
  expect(fetch).not.toHaveBeenCalled();
});

test('키가 없으면 직접 입력하라고 알린다', async () => {
  vi.stubEnv('KAKAO_REST_API_KEY', '');
  expect(await searchKakaoPlaces('풋살')).toEqual({ ok: false, message: '카카오맵 검색이 설정되지 않았어요. 구장을 직접 입력해 주세요' });
});

test.each([401, 403, 429, 500])('카카오가 %i를 돌려주면 이유를 숨기고 실패로 알린다', async (status) => {
  vi.stubGlobal('fetch', reply([], status));
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  expect(await searchKakaoPlaces('풋살')).toEqual({ ok: false, message: '카카오맵을 검색하지 못했어요. 잠시 후 다시 시도해 주세요' });
});

test('연결하지 못해도 실패로 알린다', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('network'); }));
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  expect(await searchKakaoPlaces('풋살')).toMatchObject({ ok: false });
});

test('ID가 숫자가 아닌 결과는 뺀다', async () => {
  vi.stubGlobal('fetch', reply([doc({ id: '../evil' }), doc()]));
  expect(await searchKakaoPlaces('풋살')).toMatchObject({ places: [{ id: '27531028' }] });
});

test('연결한 장소가 있으면 그 화면을, 없으면 검색 화면을 연다', () => {
  expect(mapUrl({ venuePlaceId: '27531028', venueName: '구장', venueAddress: '주소' })).toBe('https://place.map.kakao.com/27531028');
  expect(mapUrl({ venuePlaceId: null, venueName: '구장', venueAddress: '인천 1' })).toBe('https://map.kakao.com/link/search/%EC%9D%B8%EC%B2%9C%201');
});
