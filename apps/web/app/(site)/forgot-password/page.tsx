import { ForgotPasswordForm } from './forgot-password-form';

export default function ForgotPasswordPage() {
  return (
    <div className="auth">
      <ForgotPasswordForm />
      <p className="alt">
        Remembered it? <a href="/login">Sign in</a>
      </p>
    </div>
  );
}
