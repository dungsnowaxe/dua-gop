import { Title } from '@solidjs/meta';
import { Loading } from 'solid-js';
import { Router } from './router';
import './index.css';

export default function App() {
  return (
    <Router>
      {(props) => (
        <>
          <Title>Dưa Góp</Title>
          <Loading fallback={<main>Đang tải…</main>}>{props.children}</Loading>
        </>
      )}
    </Router>
  );
}
