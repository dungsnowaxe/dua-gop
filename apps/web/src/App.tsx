import { Title } from '@solidjs/meta';
import { Loading } from 'solid-js';
import { OwnerSessionProvider } from './owner-session';
import { Router } from './router';
import './index.css';
import './components/ui/theme.css';

export default function App() {
  return (
    <Router>
      {(props) => (
        <>
          <Title>Dưa Góp</Title>
          <OwnerSessionProvider>
            <Loading fallback={<main>Đang tải…</main>}>{props.children}</Loading>
          </OwnerSessionProvider>
        </>
      )}
    </Router>
  );
}
