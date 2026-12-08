import { MagicLinkEmailSchema } from '@duagop/shared';
import { createSignal, onSettled, Show } from 'solid-js';
import { authRateLimited, authUnavailable, postAuth } from '../auth-api';
import AuthLayout, { emailInput, primaryButton, secondaryButton } from './AuthLayout';

export default function SignIn() {
  const [sentTo, setSentTo] = createSignal('');
  const [pending, setPending] = createSignal<'email' | 'google' | null>(null);
  const [error, setError] = createSignal('');
  const [invalid, setInvalid] = createSignal(false);
  let emailField: HTMLInputElement | undefined;
  const invalidEmail = 'Bạn kiểm tra lại địa chỉ email nhé.';

  const googleError = 'Chưa đăng nhập được bằng Google. Bạn thử lại hoặc dùng link email nhé.';

  onSettled(() => {
    if (new URLSearchParams(window.location.search).has('error')) setError(googleError);
  });

  async function signInWithGoogle() {
    if (pending()) return;
    setError('');
    setPending('google');
    try {
      const response = await postAuth('sign-in/social');
      if (!response.ok) {
        setError(response.status === 429 ? authRateLimited : googleError);
        return;
      }
      const result = (await response.json()) as { url: string };
      const google = new URL(result.url);
      if (google.origin !== 'https://accounts.google.com') throw new Error('Unexpected OAuth URL');
      window.location.assign(google.href);
    } catch {
      setError(googleError);
    } finally {
      setPending(null);
    }
  }

  async function send(email: FormDataEntryValue | null) {
    if (pending()) return;
    setError('');
    const parsed = MagicLinkEmailSchema.safeParse({ email });
    setInvalid(!parsed.success);
    if (!parsed.success) {
      setError(invalidEmail);
      emailField?.focus();
      return;
    }
    setPending('email');
    try {
      const response = await postAuth('sign-in/magic-link', parsed.data);
      if (!response.ok) {
        setError(response.status === 429 ? authRateLimited : authUnavailable);
        return;
      }
      setSentTo(parsed.data.email);
    } catch {
      setError(authUnavailable);
    } finally {
      setPending(null);
    }
  }

  return (
    <AuthLayout>
      <div class="auth-actions">
        <Show
          when={sentTo()}
          fallback={
            <>
              <button
                class={secondaryButton}
                type="button"
                disabled={pending() !== null}
                onClick={() => void signInWithGoogle()}
              >
                <svg aria-hidden="true" width="18" height="18" viewBox="0 0 48 48">
                  <path
                    fill="#4285F4"
                    d="M43.6 24.5c0-1.4-.1-2.7-.4-4H24v7.6h11a9.4 9.4 0 0 1-4.1 6.2v5h6.6c3.8-3.5 6.1-8.6 6.1-14.8Z"
                  />
                  <path
                    fill="#34A853"
                    d="M24 44c5.5 0 10.1-1.8 13.5-4.9l-6.6-5c-1.8 1.2-4.2 2-6.9 2-5.3 0-9.9-3.6-11.5-8.4H5.7v5.2A20 20 0 0 0 24 44Z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M12.5 27.7a12 12 0 0 1 0-7.4v-5.2H5.7a20 20 0 0 0 0 17.8l6.8-5.2Z"
                  />
                  <path
                    fill="#EA4335"
                    d="M24 11.9c3 0 5.6 1 7.7 3l5.8-5.8A19 19 0 0 0 24 4 20 20 0 0 0 5.7 15.1l6.8 5.2c1.6-4.8 6.2-8.4 11.5-8.4Z"
                  />
                </svg>
                {pending() === 'google' ? 'Đang mở Google…' : 'Tiếp tục với Google'}
              </button>
              <p class="auth-divider">hoặc</p>
              <form
                class="auth-form"
                novalidate
                onSubmit={(event) => {
                  event.preventDefault();
                  void send(new FormData(event.currentTarget).get('email'));
                }}
              >
                <label class="auth-label" for="sign-in-email">
                  Email đăng nhập
                </label>
                <input
                  class={emailInput}
                  id="sign-in-email"
                  name="email"
                  type="email"
                  autocomplete="email"
                  autocapitalize="none"
                  spellcheck="false"
                  enterkeyhint="send"
                  placeholder="ten@example.com"
                  required
                  aria-invalid={invalid() ? 'true' : undefined}
                  aria-describedby={invalid() ? 'sign-in-error' : undefined}
                  ref={emailField}
                />
                <button class={primaryButton} type="submit" disabled={pending() !== null}>
                  {pending() === 'email' ? 'Đang gửi…' : 'Gửi link đăng nhập'}
                </button>
              </form>
            </>
          }
        >
          <div role="status">
            <h2>Xem hộp thư nhé</h2>
            <p>Nếu email này có quyền truy cập, bạn sẽ nhận được liên kết đăng nhập.</p>
            <p>Link dùng trong 15 phút. Nếu chưa thấy thư, bạn kiểm tra cả mục thư rác nhé.</p>
          </div>
          <button
            type="button"
            class={secondaryButton}
            disabled={pending() !== null}
            onClick={() => void send(sentTo())}
          >
            {pending() === 'email' ? 'Đang gửi…' : 'Gửi lại'}
          </button>
          <button
            type="button"
            class="auth-link"
            disabled={pending() !== null}
            onClick={() => {
              setSentTo('');
              setError('');
              onSettled(() => emailField?.focus());
            }}
          >
            Dùng email khác
          </button>
        </Show>
        <Show when={error()}>
          <p class="auth-error" role="alert" id="sign-in-error">
            {error()}
          </p>
        </Show>
      </div>
    </AuthLayout>
  );
}
