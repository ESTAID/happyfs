import type { PublicMatch } from './match';

/** 카카오 장소 ID. 저장하는 값은 이것뿐이고 주소(URL)는 ID로 만든다. */
export const PLACE_ID = /^\d{1,20}$/;

export interface Place {
  id: string;
  name: string;
  address: string;
}

export function mapUrl(match: Pick<PublicMatch, 'venuePlaceId' | 'venueName' | 'venueAddress'>): string {
  if (match.venuePlaceId) return `https://place.map.kakao.com/${match.venuePlaceId}`;
  return `https://map.kakao.com/link/search/${encodeURIComponent(match.venueAddress || match.venueName || '')}`;
}
