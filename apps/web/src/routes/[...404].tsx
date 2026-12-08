import { Title } from '@solidjs/meta';
import type { RouteDefinition } from '@solidjs/router';
import { httpStatus } from '@solidjs/web';

export const route = {
  preload: () => httpStatus(404),
} satisfies RouteDefinition;

export default function NotFound() {
  return (
    <main>
      <Title>Không tìm thấy trang - Dưa Góp</Title>
      <h1>Không tìm thấy trang</h1>
    </main>
  );
}
