/**
 * Keeps the unlocked key on this device, if the person asks for it, in
 * IndexedDB. The key is non-extractable: scripts can use it, not copy it.
 */
const DATABASE = "planner-vault";
const STORE = "keys";

function withStore<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    const opening = indexedDB.open(DATABASE, 1);
    opening.onupgradeneeded = () => opening.result.createObjectStore(STORE);
    opening.onerror = () => reject(opening.error);
    opening.onsuccess = () => {
      const database = opening.result;
      const transaction = database.transaction(STORE, mode);
      const request = run(transaction.objectStore(STORE));
      transaction.oncomplete = () => {
        database.close();
        resolve(request.result);
      };
      transaction.onabort = () => {
        database.close();
        reject(transaction.error);
      };
    };
  });
}

export const rememberKey = (userId: string, key: CryptoKey) => withStore("readwrite", (store) => store.put(key, userId));
export const recallKey = (userId: string) => withStore<CryptoKey | undefined>("readonly", (store) => store.get(userId));
/** Every key on this device, whoever it belongs to. */
export const forgetKeys = () => withStore("readwrite", (store) => store.clear());
