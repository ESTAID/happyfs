import { Button, PageTitle } from '@/components/ui';
import { safeNext } from '@/lib/safe-next';
import { signIn } from '@/server/actions';

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function LoginPage({ searchParams }: Props) {
  const { next, error } = await searchParams;
  return (
    <>
      <PageTitle>회원 로그인</PageTitle>
      <p className="mb-6">투표와 점수 입력은 승인된 회원이 할 수 있어요. 경기 기록은 로그인하지 않아도 볼 수 있어요.</p>
      {error ? <p role="alert" className="mb-4 font-semibold text-danger">로그인하지 못했어요. 다시 시도해 주세요.</p> : null}
      <form action={signIn}>
        <input type="hidden" name="next" value={safeNext(typeof next === 'string' ? next : null)} />
        <Button type="submit" variant="kakao" block>카카오로 로그인</Button>
      </form>
    </>
  );
}
