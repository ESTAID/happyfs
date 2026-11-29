'use server';

import { revalidatePath } from 'next/cache';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import type { Actual, Choice, MatchStatus } from '@/lib/match';
import { safeNext } from '@/lib/safe-next';
import { adminClient, userClient } from '@/lib/supabase/server';
import { isBootstrapCode } from './bootstrap';
import { readMatchForm, readSettingsForm } from './forms';
import { searchKakaoPlaces, type PlaceResult } from './places';
import { getViewer } from './queries';
import { FALLBACK, toResult, type ActionResult } from './result';

// 권한과 상태 검사는 DB 함수가 한다. 여기서는 입력을 정리해 호출만 한다.
async function callRpc(name: string, args: Record<string, unknown> = {}): Promise<ActionResult> {
  const supabase = await userClient();
  const { error } = await supabase.rpc(name, args);
  const result = toResult(error);
  if (!result.ok && result.message === FALLBACK) console.error(`rpc ${name} failed`, error?.code);
  // 실패했을 때 화면을 새로 그리면 이유를 보여 줄 컴포넌트가 사라질 수 있다.
  if (result.ok) revalidatePath('/', 'layout');
  return result;
}

const NEXT_COOKIE = 'happyfs-next';

export async function signIn(formData: FormData): Promise<void> {
  const store = await cookies();
  store.set(NEXT_COOKIE, safeNext(String(formData.get('next') ?? '')), {
    httpOnly: true, sameSite: 'lax', maxAge: 600, path: '/', secure: process.env.NODE_ENV === 'production',
  });
  const supabase = await userClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'kakao',
    options: { redirectTo: `${process.env.NEXT_PUBLIC_SITE_URL}/auth/callback`, scopes: 'profile_nickname' },
  });
  redirect(error || !data.url ? '/login?error=1' : data.url);
}

export async function signOut(): Promise<void> {
  const supabase = await userClient();
  await supabase.auth.signOut();
  redirect('/');
}

export async function requestJoin(formData: FormData): Promise<ActionResult> {
  const name = String(formData.get('name') ?? '').trim();
  if (name.length < 1 || name.length > 20) return { ok: false, message: '이름을 1~20자로 입력해 주세요' };
  return callRpc('request_join', { p_name: name });
}

export async function bootstrap(formData: FormData): Promise<ActionResult> {
  const supabase = await userClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return { ok: false, message: '로그인이 필요해요' };
  if (!isBootstrapCode(String(formData.get('code') ?? ''), process.env.BOOTSTRAP_CODE)) {
    return { ok: false, message: '초기 코드가 맞지 않아요' };
  }
  const { error } = await adminClient().rpc('bootstrap_member', { p_id: data.user.id });
  revalidatePath('/', 'layout');
  return toResult(error);
}

export async function approveMember(id: string) {
  return callRpc('approve_member', { p_id: id });
}

export async function renameMember(id: string, formData: FormData): Promise<ActionResult> {
  const name = String(formData.get('name') ?? '').trim();
  if (name.length < 1 || name.length > 20) return { ok: false, message: '이름을 1~20자로 입력해 주세요' };
  return callRpc('rename_member', { p_id: id, p_name: name });
}

export async function setMemberActive(id: string, active: boolean) {
  return callRpc('set_member_active', { p_id: id, p_active: active });
}

export async function setMemberAdmin(id: string, admin: boolean) {
  return callRpc('set_member_admin', { p_id: id, p_admin: admin });
}

export async function updateSettings(formData: FormData): Promise<ActionResult> {
  const form = readSettingsForm(formData);
  return form.ok ? callRpc('update_settings', form.value) : form;
}

export async function ensureThisWeekMatch() {
  return callRpc('ensure_this_week_match');
}

export async function castVote(match: string, choice: Choice) {
  return callRpc('cast_vote', { p_match: match, p_choice: choice });
}

export async function addGuest(match: string, formData: FormData): Promise<ActionResult> {
  const name = String(formData.get('name') ?? '').trim();
  if (name.length < 1 || name.length > 20) return { ok: false, message: '용병 이름을 1~20자로 입력해 주세요' };
  return callRpc('add_guest', { p_match: match, p_name: name });
}

export async function removeGuest(id: string) {
  return callRpc('remove_guest', { p_id: id });
}

export async function setCapacity(match: string, formData: FormData): Promise<ActionResult> {
  const capacity = Number(formData.get('capacity'));
  if (!Number.isInteger(capacity) || capacity < 1 || capacity > 100) {
    return { ok: false, message: '정원은 1~100명으로 입력해 주세요' };
  }
  return callRpc('set_match_capacity', { p_match: match, p_capacity: capacity });
}

export async function saveMatchInfo(match: string, formData: FormData): Promise<ActionResult> {
  const form = readMatchForm(formData);
  if (!form.ok) return form;
  const result = await callRpc('save_match_info', { p_match: match, ...form.value });
  // 카카오톡 봇 연동 위치. 사내용 봇을 연결할 때 outbox의 pending 기록(match_confirmed)을 확인하고 켠다.
  // if (result.ok) await sendToKakaoBot(messageFor('match_confirmed', updatedMatch, [], url));
  return result;
}

export async function startMatch(match: string) {
  return callRpc('start_match', { p_match: match });
}

export async function finishMatch(match: string): Promise<ActionResult> {
  const result = await callRpc('finish_match', { p_match: match });
  // 카카오톡 봇 연동 위치. 사내용 봇을 연결할 때 outbox의 pending 기록(match_result)을 확인하고 켠다.
  // if (result.ok) await sendToKakaoBot(messageFor('match_result', updatedMatch, quarters, url));
  return result;
}

export async function cancelMatch(match: string, expected: MatchStatus) {
  return callRpc('cancel_match', { p_match: match, p_expected: expected });
}

export async function revertMatch(match: string, expected: MatchStatus) {
  return callRpc('revert_match', { p_match: match, p_expected: expected });
}

export async function setActual(match: string, member: string, actual: Actual) {
  return callRpc('set_actual', { p_match: match, p_member: member, p_actual: actual });
}

export async function setGuestActual(guest: string, actual: Actual) {
  return callRpc('set_guest_actual', { p_guest: guest, p_actual: actual });
}

export async function setQuarter(match: string, number: number, our: number, their: number, version: number) {
  return callRpc('set_quarter', { p_match: match, p_number: number, p_our: our, p_their: their, p_version: version });
}

export async function addQuarter(match: string) {
  return callRpc('add_quarter', { p_match: match });
}

export async function removeLastQuarter(match: string, version: number) {
  return callRpc('remove_last_quarter', { p_match: match, p_version: version });
}

/** 회원만 검색할 수 있다. 다른 사람이 우리 앱의 카카오 쿼터를 쓰지 못하게 한다. */
export async function searchPlaces(query: string): Promise<PlaceResult> {
  const { member } = await getViewer();
  if (member?.status !== 'active') return { ok: false, message: '승인된 회원만 할 수 있어요' };
  return searchKakaoPlaces(String(query));
}
