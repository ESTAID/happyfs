import { redirect } from 'next/navigation';
import { ActionForm } from '@/components/action-form';
import { BotLinkCard } from '@/components/bot-link-card';
import { StartTimeField } from '@/components/start-time-field';
import { Button, Field, PageTitle, Section } from '@/components/ui';
import { signOut, updateSettings } from '@/server/actions';
import { getBotLinked, getSettings, getViewer } from '@/server/queries';

export default async function SettingsPage() {
  const { member } = await getViewer();
  if (member?.status !== 'active') redirect('/login?next=/settings');
  const settings = member.is_admin ? await getSettings() : null;
  if (member.is_admin && !settings) throw new Error('설정을 찾을 수 없어요');
  const linked = await getBotLinked();

  return (
    <>
      <PageTitle>설정</PageTitle>
      {settings ? <Section title="기본값">
      <p className="mb-5 text-muted">월요일 오전 11시에 그 주 월~목 투표가 열려요. 시작 시각은 매칭을 입력할 때 처음 채워지는 값이에요.</p>
      <ActionForm action={updateSettings} submit="저장">
        <StartTimeField initial={settings.start} />
        <Field label="정원 (용병 포함)">{(props) => <input {...props} name="capacity" type="number" inputMode="numeric" min={1} max={100} defaultValue={settings.capacity} />}</Field>
      </ActionForm>
      </Section> : null}
      <Section title="카카오톡 봇">
        <BotLinkCard linked={linked} botName={process.env.KAKAO_BOT_NAME || '봇'} />
      </Section>
      <Section>
        <p className="mb-2 text-muted">{member.name} 님 · {member.is_admin ? '관리자' : '뷰어'}</p>
        <form action={signOut}><Button type="submit" block>로그아웃</Button></form>
      </Section>
    </>
  );
}
