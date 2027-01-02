import {useMemo, useState, type FormEvent} from 'react';
import {Megaphone, Pencil, Pin, Plus, Trash2} from 'lucide-react';
import {Modal} from '../components/Modal';
import {AttachmentList, MAX_FILE, MAX_ITEMS, removeFiles, saveFile} from '../components/Attachments';
import {
  formatTimestamp,
  type Announcement,
  type AnnouncementCategory,
  type Attachment,
} from '../types';

const CATEGORIES: readonly AnnouncementCategory[] = [
  'General',
  'Academic',
  'Boarding',
  'Urgent',
];

const LAST_AUTHOR_KEY = 'skb_last_author_label_v1';

function readLastAuthor(): string {
  try {
    return localStorage.getItem(LAST_AUTHOR_KEY) || '';
  } catch {
    return '';
  }
}

interface UpdatesViewProps {
  announcements: Announcement[];
  onPost: (data: {
    title: string;
    body: string;
    category: AnnouncementCategory;
    pinned: boolean;
    authorName: string;
    attachments: Attachment[];
  }) => Promise<void>;
  onUpdate: (
    id: string,
    data: {
      title: string;
      body: string;
      category: AnnouncementCategory;
      pinned: boolean;
      authorName: string;
      attachments: Attachment[];
    }
  ) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

export function UpdatesView({
  announcements,
  onPost,
  onUpdate,
  onDelete,
}: UpdatesViewProps) {
  const [filter, setFilter] = useState<'All' | AnnouncementCategory>('All');
  const [composerOpen, setComposerOpen] = useState(false);
  const [editing, setEditing] = useState<Announcement | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Announcement | null>(null);

  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [authorName, setAuthorName] = useState(readLastAuthor);
  const [category, setCategory] = useState<AnnouncementCategory>('General');
  const [pinned, setPinned] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const [kept, setKept] = useState<Attachment[]>([]);
  const [files, setFiles] = useState<File[]>([]);
  const [link, setLink] = useState('');

  const addLink = () => {
    const url = link.trim();
    if (!/^https?:\/\/\S+$/i.test(url) || kept.length + files.length >= MAX_ITEMS) {
      setFormError(`Links must start with https:// (up to ${MAX_ITEMS} items).`);
      return;
    }
    setKept([...kept, {name: url.slice(0, 150), url}]);
    setLink('');
    setFormError('');
  };

  const openNew = () => {
    setKept([]);
    setFiles([]);
    setLink('');
    setEditing(null);
    setTitle('');
    setBody('');
    setAuthorName(readLastAuthor());
    setCategory('General');
    setPinned(false);
    setFormError('');
    setComposerOpen(true);
  };

  const openEdit = (item: Announcement) => {
    setKept(item.attachments ?? []);
    setFiles([]);
    setLink('');
    setEditing(item);
    setTitle(item.title);
    setBody(item.body);
    setAuthorName(item.authorName === 'School Staff' ? '' : item.authorName);
    setCategory(item.category);
    setPinned(item.pinned);
    setFormError('');
    setComposerOpen(true);
  };

  const visible = useMemo(() => {
    return [...announcements]
      .filter((a) => filter === 'All' || a.category === filter)
      .sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        const ta = (a.createdAt as {toMillis?: () => number})?.toMillis?.() ?? 0;
        const tb = (b.createdAt as {toMillis?: () => number})?.toMillis?.() ?? 0;
        return tb - ta;
      });
  }, [announcements, filter]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError('');
    const t = title.trim();
    const b = body.trim();
    const label = authorName.trim().slice(0, 80) || 'School Staff';
    if (!t || !b) {
      setFormError('Enter both a title and a message.');
      return;
    }
    try {
      if (authorName.trim()) {
        localStorage.setItem(LAST_AUTHOR_KEY, label);
      }
    } catch {
      // ignore storage errors
    }

    if (link.trim()) {
      setFormError('Tap Add link first, or clear the link box.');
      return;
    }
    if (files.length && !navigator.onLine) {
      setFormError('Connect to the internet to attach files.');
      return;
    }
    setSaving(true);
    const added: Attachment[] = [];
    try {
      for (const f of files) added.push(await saveFile(f));
      const attachments = [...kept, ...added];
      if (editing) {
        await onUpdate(editing.id, {title: t, body: b, category, pinned, authorName: label, attachments});
        void removeFiles((editing.attachments ?? []).filter((a) => !kept.includes(a)));
      } else {
        await onPost({title: t, body: b, category, pinned, authorName: label, attachments});
      }
      setComposerOpen(false);
    } catch {
      void removeFiles(added);
      setFormError('Could not save update. Please check your connection and try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmDelete) return;
    setSaving(true);
    try {
      await onDelete(confirmDelete.id);
      void removeFiles(confirmDelete.attachments ?? []);
      setConfirmDelete(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#12355b]">School Updates</h2>
          <p className="text-xs text-[#52667a]">
            Live announcements shared across all unlocked phones and computers
          </p>
        </div>

        <button
          type="button"
          onClick={openNew}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#f2b134] text-[#3b2a00] font-bold text-sm hover:bg-[#e5a427] cursor-pointer min-h-[44px]"
        >
          <Plus className="w-4 h-4" />
          Post update
        </button>
      </div>

      {/* Category Filter */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        {(['All', ...CATEGORIES] as const).map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setFilter(cat)}
            className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 border transition cursor-pointer min-h-[38px] ${
              filter === cat
                ? 'bg-[#12355b] text-white border-[#12355b]'
                : 'bg-white text-[#12355b] border-[#c9d7e2] hover:bg-[#f4f8fb]'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#c9d7e2] p-10 text-center space-y-3">
          <div className="w-12 h-12 rounded-full bg-[#eaf1f6] text-[#1f6f8b] flex items-center justify-center mx-auto">
            <Megaphone className="w-6 h-6" />
          </div>
          <p className="text-sm text-[#52667a]">
            {filter === 'All'
              ? 'No updates have been posted yet. Share a notice for staff to see right away.'
              : `No ${filter.toLowerCase()} updates yet.`}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {visible.map((item) => {
            const catColor =
              item.category === 'Urgent'
                ? 'text-[#b3261e]'
                : item.category === 'Boarding'
                  ? 'text-[#3b3b98]'
                  : item.category === 'Academic'
                    ? 'text-[#2e7d4f]'
                    : 'text-[#1f6f8b]';

            return (
              <article
                key={item.id}
                className={`bg-white rounded-2xl border p-4 sm:p-5 ${
                  item.pinned ? 'border-[#e6be58] bg-[#fffdf7]' : 'border-[#c9d7e2]'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs mb-1">
                      {item.pinned && (
                        <span className="inline-flex items-center gap-1 font-semibold text-[#8a5d00]">
                          <Pin className="w-3.5 h-3.5" />
                          Pinned
                        </span>
                      )}
                      {item.pinned && <span className="text-[#9aa8b6]">·</span>}
                      <span className={`font-bold uppercase tracking-wide ${catColor}`}>
                        {item.category}
                      </span>
                      <span className="text-[#9aa8b6]">·</span>
                      <span className="text-[#52667a]">{item.authorName}</span>
                      {formatTimestamp(item.createdAt) && (
                        <>
                          <span className="text-[#9aa8b6]">·</span>
                          <span className="text-[#6b7d8e] tabular-nums">
                            {formatTimestamp(item.createdAt)}
                          </span>
                        </>
                      )}
                    </div>
                    <h3 className="text-base font-bold text-[#12355b]">{item.title}</h3>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEdit(item)}
                      aria-label="Edit update"
                      className="min-w-[38px] min-h-[38px] rounded-lg flex items-center justify-center text-[#52667a] hover:bg-[#eaf1f6] hover:text-[#12355b] cursor-pointer"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(item)}
                      aria-label="Delete update"
                      className="min-w-[38px] min-h-[38px] rounded-lg flex items-center justify-center text-[#52667a] hover:bg-[#fdf2f1] hover:text-[#b3261e] cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <p className="text-sm text-[#2c3e50] mt-2 whitespace-pre-wrap leading-relaxed">
                  {item.body}
                </p>
                <AttachmentList items={item.attachments} />
              </article>
            );
          })}
        </div>
      )}

      {/* Composer Modal */}
      <Modal
        open={composerOpen}
        title={editing ? 'Edit Update' : 'Post School Update'}
        onClose={() => setComposerOpen(false)}
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {formError && (
            <div className="rounded-xl bg-[#fdf2f1] border border-[#f0c2be] text-[#8d1e18] text-sm px-3.5 py-2.5">
              {formError}
            </div>
          )}

          <div>
            <label htmlFor="up-title" className="block text-xs font-semibold text-[#334659] mb-1">
              Headline
            </label>
            <input
              id="up-title"
              type="text"
              required
              maxLength={120}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Evening preps start at 7:00 PM"
              className="w-full rounded-xl border border-[#9db3c4] px-3 py-2 text-sm min-h-[42px]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label htmlFor="up-cat" className="block text-xs font-semibold text-[#334659] mb-1">
                Category
              </label>
              <select
                id="up-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value as AnnouncementCategory)}
                className="w-full rounded-xl border border-[#9db3c4] px-3 py-2 text-sm bg-white min-h-[42px]"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="up-author" className="block text-xs font-semibold text-[#334659] mb-1">
                Posted by (optional)
              </label>
              <input
                id="up-author"
                type="text"
                maxLength={80}
                value={authorName}
                onChange={(e) => setAuthorName(e.target.value)}
                placeholder="School Staff"
                className="w-full rounded-xl border border-[#9db3c4] px-3 py-2 text-sm min-h-[42px]"
              />
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-sm font-medium text-[#334659] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={pinned}
              onChange={(e) => setPinned(e.target.checked)}
              className="w-4 h-4 accent-[#12355b]"
            />
            Pin to top
          </label>

          <div>
            <label htmlFor="up-body" className="block text-xs font-semibold text-[#334659] mb-1">
              Message
            </label>
            <textarea
              id="up-body"
              required
              rows={5}
              maxLength={2000}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Write the announcement for teachers and school staff…"
              className="w-full rounded-xl border border-[#9db3c4] px-3 py-2.5 text-sm resize-y"
            />
            <div className="text-[11px] text-[#6b7d8e] text-right mt-1 tabular-nums">
              {body.length}/2000
            </div>
          </div>

          <div className="space-y-2">
            <label className="block text-sm font-semibold">
              Attach files or pictures (up to 5 MB each)
              <input type="file" multiple className="block w-full mt-1 text-sm" onChange={(e) => {
                const picked = Array.from(e.target.files ?? []);
                e.target.value = '';
                if (picked.some((f) => f.size > MAX_FILE) || kept.length + files.length + picked.length > MAX_ITEMS) {
                  setFormError(`Each file must be 5 MB or less, up to ${MAX_ITEMS} items.`);
                } else {
                  setFiles([...files, ...picked]);
                  setFormError('');
                }
              }} />
            </label>
            <div className="flex gap-2">
              <input type="url" aria-label="Link" placeholder="https://… link" value={link} onChange={(e) => setLink(e.target.value)}
                className="flex-1 min-w-0 rounded-xl border border-[#9db3c4] px-3 py-2 text-sm" />
              <button type="button" onClick={addLink} className="px-3 rounded-xl border border-[#c9d7e2] text-sm font-semibold">Add link</button>
            </div>
            {[...kept, ...files].map((a, n) => (
              <div key={n} className="flex justify-between gap-2 text-sm">
                <span className="break-all">{a.name}</span>
                <button type="button" className="text-[#b3261e] font-semibold" onClick={() => {
                  if (n < kept.length) setKept(kept.filter((_, k) => k !== n));
                  else setFiles(files.filter((_, k) => k !== n - kept.length));
                }}>Remove</button>
              </div>
            ))}
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setComposerOpen(false)}
              className="px-4 py-2.5 rounded-xl border border-[#c9d7e2] text-[#334659] font-semibold text-sm hover:bg-[#eaf1f6] cursor-pointer min-h-[44px]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 rounded-xl bg-[#12355b] text-white font-semibold text-sm hover:bg-[#0b223d] disabled:opacity-60 cursor-pointer min-h-[44px]"
            >
              {saving ? 'Saving…' : editing ? 'Save changes' : 'Post update'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete confirmation modal */}
      <Modal
        open={Boolean(confirmDelete)}
        title="Delete Update"
        onClose={() => setConfirmDelete(null)}
        maxWidthClass="max-w-sm"
      >
        <div className="space-y-4 text-sm text-[#2c3e50]">
          <p>
            Remove <strong>{confirmDelete?.title}</strong> for all staff? This cannot be undone.
          </p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setConfirmDelete(null)}
              className="px-4 py-2 rounded-xl border border-[#c9d7e2] font-semibold hover:bg-[#eaf1f6] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirmDelete}
              disabled={saving}
              className="px-4 py-2 rounded-xl bg-[#b3261e] text-white font-semibold hover:bg-[#911d17] disabled:opacity-60 cursor-pointer"
            >
              Delete
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
