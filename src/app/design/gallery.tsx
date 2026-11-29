'use client';

import { useState } from 'react';
import { Badge, Button, SheetTrigger, Tabs, ButtonLink, ChoiceGroup, Field, Logo, NameList, Notice, PageTitle, ScoreDisplay, Section, Stepper } from '@/components/ui';
import { CHOICE_LABEL, type Choice, type MatchStatus } from '@/lib/match';

const COLORS = [
  ['yellow', 'bg-yellow', '주요 버튼, 선택'],
  ['black', 'bg-black', '점수판, 공유, 노랑 위의 글자'],
  ['page', 'bg-page', '화면 배경'],
  ['surface', 'bg-surface', '입력, 상자'],
  ['soft', 'bg-soft', '입력 배경'],
  ['muted', 'bg-muted', '보조 글자'],
  ['line', 'bg-line', '회색 버튼, 목록 구분선'],
  ['control', 'bg-control', '줄의 화살표'],
  ['danger', 'bg-danger', '취소, 오류'],
] as const;
const STATUSES: MatchStatus[] = ['voting', 'confirmed', 'playing', 'finished', 'cancelled'];
const CHOICES = (Object.keys(CHOICE_LABEL) as Choice[]).map((value) => ({ value, label: CHOICE_LABEL[value] }));

export function Gallery() {
  const [choice, setChoice] = useState<Choice>('attend');
  const [score, setScore] = useState(2);
  return (
    <>
      <PageTitle>happyfs 디자인 시스템</PageTitle>
      <Section title="로고">
        <div className="flex items-end gap-6">
          {[128, 64, 44].map((height) => <Logo key={height} height={height} alt={`인천 해피 풋살 로고 ${height}px`} />)}
        </div>
      </Section>
      <Section title="색">
        <ul className="grid gap-2 sm:grid-cols-2">
          {COLORS.map(([name, className, use]) => (
            <li key={name} className="flex items-center gap-3">
              <span className={`size-11 shrink-0 rounded-xl border border-control ${className}`} />
              <span><span className="block font-bold">{name}</span><span className="block text-sm text-muted">{use}</span></span>
            </li>
          ))}
        </ul>
      </Section>
      <Section title="버튼">
        <div className="flex flex-wrap gap-2">
          <Button variant="primary">투표하기</Button>
          <Button>정보 수정</Button>
          <Button variant="solid">카카오톡 공유</Button>
          <Button variant="danger">경기 취소</Button>
          <Button variant="quiet">빼기</Button>
          <Button variant="kakao">카카오로 로그인</Button>
          <Button variant="primary" disabled>누를 수 없음</Button>
          <Button variant="primary" busy>저장하는 중</Button>
          <ButtonLink href="/">링크 버튼</ButtonLink>
        </div>
      </Section>
      <Section title="선택">
        <ChoiceGroup label="참석 예시" options={CHOICES} value={choice} onPick={setChoice} />
      </Section>
      <Section title="점수">
        <div className="rounded-card bg-black p-5 text-yellow">
          <ScoreDisplay opponent="상대팀" our={score} their={1} result={score > 1 ? '승' : score === 1 ? '무' : '패'} />
        </div>
        <div className="mt-4 max-w-40">
          <Stepper label="예시 happyfs" value={score} min={0} max={99} onChange={setScore} />
        </div>
      </Section>
      <Section title="경기 상태">
        <div className="flex flex-wrap gap-2">{STATUSES.map((s) => <Badge key={s} status={s} />)}</div>
      </Section>
      <Section title="입력과 알림">
        <Field label="구장" hint="로그인하지 않은 사람에게도 보여요">
          {(props) => <input {...props} defaultValue="풋살파크 2구장" />}
        </Field>
        <Notice>구장 이름을 입력해 주세요</Notice>
      </Section>
      <Section title="시트와 탭">
        <SheetTrigger label="정원" title="정원 변경" value="12명">{() => <p>시트 안의 내용</p>}</SheetTrigger>
        <Tabs label="탭 예시" tabs={[{ id: 'a', label: '점수', content: <p>점수 탭</p> }, { id: 'b', label: '인원', content: <p>인원 탭</p> }]} />
      </Section>
      <Section title="명단">
        <NameList title="확정" names={['김하나', '박세찬 (늦참)', '용병 1']} />
        <NameList title="대기" names={['이두리', '최네모']} ordered />
        <NameList title="불참" names={[]} />
      </Section>
    </>
  );
}
