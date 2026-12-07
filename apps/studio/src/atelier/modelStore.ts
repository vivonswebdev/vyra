// Atelier vêtement : modèle 3D importé, gardé dans ce navigateur (IndexedDB), un par projet. Jamais envoyé
// au serveur. Si le stockage est indisponible (navigation privée), le modèle vaut pour la session seulement.
export interface StoredModel { name: string; data: ArrayBuffer }

const DB = "vyra-atelier", STORE = "models", IMAGES = "images";
function open(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const rq = indexedDB.open(DB, 2);
    rq.onupgradeneeded = () => {
      for (const name of [STORE, IMAGES]) if (!rq.result.objectStoreNames.contains(name)) rq.result.createObjectStore(name);
    };
    rq.onsuccess = () => res(rq.result);
    rq.onerror = () => rej(rq.error);
  });
}
async function run<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>, store = STORE): Promise<T | undefined> {
  try {
    const db = await open();
    return await new Promise<T>((res, rej) => {
      const rq = f(db.transaction(store, mode).objectStore(store));
      rq.onsuccess = () => res(rq.result);
      rq.onerror = () => rej(rq.error);
    }).finally(() => db.close());
  } catch {
    return undefined;
  }
}
export const loadModel = (projectId: string) => run<StoredModel | undefined>("readonly", (s) => s.get(projectId));
export const saveModel = (projectId: string, m: StoredModel) => run("readwrite", (s) => s.put(m, projectId));
export const deleteModel = (projectId: string) => run("readwrite", (s) => s.delete(projectId));

// Images d'origine des calques image, en pleine définition, pour les fichiers d'impression. L'aperçu de
// l'atelier utilise une copie réduite ; l'original reste ici, par projet, sous une clé « projet:numéro ».
const range = (projectId: string) => IDBKeyRange.bound(`${projectId}:`, `${projectId}:\uffff`);
export const saveOriginal = (projectId: string, key: number, blob: Blob) => run("readwrite", (s) => s.put(blob, `${projectId}:${key}`), IMAGES);
/** Originaux d'un projet, par numéro. */
export async function loadOriginals(projectId: string): Promise<Map<number, Blob>> {
  const keys = (await run<IDBValidKey[]>("readonly", (s) => s.getAllKeys(range(projectId)), IMAGES)) ?? [];
  const vals = (await run<Blob[]>("readonly", (s) => s.getAll(range(projectId)), IMAGES)) ?? [];
  const out = new Map<number, Blob>();
  keys.forEach((k, i) => { const n = Number(String(k).split(":").pop()); if (Number.isFinite(n) && vals[i]) out.set(n, vals[i]); });
  return out;
}
/** Supprime les originaux qu'aucun calque n'utilise plus. */
export async function pruneOriginals(projectId: string, keep: Set<number>) {
  for (const k of (await loadOriginals(projectId)).keys()) if (!keep.has(k)) await run("readwrite", (s) => s.delete(`${projectId}:${k}`), IMAGES);
}
