import {useState} from 'react';
import {deleteDoc, doc, getDoc, setDoc} from 'firebase/firestore';
import {db} from '../firebase';
import type {Attachment} from '../types';

// Files are kept in Firestore in pieces, so no paid storage plan is needed.
const PIECE = 700_000;
export const MAX_FILE = 5 * 1024 * 1024;
export const MAX_ITEMS = 8;

export async function saveFile(file: File): Promise<Attachment> {
  const url = await new Promise<string>((ok, fail) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result));
    r.onerror = () => fail(r.error);
    r.readAsDataURL(file);
  });
  const data = url.slice(url.indexOf(',') + 1);
  const fileId = `f_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  const chunks = Math.max(1, Math.ceil(data.length / PIECE));
  for (let i = 0; i < chunks; i++) {
    await setDoc(doc(db, 'files', `${fileId}_${i}`), {schoolId: 'stk-bbeta', data: data.slice(i * PIECE, (i + 1) * PIECE)});
  }
  return {name: file.name.slice(0, 150), type: file.type, size: file.size, fileId, chunks};
}

export async function removeFiles(items: Attachment[]) {
  for (const a of items) {
    for (let i = 0; a.fileId && i < (a.chunks ?? 0); i++) {
      await deleteDoc(doc(db, 'files', `${a.fileId}_${i}`)).catch(() => {});
    }
  }
}

async function loadFile(a: Attachment): Promise<string> {
  let data = '';
  for (let i = 0; i < (a.chunks ?? 0); i++) {
    const snap = await getDoc(doc(db, 'files', `${a.fileId}_${i}`));
    if (!snap.exists()) throw new Error('missing');
    data += snap.data().data;
  }
  const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
  return URL.createObjectURL(new Blob([bytes], {type: a.type || 'application/octet-stream'}));
}

function Item({a}: {a: Attachment}) {
  const [src, setSrc] = useState('');
  const [busy, setBusy] = useState(false);
  const style = 'block text-sm font-semibold text-[#12355b] underline break-all text-left py-1.5 cursor-pointer';
  if (a.url) {
    return <a className={style} href={a.url} target="_blank" rel="noopener noreferrer">🔗 {a.name}</a>;
  }
  const open = async () => {
    setBusy(true);
    try {
      const u = await loadFile(a);
      if (a.type?.startsWith('image/')) {
        setSrc(u);
      } else {
        const link = document.createElement('a');
        link.href = u;
        link.download = a.name;
        link.click();
      }
    } catch {
      alert('Could not open the file. Check your connection.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <div>
      <button type="button" className={style} onClick={open} disabled={busy}>
        📎 {a.name} ({Math.ceil((a.size ?? 0) / 1024)} KB){busy ? ' …' : ''}
      </button>
      {src && (
        <a href={src} download={a.name}>
          <img src={src} alt={a.name} className="max-w-full rounded-xl border border-[#c9d7e2]" />
          <span className={style}>Save picture</span>
        </a>
      )}
    </div>
  );
}

export function AttachmentList({items}: {items?: Attachment[]}) {
  return items?.length ? <div className="mt-2">{items.map((a, i) => <Item key={a.fileId ?? i} a={a} />)}</div> : null;
}
