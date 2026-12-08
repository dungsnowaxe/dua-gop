import { createSignal } from 'solid-js';
import { css } from '../../styled-system/css';

const buttonClass = css({
  px: '4',
  py: '2',
  borderRadius: 'md',
  borderWidth: '1px',
  cursor: 'pointer',
});

export default function Counter() {
  const [count, setCount] = createSignal(0);
  return (
    <button class={buttonClass} onClick={() => setCount((c) => c + 1)} type="button">
      Clicks: {count()}
    </button>
  );
}
