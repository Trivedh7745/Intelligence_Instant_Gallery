import React, { useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Mail, Lock, Eye, EyeOff, AlertCircle } from 'lucide-react';
import { GalleryXLogo } from '../components/common/GalleryXLogo';
import { GoogleIcon } from '../components/common/GoogleIcon';
import { PrototypeFeedbackSheet } from '../components/common/PrototypeFeedbackSheet';
import type { PrototypeFeedback } from '../types/navigation';

interface LoginScreenProps {
  onReplaySplash: () => void;
  onLoginSuccess?: () => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  onReplaySplash,
  onLoginSuccess,
}) => {
  const prefersReducedMotion = useReducedMotion();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<PrototypeFeedback | null>(null);

  const handleSignIn = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedEmail = email.trim();

    if (!trimmedEmail) {
      setValidationError('Enter your email address to continue.');
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setValidationError('Enter a valid email address.');
      return;
    }

    if (!password) {
      setValidationError('Enter your password to sign in.');
      return;
    }

    setValidationError(null);
    if (onLoginSuccess) {
      onLoginSuccess();
      return;
    }

    setFeedback({
      action: 'sign-in',
      title: 'Sign In Prototype',
      description:
        'Authentication is wired as an interactive UI prototype. Future GalleryX screens will launch from here.',
      detailLabel: 'Account',
      detailValue: trimmedEmail,
    });
  };

  const handleGoogleSignIn = () => {
    setValidationError(null);
    if (onLoginSuccess) {
      onLoginSuccess();
      return;
    }

    setFeedback({
      action: 'google-sign-in',
      title: 'Continue with Google',
      description:
        'Google OAuth flow placeholder triggered. Account selection and token exchange will connect here.',
      detailLabel: 'Provider',
      detailValue: 'Google Identity',
    });
  };

  const handleForgotPassword = () => {
    setValidationError(null);
    setFeedback({
      action: 'forgot-password',
      title: 'Reset Password',
      description:
        'Password recovery placeholder triggered. A reset link workflow will be connected in the next milestone.',
      detailLabel: email.trim() ? 'Target email' : 'Method',
      detailValue: email.trim() || 'Email verification',
    });
  };

  const handleCreateAccount = () => {
    setValidationError(null);
    setFeedback({
      action: 'create-account',
      title: 'Create Account',
      description:
        'Registration screen placeholder triggered. Account onboarding will be added in a subsequent build.',
      detailLabel: 'Flow',
      detailValue: 'New GalleryX member',
    });
  };

  return (
    <motion.main
      key="login-screen"
      initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
      className="flex-1 min-h-full w-full bg-black text-white flex flex-col items-center justify-center px-6 pt-8 pb-20 sm:pt-6 sm:pb-8"
    >
      <div className="w-full max-w-[380px] flex flex-col">
        {/* Upper-middle Brand & Welcome Header */}
        <header className="flex flex-col items-center text-center">
          <button
            type="button"
            onClick={onReplaySplash}
            title="Replay splash animation"
            aria-label="GalleryX — tap to replay splash animation"
            className="rounded-lg px-2 py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50 transition-opacity hover:opacity-90 active:scale-[0.98]"
          >
            <GalleryXLogo size="login" />
          </button>

          <p className="mt-4 max-w-[30ch] text-[14px] leading-[1.45] font-normal text-[#A0A0A0] text-balance">
            Find any memory, photo, or document using what you remember.
          </p>
          <p className="mt-2 text-[13px] leading-[1.4] font-medium tracking-[-0.01em] text-white/90">
            Remember the moment. Find it instantly.
          </p>
        </header>

        {/* Login Form */}
        <form onSubmit={handleSignIn} noValidate className="mt-8 flex flex-col">
          <div className="space-y-3.5">
            {/* Email Input */}
            <label className="group relative flex items-center h-[52px] w-full rounded-xl border border-white/25 bg-black px-4 transition-colors focus-within:border-white/80 focus-within:bg-white/[0.02]">
              <Mail
                className="w-[18px] h-[18px] text-[#A0A0A0] group-focus-within:text-white transition-colors shrink-0"
                strokeWidth={1.65}
                aria-hidden="true"
              />
              <input
                type="email"
                name="email"
                autoComplete="email"
                inputMode="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (validationError) setValidationError(null);
                }}
                placeholder="Email"
                aria-label="Email"
                className="w-full h-full bg-transparent pl-3 text-[15px] text-white placeholder:text-[#A0A0A0] focus:outline-none"
              />
            </label>

            {/* Password Input with Visibility Toggle */}
            <label className="group relative flex items-center h-[52px] w-full rounded-xl border border-white/25 bg-black pl-4 pr-1.5 transition-colors focus-within:border-white/80 focus-within:bg-white/[0.02]">
              <Lock
                className="w-[18px] h-[18px] text-[#A0A0A0] group-focus-within:text-white transition-colors shrink-0"
                strokeWidth={1.65}
                aria-hidden="true"
              />
              <input
                type={showPassword ? 'text' : 'password'}
                name="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (validationError) setValidationError(null);
                }}
                placeholder="Password"
                aria-label="Password"
                className="w-full h-full bg-transparent pl-3 pr-2 text-[15px] text-white placeholder:text-[#A0A0A0] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                aria-pressed={showPassword}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-[#A0A0A0] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 transition-colors shrink-0"
              >
                {showPassword ? (
                  <Eye className="w-[18px] h-[18px]" strokeWidth={1.65} />
                ) : (
                  <EyeOff className="w-[18px] h-[18px]" strokeWidth={1.65} />
                )}
              </button>
            </label>
          </div>

          {/* Inline validation feedback */}
          {validationError && (
            <div
              role="alert"
              className="mt-3 flex items-center gap-2 text-xs text-[#E5E5E5] px-1"
            >
              <AlertCircle
                className="w-3.5 h-3.5 text-white shrink-0"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <span>{validationError}</span>
            </div>
          )}

          {/* Forgot password link */}
          <div className="mt-1 flex justify-end">
            <button
              type="button"
              onClick={handleForgotPassword}
              className="min-h-[44px] inline-flex items-center px-1 text-[13px] font-medium text-[#D4D4D4] hover:text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50 rounded-md"
            >
              Forgot password?
            </button>
          </div>

          {/* Primary Sign In CTA */}
          <button
            type="submit"
            className="mt-2 w-full min-h-[52px] rounded-xl bg-white text-black text-[15px] font-semibold tracking-[-0.01em] hover:bg-[#EBEBEB] active:scale-[0.985] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-black whitespace-nowrap"
          >
            Sign In
          </button>
        </form>

        {/* Subtle OR Divider */}
        <div className="my-6 flex items-center gap-4" aria-hidden="true">
          <div className="h-px flex-1 bg-white/15" />
          <span className="text-xs font-medium text-[#A0A0A0] tracking-wide">
            or
          </span>
          <div className="h-px flex-1 bg-white/15" />
        </div>

        {/* Continue with Google */}
        <button
          type="button"
          onClick={handleGoogleSignIn}
          className="w-full min-h-[52px] rounded-xl border border-white/25 bg-black text-white text-[15px] font-medium inline-flex items-center justify-center gap-3 hover:border-white/55 hover:bg-white/[0.04] active:scale-[0.985] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 whitespace-nowrap"
        >
          <GoogleIcon className="w-[18px] h-[18px] shrink-0" />
          <span>Continue with Google</span>
        </button>

        {/* Bottom Create Account Footer */}
        <footer className="mt-9 flex items-center justify-center gap-1.5 text-[13px]">
          <span className="text-[#A0A0A0]">Don&apos;t have an account?</span>
          <button
            type="button"
            onClick={handleCreateAccount}
            className="min-h-[44px] inline-flex items-center px-1 font-semibold text-white hover:underline underline-offset-4 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50 rounded-md whitespace-nowrap"
          >
            Create account
          </button>
        </footer>
      </div>

      {/* Interactive Prototype Feedback Sheet */}
      <PrototypeFeedbackSheet
        feedback={feedback}
        onClose={() => setFeedback(null)}
        onReplaySplash={onReplaySplash}
      />
    </motion.main>
  );
};
