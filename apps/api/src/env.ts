export interface Env {
  DB: D1Database;
  ENVIRONMENT?: string;
  BETTER_AUTH_URL?: string;
  BETTER_AUTH_SECRET?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  RESEND_API_KEY?: string;
  RESEND_FROM?: string;
  BOOTSTRAP_OWNER_EMAIL?: string;
}
