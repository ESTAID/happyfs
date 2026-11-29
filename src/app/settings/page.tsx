import { redirect } from 'next/navigation';
import { ActionForm } from '@/components/action-form';
import { Button, Field, PageTitle, Section } from '@/components/ui';
import { signOut, updateSettings } from '@/server/actions';
import { getSettings, getViewer } from '@/server/queries';

const DAYS = ['일요일', '월요일', '화요일', '수요일', '목요일', '금요일', '토요일'];

export default async function SettingsPage() {
  const { member } = await getViewer();
  if (member?.status !== 'active') redirect('/login?next=/settings');
  const settings = await getSettings();
  if (!settings) throw new Error('설정을 찾을 수 없어요');

  return (
    <>
      <PageTitle>설정</PageTitle>
      <Section title="기본 일정">
      <p className="mb-5 text-muted">월요일 오전 11시에 여는 투표에 쓰여요. 이미 만든 경기는 바뀌지 않아요.</p>
      <ActionForm action={updateSettings} submit="저장">
        <Field label="요일">{(props) => <select {...props} name="weekday" defaultValue={settings.weekday}>
            {DAYS.map((day, i) => (
              <option key={day} value={i}>{day}</option>
            ))}
          </select>}</Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="시작">{(props) => <input {...props} name="start" type="time" defaultValue={settings.start} />}</Field>
          <Field label="종료">{(props) => <input {...props} name="end" type="time" defaultValue={settings.end} />}</Field>
        </div>
        <Field label="정원 (용병 포함)">{(props) => <input {...props} name="capacity" type="number" inputMode="numeric" min={1} max={100} defaultValue={settings.capacity} />}</Field>
      </ActionForm>
      </Section>
      <Section>
        <p className="mb-2 text-muted">{member.name} 님으로 로그인했어요.</p>
        <form action={signOut}><Button type="submit" block>로그아웃</Button></form>
      </Section>
    </>
  );
}
