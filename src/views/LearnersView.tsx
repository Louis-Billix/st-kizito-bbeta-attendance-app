import {useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent} from 'react';
import {Camera, Pencil, Plus, Search, Trash2, UserCheck, UserX} from 'lucide-react';
import {LearnerAvatar} from '../components/LearnerAvatar';
import {Modal} from '../components/Modal';
import {
  CLASSES,
  generateRecordId,
  normalizeUpper,
  resizeImageToDataUrl,
  sortByName,
  type ClassLevel,
  type Learner,
  type LearnerType,
} from '../types';

export interface SaveLearnerInput {
  id: string;
  isNew: boolean;
  name: string;
  reg: string;
  cls: ClassLevel;
  type: LearnerType;
  gender: string;
  active: boolean;
  manual: boolean;
  photoData: string | null; // string = set/update photo, '' = remove photo, null = unchanged
}

interface LearnersViewProps {
  learners: Learner[];
  photos: Record<string, string>;
  onSaveLearner: (input: SaveLearnerInput) => Promise<void>;
  autoOpenAdd?: boolean;
  onAutoOpenHandled?: () => void;
  onNotify: (msg: string, tone: 'success' | 'error' | 'warning' | 'info') => void;
}

export function LearnersView({
  learners,
  photos,
  onSaveLearner,
  autoOpenAdd = false,
  onAutoOpenHandled,
  onNotify,
}: LearnersViewProps) {
  const [search, setSearch] = useState('');
  const [showLeft, setShowLeft] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Learner | null>(null);

  const [name, setName] = useState('');
  const [reg, setReg] = useState('');
  const [cls, setCls] = useState<ClassLevel>('P1');
  const [type, setType] = useState<LearnerType>('Day');
  const [gender, setGender] = useState('');
  const [active, setActive] = useState(true);
  const [photoPreview, setPhotoPreview] = useState<string>('');
  const [photoChanged, setPhotoChanged] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const openNew = () => {
    setEditing(null);
    setName('');
    setReg('');
    setCls('P1');
    setType('Day');
    setGender('');
    setActive(true);
    setPhotoPreview('');
    setPhotoChanged(false);
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (learner: Learner) => {
    setEditing(learner);
    setName(learner.name);
    setReg(learner.reg);
    setCls(learner.cls);
    setType(learner.type);
    setGender(learner.gender);
    setActive(learner.active);
    setPhotoPreview(photos[learner.id] || '');
    setPhotoChanged(false);
    setFormError('');
    setModalOpen(true);
  };

  useEffect(() => {
    if (autoOpenAdd) {
      openNew();
      onAutoOpenHandled?.();
    }
  }, [autoOpenAdd, onAutoOpenHandled]);

  const activeCount = useMemo(() => learners.filter((l) => l.active).length, [learners]);
  const leftCount = learners.length - activeCount;

  const grouped = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = learners
      .filter((l) => (showLeft ? true : l.active))
      .filter((l) => {
        if (!q) return true;
        return (
          l.name.toLowerCase().includes(q) ||
          l.reg.toLowerCase().includes(q) ||
          l.cls.toLowerCase() === q.replace(/^p\.\s*/, 'p')
        );
      })
      .sort(sortByName);

    return CLASSES.map((c) => ({
      cls: c,
      items: list.filter((l) => l.cls === c),
    })).filter((g) => g.items.length > 0);
  }, [learners, search, showLeft]);

  const handlePhotoFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await resizeImageToDataUrl(file);
      setPhotoPreview(dataUrl);
      setPhotoChanged(true);
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Could not process the selected photo.',
        'error'
      );
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError('');
    const cleanName = normalizeUpper(name);
    const cleanReg = normalizeUpper(reg);
    if (!cleanName) {
      setFormError('Please enter the learner name.');
      return;
    }
    if (cleanName.length > 120) {
      setFormError('Learner name must be 120 characters or fewer.');
      return;
    }
    if (cleanReg.length > 40) {
      setFormError('Registration number must be 40 characters or fewer.');
      return;
    }
    if (
      cleanReg &&
      learners.some(
        (l) => l.id !== editing?.id && l.active && normalizeUpper(l.reg) === cleanReg
      )
    ) {
      setFormError('That registration number is already used by another active learner.');
      return;
    }

    setSaving(true);
    try {
      await onSaveLearner({
        id: editing ? editing.id : generateRecordId('lr'),
        isNew: !editing,
        name: cleanName,
        reg: cleanReg,
        cls,
        type,
        gender,
        active,
        manual: editing ? editing.manual : true,
        photoData: photoChanged ? photoPreview : null,
      });
      setModalOpen(false);
    } catch {
      setFormError('Could not save learner. Please check your connection and try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#12355b]">Learners</h2>
          <p className="text-xs text-[#52667a] tabular-nums">
            {activeCount} active
            {leftCount > 0 ? ` · ${leftCount} left` : ''}
          </p>
        </div>

        <button
          type="button"
          onClick={openNew}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#f2b134] text-[#3b2a00] font-bold text-sm hover:bg-[#e5a427] cursor-pointer min-h-[44px]"
        >
          <Plus className="w-4 h-4" />
          Add learner
        </button>
      </div>

      <div className="bg-white rounded-2xl border border-[#c9d7e2] p-3.5 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-[#6b7d8e] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, reg no., or class"
            className="w-full rounded-xl border border-[#9db3c4] pl-9 pr-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1f6f8b]/25 focus:border-[#1f6f8b] min-h-[42px]"
          />
        </div>
        {leftCount > 0 && (
          <label className="inline-flex items-center gap-2 text-sm text-[#334659] cursor-pointer select-none px-1">
            <input
              type="checkbox"
              checked={showLeft}
              onChange={(e) => setShowLeft(e.target.checked)}
              className="rounded border-[#9db3c4] w-4 h-4 accent-[#12355b]"
            />
            Show learners who left ({leftCount})
          </label>
        )}
      </div>

      {grouped.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#c9d7e2] p-8 text-center text-sm text-[#52667a]">
          {learners.length === 0
            ? 'No learners added yet. Tap "Add learner" or import from the School System in Settings.'
            : 'No learners match your search.'}
        </div>
      ) : (
        <div className="space-y-5">
          {grouped.map((group) => (
            <section key={group.cls} className="space-y-2.5">
              <div className="flex items-center justify-between border-b-2 border-[#f2b134] pb-1">
                <h3 className="text-base font-bold text-[#12355b]">{group.cls}</h3>
                <span className="text-xs text-[#52667a] tabular-nums">
                  {group.items.length} learner{group.items.length === 1 ? '' : 's'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {group.items.map((l) => (
                  <div
                    key={l.id}
                    className={`bg-white rounded-2xl border p-3.5 flex items-center gap-3 ${
                      l.active ? 'border-[#c9d7e2]' : 'border-[#d6dee6] opacity-75'
                    }`}
                  >
                    <LearnerAvatar name={l.name} photoData={photos[l.id]} />
                    <div className="min-w-0 flex-1">
                      <div className="font-bold text-sm text-[#12355b] leading-snug break-words">
                        {l.name}
                      </div>
                      <div className="text-xs text-[#52667a] mt-0.5 tabular-nums">
                        {l.reg || 'No reg no.'} ·{' '}
                        <span className={l.type === 'Boarding' ? 'text-[#3b3b98] font-medium' : ''}>
                          {l.type}
                        </span>
                        {l.gender ? ` · ${l.gender}` : ''}
                        {!l.active ? ' · Left' : ''}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => openEdit(l)}
                      aria-label={`Edit ${l.name}`}
                      className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center border border-[#c9d7e2] text-[#12355b] hover:bg-[#eaf1f6] cursor-pointer shrink-0"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        title={editing ? 'Edit Learner' : 'Add Learner'}
        onClose={() => setModalOpen(false)}
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {formError && (
            <div className="rounded-xl bg-[#fdf2f1] border border-[#f0c2be] text-[#8d1e18] text-sm px-3.5 py-2.5">
              {formError}
            </div>
          )}

          {/* Photo section */}
          <div className="flex items-center gap-4">
            <LearnerAvatar
              name={name || '?'}
              photoData={photoPreview}
              sizeClass="w-16 h-20"
            />
            <div className="space-y-2">
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handlePhotoFile}
              />
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#12355b] text-[#12355b] text-xs font-semibold hover:bg-[#eaf1f6] cursor-pointer min-h-[38px]"
                >
                  <Camera className="w-3.5 h-3.5" />
                  {photoPreview ? 'Change photo' : 'Add photo'}
                </button>
                {photoPreview && (
                  <button
                    type="button"
                    onClick={() => {
                      setPhotoPreview('');
                      setPhotoChanged(true);
                    }}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-[#f0c2be] text-[#b3261e] text-xs font-semibold hover:bg-[#fdf2f1] cursor-pointer min-h-[38px]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Remove
                  </button>
                )}
              </div>
              <p className="text-[11px] text-[#6b7d8e]">
                Resized automatically for fast loading on phones.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="sm:col-span-2">
              <label htmlFor="lr-name" className="block text-xs font-semibold text-[#334659] mb-1">
                Full name
              </label>
              <input
                id="lr-name"
                type="text"
                required
                maxLength={120}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. NAKATO GRACE"
                className="w-full rounded-xl border border-[#9db3c4] px-3 py-2 text-sm min-h-[42px]"
              />
            </div>

            <div>
              <label htmlFor="lr-reg" className="block text-xs font-semibold text-[#334659] mb-1">
                Registration No.
              </label>
              <input
                id="lr-reg"
                type="text"
                maxLength={40}
                value={reg}
                onChange={(e) => setReg(e.target.value)}
                placeholder="Optional"
                className="w-full rounded-xl border border-[#9db3c4] px-3 py-2 text-sm min-h-[42px]"
              />
            </div>

            <div>
              <label htmlFor="lr-cls" className="block text-xs font-semibold text-[#334659] mb-1">
                Class
              </label>
              <select
                id="lr-cls"
                value={cls}
                onChange={(e) => setCls(e.target.value as ClassLevel)}
                className="w-full rounded-xl border border-[#9db3c4] px-3 py-2 text-sm bg-white min-h-[42px]"
              >
                {CLASSES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="lr-type" className="block text-xs font-semibold text-[#334659] mb-1">
                Section
              </label>
              <select
                id="lr-type"
                value={type}
                onChange={(e) => setType(e.target.value as LearnerType)}
                className="w-full rounded-xl border border-[#9db3c4] px-3 py-2 text-sm bg-white min-h-[42px]"
              >
                <option value="Day">Day</option>
                <option value="Boarding">Boarding</option>
              </select>
            </div>

            <div>
              <label htmlFor="lr-gender" className="block text-xs font-semibold text-[#334659] mb-1">
                Sex
              </label>
              <select
                id="lr-gender"
                value={gender}
                onChange={(e) => setGender(e.target.value)}
                className="w-full rounded-xl border border-[#9db3c4] px-3 py-2 text-sm bg-white min-h-[42px]"
              >
                <option value="">Not specified</option>
                <option value="Female">Female</option>
                <option value="Male">Male</option>
              </select>
            </div>
          </div>

          {editing && (
            <div className="pt-1 border-t border-[#eaf1f6] flex items-center justify-between">
              <div className="text-xs text-[#52667a]">
                Status:{' '}
                <strong className={active ? 'text-[#2e7d4f]' : 'text-[#b3261e]'}>
                  {active ? 'Active learner' : 'Left school (records kept)'}
                </strong>
              </div>
              <button
                type="button"
                onClick={() => setActive((v) => !v)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg border border-[#c9d7e2] hover:bg-[#eaf1f6] cursor-pointer"
              >
                {active ? (
                  <>
                    <UserX className="w-3.5 h-3.5 text-[#b3261e]" />
                    Mark as left
                  </>
                ) : (
                  <>
                    <UserCheck className="w-3.5 h-3.5 text-[#2e7d4f]" />
                    Restore learner
                  </>
                )}
              </button>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2.5 rounded-xl border border-[#c9d7e2] text-[#334659] font-semibold text-sm hover:bg-[#eaf1f6] cursor-pointer min-h-[44px]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 rounded-xl bg-[#12355b] text-white font-semibold text-sm hover:bg-[#0b223d] disabled:opacity-60 cursor-pointer min-h-[44px]"
            >
              {saving ? 'Saving…' : editing ? 'Save changes' : 'Add learner'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
