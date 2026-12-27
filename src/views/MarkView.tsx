import {useMemo, useState} from 'react';
import {
  AlertTriangle,
  Check,
  CheckCheck,
  CloudOff,
  Save,
  Search,
  X,
} from 'lucide-react';
import {LearnerAvatar} from '../components/LearnerAvatar';
import {Modal} from '../components/Modal';
import {
  CLASSES,
  formatNiceDate,
  isPrepsEligible,
  SESSION_LABEL,
  sortByName,
  todayISO,
  type AttendanceRecord,
  type AttendanceStatus,
  type ClassLevel,
  type Learner,
  type RollEntry,
  type SessionType,
  type SyncState,
} from '../types';

interface MarkViewProps {
  ses: SessionType;
  date: string;
  onDateChange: (nextDate: string) => void;
  learners: Learner[];
  photos: Record<string, string>;
  attendance: AttendanceRecord[];
  draft: Record<string, AttendanceStatus | ''>;
  onMark: (learnerId: string, nextStatus: AttendanceStatus | '') => void;
  onMarkAllPresent: (entries: RollEntry[]) => void;
  onSave: (roll: RollEntry[]) => Promise<void>;
  syncState: SyncState;
  online: boolean;
  onAddFirstLearner: () => void;
  onOpenSettings: () => void;
}

export function MarkView({
  ses,
  date,
  onDateChange,
  learners,
  photos,
  attendance,
  draft,
  onMark,
  onMarkAllPresent,
  onSave,
  syncState,
  online,
  onAddFirstLearner,
  onOpenSettings,
}: MarkViewProps) {
  const [selectedClass, setSelectedClass] = useState<string>('');
  const [query, setQuery] = useState('');
  const [confirmPartialOpen, setConfirmPartialOpen] = useState(false);
  const [partialMessage, setPartialMessage] = useState<string[]>([]);
  const [savingLocal, setSavingLocal] = useState(false);

  const savedMap = useMemo(() => {
    const map = new Map<string, AttendanceRecord>();
    for (const r of attendance) {
      if (r.date === date && r.ses === ses) {
        map.set(r.learnerId, r);
      }
    }
    return map;
  }, [attendance, date, ses]);

  const roll = useMemo(() => {
    const m = new Map<string, RollEntry>();
    for (const l of learners) {
      if (!l.active) continue;
      if (ses === 'day' || isPrepsEligible(l)) {
        m.set(l.id, {id: l.id, name: l.name, reg: l.reg, cls: l.cls, type: l.type});
      }
    }
    // Preserve learners who already have a saved record for this date & session
    for (const r of savedMap.values()) {
      const current = learners.find((l) => l.id === r.learnerId);
      m.set(r.learnerId, {
        id: r.learnerId,
        name: current?.name || r.name,
        reg: current?.name ? current.reg : r.reg,
        cls: r.cls,
        type: r.type,
      });
    }
    return Array.from(m.values()).sort(sortByName);
  }, [learners, savedMap, ses]);

  const classes = useMemo(
    () => CLASSES.filter((c) => roll.some((r) => r.cls === c)),
    [roll]
  );

  const effectiveClass =
    selectedClass === 'All' || classes.includes(selectedClass as ClassLevel)
      ? selectedClass
      : classes[0] || 'All';

  const statusOf = (learnerId: string): AttendanceStatus | '' => {
    if (learnerId in draft) return draft[learnerId];
    return savedMap.get(learnerId)?.status || '';
  };

  const groups = useMemo(
    () =>
      (effectiveClass === 'All' ? classes : [effectiveClass as ClassLevel]).filter((c) =>
        classes.includes(c)
      ),
    [classes, effectiveClass]
  );

  const trimmedQ = query.trim().toLowerCase();
  const matchesSearch = (entry: RollEntry) => {
    if (!trimmedQ) return true;
    return (
      entry.name.toLowerCase().includes(trimmedQ) ||
      entry.reg.toLowerCase().includes(trimmedQ)
    );
  };

  const totalMarked = roll.filter((r) => Boolean(statusOf(r.id))).length;
  const totalPresent = roll.filter((r) => statusOf(r.id) === 'P').length;
  const totalAbsent = totalMarked - totalPresent;
  const unsavedCount = Object.keys(draft).length;

  const visibleEntries = roll.filter(
    (r) => (effectiveClass === 'All' || r.cls === effectiveClass) && matchesSearch(r)
  );

  const handleSaveClick = async () => {
    if (!unsavedCount || savingLocal) return;

    const lines: string[] = [];
    for (const c of CLASSES) {
      const grp = roll.filter((r) => r.cls === c);
      if (!grp.length) continue;
      const markedCount = grp.filter((r) => Boolean(statusOf(r.id))).length;
      if (markedCount > 0 && markedCount < grp.length) {
        lines.push(`${c}: ${grp.length - markedCount} learner(s) not marked`);
      }
    }
    const untaken = CLASSES.filter((c) => {
      const grp = roll.filter((r) => r.cls === c);
      return grp.length > 0 && !grp.some((r) => Boolean(statusOf(r.id)));
    });
    if (untaken.length > 0) {
      lines.push(`Not taken: ${untaken.join(', ')}`);
    }

    if (lines.length > 0) {
      setPartialMessage(lines);
      setConfirmPartialOpen(true);
      return;
    }

    await performSave();
  };

  const performSave = async () => {
    setConfirmPartialOpen(false);
    setSavingLocal(true);
    try {
      await onSave(roll);
    } finally {
      setSavingLocal(false);
    }
  };

  if (!learners.some((l) => l.active) && !roll.length) {
    return (
      <div className="bg-white rounded-2xl border border-[#c9d7e2] p-8 text-center">
        <p className="text-sm text-[#52667a] mb-4">No learners yet.</p>
        <div className="flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={onAddFirstLearner}
            className="px-4 py-2.5 rounded-xl bg-[#f2b134] text-[#3b2a00] font-semibold text-sm hover:bg-[#e5a427] cursor-pointer min-h-[44px]"
          >
            + Add learner
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            className="px-4 py-2.5 rounded-xl border border-[#12355b] text-[#12355b] font-semibold text-sm hover:bg-[#eaf1f6] cursor-pointer min-h-[44px]"
          >
            Import from School System
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4 pb-28 sm:pb-24">
      {/* Header Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#12355b]">{SESSION_LABEL[ses]}</h2>
          <p className="text-xs text-[#52667a]">
            {ses === 'preps'
              ? 'Boarding learners in P3 to P7'
              : 'All enrolled learners by class'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2 bg-white border border-[#9db3c4] rounded-xl px-2.5 min-h-[42px]">
            <label htmlFor="att-date" className="text-xs font-semibold text-[#52667a]">
              Date
            </label>
            <input
              id="att-date"
              type="date"
              value={date}
              max={todayISO()}
              onChange={(e) => {
                if (e.target.value && e.target.value <= todayISO()) {
                  onDateChange(e.target.value);
                }
              }}
              className="text-sm font-medium text-[#12355b] bg-transparent focus:outline-none tabular-nums"
            />
          </div>

          <button
            type="button"
            onClick={() => onMarkAllPresent(visibleEntries)}
            disabled={!visibleEntries.length}
            className="inline-flex items-center gap-1.5 px-3.5 rounded-xl border border-[#12355b] bg-white text-[#12355b] text-sm font-semibold hover:bg-[#eaf1f6] disabled:opacity-50 cursor-pointer min-h-[42px] whitespace-nowrap"
          >
            <CheckCheck className="w-4 h-4" />
            Mark all present
          </button>
        </div>
      </div>

      {/* Class Tabs + Search */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {classes.map((c) => {
            const grp = roll.filter((r) => r.cls === c);
            const done = grp.filter((r) => Boolean(statusOf(r.id))).length;
            const active = effectiveClass === c;
            return (
              <button
                key={c}
                type="button"
                onClick={() => setSelectedClass(c)}
                className={`px-3 py-2 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer min-h-[40px] border ${
                  active
                    ? 'bg-[#12355b] text-white border-[#12355b]'
                    : 'bg-white text-[#12355b] border-[#c9d7e2] hover:bg-[#f4f8fb]'
                }`}
              >
                {c}{' '}
                <span className={`tabular-nums font-normal ${active ? 'text-[#d8e8f3]' : 'text-[#6b7d8e]'}`}>
                  {done}/{grp.length}
                </span>
              </button>
            );
          })}
          {classes.length > 1 && (
            <button
              type="button"
              onClick={() => setSelectedClass('All')}
              className={`px-3 py-2 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer min-h-[40px] border ${
                effectiveClass === 'All'
                  ? 'bg-[#12355b] text-white border-[#12355b]'
                  : 'bg-white text-[#12355b] border-[#c9d7e2] hover:bg-[#f4f8fb]'
              }`}
            >
              All classes
            </button>
          )}
        </div>

        <div className="relative w-full lg:w-64 shrink-0">
          <Search className="w-4 h-4 text-[#6b7d8e] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter learner name or reg..."
            className="w-full rounded-xl bg-white border border-[#c9d7e2] pl-9 pr-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1f6f8b]/25 focus:border-[#1f6f8b] min-h-[40px]"
          />
        </div>
      </div>

      {/* Learner Marking Cards */}
      {roll.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#c9d7e2] p-8 text-center text-sm text-[#52667a]">
          No boarders enrolled in P3 to P7 yet.
        </div>
      ) : (
        <div className="space-y-5">
          {groups.map((cls) => {
            const list = roll.filter((r) => r.cls === cls && matchesSearch(r));
            if (!list.length) return null;
            return (
              <section key={cls} className="space-y-2.5">
                <div className="flex items-center justify-between border-b-2 border-[#f2b134] pb-1">
                  <h3 className="text-base font-bold text-[#12355b]">{cls}</h3>
                  <span className="text-xs text-[#52667a] tabular-nums">
                    {list.length} learner{list.length === 1 ? '' : 's'}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {list.map((entry) => {
                    const s = statusOf(entry.id);
                    const isDirty = entry.id in draft;
                    return (
                      <div
                        key={entry.id}
                        className={`rounded-2xl border p-3.5 transition-colors flex flex-col gap-3 ${
                          s === 'P'
                            ? 'bg-[#f1f9f4] border-[#b7dfc6]'
                            : s === 'A'
                              ? 'bg-[#fdf2f1] border-[#f0c2be]'
                              : 'bg-white border-[#c9d7e2]'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <LearnerAvatar name={entry.name} photoData={photos[entry.id]} />
                          <div className="min-w-0 flex-1">
                            <div className="font-bold text-sm text-[#12355b] leading-snug break-words">
                              {entry.name}
                            </div>
                            <div className="text-xs text-[#52667a] mt-0.5 tabular-nums flex items-center gap-1.5 flex-wrap">
                              <span>{entry.reg || 'No reg no.'}</span>
                              {entry.type === 'Boarding' && ses === 'day' && (
                                <span className="text-[#3b3b98] font-medium">· Boarding</span>
                              )}
                              {isDirty && (
                                <span className="text-[#8a5d00] font-semibold">· Unsaved</span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => onMark(entry.id, s === 'P' ? '' : 'P')}
                            aria-pressed={s === 'P'}
                            className={`inline-flex items-center justify-center gap-1.5 min-h-[44px] rounded-xl text-sm font-semibold border transition cursor-pointer ${
                              s === 'P'
                                ? 'bg-[#2e7d4f] border-[#2e7d4f] text-white shadow-xs'
                                : 'bg-white border-[#b7dfc6] text-[#2e7d4f] hover:bg-[#eaf6ee]'
                            }`}
                          >
                            <Check className="w-4 h-4 shrink-0" />
                            Present
                          </button>
                          <button
                            type="button"
                            onClick={() => onMark(entry.id, s === 'A' ? '' : 'A')}
                            aria-pressed={s === 'A'}
                            className={`inline-flex items-center justify-center gap-1.5 min-h-[44px] rounded-xl text-sm font-semibold border transition cursor-pointer ${
                              s === 'A'
                                ? 'bg-[#b3261e] border-[#b3261e] text-white shadow-xs'
                                : 'bg-white border-[#f0c2be] text-[#b3261e] hover:bg-[#fceaea]'
                            }`}
                          >
                            <X className="w-4 h-4 shrink-0" />
                            Absent
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* Sticky Save Bar */}
      <div className="fixed bottom-[64px] md:bottom-0 left-0 right-0 z-30 bg-[#12355b] text-white border-t border-white/10 shadow-lg pb-safe">
        <div className="max-w-6xl mx-auto px-4 py-2.5 flex items-center justify-between gap-3">
          <div className="min-w-0 text-xs sm:text-sm">
            <div className="font-bold truncate">
              {formatNiceDate(date)} · {SESSION_LABEL[ses]}
            </div>
            <div className="text-[#d8e8f3] tabular-nums flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span>Present {totalPresent}</span>
              <span>·</span>
              <span>Absent {totalAbsent}</span>
              <span>·</span>
              <span>Not marked {roll.length - totalMarked}</span>
              {unsavedCount > 0 ? (
                <span className="text-[#f2b134] font-semibold">
                  · {unsavedCount} unsaved
                </span>
              ) : syncState === 'offline-pending' || (!online && savedMap.size > 0) ? (
                <span className="inline-flex items-center gap-1 text-[#ffe3a3] font-semibold">
                  · <CloudOff className="w-3.5 h-3.5" /> Pending sync
                </span>
              ) : savedMap.size > 0 ? (
                <span className="text-[#9ee6b8] font-semibold">· Saved</span>
              ) : null}
            </div>
          </div>

          <button
            type="button"
            onClick={handleSaveClick}
            disabled={!unsavedCount || savingLocal || syncState === 'saving'}
            className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#f2b134] text-[#3b2a00] font-bold text-sm hover:bg-[#e5a427] disabled:opacity-50 disabled:cursor-not-allowed transition cursor-pointer shrink-0 min-h-[44px]"
          >
            <Save className="w-4 h-4" />
            {savingLocal || syncState === 'saving' ? 'Saving…' : 'SAVE'}
          </button>
        </div>
      </div>

      <Modal
        open={confirmPartialOpen}
        title="Incomplete Attendance Sheet"
        onClose={() => setConfirmPartialOpen(false)}
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4 text-sm text-[#2c3e50]">
          <div className="flex items-start gap-2.5 text-[#7a4f00] bg-[#fff8e6] border border-[#f0d07a] rounded-xl p-3">
            <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
            <ul className="space-y-1">
              {partialMessage.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </div>
          <p>Do you want to save the marks you have entered so far?</p>
          <div className="flex gap-2 justify-end">
            <button
              type="button"
              onClick={() => setConfirmPartialOpen(false)}
              className="px-4 py-2.5 rounded-xl border border-[#c9d7e2] text-[#334659] font-semibold hover:bg-[#eaf1f6] cursor-pointer min-h-[44px]"
            >
              Keep marking
            </button>
            <button
              type="button"
              onClick={performSave}
              className="px-4 py-2.5 rounded-xl bg-[#12355b] text-white font-semibold hover:bg-[#0b223d] cursor-pointer min-h-[44px]"
            >
              Save what is marked
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
