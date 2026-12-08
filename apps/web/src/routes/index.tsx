import { formatVnd } from '@duagop/core';
import { Title } from '@solidjs/meta';
import Counter from '../components/Counter';
import { css } from '../../styled-system/css';

const mainClass = css({
  maxW: '2xl',
  mx: 'auto',
  p: '6',
  display: 'grid',
  gap: '4',
});

export default function Home() {
  return (
    <main class={mainClass}>
      <Title>Dưa Góp</Title>
      <h1>Dưa Góp</h1>
      <p>Ví dụ định dạng tiền từ @duagop/core: {formatVnd(52_000)}</p>
      <div>
        <Counter />
      </div>
    </main>
  );
}
