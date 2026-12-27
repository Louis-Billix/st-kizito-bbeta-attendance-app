import {useRef, useState, type ChangeEvent} from 'react';
import {signOut} from 'firebase/auth';
import {AlertTriangle, Download, Lock, Trash2, Upload} from 'lucide-react';
import {Modal} from '../components/Modal';
import {PWAInstallButton} from '../components/PWAInstallButton';
import {auth} from '../firebase';
import {
  formatNiceDate,
  STATUS_LABEL,
  type AttendanceRecord,
  type Learner,
  type SchoolMeta,
} from '../types';

export interface BackupClash {
  date: string;
  ses: 'day' | 'preps';
  learnerId: string;
  name: string;
  backupStatus: 'P' | 'A';
  currentStatus: 'P' | 'A';
}

interface SettingsViewProps {
  learners: Learner[];
  attendance: AttendanceRecord[];
  meta: SchoolMeta | null;
  onImportSchoolSystem: (text: string) => Promise<{
    needsConfirm?: boolean;
    leftCount?: number;
    proceed?: () => Promise<void>;
  }>;
  onExportBackup: () => void;
  onPrepareBackupImport: (text: string) => Promise<{
    clashes?: BackupClash[];
    apply?: (useBackupOnClash: boolean) => Promise<void>;
  }>;
  onEraseAll: () => Promise<void>;
  onNotify: (msg: string, tone: 'success' | 'error' | 'warning' | 'info') => void;
}

export function SettingsView({
  learners,
  attendance,
  meta,
  onImportSchoolSystem,
  onExportBackup,
  onPrepareBackupImport,
  onEraseAll,
  onNotify,
}: SettingsViewProps) {
  const schoolFileRef = useRef<HTMLInputElement>(null);
  const backupFileRef = useRef<HTMLInputElement>(null);

  const [leftConfirm, setLeftConfirm] = useState<{
    count: number;
    proceed: () => Promise<void>;
  } | null>(null);

  const [clashConfirm, setClashConfirm] = useState<{
    clashes: BackupClash[];
    apply: (useBackup: boolean) => Promise<void>;
  } | null>(null);

  const [eraseOpen, setEraseOpen] = useState(false);
  const [eraseText, setEraseText] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSchoolFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    try {
      const text = await file.text();
      const res = await onImportSchoolSystem(text);
      if (res.needsConfirm && res.proceed && res.leftCount) {
        setLeftConfirm({count: res.leftCount, proceed: res.proceed});
      }
    } finally {
      setBusy(false);
    }
  };

  const handleBackupFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    try {
      const text = await file.text();
      const res = await onPrepareBackupImport(text);
      if (res.clashes?.length && res.apply) {
        setClashConfirm({clashes: res.clashes, apply: res.apply});
      }
    } finally {
      setBusy(false);
    }
  };

  const handleEraseConfirm = async () => {
    if (eraseText.trim().toUpperCase() !== 'ERASE') {
      onNotify('Type ERASE in capitals to confirm.', 'warning');
      return;
    }
    setBusy(true);
    try {
      await onEraseAll();
      setEraseOpen(false);
      setEraseText('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-[#12355b]">Settings</h2>
        <p className="text-xs text-[#52667a]">
          Roster import, backups, data management, app install, and lock screen
        </p>
      </div>

      {/* Roster Import */}
      <section className="bg-white rounded-2xl border border-[#c9d7e2] p-5 space-y-3">
        <h3 className="text-base font-bold text-[#12355b]">Learners Import</h3>
        <p className="text-sm text-[#52667a]">
          Import or refresh the learner roster from the School System backup JSON file. Manual edits
          made here are preserved, and parent contact details are automatically excluded.
        </p>
        <input
          ref={schoolFileRef}
          type="file"
          accept=".json,application/json"
          className="hidden"
          onChange={handleSchoolFile}
        />
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={busy}
            onClick={() => schoolFileRef.current?.click()}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#f2b134] text-[#3b2a00] font-bold text-sm hover:bg-[#e5a427] disabled:opacity-60 cursor-pointer min-h-[44px]"
          >
            <Upload className="w-4 h-4" />
            Import learners from School System
          </button>
          {meta?.lastImported && (
            <span className="text-xs text-[#6b7d8e]">Last imported: {meta.lastImported}</span>
          )}
        </div>
      </section>

      {/* Backups (usable on phone and PC) */}
      <section className="bg-white rounded-2xl border border-[#c9d7e2] p-5 space-y-3">
        <h3 className="text-base font-bold text-[#12355b]">Backups & Data</h3>
        <p className="text-sm text-[#52667a] tabular-nums">
          Currently holding {learners.length} learner{learners.length === 1 ? '' : 's'} and{' '}
          {attendance.length} attendance mark{attendance.length === 1 ? '' : 's'}. Backups use the
          standard school JSON format and work on both phones and computers.
        </p>
        <input
          ref={backupFileRef}
          type="file"
          accept=".json,application/json"
          className="hidden"
          onChange={handleBackupFile}
        />
        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={onExportBackup}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#12355b] text-white font-semibold text-sm hover:bg-[#0b223d] cursor-pointer min-h-[44px]"
          >
            <Download className="w-4 h-4" />
            Export Backup
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => backupFileRef.current?.click()}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[#12355b] text-[#12355b] font-semibold text-sm hover:bg-[#eaf1f6] disabled:opacity-60 cursor-pointer min-h-[44px]"
          >
            <Upload className="w-4 h-4" />
            Import Backup (add to existing)
          </button>
          <button
            type="button"
            onClick={() => {
              setEraseText('');
              setEraseOpen(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[#b3261e] text-[#b3261e] font-semibold text-sm hover:bg-[#fdf2f1] cursor-pointer min-h-[44px]"
          >
            <Trash2 className="w-4 h-4" />
            Erase All Data
          </button>
        </div>
      </section>

      {/* Install App */}
      <section className="bg-white rounded-2xl border border-[#c9d7e2] p-5 space-y-3">
        <h3 className="text-base font-bold text-[#12355b]">Install App on Phone or Computer</h3>
        <p className="text-sm text-[#52667a]">
          Install St Kizito Bbeta Attendance on Android, iPhone/iPad, Windows, or Mac for quick
          home-screen access with the school badge icon.
        </p>
        <PWAInstallButton variant="panel" />
      </section>

      {/* Lock device */}
      <section className="bg-white rounded-2xl border border-[#c9d7e2] p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-[#12355b]">Lock This Device</h3>
          <p className="text-sm text-[#52667a]">
            Return to the shared password screen on this phone or computer.
          </p>
        </div>
        <button
          type="button"
          onClick={() => signOut(auth)}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-[#12355b] text-[#12355b] text-sm font-semibold hover:bg-[#eaf1f6] cursor-pointer min-h-[44px]"
        >
          <Lock className="w-4 h-4" />
          Lock App
        </button>
      </section>

      {/* School Import Left Confirm Modal */}
      <Modal
        open={Boolean(leftConfirm)}
        title="Confirm Roster Update"
        onClose={() => setLeftConfirm(null)}
        maxWidthClass="max-w-md"
      >
        {leftConfirm && (
          <div className="space-y-4 text-sm text-[#2c3e50]">
            <p>
              <strong>{leftConfirm.count}</strong> learner(s) are not in this School System file
              and will be marked as left. Their past attendance records are kept safely.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setLeftConfirm(null)}
                className="px-4 py-2 rounded-xl border border-[#c9d7e2] font-semibold hover:bg-[#eaf1f6] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  const fn = leftConfirm.proceed;
                  setLeftConfirm(null);
                  setBusy(true);
                  try {
                    await fn();
                  } finally {
                    setBusy(false);
                  }
                }}
                className="px-4 py-2 rounded-xl bg-[#12355b] text-white font-semibold hover:bg-[#0b223d] cursor-pointer"
              >
                Continue import
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Backup Clash Modal */}
      <Modal
        open={Boolean(clashConfirm)}
        title="Different Records Found in Backup"
        onClose={() => setClashConfirm(null)}
        maxWidthClass="max-w-md"
      >
        {clashConfirm && (
          <div className="space-y-4 text-sm text-[#2c3e50]">
            <p>
              <strong>{clashConfirm.clashes.length}</strong> record(s) in the backup file differ
              from the shared school records:
            </p>
            <ul className="bg-[#f4f8fb] border border-[#c9d7e2] rounded-xl p-3 text-xs space-y-1 max-h-48 overflow-y-auto">
              {clashConfirm.clashes.slice(0, 10).map((c) => (
                <li key={`${c.date}_${c.ses}_${c.learnerId}`}>
                  <strong>{c.name}</strong> — {formatNiceDate(c.date)} (
                  {c.ses === 'day' ? 'Day' : 'Preps'}): backup says{' '}
                  <strong>{STATUS_LABEL[c.backupStatus]}</strong> (current:{' '}
                  {STATUS_LABEL[c.currentStatus]})
                </li>
              ))}
              {clashConfirm.clashes.length > 10 && (
                <li className="text-[#6b7d8e]">…and {clashConfirm.clashes.length - 10} more</li>
              )}
            </ul>
            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={async () => {
                  const fn = clashConfirm.apply;
                  setClashConfirm(null);
                  setBusy(true);
                  try {
                    await fn(false);
                  } finally {
                    setBusy(false);
                  }
                }}
                className="px-4 py-2 rounded-xl border border-[#12355b] text-[#12355b] font-semibold hover:bg-[#eaf1f6] cursor-pointer"
              >
                Keep current records
              </button>
              <button
                type="button"
                onClick={async () => {
                  const fn = clashConfirm.apply;
                  setClashConfirm(null);
                  setBusy(true);
                  try {
                    await fn(true);
                  } finally {
                    setBusy(false);
                  }
                }}
                className="px-4 py-2 rounded-xl bg-[#12355b] text-white font-semibold hover:bg-[#0b223d] cursor-pointer"
              >
                Use backup records
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Erase All Data Modal */}
      <Modal
        open={eraseOpen}
        title="Erase All School Records"
        onClose={() => setEraseOpen(false)}
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4 text-sm text-[#2c3e50]">
          <div className="flex items-start gap-2.5 bg-[#fdf2f1] border border-[#f0c2be] text-[#8d1e18] rounded-xl p-3">
            <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
            <span>
              This permanently removes ALL learners, learner photos, and ALL attendance records
              from the shared school database for every staff member. Export a backup first.
            </span>
          </div>
          <div>
            <label htmlFor="erase-confirm" className="block text-xs font-semibold text-[#334659] mb-1">
              Type <strong>ERASE</strong> to confirm
            </label>
            <input
              id="erase-confirm"
              type="text"
              value={eraseText}
              onChange={(e) => setEraseText(e.target.value)}
              placeholder="ERASE"
              className="w-full rounded-xl border border-[#9db3c4] px-3 py-2 text-sm min-h-[42px]"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEraseOpen(false)}
              className="px-4 py-2 rounded-xl border border-[#c9d7e2] font-semibold hover:bg-[#eaf1f6] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={busy || eraseText.trim().toUpperCase() !== 'ERASE'}
              onClick={handleEraseConfirm}
              className="px-4 py-2 rounded-xl bg-[#b3261e] text-white font-semibold hover:bg-[#911d17] disabled:opacity-50 cursor-pointer"
            >
              {busy ? 'Erasing…' : 'Erase everything'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
