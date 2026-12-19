import type { ParentProps } from 'solid-js';
import { buttonVariants, inputClass } from './ui';
import './auth.css';

export const primaryButton = `${buttonVariants({ block: true })} auth-button auth-primary`;
export const secondaryButton = `${buttonVariants({ variant: 'outline', block: true })} auth-button auth-secondary`;
export const emailInput = `${inputClass} auth-input`;

export default function AuthLayout(props: ParentProps) {
  return (
    <main class="auth-layout">
      <div class="auth-panel">
        <div class="auth-content">
          <img class="auth-icon" src="/bat-dua.svg" width="76" height="76" alt="" />
          <h1>Dưa Góp</h1>
          <p class="auth-tagline">
            Sub chung góp đủ,
            <br />
            đỡ phải nhắc khéo.
          </p>
          {props.children}
          <p class="auth-privacy">Sổ góp của bạn là riêng tư. Không quảng cáo, không theo dõi.</p>
        </div>
      </div>
      <div class="auth-art" aria-hidden="true">
        <img src="/bat-dua.svg" alt="" width="240" height="210" />
      </div>
    </main>
  );
}
