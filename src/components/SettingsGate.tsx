import {useState, type FormEvent, type ReactNode} from 'react';

// SHA-256 of the Settings password, so the password itself is not written in the code.
const HASH = '04c0c0688d8569bd1d4d7972d469766c956a08e53f73413df5b77a6427518e13';

export function SettingsGate({children}: {children: ReactNode}) {
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  const unlock = async (e: FormEvent) => {
    e.preventDefault();
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(password));
    const hex = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
    if (hex === HASH) setOpen(true);
    else setError('Wrong password');
  };

  if (open) return <>{children}</>;
  return (
    <form onSubmit={unlock} className="max-w-sm mx-auto bg-white rounded-2xl border border-[#c9d7e2] p-5 space-y-3">
      <h2 className="text-lg font-bold text-[#12355b]">Settings are locked</h2>
      <input type="password" required aria-label="Settings password" placeholder="Settings password" value={password}
        onChange={(e) => setPassword(e.target.value)} className="w-full rounded-xl border border-[#9db3c4] px-3 py-2 min-h-[44px]" />
      {error && <p className="text-sm text-[#b3261e]">{error}</p>}
      <button type="submit" className="w-full py-3 rounded-xl bg-[#12355b] text-white font-semibold cursor-pointer">Unlock</button>
    </form>
  );
}
