import { app } from './app.ts';
import type { Env } from './env.ts';

export default {
  fetch: app.fetch,
  async scheduled(
    _controller: ScheduledController,
    _env: Env,
    _ctx: ExecutionContext,
  ): Promise<void> {
    // Single cron dispatcher (*/5 * * * *) reserved per §9:
    // - every run: bank-feed matcher sweep (no-op until §8)
    // - 08:00 Asia/Saigon: daily cleanup & future reminders
  },
} satisfies ExportedHandler<Env>;
