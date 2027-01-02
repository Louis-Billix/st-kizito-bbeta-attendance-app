import {useCallback, useEffect, useRef, useState} from 'react';
import {onAuthStateChanged, type User} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  waitForPendingWrites,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  AlertTriangle,
  CalendarCheck,
  ClipboardList,
  Home,
  Megaphone,
  MoonStar,
  Settings,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
import {AuthGate} from './components/AuthGate';
import {ErrorBoundary} from './components/ErrorBoundary';
import {Modal} from './components/Modal';
import {PrintView} from './components/PrintView';
import {PWAInstallButton} from './components/PWAInstallButton';
import {ToastStack, type ToastItem, type ToastTone} from './components/Toast';
import {auth, db, handleFirestoreError, OperationType, testConnection} from './firebase';
import {useOnlineStatus} from './hooks/useOnlineStatus';
import {
  assetUrl,
  attendanceDocId,
  formatNiceDate,
  generateRecordId,
  isValidPhotoDataUrl,
  normalizeClass,
  normalizeUpper,
  sanitizeId,
  SCHOOL_ID,
  SCHOOL_NAME,
  SESSION_LABEL,
  todayISO,
  type Announcement,
  type AnnouncementCategory,
  type AppView,
  type AttendanceRecord,
  type AttendanceStatus,
  type ClassLevel,
  type DraftMap,
  type Learner,
  type LearnerType,
  type RollEntry,
  type SchoolMeta,
  type SessionType,
  type SyncState,
} from './types';
import {HomeView} from './views/HomeView';
import {LearnersView, type SaveLearnerInput} from './views/LearnersView';
import {MarkView} from './views/MarkView';
import {RecordsView, type PrintableReport} from './views/RecordsView';
import {SettingsView, type BackupClash} from './views/SettingsView';
import {SettingsGate} from './components/SettingsGate';
import type {Attachment} from './types';
import {UpdatesView} from './views/UpdatesView';

const DRAFT_STORAGE_KEY = 'skb_attendance_drafts_v1';

function loadDrafts(): DraftMap {
  try {
    const raw = localStorage.getItem(DRAFT_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

async function commitInChunks(
  operations: ((batch: ReturnType<typeof writeBatch>) => void)[]
): Promise<void> {
  const CHUNK = 350;
  for (let i = 0; i < operations.length; i += CHUNK) {
    const batch = writeBatch(db);
    for (const op of operations.slice(i, i + CHUNK)) {
      op(batch);
    }
    await batch.commit();
  }
}

function AppContent() {
  const online = useOnlineStatus();

  const [authReady, setAuthReady] = useState(false);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [hasValidClaim, setHasValidClaim] = useState(false);

  const [view, setView] = useState<AppView>('home');
  const [markDate, setMarkDate] = useState<string>(todayISO());
  const [drafts, setDrafts] = useState<DraftMap>(loadDrafts);
  const [syncState, setSyncState] = useState<SyncState>('idle');
  const [autoOpenAddLearner, setAutoOpenAddLearner] = useState(false);

  const [learners, setLearners] = useState<Learner[]>([]);
  const [photos, setPhotos] = useState<Record<string, string>>({});
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [meta, setMeta] = useState<SchoolMeta | null>(null);

  const [missingModal, setMissingModal] = useState<{
    date: string;
    items: {name: string; cls: string}[];
  } | null>(null);

  const [printReport, setPrintReport] = useState<PrintableReport | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const toastTimerMap = useRef<Map<string, number>>(new Map());

  const notify = useCallback((message: string, tone: ToastTone = 'info') => {
    const id = generateRecordId('t');
    setToasts((prev) => [...prev.slice(-3), {id, message, tone}]);
    const timer = window.setTimeout(() => {
      setToasts((prev) => prev.filter((x) => x.id !== id));
      toastTimerMap.current.delete(id);
    }, tone === 'error' ? 6000 : 4000);
    toastTimerMap.current.set(id, timer);
  }, []);

  const dismissToast = useCallback((id: string) => {
    const timer = toastTimerMap.current.get(id);
    if (timer) {
      window.clearTimeout(timer);
      toastTimerMap.current.delete(id);
    }
    setToasts((prev) => prev.filter((x) => x.id !== id));
  }, []);

  // Persist local unsaved drafts so switching apps or losing power on phone never loses taps
  useEffect(() => {
    try {
      localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(drafts));
    } catch {
      // ignore storage quota errors
    }
  }, [drafts]);

  // Initial Firestore connectivity probe
  useEffect(() => {
    void testConnection();
  }, []);

  // Track Firebase Auth session for the single shared staff account
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      if (!user) {
        setAuthUser(null);
        setHasValidClaim(false);
        setLearners([]);
        setPhotos({});
        setAttendance([]);
        setAnnouncements([]);
        setMeta(null);
      } else {
        setAuthUser(user);
        setHasValidClaim(true);
      }
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const isAuthorized = Boolean(authUser && hasValidClaim);

  // Live Firestore listeners gated on authenticated Firebase session
  useEffect(() => {
    if (!isAuthorized || !authUser) return;

    const learnersQ = query(
      collection(db, 'learners'),
      where('schoolId', '==', SCHOOL_ID),
      limit(2000)
    );
    const unsubLearners = onSnapshot(
      learnersQ,
      (snap) => {
        const list: Learner[] = snap.docs.map((d) => ({
          ...(d.data() as Learner),
          id: d.id,
        }));
        setLearners(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'learners')
    );

    const photosQ = query(
      collection(db, 'learnerPhotos'),
      where('schoolId', '==', SCHOOL_ID),
      limit(2000)
    );
    const unsubPhotos = onSnapshot(
      photosQ,
      (snap) => {
        const map: Record<string, string> = {};
        for (const d of snap.docs) {
          const data = d.data() as {photoData?: string};
          if (data.photoData) map[d.id] = data.photoData;
        }
        setPhotos(map);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'learnerPhotos')
    );

    const attQ = query(
      collection(db, 'attendance'),
      where('schoolId', '==', SCHOOL_ID),
      limit(10000)
    );
    const unsubAtt = onSnapshot(
      attQ,
      (snap) => {
        const list: AttendanceRecord[] = snap.docs.map((d) => ({
          ...(d.data() as AttendanceRecord),
          id: d.id,
        }));
        setAttendance(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'attendance')
    );

    const annQ = query(
      collection(db, 'announcements'),
      where('schoolId', '==', SCHOOL_ID),
      limit(200)
    );
    const unsubAnn = onSnapshot(
      annQ,
      (snap) => {
        const list: Announcement[] = snap.docs.map((d) => ({
          ...(d.data() as Announcement),
          id: d.id,
        }));
        setAnnouncements(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'announcements')
    );

    const unsubMeta = onSnapshot(
      doc(db, 'meta', 'school'),
      (snap) => {
        setMeta(snap.exists() ? (snap.data() as SchoolMeta) : null);
      },
      (err) => handleFirestoreError(err, OperationType.GET, 'meta/school')
    );

    return () => {
      unsubLearners();
      unsubPhotos();
      unsubAtt();
      unsubAnn();
      unsubMeta();
    };
  }, [isAuthorized, authUser]);

  // Confirm pending writes honestly once back online
  useEffect(() => {
    if (online && syncState === 'offline-pending') {
      waitForPendingWrites(db)
        .then(() => {
          setSyncState('saved');
          notify('Pending offline changes have synced to shared records.', 'success');
        })
        .catch(() => {});
    }
  }, [online, syncState, notify]);

  const confirmServerSync = useCallback(async (): Promise<'saved' | 'offline-pending'> => {
    if (!navigator.onLine) {
      setSyncState('offline-pending');
      return 'offline-pending';
    }
    try {
      const timeoutPromise = new Promise<'timeout'>((resolve) =>
        window.setTimeout(() => resolve('timeout'), 6000)
      );
      const res = await Promise.race([
        waitForPendingWrites(db).then(() => 'confirmed' as const),
        timeoutPromise,
      ]);
      if (res === 'confirmed') {
        setSyncState('saved');
        return 'saved';
      }
      setSyncState('offline-pending');
      return 'offline-pending';
    } catch {
      setSyncState('offline-pending');
      return 'offline-pending';
    }
  }, []);

  // ---------- Attendance Marking ----------
  const activeSes: SessionType = view === 'preps' ? 'preps' : 'day';
  const draftKey = `${markDate}|${activeSes}`;
  const currentDraft = drafts[draftKey] || {};

  const handleMark = useCallback(
    (learnerId: string, nextStatus: AttendanceStatus | '') => {
      const existing = attendance.find(
        (r) => r.date === markDate && r.ses === activeSes && r.learnerId === learnerId
      );
      setDrafts((prev) => {
        const next = {...prev};
        const sheet = {...(next[draftKey] || {})};
        if ((existing?.status || '') === nextStatus) {
          delete sheet[learnerId];
        } else {
          sheet[learnerId] = nextStatus;
        }
        if (Object.keys(sheet).length === 0) {
          delete next[draftKey];
        } else {
          next[draftKey] = sheet;
        }
        return next;
      });
    },
    [attendance, markDate, activeSes, draftKey]
  );

  const handleMarkAllPresent = useCallback(
    (entries: RollEntry[]) => {
      setDrafts((prev) => {
        const next = {...prev};
        const sheet = {...(next[draftKey] || {})};
        let changed = 0;
        for (const entry of entries) {
          const existing = attendance.find(
            (r) => r.date === markDate && r.ses === activeSes && r.learnerId === entry.id
          );
          const current = entry.id in sheet ? sheet[entry.id] : existing?.status || '';
          if (!current) {
            if ((existing?.status || '') !== 'P') {
              sheet[entry.id] = 'P';
              changed++;
            }
          }
        }
        if (changed > 0) {
          next[draftKey] = sheet;
        }
        return next;
      });
    },
    [attendance, markDate, activeSes, draftKey]
  );

  const handleSaveAttendance = useCallback(
    async (roll: RollEntry[]) => {
      if (!authUser) return;
      const sheet = drafts[draftKey] || {};
      const keys = Object.keys(sheet);
      if (!keys.length) return;

      setSyncState('saving');
      const nowMs = Date.now();
      const ops: ((batch: ReturnType<typeof writeBatch>) => void)[] = [];
      const rollMap = new Map(roll.map((r) => [r.id, r]));

      for (const learnerId of keys) {
        const entry = rollMap.get(learnerId);
        if (!entry) continue;
        const val = sheet[learnerId];
        const docId = attendanceDocId(markDate, activeSes, learnerId);
        const ref = doc(db, 'attendance', docId);
        if (!val) {
          ops.push((b) => b.delete(ref));
        } else {
          const existing = attendance.find((r) => r.id === docId);
          const payload = {
            schoolId: SCHOOL_ID,
            date: markDate,
            ses: activeSes,
            learnerId,
            status: val,
            cls: entry.cls,
            type: entry.type,
            name: entry.name.slice(0, 120),
            reg: entry.reg.slice(0, 40),
            at: nowMs,
            updatedBy: authUser.uid,
            updatedByName: 'School Staff',
            updatedAt: serverTimestamp(),
          };
          if (existing) {
            ops.push((b) => b.update(ref, payload));
          } else {
            ops.push((b) => b.set(ref, payload));
          }
        }
      }

      try {
        await commitInChunks(ops);
        setDrafts((prev) => {
          const next = {...prev};
          delete next[draftKey];
          return next;
        });

        const status = await confirmServerSync();
        if (status === 'saved') {
          notify(
            `${SESSION_LABEL[activeSes]} for ${formatNiceDate(markDate)} saved to shared school records.`,
            'success'
          );
        } else {
          notify(
            `${SESSION_LABEL[activeSes]} saved on this device and waiting to sync once online.`,
            'warning'
          );
        }

        // Check if any learners present in the day are missing at preps on this date
        const nextPrepsMap = new Map<string, AttendanceStatus>();
        const dayMap = new Map<string, AttendanceStatus>();
        for (const r of attendance) {
          if (r.date !== markDate) continue;
          if (r.ses === 'day') dayMap.set(r.learnerId, r.status);
          if (r.ses === 'preps') nextPrepsMap.set(r.learnerId, r.status);
        }
        for (const learnerId of keys) {
          const val = sheet[learnerId];
          if (activeSes === 'day') {
            if (val) dayMap.set(learnerId, val);
            else dayMap.delete(learnerId);
          } else {
            if (val) nextPrepsMap.set(learnerId, val);
            else nextPrepsMap.delete(learnerId);
          }
        }
        const missingItems: {name: string; cls: string}[] = [];
        for (const [id, pStatus] of nextPrepsMap.entries()) {
          if (pStatus === 'A' && dayMap.get(id) === 'P') {
            const l = learners.find((x) => x.id === id) || rollMap.get(id);
            if (l) missingItems.push({name: l.name, cls: l.cls});
          }
        }
        if (missingItems.length > 0) {
          setMissingModal({
            date: markDate,
            items: missingItems.sort((a, b) => a.cls.localeCompare(b.cls) || a.name.localeCompare(b.name)),
          });
        }
      } catch (err) {
        setSyncState('error');
        handleFirestoreError(err, OperationType.WRITE, 'attendance');
      }
    },
    [authUser, drafts, draftKey, markDate, activeSes, attendance, learners, confirmServerSync, notify]
  );

  // ---------- Learners CRUD ----------
  const handleSaveLearner = useCallback(
    async (input: SaveLearnerInput) => {
      if (!authUser) return;
      const existing = learners.find((l) => l.id === input.id);
      const hasPhoto =
        input.photoData === null
          ? Boolean(existing?.hasPhoto)
          : input.photoData.length > 0;

      try {
        const batch = writeBatch(db);
        const learnerRef = doc(db, 'learners', input.id);
        const basePayload = {
          id: input.id,
          schoolId: SCHOOL_ID,
          name: input.name.slice(0, 120),
          reg: input.reg.slice(0, 40),
          cls: input.cls,
          type: input.type,
          gender: input.gender.slice(0, 20),
          active: input.active,
          manual: input.manual,
          hasPhoto,
          updatedBy: authUser.uid,
          updatedAt: serverTimestamp(),
        };

        if (input.isNew || !existing) {
          batch.set(learnerRef, {...basePayload, createdAt: serverTimestamp()});
        } else {
          batch.update(learnerRef, {
            name: basePayload.name,
            reg: basePayload.reg,
            cls: basePayload.cls,
            type: basePayload.type,
            gender: basePayload.gender,
            active: basePayload.active,
            manual: basePayload.manual,
            hasPhoto: basePayload.hasPhoto,
            updatedBy: basePayload.updatedBy,
            updatedAt: basePayload.updatedAt,
          });
        }

        if (input.photoData !== null) {
          const photoRef = doc(db, 'learnerPhotos', input.id);
          if (input.photoData) {
            batch.set(photoRef, {
              learnerId: input.id,
              schoolId: SCHOOL_ID,
              photoData: input.photoData,
              updatedBy: authUser.uid,
              updatedAt: serverTimestamp(),
            });
          } else {
            batch.delete(photoRef);
          }
        }

        await batch.commit();
        const status = await confirmServerSync();
        notify(
          status === 'saved'
            ? `${input.name} saved to shared learners.`
            : `${input.name} saved offline — waiting to sync.`,
          status === 'saved' ? 'success' : 'warning'
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `learners/${input.id}`);
      }
    },
    [authUser, learners, confirmServerSync, notify]
  );

  // ---------- Announcements CRUD ----------
  const handlePostAnnouncement = useCallback(
    async (data: {
      title: string;
      body: string;
      category: AnnouncementCategory;
      pinned: boolean;
      authorName: string;
      attachments: Attachment[];
    }) => {
      if (!authUser) return;
      const id = generateRecordId('ann');
      try {
        await setDoc(doc(db, 'announcements', id), {
          schoolId: SCHOOL_ID,
          title: data.title.slice(0, 120),
          body: data.body.slice(0, 2000),
          category: data.category,
          pinned: data.pinned,
          authorUid: authUser.uid,
          authorName: data.authorName.slice(0, 80) || 'School Staff',
          attachments: data.attachments,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        const status = await confirmServerSync();
        notify(
          status === 'saved'
            ? 'School update published to all staff.'
            : 'Update saved offline — will share once online.',
          status === 'saved' ? 'success' : 'warning'
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `announcements/${id}`);
      }
    },
    [authUser, confirmServerSync, notify]
  );

  const handleUpdateAnnouncement = useCallback(
    async (
      id: string,
      data: {
        title: string;
        body: string;
        category: AnnouncementCategory;
        pinned: boolean;
        authorName: string;
        attachments: Attachment[];
      }
    ) => {
      try {
        await updateDoc(doc(db, 'announcements', id), {
          title: data.title.slice(0, 120),
          body: data.body.slice(0, 2000),
          category: data.category,
          pinned: data.pinned,
          authorName: data.authorName.slice(0, 80) || 'School Staff',
          attachments: data.attachments,
          updatedAt: serverTimestamp(),
        });
        const status = await confirmServerSync();
        notify(
          status === 'saved' ? 'Update saved.' : 'Update saved offline — waiting to sync.',
          status === 'saved' ? 'success' : 'warning'
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `announcements/${id}`);
      }
    },
    [confirmServerSync, notify]
  );

  const handleDeleteAnnouncement = useCallback(
    async (id: string) => {
      try {
        await deleteDoc(doc(db, 'announcements', id));
        notify('School update deleted.', 'success');
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `announcements/${id}`);
      }
    },
    [notify]
  );

  // ---------- Import from School System JSON ----------
  const handleImportSchoolSystem = useCallback(
    async (text: string) => {
      if (!authUser) return {};
      let src: Record<string, unknown>[];
      try {
        const obj = JSON.parse(text);
        const R = typeof obj.reports === 'string' ? JSON.parse(obj.reports) : obj.reports;
        if (!R || !Array.isArray(R.learners)) throw new Error('Invalid file');
        src = R.learners.filter(
          (l: Record<string, unknown>) =>
            l &&
            l.id &&
            String(l.name || '').trim() &&
            !l.gone &&
            !l.done &&
            l.st !== 'exp'
        );
      } catch {
        notify('Please choose a valid School System backup JSON file.', 'error');
        return {};
      }
      if (!src.length) {
        notify('That file has no active learners.', 'warning');
        return {};
      }

      const byId = new Map(learners.map((l) => [l.id, l]));
      const findMatch = (x: Record<string, unknown>, used: Set<string>) => {
        const sid = sanitizeId(String(x.id));
        if (byId.has(sid) && !used.has(sid)) return byId.get(sid)!;
        const xName = normalizeUpper(x.name);
        const xReg = normalizeUpper(x.reg);
        const xCls = normalizeClass(x.cls);
        return learners.find((l) => {
          if (used.has(l.id)) return false;
          const refName = normalizeUpper(l.srcName ?? l.name);
          const refReg = normalizeUpper(l.srcReg ?? l.reg);
          return (
            refName === xName &&
            (xReg && refReg ? refReg === xReg : l.manual && l.cls === xCls)
          );
        });
      };

      const previewUsed = new Set<string>();
      for (const x of src) {
        const m = findMatch(x, previewUsed);
        if (m) previewUsed.add(m.id);
      }
      const leaving = learners.filter((l) => l.active && !l.manual && !previewUsed.has(l.id));

      const execute = async () => {
        const used = new Set<string>();
        let added = 0;
        let updated = 0;
        let left = 0;
        const ops: ((b: ReturnType<typeof writeBatch>) => void)[] = [];

        for (const x of src) {
          const old = findMatch(x, used);
          const id = old ? old.id : sanitizeId(String(x.id));
          used.add(id);

          const srcName = normalizeUpper(x.name).slice(0, 120);
          const srcReg = String(x.reg || '').trim().slice(0, 40);
          const srcCls = normalizeClass(x.cls);
          const srcType: LearnerType = x.type === 'Boarding' ? 'Boarding' : 'Day';
          const srcGender = String(x.gender || '').trim().slice(0, 20);
          const rawPhoto = isValidPhotoDataUrl(x.photo) ? x.photo : '';

          const pick = <T extends string>(
            field: T,
            wasVal: T | undefined,
            oldVal: T | undefined,
            manualOnly: boolean
          ): T => {
            if (!old) return field;
            if (manualOnly ? Boolean(oldVal) : field === wasVal) {
              return (oldVal ?? field) as T;
            }
            return field;
          };
          const noSrc = old ? Boolean(old.manual && !old.srcName) : false;

          const name = pick(srcName, old?.srcName, old?.name, noSrc);
          const reg = pick(srcReg, old?.srcReg, old?.reg, noSrc);
          const cls = pick(srcCls, old?.srcCls as ClassLevel | undefined, old?.cls, noSrc);
          const type = pick(srcType, old?.srcType as LearnerType | undefined, old?.type, noSrc);
          const gender = pick(srcGender, old?.srcGender, old?.gender, noSrc);
          const hasPhoto = Boolean(rawPhoto) || Boolean(old?.hasPhoto);

          const ref = doc(db, 'learners', id);
          const payload = {
            id,
            schoolId: SCHOOL_ID,
            name,
            reg,
            cls,
            type,
            gender,
            active: true,
            manual: old ? old.manual : false,
            hasPhoto,
            srcName,
            srcReg,
            srcCls,
            srcType,
            srcGender,
            updatedBy: authUser.uid,
            updatedAt: serverTimestamp(),
          };
          if (old) {
            ops.push((b) =>
              b.update(ref, {
                name: payload.name,
                reg: payload.reg,
                cls: payload.cls,
                type: payload.type,
                gender: payload.gender,
                active: true,
                hasPhoto: payload.hasPhoto,
                srcName,
                srcReg,
                srcCls,
                srcType,
                srcGender,
                updatedBy: authUser.uid,
                updatedAt: serverTimestamp(),
              })
            );
            updated++;
          } else {
            ops.push((b) => b.set(ref, {...payload, createdAt: serverTimestamp()}));
            added++;
          }

          if (rawPhoto && !photos[id]) {
            const pRef = doc(db, 'learnerPhotos', id);
            ops.push((b) =>
              b.set(pRef, {
                learnerId: id,
                schoolId: SCHOOL_ID,
                photoData: rawPhoto,
                updatedBy: authUser.uid,
                updatedAt: serverTimestamp(),
              })
            );
          }
        }

        for (const l of learners) {
          if (l.active && !l.manual && !used.has(l.id)) {
            ops.push((b) =>
              b.update(doc(db, 'learners', l.id), {
                active: false,
                updatedBy: authUser.uid,
                updatedAt: serverTimestamp(),
              })
            );
            left++;
          }
        }

        const importedLabel = new Date().toLocaleString('en-GB').slice(0, 64);
        ops.push((b) =>
          b.set(doc(db, 'meta', 'school'), {
            schoolId: SCHOOL_ID,
            schoolName: SCHOOL_NAME,
            lastImported: importedLabel,
            updatedBy: authUser.uid,
            updatedAt: serverTimestamp(),
          })
        );

        try {
          await commitInChunks(ops);
          await confirmServerSync();
          notify(
            `Learners imported — New: ${added}, Updated: ${updated}${left ? `, Marked left: ${left}` : ''}.`,
            'success'
          );
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, 'learners');
        }
      };

      if (leaving.length > 0) {
        return {needsConfirm: true, leftCount: leaving.length, proceed: execute};
      }
      await execute();
      return {};
    },
    [authUser, learners, photos, confirmServerSync, notify]
  );

  // ---------- Backup Export & Import (compatible with original JSON format) ----------
  const handleExportBackup = useCallback(() => {
    const learnerObj: Record<string, unknown> = {};
    for (const l of learners) {
      learnerObj[l.id] = {
        id: l.id,
        name: l.name,
        reg: l.reg,
        cls: l.cls,
        type: l.type,
        gender: l.gender,
        active: l.active,
        manual: l.manual,
        photo: photos[l.id] || '',
      };
    }

    const attObj: Record<string, Record<string, Record<string, unknown>>> = {};
    for (const r of attendance) {
      if (!attObj[r.date]) attObj[r.date] = {};
      if (!attObj[r.date][r.ses]) attObj[r.date][r.ses] = {};
      attObj[r.date][r.ses][r.learnerId] = {
        s: r.status,
        c: r.cls,
        t: r.type,
        n: r.name,
        r: r.reg,
        at: r.at,
      };
    }

    const json = JSON.stringify({
      app: 'stk-attendance',
      v: 1,
      learners: learnerObj,
      att: attObj,
      imported: meta?.lastImported || '',
    });

    const filename = `StKizito-attendance-backup-${todayISO()}.json`;
    const blob = new Blob([json], {type: 'application/json'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    notify(`Backup downloaded: ${filename}`, 'success');
  }, [learners, photos, attendance, meta?.lastImported, notify]);

  const handlePrepareBackupImport = useCallback(
    async (text: string) => {
      if (!authUser) return {};
      let parsed: {
        app?: string;
        learners?: Record<string, Record<string, unknown>>;
        att?: Record<string, Record<string, Record<string, Record<string, unknown>>>>;
        imported?: string;
      };
      try {
        parsed = JSON.parse(text);
        if (parsed.app !== 'stk-attendance' || !parsed.learners || !parsed.att) {
          throw new Error('Bad format');
        }
      } catch {
        notify('That file is not an Attendance System backup.', 'error');
        return {};
      }

      const currentAttMap = new Map(attendance.map((r) => [r.id, r]));
      const currentLearnerIds = new Set(learners.map((l) => l.id));

      interface PendingAtt {
        date: string;
        ses: SessionType;
        learnerId: string;
        status: AttendanceStatus;
        cls: ClassLevel;
        type: LearnerType;
        name: string;
        reg: string;
        at: number;
      }

      const toAdd: PendingAtt[] = [];
      const clashes: (BackupClash & {entry: PendingAtt})[] = [];

      for (const date of Object.keys(parsed.att)) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
        for (const ses of ['day', 'preps'] as const) {
          const sheet = parsed.att[date]?.[ses];
          if (!sheet || typeof sheet !== 'object') continue;
          for (const rawId of Object.keys(sheet)) {
            const rec = sheet[rawId];
            if (!rec || (rec.s !== 'P' && rec.s !== 'A') || typeof rec.n !== 'string') continue;
            const learnerId = sanitizeId(rawId);
            const entry: PendingAtt = {
              date,
              ses,
              learnerId,
              status: rec.s,
              cls: normalizeClass(rec.c),
              type: rec.t === 'Boarding' ? 'Boarding' : 'Day',
              name: normalizeUpper(rec.n).slice(0, 120) || 'UNKNOWN',
              reg: String(rec.r || '').trim().slice(0, 40),
              at: typeof rec.at === 'number' && rec.at > 0 ? rec.at : Date.now(),
            };
            const docId = attendanceDocId(date, ses, learnerId);
            const existing = currentAttMap.get(docId);
            if (!existing) {
              toAdd.push(entry);
            } else if (existing.status !== entry.status) {
              clashes.push({
                date,
                ses,
                learnerId,
                name: entry.name,
                backupStatus: entry.status,
                currentStatus: existing.status,
                entry,
              });
            }
          }
        }
      }

      const apply = async (useBackupOnClash: boolean) => {
        const ops: ((b: ReturnType<typeof writeBatch>) => void)[] = [];
        let newLearners = 0;

        for (const rawId of Object.keys(parsed.learners || {})) {
          const l = parsed.learners![rawId];
          if (!l || typeof l.name !== 'string') continue;
          const id = sanitizeId(rawId);
          if (currentLearnerIds.has(id)) continue;
          currentLearnerIds.add(id);
          const photoData = isValidPhotoDataUrl(l.photo) ? l.photo : '';
          ops.push((b) =>
            b.set(doc(db, 'learners', id), {
              id,
              schoolId: SCHOOL_ID,
              name: normalizeUpper(l.name).slice(0, 120) || 'UNKNOWN',
              reg: String(l.reg || '').trim().slice(0, 40),
              cls: normalizeClass(l.cls),
              type: l.type === 'Boarding' ? 'Boarding' : 'Day',
              gender: String(l.gender || '').trim().slice(0, 20),
              active: l.active !== false,
              manual: Boolean(l.manual),
              hasPhoto: Boolean(photoData),
              updatedBy: authUser.uid,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            })
          );
          if (photoData) {
            ops.push((b) =>
              b.set(doc(db, 'learnerPhotos', id), {
                learnerId: id,
                schoolId: SCHOOL_ID,
                photoData,
                updatedBy: authUser.uid,
                updatedAt: serverTimestamp(),
              })
            );
          }
          newLearners++;
        }

        const attTargets = [
          ...toAdd,
          ...(useBackupOnClash ? clashes.map((c) => c.entry) : []),
        ];
        for (const item of attTargets) {
          const docId = attendanceDocId(item.date, item.ses, item.learnerId);
          const ref = doc(db, 'attendance', docId);
          const payload = {
            schoolId: SCHOOL_ID,
            date: item.date,
            ses: item.ses,
            learnerId: item.learnerId,
            status: item.status,
            cls: item.cls,
            type: item.type,
            name: item.name,
            reg: item.reg,
            at: item.at,
            updatedBy: authUser.uid,
            updatedByName: 'School Staff',
            updatedAt: serverTimestamp(),
          };
          if (currentAttMap.has(docId)) {
            ops.push((b) => b.update(ref, payload));
          } else {
            ops.push((b) => b.set(ref, payload));
          }
        }

        if (parsed.imported && !meta?.lastImported) {
          ops.push((b) =>
            b.set(doc(db, 'meta', 'school'), {
              schoolId: SCHOOL_ID,
              schoolName: SCHOOL_NAME,
              lastImported: String(parsed.imported).slice(0, 64),
              updatedBy: authUser.uid,
              updatedAt: serverTimestamp(),
            })
          );
        }

        try {
          if (ops.length > 0) {
            await commitInChunks(ops);
            await confirmServerSync();
          }
          notify(
            `Backup merged — New records: ${toAdd.length}, New learners: ${newLearners}${
              useBackupOnClash && clashes.length ? `, Replaced: ${clashes.length}` : ''
            }.`,
            'success'
          );
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, 'attendance');
        }
      };

      if (clashes.length > 0) {
        return {clashes, apply};
      }
      await apply(false);
      return {};
    },
    [authUser, attendance, learners, meta?.lastImported, confirmServerSync, notify]
  );

  // ---------- Erase All Data ----------
  const handleEraseAll = useCallback(async () => {
    try {
      const ops: ((b: ReturnType<typeof writeBatch>) => void)[] = [];
      for (const colName of ['attendance', 'learnerPhotos', 'learners'] as const) {
        const snap = await getDocs(
          query(collection(db, colName), where('schoolId', '==', SCHOOL_ID), limit(5000))
        );
        for (const d of snap.docs) {
          ops.push((b) => b.delete(d.ref));
        }
      }
      ops.push((b) => b.delete(doc(db, 'meta', 'school')));
      await commitInChunks(ops);
      setDrafts({});
      setView('home');
      notify('All learners and attendance records have been erased.', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, 'learners');
    }
  }, [notify]);

  const handlePrint = useCallback((report: PrintableReport) => {
    setPrintReport(report);
    window.setTimeout(() => {
      window.print();
    }, 100);
  }, []);

  const navigate = useCallback((next: AppView) => {
    setView(next);
    if (next === 'day' || next === 'preps') {
      setMarkDate(todayISO());
    }
    window.scrollTo({top: 0, behavior: 'auto'});
  }, []);

  // Shared Password Gate
  if (!authReady) {
    return <AuthGate loading />;
  }
  if (!isAuthorized) {
    return <AuthGate />;
  }

  const navItems: {id: AppView; label: string; icon: typeof Home}[] = [
    {id: 'home', label: 'Home', icon: Home},
    {id: 'day', label: 'Day', icon: CalendarCheck},
    {id: 'preps', label: 'Preps', icon: MoonStar},
    {id: 'rec', label: 'Records', icon: ClipboardList},
    {id: 'learners', label: 'Learners', icon: Users},
    {id: 'updates', label: 'Updates', icon: Megaphone},
    {id: 'set', label: 'Settings', icon: Settings},
  ];

  const mobileTabs: {id: AppView; label: string; icon: typeof Home}[] = [
    {id: 'home', label: 'Home', icon: Home},
    {id: 'day', label: 'Day', icon: CalendarCheck},
    {id: 'preps', label: 'Preps', icon: MoonStar},
    {id: 'rec', label: 'Records', icon: ClipboardList},
    {id: 'updates', label: 'Updates', icon: Megaphone},
  ];

  return (
    <>
      <div id="app-shell" className="min-h-screen flex flex-col bg-[#eaf1f6]">
        {/* Header */}
        <header className="sticky top-0 z-40 bg-gradient-to-r from-[#12355b] to-[#1f6f8b] text-white border-b-4 border-[#f2b134] shadow-sm pt-safe">
          <div className="max-w-6xl mx-auto px-3 sm:px-5 h-16 flex items-center justify-between gap-2 sm:gap-4">
            <button
              type="button"
              onClick={() => navigate('home')}
              className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer shrink"
            >
              <img
                src={assetUrl('school-badge.png')}
                alt={`${SCHOOL_NAME} badge`}
                className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-white object-contain p-0.5 shrink-0"
              />
              <div className="min-w-0 leading-tight">
                <div className="text-sm sm:text-base font-extrabold tracking-tight truncate">
                  St Kizito Bbeta P/S
                </div>
                <div className="text-[11px] text-[#d8e8f3] flex items-center gap-1.5">
                  <span className="truncate">Attendance</span>
                  <span className="opacity-60">·</span>
                  <span
                    className={`inline-flex items-center gap-1 font-medium whitespace-nowrap ${
                      online ? 'text-[#9ee6b8]' : 'text-[#ffe3a3]'
                    }`}
                  >
                    {online ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
                    {online ? 'Online' : 'Offline'}
                  </span>
                </div>
              </div>
            </button>

            {/* Desktop Nav */}
            <nav className="hidden md:flex items-center gap-1" aria-label="Main navigation">
              {navItems.map((item) => {
                const active = view === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigate(item.id)}
                    className={`px-3 py-1.5 rounded-lg text-sm font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer min-h-[36px] ${
                      active
                        ? 'bg-[#f2b134] text-[#3b2a00]'
                        : 'text-white/95 hover:bg-white/15'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </nav>

            {/* Right Controls */}
            <div className="flex items-center gap-1.5 shrink-0">
              <PWAInstallButton variant="header" />
              <button
                type="button"
                onClick={() => navigate('learners')}
                aria-label="Learners"
                className={`md:hidden min-w-[38px] min-h-[38px] rounded-lg flex items-center justify-center cursor-pointer ${
                  view === 'learners' ? 'bg-[#f2b134] text-[#3b2a00]' : 'hover:bg-white/15'
                }`}
              >
                <Users className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={() => navigate('set')}
                aria-label="Settings"
                className={`md:hidden min-w-[38px] min-h-[38px] rounded-lg flex items-center justify-center cursor-pointer ${
                  view === 'set' ? 'bg-[#f2b134] text-[#3b2a00]' : 'hover:bg-white/15'
                }`}
              >
                <Settings className="w-5 h-5" />
              </button>
            </div>
          </div>
        </header>

        {/* Main Content */}
        <main className="flex-1 w-full max-w-6xl mx-auto px-3 sm:px-5 py-4 sm:py-6 pb-24 md:pb-8">
          {view === 'home' && (
            <HomeView
              learners={learners}
              attendance={attendance}
              announcements={announcements}
              drafts={drafts}
              onNavigate={navigate}
              onOpenDraft={(d, ses) => {
                setMarkDate(d);
                setView(ses);
                window.scrollTo({top: 0, behavior: 'auto'});
              }}
              onAddFirstLearner={() => {
                setAutoOpenAddLearner(true);
                setView('learners');
              }}
            />
          )}

          {(view === 'day' || view === 'preps') && (
            <MarkView
              ses={view}
              date={markDate}
              onDateChange={setMarkDate}
              learners={learners}
              photos={photos}
              attendance={attendance}
              draft={currentDraft}
              onMark={handleMark}
              onMarkAllPresent={handleMarkAllPresent}
              onSave={handleSaveAttendance}
              syncState={syncState}
              online={online}
              onAddFirstLearner={() => {
                setAutoOpenAddLearner(true);
                setView('learners');
              }}
              onOpenSettings={() => navigate('set')}
            />
          )}

          {view === 'rec' && (
            <RecordsView
              learners={learners}
              photos={photos}
              attendance={attendance}
              onPrint={handlePrint}
            />
          )}

          {view === 'learners' && (
            <LearnersView
              learners={learners}
              photos={photos}
              onSaveLearner={handleSaveLearner}
              autoOpenAdd={autoOpenAddLearner}
              onAutoOpenHandled={() => setAutoOpenAddLearner(false)}
              onNotify={notify}
            />
          )}

          {view === 'updates' && (
            <UpdatesView
              announcements={announcements}
              onPost={handlePostAnnouncement}
              onUpdate={handleUpdateAnnouncement}
              onDelete={handleDeleteAnnouncement}
            />
          )}

          {view === 'set' && (
            <SettingsGate>
            <SettingsView
              learners={learners}
              attendance={attendance}
              meta={meta}
              onImportSchoolSystem={handleImportSchoolSystem}
              onExportBackup={handleExportBackup}
              onPrepareBackupImport={handlePrepareBackupImport}
              onEraseAll={handleEraseAll}
              onNotify={notify}
            />
            </SettingsGate>
          )}
        </main>

        {/* Mobile Bottom Navigation */}
        <nav
          aria-label="Mobile navigation"
          className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#c9d7e2] pb-safe"
        >
          <div className="grid grid-cols-5 h-16">
            {mobileTabs.map((item) => {
              const Icon = item.icon;
              const active = view === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigate(item.id)}
                  className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition-colors cursor-pointer ${
                    active ? 'text-[#12355b]' : 'text-[#6b7d8e]'
                  }`}
                >
                  <Icon className={`w-5 h-5 ${active ? 'text-[#12355b] stroke-[2.3]' : ''}`} />
                  <span>{item.label}</span>
                  {active && <span className="w-4 h-0.5 rounded-full bg-[#f2b134] mt-0.5" />}
                </button>
              );
            })}
          </div>
        </nav>

        {/* Missing at preps alert modal */}
        <Modal
          open={Boolean(missingModal)}
          title="Missing at Night Preps"
          onClose={() => setMissingModal(null)}
          maxWidthClass="max-w-md"
        >
          {missingModal && (
            <div className="space-y-4 text-sm text-[#2c3e50]">
              <div className="rounded-xl bg-[#fdf2f1] border border-[#f0c2be] p-3.5 text-[#7f1d1d]">
                <div className="flex items-center gap-2 font-bold mb-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  Present in the day but missing at preps — {formatNiceDate(missingModal.date)} (
                  {missingModal.items.length})
                </div>
                <ul className="space-y-1 text-[#5c1616]">
                  {missingModal.items.map((x, idx) => (
                    <li key={`${x.name}_${idx}`}>
                      {x.name} <span className="text-[#8a3a3a]">({x.cls})</span>
                    </li>
                  ))}
                </ul>
              </div>
              <button
                type="button"
                onClick={() => setMissingModal(null)}
                className="w-full py-2.5 rounded-xl bg-[#12355b] text-white font-semibold hover:bg-[#0b223d] cursor-pointer"
              >
                OK
              </button>
            </div>
          )}
        </Modal>

        <ToastStack toasts={toasts} onDismiss={dismissToast} />
      </div>

      <PrintView report={printReport} />
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppContent />
    </ErrorBoundary>
  );
}
