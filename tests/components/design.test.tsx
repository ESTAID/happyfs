// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { Badge, Button, ChoiceGroup, Field, Notice, ScoreDisplay, Stepper } from '@/components/ui';

afterEach(cleanup);

const css = existsSync('src/design/tokens.css') ? readFileSync('src/design/tokens.css', 'utf8') : '';
const token = (name: string) => {
  const value = css.match(new RegExp(`--color-${name}:\\s*(#[0-9a-f]{6})`))?.[1];
  if (!value) throw new Error(`token ${name} not found`);
  return value;
};
const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [x, y] = [luminance(token(a)), luminance(token(b))].sort((m, n) => n - m) as [number, number];
  return (x + 0.05) / (y + 0.05);
};

describe('토큰', () => {
  test('로고의 노랑과 검정을 그대로 쓴다', () => {
    expect([token('yellow'), token('black')]).toEqual(['#f3e828', '#070303']);
  });
  test.each([
    ['black', 'yellow'], ['yellow', 'black'], ['ink', 'page'], ['ink', 'surface'], ['muted', 'page'],
    ['muted', 'surface'], ['muted', 'soft'], ['ink', 'soft'], ['danger', 'page'], ['danger', 'surface'],
  ])('%s 글자는 %s 배경에서 4.5:1 이상이다', (text, background) => {
    expect(contrast(text, background)).toBeGreaterThanOrEqual(4.5);
  });
  test.each([['control', 'page'], ['control', 'surface']])('%s 테두리는 %s 배경에서 3:1 이상이다', (a, b) => {
    expect(contrast(a, b)).toBeGreaterThanOrEqual(3);
  });
});

describe('로고', () => {
  test.each([['public/logo.webp', 20_000], ['src/app/icon.png', 20_000], ['src/app/apple-icon.png', 30_000]])(
    '%s는 %i바이트를 넘지 않는다',
    (file, limit) => {
      expect(statSync(file).size).toBeLessThanOrEqual(limit);
    },
  );
});

describe('Button', () => {
  test('type을 적지 않으면 form을 보내지 않는다', () => {
    render(<Button>저장</Button>);
    expect(screen.getByRole('button')).toHaveAttribute('type', 'button');
  });
  test('busy면 누를 수 없고 진행 중임을 알린다', async () => {
    const onClick = vi.fn();
    render(<Button busy onClick={onClick}>저장</Button>);
    const button = screen.getByRole('button');
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('aria-busy', 'true');
  });
});

describe('ChoiceGroup', () => {
  const options = [{ value: 'a', label: '참석' }, { value: 'b', label: '불참' }] as const;
  test('선택한 값을 표시하고 누른 값을 알린다', async () => {
    const onPick = vi.fn();
    render(<ChoiceGroup label="투표" options={options} value="a" onPick={onPick} />);
    expect(screen.getByRole('group', { name: '투표' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '참석' })).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(screen.getByRole('button', { name: '불참' }));
    expect(onPick).toHaveBeenCalledWith('b');
  });
});

describe('Stepper', () => {
  const setup = (value: number) => {
    const onChange = vi.fn();
    render(<Stepper label="1쿼터 happyfs" value={value} min={0} max={99} onChange={onChange} />);
    return { onChange, minus: screen.getByRole('button', { name: '1쿼터 happyfs 1점 빼기' }), plus: screen.getByRole('button', { name: '1쿼터 happyfs 1점 더하기' }) };
  };
  test('최솟값에서 뺄 수 없다', () => {
    expect(setup(0).minus).toBeDisabled();
  });
  test('최댓값에서 더할 수 없다', () => {
    expect(setup(99).plus).toBeDisabled();
  });
  test('한 점씩 바꾼다', async () => {
    const { onChange, minus, plus } = setup(3);
    await userEvent.click(plus);
    await userEvent.click(minus);
    expect(onChange.mock.calls).toEqual([[4], [2]]);
  });
});

test('Badge는 색과 함께 상태를 글자로 적는다', () => {
  render(<Badge status="voting" />);
  expect(screen.getByText('참석 투표 중')).toBeInTheDocument();
});

test('Field는 입력과 이름, 도움말을 연결한다', () => {
  render(<Field label="메모" hint="모두에게 보여요">{(props) => <input {...props} />}</Field>);
  expect(screen.getByLabelText('메모')).toHaveAccessibleDescription('모두에게 보여요');
});

test('Notice는 내용이 없으면 아무것도 그리지 않는다', () => {
  const { container } = render(<Notice>{null}</Notice>);
  expect(container).toBeEmptyDOMElement();
});

test('ScoreDisplay는 두 팀의 점수와 결과를 적는다', () => {
  render(<ScoreDisplay opponent="한강FS" our={2} their={1} result="승" />);
  for (const text of ['happyfs', '한강FS', '2', '1', '승']) expect(screen.getByText(text)).toBeInTheDocument();
});
