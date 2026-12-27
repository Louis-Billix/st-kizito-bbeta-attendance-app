import {useMemo, useState} from 'react';
import {AlertTriangle, Printer, Search} from 'lucide-react';
import {LearnerAvatar} from '../components/LearnerAvatar';
import {Modal} from '../components/Modal';
import {
  CLASSES,
  classOrder,
  formatNiceDate,
  sortByName,
  STATUS_LABEL,
  todayISO,
  type AttendanceRecord,
  type AttendanceStatus,
  type Learner,
  type SessionType,
} from '../types';

export interface PrintableReport {
  title: string;
  subtitle?: string;
  mode: 'summary' | 'date' | 'single';
  rows?: {
    cls: string;
    items: {
      reg: string;
      name: string;
      left?: boolean;
      dayP?: number;
      dayA?: number;
      dayPc?: string;
      prepsP?: number;
      prepsA?: number;
      prepsPc?: string;
      dayStatus?: string;
      prepsStatus?: string;
    }[];
  }[];
  sessions?: SessionType[];
  single?: {
    name: string;
    reg: string;
    cls: string;
    type: string;
    daySummary: string;
    prepsSummary: string;
    history: {
      date: string;
      cls: string;
      type: string;
      dayStatus: string;
      prepsStatus: string;
    }[];
  };
}

interface RecordsViewProps {
  learners: Learner[];
  photos: Record<string, string>;
  attendance: AttendanceRecord[];
  onPrint: (report: PrintableReport) => void;
}

interface PersonRow {
  id: string;
  name: string;
  reg: string;
  cls: string;
  type: string;
  left: boolean;
}

function tally(records: (AttendanceRecord | undefined)[]) {
  const present = records.filter((r) => r?.status === 'P').length;
  const total = records.filter(Boolean).length;
  const absent = total - present;
  const pct = total ? `${Math.round((present * 100) / total)}%` : '—';
  return {present, absent, total, pct};
}

export function RecordsView({
  learners,
  photos,
  attendance,
  onPrint,
}: RecordsViewProps) {
  const [tab, setTab] = useState<'learners' | 'date'>('learners');
  const [search, setSearch] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [selectedDate, setSelectedDate] = useState(todayISO());
  const [sessionFilter, setSessionFilter] = useState<'' | SessionType>('');
  const [statusFilter, setStatusFilter] = useState<'' | AttendanceStatus>('');
  const [activeLearnerId, setActiveLearnerId] = useState<string | null>(null);

  const learnerMap = useMemo(
    () => new Map(learners.map((l) => [l.id, l])),
    [learners]
  );

  // Fast lookup: date -> ses -> learnerId -> AttendanceRecord
  const attIndex = useMemo(() => {
    const map = new Map<string, Map<SessionType, Map<string, AttendanceRecord>>>();
    for (const r of attendance) {
      let bySes = map.get(r.date);
      if (!bySes) {
        bySes = new Map();
        map.set(r.date, bySes);
      }
      let byLearner = bySes.get(r.ses);
      if (!byLearner) {
        byLearner = new Map();
        bySes.set(r.ses, byLearner);
      }
      byLearner.set(r.learnerId, r);
    }
    return map;
  }, [attendance]);

  const allPeople = useMemo<PersonRow[]>(() => {
    const m = new Map<string, PersonRow>();
    for (const l of learners) {
      m.set(l.id, {
        id: l.id,
        name: l.name,
        reg: l.reg,
        cls: l.cls,
        type: l.type,
        left: !l.active,
      });
    }
    for (const r of attendance) {
      if (!m.has(r.learnerId)) {
        m.set(r.learnerId, {
          id: r.learnerId,
          name: r.name,
          reg: r.reg,
          cls: r.cls,
          type: r.type,
          left: true,
        });
      }
    }
    return Array.from(m.values()).sort(sortByName);
  }, [learners, attendance]);

  const matchesSearch = (p: {name: string; reg: string; cls: string}) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    const normalized = q.replace(/^p\.\s*/, 'p');
    const exactClass = CLASSES.find((c) => c.toLowerCase() === normalized);
    if (exactClass) return p.cls === exactClass;
    const hay = `${p.name} ${p.reg}`.toLowerCase();
    if (hay.includes(q)) return true;
    return q.split(/\s+/).every((w) => p.name.toLowerCase().includes(w));
  };

  const filteredDates = useMemo(() => {
    return Array.from(attIndex.keys())
      .filter((d) => (!fromDate || d >= fromDate) && (!toDate || d <= toDate))
      .sort()
      .reverse();
  }, [attIndex, fromDate, toDate]);

  const historyFor = (learnerId: string) => {
    const rows: {date: string; day?: AttendanceRecord; preps?: AttendanceRecord}[] = [];
    for (const d of filteredDates) {
      const bySes = attIndex.get(d);
      const dayRec = bySes?.get('day')?.get(learnerId);
      const prepsRec = bySes?.get('preps')?.get(learnerId);
      if (dayRec || prepsRec) {
        rows.push({date: d, day: dayRec, preps: prepsRec});
      }
    }
    return rows;
  };

  const learnerGroups = useMemo(() => {
    const matched = allPeople.filter(matchesSearch);
    const extraClasses = Array.from(
      new Set(matched.map((l) => l.cls).filter((c) => !(CLASSES as readonly string[]).includes(c)))
    );
    const order = [...CLASSES, ...extraClasses];
    return order
      .map((cls) => ({
        cls,
        items: matched
          .filter((p) => p.cls === cls)
          .map((p) => {
            const h = historyFor(p.id);
            return {
              person: p,
              day: tally(h.map((x) => x.day)),
              preps: tally(h.map((x) => x.preps)),
            };
          }),
      }))
      .filter((g) => g.items.length > 0);
  }, [allPeople, search, filteredDates, attIndex]);

  const activeSessions: SessionType[] = sessionFilter ? [sessionFilter] : ['day', 'preps'];

  const dateGroups = useMemo(() => {
    const bySes = attIndex.get(selectedDate);
    const peopleMap = new Map<string, PersonRow>();
    if (bySes) {
      for (const s of activeSessions) {
        const sMap = bySes.get(s);
        if (!sMap) continue;
        for (const r of sMap.values()) {
          const current = learnerMap.get(r.learnerId);
          peopleMap.set(r.learnerId, {
            id: r.learnerId,
            name: current?.name || r.name,
            reg: current?.name ? current.reg : r.reg,
            cls: r.cls,
            type: r.type,
            left: !current?.active,
          });
        }
      }
    }
    const list = Array.from(peopleMap.values())
      .sort(sortByName)
      .filter((p) => {
        if (!matchesSearch(p)) return false;
        if (!statusFilter) return true;
        return activeSessions.some((s) => bySes?.get(s)?.get(p.id)?.status === statusFilter);
      });

    const classNames = Array.from(new Set(list.map((p) => p.cls))).sort(
      (a, b) => classOrder(a) - classOrder(b)
    );
    return classNames.map((cls) => ({
      cls,
      items: list
        .filter((p) => p.cls === cls)
        .map((p) => ({
          person: p,
          day: bySes?.get('day')?.get(p.id),
          preps: bySes?.get('preps')?.get(p.id),
        })),
    }));
  }, [attIndex, selectedDate, activeSessions, learnerMap, search, statusFilter]);

  const dateMissingPreps = useMemo(() => {
    const bySes = attIndex.get(selectedDate);
    const dayMap = bySes?.get('day');
    const prepsMap = bySes?.get('preps');
    if (!dayMap || !prepsMap) return [];
    return Array.from(prepsMap.values())
      .filter((r) => r.status === 'A' && dayMap.get(r.learnerId)?.status === 'P')
      .sort((a, b) => classOrder(a.cls) - classOrder(b.cls) || a.name.localeCompare(b.name));
  }, [attIndex, selectedDate]);

  const activePerson = activeLearnerId
    ? allPeople.find((p) => p.id === activeLearnerId) || null
    : null;
  const activeHistory = activeLearnerId ? historyFor(activeLearnerId) : [];
  const activeDayTally = tally(activeHistory.map((h) => h.day));
  const activePrepsTally = tally(activeHistory.map((h) => h.preps));

  const handlePrintList = () => {
    if (tab === 'learners') {
      const range =
        fromDate || toDate
          ? `${fromDate ? formatNiceDate(fromDate) : 'Start'} to ${toDate ? formatNiceDate(toDate) : 'Latest'}`
          : 'All recorded dates';
      onPrint({
        title: 'Attendance Records — By Learner',
        subtitle: range,
        mode: 'summary',
        rows: learnerGroups.map((g) => ({
          cls: g.cls,
          items: g.items.map((x) => ({
            reg: x.person.reg,
            name: x.person.name,
            left: x.person.left,
            dayP: x.day.present,
            dayA: x.day.absent,
            dayPc: x.day.pct,
            prepsP: x.preps.present,
            prepsA: x.preps.absent,
            prepsPc: x.preps.pct,
          })),
        })),
      });
    } else {
      onPrint({
        title: `Attendance Records — ${formatNiceDate(selectedDate)}`,
        subtitle: activeSessions
          .map((s) => (s === 'day' ? 'Day Attendance' : 'Night Preps'))
          .join(' · '),
        mode: 'date',
        sessions: activeSessions,
        rows: dateGroups.map((g) => ({
          cls: g.cls,
          items: g.items.map((x) => ({
            reg: x.person.reg,
            name: x.person.name,
            dayStatus: x.day ? STATUS_LABEL[x.day.status] : '—',
            prepsStatus: x.preps ? STATUS_LABEL[x.preps.status] : '—',
          })),
        })),
      });
    }
  };

  const handlePrintSingle = () => {
    if (!activePerson) return;
    onPrint({
      title: `Learner Attendance Record — ${activePerson.name}`,
      subtitle: `${activePerson.reg || 'No reg no.'} · ${activePerson.cls} · ${activePerson.type}`,
      mode: 'single',
      single: {
        name: activePerson.name,
        reg: activePerson.reg,
        cls: activePerson.cls,
        type: activePerson.type,
        daySummary: `${activeDayTally.present} present, ${activeDayTally.absent} absent (${activeDayTally.pct})`,
        prepsSummary: `${activePrepsTally.present} present, ${activePrepsTally.absent} absent (${activePrepsTally.pct})`,
        history: activeHistory.map((h) => {
          const ref = h.day || h.preps;
          return {
            date: formatNiceDate(h.date),
            cls: ref?.cls || activePerson.cls,
            type: ref?.type || activePerson.type,
            dayStatus: h.day ? STATUS_LABEL[h.day.status] : '—',
            prepsStatus: h.preps ? STATUS_LABEL[h.preps.status] : '—',
          };
        }),
      },
    });
  };

  const dateSummaryText = activeSessions
    .map((s) => {
      const items = dateGroups.flatMap((g) => g.items.map((i) => (s === 'day' ? i.day : i.preps)));
      const t = tally(items);
      return `${s === 'day' ? 'Day' : 'Night preps'}: ${t.present} present, ${t.absent} absent`;
    })
    .join(' · ');

  return (
    <div className="space-y-4">
      {/* Header & Mode Switch */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-bold text-[#12355b]">Records</h2>
        <div className="inline-flex rounded-xl bg-white border border-[#c9d7e2] p-1">
          <button
            type="button"
            onClick={() => setTab('learners')}
            className={`px-3.5 py-1.5 rounded-lg text-sm font-semibold transition cursor-pointer min-h-[36px] ${
              tab === 'learners'
                ? 'bg-[#12355b] text-white'
                : 'text-[#334659] hover:bg-[#eaf1f6]'
            }`}
          >
            By learner
          </button>
          <button
            type="button"
            onClick={() => setTab('date')}
            className={`px-3.5 py-1.5 rounded-lg text-sm font-semibold transition cursor-pointer min-h-[36px] ${
              tab === 'date'
                ? 'bg-[#12355b] text-white'
                : 'text-[#334659] hover:bg-[#eaf1f6]'
            }`}
          >
            By date
          </button>
        </div>
      </div>

      {/* Filters Panel */}
      <div className="bg-white rounded-2xl border border-[#c9d7e2] p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-[#6b7d8e] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, class (e.g. P4), or reg no."
            className="w-full rounded-xl border border-[#9db3c4] pl-9 pr-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1f6f8b]/25 focus:border-[#1f6f8b] min-h-[42px]"
          />
        </div>

        {tab === 'learners' ? (
          <>
            <div className="flex items-center gap-1.5 text-sm">
              <label htmlFor="rec-from" className="text-xs font-semibold text-[#52667a]">
                From
              </label>
              <input
                id="rec-from"
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="rounded-xl border border-[#9db3c4] px-2.5 py-2 text-sm min-h-[42px] tabular-nums"
              />
            </div>
            <div className="flex items-center gap-1.5 text-sm">
              <label htmlFor="rec-to" className="text-xs font-semibold text-[#52667a]">
                To
              </label>
              <input
                id="rec-to"
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="rounded-xl border border-[#9db3c4] px-2.5 py-2 text-sm min-h-[42px] tabular-nums"
              />
            </div>
          </>
        ) : (
          <>
            <div className="flex items-center gap-1.5 text-sm">
              <label htmlFor="rec-date" className="text-xs font-semibold text-[#52667a]">
                Date
              </label>
              <input
                id="rec-date"
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="rounded-xl border border-[#9db3c4] px-2.5 py-2 text-sm min-h-[42px] tabular-nums"
              />
            </div>
            <select
              value={sessionFilter}
              onChange={(e) => setSessionFilter(e.target.value as '' | SessionType)}
              aria-label="Session filter"
              className="rounded-xl border border-[#9db3c4] px-3 py-2 text-sm bg-white min-h-[42px]"
            >
              <option value="">Day and preps</option>
              <option value="day">Day only</option>
              <option value="preps">Night preps only</option>
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as '' | AttendanceStatus)}
              aria-label="Status filter"
              className="rounded-xl border border-[#9db3c4] px-3 py-2 text-sm bg-white min-h-[42px]"
            >
              <option value="">Present and absent</option>
              <option value="P">Present only</option>
              <option value="A">Absent only</option>
            </select>
          </>
        )}

        <button
          type="button"
          onClick={handlePrintList}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#12355b] text-[#12355b] font-semibold text-sm hover:bg-[#eaf1f6] cursor-pointer min-h-[42px] whitespace-nowrap"
        >
          <Printer className="w-4 h-4" />
          Print
        </button>
      </div>

      {/* Results */}
      {tab === 'learners' ? (
        learnerGroups.length === 0 ? (
          <div className="bg-white rounded-2xl border border-[#c9d7e2] p-8 text-center text-sm text-[#52667a]">
            No matching learners found.
          </div>
        ) : (
          <div className="space-y-5">
            {learnerGroups.map((group) => (
              <section key={group.cls} className="space-y-2">
                <h3 className="text-base font-bold text-[#12355b] border-b-2 border-[#f2b134] inline-block pb-0.5">
                  {group.cls}
                </h3>
                <div className="bg-white rounded-2xl border border-[#c9d7e2] overflow-x-auto">
                  <table className="w-full text-sm border-collapse min-w-[640px]">
                    <thead>
                      <tr className="bg-[#12355b] text-white text-xs">
                        <th className="py-2.5 px-3 text-left font-semibold">Reg No.</th>
                        <th className="py-2.5 px-3 text-left font-semibold">Learner</th>
                        <th className="py-2.5 px-2 text-right font-semibold">Day P</th>
                        <th className="py-2.5 px-2 text-right font-semibold">Day A</th>
                        <th className="py-2.5 px-2 text-right font-semibold">Day %</th>
                        <th className="py-2.5 px-2 text-right font-semibold">Preps P</th>
                        <th className="py-2.5 px-2 text-right font-semibold">Preps A</th>
                        <th className="py-2.5 px-3 text-right font-semibold">Preps %</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#eaf1f6]">
                      {group.items.map((row) => (
                        <tr
                          key={row.person.id}
                          onClick={() => setActiveLearnerId(row.person.id)}
                          className="hover:bg-[#fff8e6] cursor-pointer transition-colors"
                        >
                          <td className="py-2.5 px-3 text-xs font-mono text-[#52667a] tabular-nums whitespace-nowrap">
                            {row.person.reg || '—'}
                          </td>
                          <td className="py-2.5 px-3 font-semibold text-[#12355b]">
                            {row.person.name}
                            {row.person.left && (
                              <span className="ml-1.5 text-xs font-normal text-[#6b7d8e]">
                                (left)
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-2 text-right tabular-nums text-[#2e7d4f] font-medium">
                            {row.day.present}
                          </td>
                          <td className="py-2.5 px-2 text-right tabular-nums text-[#b3261e] font-medium">
                            {row.day.absent}
                          </td>
                          <td className="py-2.5 px-2 text-right tabular-nums font-semibold text-[#12355b]">
                            {row.day.pct}
                          </td>
                          <td className="py-2.5 px-2 text-right tabular-nums text-[#2e7d4f] font-medium">
                            {row.preps.present}
                          </td>
                          <td className="py-2.5 px-2 text-right tabular-nums text-[#b3261e] font-medium">
                            {row.preps.absent}
                          </td>
                          <td className="py-2.5 px-3 text-right tabular-nums font-semibold text-[#12355b]">
                            {row.preps.pct}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            ))}
          </div>
        )
      ) : dateGroups.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#c9d7e2] p-8 text-center text-sm text-[#52667a]">
          No records for {selectedDate ? formatNiceDate(selectedDate) : 'this date'}.
        </div>
      ) : (
        <div className="space-y-4">
          {!search && !statusFilter && dateMissingPreps.length > 0 && (
            <div className="rounded-xl bg-[#fdf2f1] border border-[#f0c2be] px-4 py-3 text-sm text-[#7f1d1d]">
              <div className="flex items-center gap-2 font-bold mb-1">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                Present in the day but missing at preps — {formatNiceDate(selectedDate)} (
                {dateMissingPreps.length})
              </div>
              <p className="text-xs sm:text-sm text-[#5c1616]">
                {dateMissingPreps
                  .map((m) => `${learnerMap.get(m.learnerId)?.name || m.name} (${m.cls})`)
                  .join(' · ')}
              </p>
            </div>
          )}

          <p className="text-sm text-[#334659] font-medium">
            <strong className="text-[#12355b]">{formatNiceDate(selectedDate)}</strong> —{' '}
            <span className="tabular-nums">{dateSummaryText}</span>
          </p>

          {dateGroups.map((group) => (
            <section key={group.cls} className="space-y-2">
              <h3 className="text-base font-bold text-[#12355b] border-b-2 border-[#f2b134] inline-block pb-0.5">
                {group.cls}
              </h3>
              <div className="bg-white rounded-2xl border border-[#c9d7e2] overflow-x-auto">
                <table className="w-full text-sm border-collapse min-w-[420px]">
                  <thead>
                    <tr className="bg-[#12355b] text-white text-xs">
                      <th className="py-2.5 px-3 text-left font-semibold">Reg No.</th>
                      <th className="py-2.5 px-3 text-left font-semibold">Learner</th>
                      {activeSessions.map((s) => (
                        <th key={s} className="py-2.5 px-3 text-left font-semibold">
                          {s === 'day' ? 'Day' : 'Night Preps'}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#eaf1f6]">
                    {group.items.map((row) => (
                      <tr
                        key={row.person.id}
                        onClick={() => setActiveLearnerId(row.person.id)}
                        className="hover:bg-[#fff8e6] cursor-pointer transition-colors"
                      >
                        <td className="py-2.5 px-3 text-xs font-mono text-[#52667a] tabular-nums whitespace-nowrap">
                          {row.person.reg || '—'}
                        </td>
                        <td className="py-2.5 px-3 font-semibold text-[#12355b]">
                          {row.person.name}
                        </td>
                        {activeSessions.map((s) => {
                          const r = s === 'day' ? row.day : row.preps;
                          return (
                            <td key={s} className="py-2.5 px-3 font-semibold">
                              {r ? (
                                <span
                                  className={
                                    r.status === 'P' ? 'text-[#2e7d4f]' : 'text-[#b3261e]'
                                  }
                                >
                                  {STATUS_LABEL[r.status]}
                                </span>
                              ) : (
                                <span className="text-[#9aa8b6] font-normal">—</span>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ))}
        </div>
      )}

      {/* Learner History Modal */}
      <Modal
        open={Boolean(activePerson)}
        title="Learner Attendance History"
        onClose={() => setActiveLearnerId(null)}
        maxWidthClass="max-w-xl"
      >
        {activePerson && (
          <div className="space-y-4">
            <div className="flex items-center gap-3.5">
              <LearnerAvatar
                name={activePerson.name}
                photoData={photos[activePerson.id]}
                sizeClass="w-14 h-16"
              />
              <div>
                <h4 className="font-bold text-base text-[#12355b]">{activePerson.name}</h4>
                <p className="text-xs text-[#52667a] mt-0.5 tabular-nums">
                  {activePerson.reg || 'No reg no.'} · {activePerson.cls} · {activePerson.type}
                  {activePerson.left ? ' · Left school' : ''}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-sm bg-[#f4f8fb] border border-[#c9d7e2] rounded-xl p-3">
              <div>
                <div className="text-xs text-[#52667a] font-medium">Day Attendance</div>
                <div className="font-bold text-[#12355b] tabular-nums mt-0.5">
                  {activeDayTally.present} P · {activeDayTally.absent} A ({activeDayTally.pct})
                </div>
              </div>
              <div>
                <div className="text-xs text-[#52667a] font-medium">Night Preps</div>
                <div className="font-bold text-[#12355b] tabular-nums mt-0.5">
                  {activePrepsTally.present} P · {activePrepsTally.absent} A (
                  {activePrepsTally.pct})
                </div>
              </div>
            </div>

            {activeHistory.length === 0 ? (
              <p className="text-sm text-[#52667a] text-center py-4">
                No attendance records in the selected period.
              </p>
            ) : (
              <div className="border border-[#c9d7e2] rounded-xl overflow-x-auto max-h-72 overflow-y-auto">
                <table className="w-full text-sm border-collapse">
                  <thead className="sticky top-0 bg-[#12355b] text-white text-xs">
                    <tr>
                      <th className="py-2 px-3 text-left">Date</th>
                      <th className="py-2 px-2 text-left">Class</th>
                      <th className="py-2 px-2 text-left">Type</th>
                      <th className="py-2 px-2 text-left">Day</th>
                      <th className="py-2 px-3 text-left">Preps</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#eaf1f6]">
                    {activeHistory.map((h) => {
                      const ref = h.day || h.preps;
                      return (
                        <tr key={h.date}>
                          <td className="py-2 px-3 tabular-nums whitespace-nowrap">
                            {formatNiceDate(h.date)}
                          </td>
                          <td className="py-2 px-2">{ref?.cls}</td>
                          <td className="py-2 px-2 text-xs text-[#52667a]">{ref?.type}</td>
                          <td className="py-2 px-2 font-semibold">
                            {h.day ? (
                              <span
                                className={
                                  h.day.status === 'P' ? 'text-[#2e7d4f]' : 'text-[#b3261e]'
                                }
                              >
                                {STATUS_LABEL[h.day.status]}
                              </span>
                            ) : (
                              <span className="text-[#9aa8b6] font-normal">—</span>
                            )}
                          </td>
                          <td className="py-2 px-3 font-semibold">
                            {h.preps ? (
                              <span
                                className={
                                  h.preps.status === 'P' ? 'text-[#2e7d4f]' : 'text-[#b3261e]'
                                }
                              >
                                {STATUS_LABEL[h.preps.status]}
                              </span>
                            ) : (
                              <span className="text-[#9aa8b6] font-normal">—</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={handlePrintSingle}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#12355b] text-white font-semibold text-sm hover:bg-[#0b223d] cursor-pointer min-h-[42px]"
              >
                <Printer className="w-4 h-4" />
                Print
              </button>
              <button
                type="button"
                onClick={() => setActiveLearnerId(null)}
                className="px-4 py-2.5 rounded-xl border border-[#c9d7e2] text-[#334659] font-semibold text-sm hover:bg-[#eaf1f6] cursor-pointer min-h-[42px]"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
