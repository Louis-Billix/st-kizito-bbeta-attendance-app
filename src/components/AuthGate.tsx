import {useState, type FormEvent} from 'react';
import {Eye, EyeOff, Lock, WifiOff} from 'lucide-react';
import {unlockWithSharedPassword} from '../firebase';
import {useOnlineStatus} from '../hooks/useOnlineStatus';
import {assetUrl, SCHOOL_MOTTO, SCHOOL_NAME} from '../types';
import {PWAInstallButton} from './PWAInstallButton';

interface AuthGateProps {
  loading?: boolean;
}

export function AuthGate({loading = false}: AuthGateProps) {
  const online = useOnlineStatus();
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');

    if (!password) {
      setError('Enter the school password to continue.');
      return;
    }

    if (!online) {
      setError('You appear to be offline. Connect to the internet to unlock the app.');
      return;
    }

    setBusy(true);
    try {
      await unlockWithSharedPassword(password);
      setPassword('');
    } catch (err: unknown) {
      const code = (err as {code?: string})?.code || '';
      if (
        code === 'auth/invalid-credential' ||
        code === 'auth/wrong-password' ||
        code === 'auth/user-not-found'
      ) {
        setError('Wrong password. Please try again.');
      } else if (code === 'auth/too-many-requests') {
        setError('Too many incorrect attempts. Please wait a few minutes and try again.');
      } else if (code === 'auth/operation-not-allowed') {
        setError('Sign-in has not been enabled yet by the school administrator.');
      } else if (code === 'auth/network-request-failed') {
        setError('Could not connect to verify the password. Check your internet and try again.');
      } else {
        setError('Could not unlock the app. Check the password and try again.');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen relative flex flex-col bg-[#12355b]">
      {/* Subtle campus photo backdrop with deep navy gradient */}
      <div
        className="absolute inset-0 bg-cover bg-center opacity-25 pointer-events-none"
        style={{backgroundImage: `url('${assetUrl('school-campus.jpg')}')`}}
        aria-hidden="true"
      />
      <div
        className="absolute inset-0 bg-gradient-to-b from-[#0b223d]/85 via-[#12355b]/80 to-[#0b223d]/95 pointer-events-none"
        aria-hidden="true"
      />

      <div className="relative z-10 flex items-center justify-end p-4 pt-safe">
        <div className="flex items-center gap-3">
          {!online && (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#ffe3a3]">
              <WifiOff className="w-3.5 h-3.5" />
              Offline
            </span>
          )}
          <PWAInstallButton variant="header" />
        </div>
      </div>

      <main className="relative z-10 flex-1 flex items-center justify-center px-4 pb-10">
        <div className="w-full max-w-md bg-white rounded-2xl border border-[#c9d7e2] shadow-2xl overflow-hidden">
          <div className="bg-gradient-to-r from-[#12355b] to-[#1f6f8b] text-white px-6 py-5 border-b-4 border-[#f2b134] flex items-center gap-4">
            <img
              src={assetUrl('school-badge.png')}
              alt={`${SCHOOL_NAME} badge`}
              className="w-16 h-16 rounded-full bg-white object-contain p-1 shrink-0 shadow-sm"
            />
            <div className="min-w-0">
              <h1 className="text-lg font-extrabold leading-tight tracking-tight">
                {SCHOOL_NAME}
              </h1>
              <p className="text-xs text-[#d8e8f3] mt-0.5 font-medium">
                Attendance Management · {SCHOOL_MOTTO}
              </p>
            </div>
          </div>

          <div className="p-6">
            {loading ? (
              <div className="py-10 flex flex-col items-center justify-center gap-3 text-[#4a5d6e]">
                <div className="w-8 h-8 border-2 border-[#12355b]/20 border-t-[#12355b] rounded-full animate-spin" />
                <p className="text-sm font-medium">Opening attendance app…</p>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <h2 className="text-lg font-bold text-[#12355b] flex items-center gap-2">
                    <Lock className="w-4 h-4 text-[#1f6f8b]" />
                    Staff Access
                  </h2>
                  <p className="text-sm text-[#52667a] mt-1">
                    Enter the school password to access attendance, learner records, updates, and
                    backups.
                  </p>
                </div>

                {error && (
                  <div
                    role="alert"
                    className="rounded-xl bg-[#fdf2f1] border border-[#f0c2be] text-[#8d1e18] text-sm px-3.5 py-2.5"
                  >
                    {error}
                  </div>
                )}

                <div>
                  <label
                    htmlFor="shared-password"
                    className="block text-xs font-semibold text-[#334659] mb-1.5"
                  >
                    Password
                  </label>
                  <div className="relative">
                    <input
                      id="shared-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      autoFocus
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter school password"
                      className="w-full rounded-xl border border-[#9db3c4] pl-3.5 pr-11 py-2.5 text-sm text-[#17202a] focus:outline-none focus:ring-2 focus:ring-[#1f6f8b]/30 focus:border-[#1f6f8b] min-h-[46px]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 w-9 h-9 rounded-lg flex items-center justify-center text-[#52667a] hover:bg-[#eaf1f6] hover:text-[#12355b] cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full rounded-xl bg-[#12355b] text-white font-semibold py-2.5 text-sm hover:bg-[#0b223d] disabled:opacity-60 transition-colors cursor-pointer min-h-[46px]"
                >
                  {busy ? 'Checking password…' : 'Open Attendance'}
                </button>
              </form>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
