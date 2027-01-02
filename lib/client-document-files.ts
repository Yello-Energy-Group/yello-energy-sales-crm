type StoredFile = { revision?: string; clientId: string; label: string; name: string; file: File };

function openDocuments(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("yeg-client-documents", 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore("files", { keyPath: ["clientId", "label", "name"] }).createIndex("client", "clientId");
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function saveClientFiles(files: StoredFile[]) {
  const db = await openDocuments();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction("files", "readwrite");
      transaction.oncomplete = () => resolve();
      transaction.onabort = () => reject(transaction.error);
      for (const file of files) transaction.objectStore("files").put({...file, revision:crypto.randomUUID()});
    });
  } finally { db.close(); }
}

export async function readClientFiles(clientId: string): Promise<StoredFile[]> {
  const db = await openDocuments();
  try {
    return await new Promise<StoredFile[]>((resolve, reject) => {
      const request = db.transaction("files").objectStore("files").index("client").getAll(clientId);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  } finally { db.close(); }
}
