import type { ParentProps } from 'solid-js';
import { HydrationScript } from '@solidjs/web';

export default function Document(props: ParentProps) {
  return (
    <html lang="vi">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="theme-color" content="#f8f4e8" />
        <link rel="icon" href="/bat-dua.svg" type="image/svg+xml" />
        <link rel="apple-touch-icon" href="/bat-dua-192.png" />
        {import.meta.env.PROD && <link rel="manifest" href="/manifest.webmanifest" />}
        {import.meta.env.PROD && <script defer src="/registerSW.js" />}
        <title>Dưa Góp</title>
        <HydrationScript />
      </head>
      <body>{props.children}</body>
    </html>
  );
}
