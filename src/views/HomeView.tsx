import {
  AlertTriangle,
  ArrowRight,
  CalendarCheck,
  ClipboardList,
  Megaphone,
  MoonStar,
  Pin,
  Users,
} from 'lucide-react';
import {
  CLASSES,
  formatNiceDate,
  formatTimestamp,
  isPrepsEligible,
  SESSION_LABEL,
  todayISO,
  type Announcement,
  type AppView,
  type AttendanceRecord,
  type DraftMap,
  type Learner,
  type SessionType,
} from '../types';

interface HomeViewProps {
  learners: Learner[];
  attendance: AttendanceRecord[];
  announcements: Announcement[];
  drafts: DraftMap;
  onNavigate: (view: AppView) => void;
  onOpenDraft: (date: string, ses: SessionType) => void;
  onAddFirstLearner: () => void;
}

export function HomeView({
  learners,
  attendance,
  announcements,
  drafts,
  onNavigate,
  onOpenDraft,
  onAddFirstLearner,
}: HomeViewProps) {
  const today = todayISO();
  const activeLearners = learners.filter((l) => l.active);
  const boarders = activeLearners.filter(isPrepsEligible);

  const uniqueDates = new Set(attendance.map((r) => r.date));
  const todayDay = attendance.filter((r) => r.date === today && r.ses === 'day');
  const todayPreps = attendance.filter((r) => r.date === today && r.ses === 'preps');

  const todayDayMap = new Map(todayDay.map((r) => [r.learnerId, r]));
  const learnerMap = new Map(learners.map((l) => [l.id, l]));

  const missingAtPreps = todayPreps
    .filter((r) => r.status === 'A' && todayDayMap.get(r.learnerId)?.status === 'P')
    .sort((a, b) => a.cls.localeCompare(b.cls) || a.name.localeCompare(b.name));

  const draftKeys = Object.keys(drafts).filter(
    (k) => Object.keys(drafts[k] || {}).length > 0
  ).sort();

  const latestUpdates = [...announcements]
    .sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return b.id.localeCompare(a.id);
    })
    .slice(0, 3);

  const visibleClasses = CLASSES.filter((cls) =>
    activeLearners.some((l) => l.cls === cls)
  );

  const dayPresentTotal = todayDay.filter((r) => r.status === 'P').length;
  const prepsPresentTotal = todayPreps.filter((r) => r.status === 'P').length;

  return (
    <div className="space-y-5">
      {/* Primary Action Tiles */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <button
          type="button"
          onClick={() => onNavigate('day')}
          className="text-left rounded-2xl p-4 sm:p-5 bg-[#2e7d4f] text-white hover:brightness-95 active:scale-[0.99] transition cursor-pointer shadow-sm min-h-[104px] flex flex-col justify-between"
        >
          <div className="flex items-center justify-between gap-2">
            <CalendarCheck className="w-5 h-5 opacity-90" />
            <span className="text-xs font-mono tabular-nums opacity-85">
              {todayDay.length ? `${dayPresentTotal}/${todayDay.length}` : 'Open'}
            </span>
          </div>
          <div className="mt-3">
            <div className="text-base sm:text-lg font-bold leading-tight">Day Attendance</div>
            <div className="text-xs opacity-90 mt-0.5 tabular-nums">
              {activeLearners.length} learners enrolled
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('preps')}
          className="text-left rounded-2xl p-4 sm:p-5 bg-[#3b3b98] text-white hover:brightness-95 active:scale-[0.99] transition cursor-pointer shadow-sm min-h-[104px] flex flex-col justify-between"
        >
          <div className="flex items-center justify-between gap-2">
            <MoonStar className="w-5 h-5 opacity-90" />
            <span className="text-xs font-mono tabular-nums opacity-85">
              {todayPreps.length ? `${prepsPresentTotal}/${todayPreps.length}` : 'Open'}
            </span>
          </div>
          <div className="mt-3">
            <div className="text-base sm:text-lg font-bold leading-tight">Night Preps</div>
            <div className="text-xs opacity-90 mt-0.5 tabular-nums">
              P3 to P7 · {boarders.length} boarders
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('rec')}
          className="text-left rounded-2xl p-4 sm:p-5 bg-[#1f6f8b] text-white hover:brightness-95 active:scale-[0.99] transition cursor-pointer shadow-sm min-h-[104px] flex flex-col justify-between"
        >
          <div className="flex items-center justify-between gap-2">
            <ClipboardList className="w-5 h-5 opacity-90" />
          </div>
          <div className="mt-3">
            <div className="text-base sm:text-lg font-bold leading-tight">Records</div>
            <div className="text-xs opacity-90 mt-0.5 tabular-nums">
              {uniqueDates.size} day{uniqueDates.size === 1 ? '' : 's'} recorded
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('learners')}
          className="text-left rounded-2xl p-4 sm:p-5 bg-[#8a4b08] text-white hover:brightness-95 active:scale-[0.99] transition cursor-pointer shadow-sm min-h-[104px] flex flex-col justify-between"
        >
          <div className="flex items-center justify-between gap-2">
            <Users className="w-5 h-5 opacity-90" />
          </div>
          <div className="mt-3">
            <div className="text-base sm:text-lg font-bold leading-tight">Learners</div>
            <div className="text-xs opacity-90 mt-0.5">Arranged by class</div>
          </div>
        </button>
      </div>

      {/* Unsaved draft alerts */}
      {draftKeys.map((k) => {
        const [d, ses] = k.split('|') as [string, SessionType];
        const count = Object.keys(drafts[k] || {}).length;
        return (
          <div
            key={k}
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#fff8e6] border border-[#f0d07a] px-4 py-3 text-sm text-[#5f4000]"
          >
            <div className="flex items-center gap-2 font-medium">
              <AlertTriangle className="w-4 h-4 shrink-0 text-[#b07600]" />
              <span>
                <strong>
                  {SESSION_LABEL[ses]} for {formatNiceDate(d)}
                </strong>{' '}
                has {count} unsaved change{count === 1 ? '' : 's'}.
              </span>
            </div>
            <button
              type="button"
              onClick={() => onOpenDraft(d, ses)}
              className="px-3.5 py-1.5 rounded-lg bg-[#12355b] text-white font-semibold text-xs hover:bg-[#0b223d] cursor-pointer whitespace-nowrap"
            >
              Open
            </button>
          </div>
        );
      })}

      {/* Present in day, missing at preps */}
      {missingAtPreps.length > 0 && (
        <div className="rounded-xl bg-[#fdf2f1] border border-[#f0c2be] px-4 py-3 text-sm text-[#7f1d1d]">
          <div className="flex items-center gap-2 font-bold mb-1.5">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            Present in the day but missing at preps — {formatNiceDate(today)} (
            {missingAtPreps.length})
          </div>
          <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-4 gap-y-1 text-xs sm:text-sm text-[#5c1616]">
            {missingAtPreps.map((m) => (
              <li key={m.id}>
                {learnerMap.get(m.learnerId)?.name || m.name}{' '}
                <span className="text-[#8a3a3a]">({m.cls})</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Main Split Grid: Today Summary + School Updates */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
        <div className="lg:col-span-2 bg-white rounded-2xl border border-[#c9d7e2] overflow-hidden">
          <div className="px-4 sm:px-5 py-3.5 border-b border-[#eaf1f6] flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-[#12355b]">
              Today, {formatNiceDate(today)}
            </h2>
            <span className="text-xs text-[#52667a] tabular-nums">
              {activeLearners.length} active
            </span>
          </div>

          {activeLearners.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-sm text-[#52667a] mb-4">
                No learners have been added to the school roster yet.
              </p>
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
                  onClick={() => onNavigate('set')}
                  className="px-4 py-2.5 rounded-xl border border-[#12355b] text-[#12355b] font-semibold text-sm hover:bg-[#eaf1f6] cursor-pointer min-h-[44px]"
                >
                  Import from School System
                </button>
              </div>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm border-collapse">
                <thead>
                  <tr className="bg-[#12355b] text-white text-xs uppercase tracking-wider">
                    <th className="py-2.5 px-3 text-left font-semibold" rowSpan={2}>
                      Class
                    </th>
                    <th
                      className="py-1.5 px-3 text-center font-semibold border-b border-white/20 border-l border-white/15"
                      colSpan={2}
                    >
                      Day
                    </th>
                    <th
                      className="py-1.5 px-3 text-center font-semibold border-b border-white/20 border-l border-white/15"
                      colSpan={2}
                    >
                      Night Preps
                    </th>
                  </tr>
                  <tr className="bg-[#184370] text-white/95 text-[11px] font-medium">
                    <th className="py-1.5 px-2 text-right border-l border-white/15">Present</th>
                    <th className="py-1.5 px-2 text-right">Absent</th>
                    <th className="py-1.5 px-2 text-right border-l border-white/15">Present</th>
                    <th className="py-1.5 px-2 text-right">Absent</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eaf1f6]">
                  {visibleClasses.map((cls) => {
                    const clsDayLearners = activeLearners.filter((l) => l.cls === cls);
                    const clsPrepsLearners = clsDayLearners.filter(isPrepsEligible);

                    const clsDaySaved = todayDay.filter((r) => r.cls === cls);
                    const clsDayIds = new Set(clsDaySaved.map((r) => r.learnerId));
                    const clsDayLeft = clsDayLearners.filter((l) => !clsDayIds.has(l.id)).length;

                    const clsPrepsSaved = todayPreps.filter((r) => r.cls === cls);
                    const clsPrepsIds = new Set(clsPrepsSaved.map((r) => r.learnerId));
                    const clsPrepsLeft = clsPrepsLearners.filter(
                      (l) => !clsPrepsIds.has(l.id)
                    ).length;

                    return (
                      <tr key={cls} className="hover:bg-[#f6f9fc] transition-colors">
                        <td className="py-2.5 px-3 font-bold text-[#12355b]">{cls}</td>

                        {clsDaySaved.length === 0 ? (
                          <td
                            colSpan={2}
                            className="py-2.5 px-2 text-center text-xs text-[#708090] border-l border-[#eaf1f6]"
                          >
                            Not taken
                          </td>
                        ) : (
                          <>
                            <td className="py-2.5 px-2 text-right font-semibold text-[#2e7d4f] tabular-nums border-l border-[#eaf1f6]">
                              {clsDaySaved.filter((r) => r.status === 'P').length}
                            </td>
                            <td className="py-2.5 px-2 text-right font-semibold text-[#b3261e] tabular-nums">
                              {clsDaySaved.filter((r) => r.status === 'A').length}
                              {clsDayLeft > 0 && (
                                <span className="block text-[10px] font-normal text-[#6b7d8e]">
                                  {clsDayLeft} unmarked
                                </span>
                              )}
                            </td>
                          </>
                        )}

                        {!clsPrepsLearners.length && !clsPrepsSaved.length ? (
                          <td
                            colSpan={2}
                            className="py-2.5 px-2 text-center text-xs text-[#9aa8b6] border-l border-[#eaf1f6]"
                          >
                            —
                          </td>
                        ) : clsPrepsSaved.length === 0 ? (
                          <td
                            colSpan={2}
                            className="py-2.5 px-2 text-center text-xs text-[#708090] border-l border-[#eaf1f6]"
                          >
                            Not taken
                          </td>
                        ) : (
                          <>
                            <td className="py-2.5 px-2 text-right font-semibold text-[#2e7d4f] tabular-nums border-l border-[#eaf1f6]">
                              {clsPrepsSaved.filter((r) => r.status === 'P').length}
                            </td>
                            <td className="py-2.5 px-2 text-right font-semibold text-[#b3261e] tabular-nums">
                              {clsPrepsSaved.filter((r) => r.status === 'A').length}
                              {clsPrepsLeft > 0 && (
                                <span className="block text-[10px] font-normal text-[#6b7d8e]">
                                  {clsPrepsLeft} unmarked
                                </span>
                              )}
                            </td>
                          </>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* School Updates Feed Preview */}
        <div className="bg-white rounded-2xl border border-[#c9d7e2] overflow-hidden">
          <div className="px-4 sm:px-5 py-3.5 border-b border-[#eaf1f6] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Megaphone className="w-4 h-4 text-[#1f6f8b]" />
              <h2 className="text-base font-bold text-[#12355b]">School Updates</h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('updates')}
              className="text-xs font-semibold text-[#1f6f8b] hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              View all
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {latestUpdates.length === 0 ? (
            <div className="p-5 text-center space-y-3">
              <p className="text-sm text-[#52667a]">No school updates posted yet.</p>
              <button
                type="button"
                onClick={() => onNavigate('updates')}
                className="px-3.5 py-2 rounded-xl border border-[#12355b] text-[#12355b] text-xs font-semibold hover:bg-[#eaf1f6] cursor-pointer"
              >
                Post an update
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-[#eaf1f6]">
              {latestUpdates.map((item) => (
                <li key={item.id} className="p-4">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#1f6f8b] mb-1">
                    {item.pinned && <Pin className="w-3 h-3 text-[#b07600]" />}
                    <span
                      className={
                        item.category === 'Urgent'
                          ? 'text-[#b3261e]'
                          : item.category === 'Boarding'
                            ? 'text-[#3b3b98]'
                            : item.category === 'Academic'
                              ? 'text-[#2e7d4f]'
                              : 'text-[#1f6f8b]'
                      }
                    >
                      {item.category}
                    </span>
                    <span className="text-[#9aa8b6]">·</span>
                    <span className="text-[#6b7d8e] font-normal normal-case tracking-normal">
                      {item.authorName}
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-[#12355b] leading-snug">{item.title}</h3>
                  <p className="text-xs text-[#4a5d6e] mt-1 line-clamp-2 leading-relaxed">
                    {item.body}
                  </p>
                  {formatTimestamp(item.createdAt) && (
                    <p className="text-[11px] text-[#708090] mt-1.5">
                      {formatTimestamp(item.createdAt)}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
