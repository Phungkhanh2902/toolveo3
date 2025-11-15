import { Character } from '../types';

const DB_NAME = 'ScriptGeneratorDB';
const DB_VERSION = 1;
const STORE_NAME = 'characters';

// Lời hứa này đảm bảo chúng ta không cố gắng truy cập DB trước khi nó được mở.
const dbReadyPromise = new Promise<IDBDatabase>((resolve, reject) => {
  const request = indexedDB.open(DB_NAME, DB_VERSION);

  request.onerror = () => {
    console.error('Lỗi cơ sở dữ liệu:', request.error);
    reject(new Error('Không thể mở cơ sở dữ liệu.'));
  };

  request.onsuccess = () => {
    resolve(request.result);
  };

  request.onupgradeneeded = (event) => {
    const dbInstance = (event.target as IDBOpenDBRequest).result;
    if (!dbInstance.objectStoreNames.contains(STORE_NAME)) {
      dbInstance.createObjectStore(STORE_NAME, { keyPath: 'id' });
    }
  };
});


export const saveCharacter = async (character: Character): Promise<Character> => {
  const db = await dbReadyPromise;
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, 'readwrite');
    const store = transaction.objectStore(STORE_NAME);
    const request = store.put(character);

    request.onsuccess = () => {
      resolve(character);
    };

    request.onerror = () => {
      console.error('Lỗi khi lưu nhân vật:', request.error);
      reject(request.error);
    };
  });
};

export const getCharacters = async (): Promise<Character[]> => {
  const db = await dbReadyPromise;
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, 'readonly');
    const store = transaction.objectStore(STORE_NAME);
    const request = store.getAll();

    request.onsuccess = () => {
      resolve(request.result);
    };

    request.onerror = () => {
      console.error('Lỗi khi lấy danh sách nhân vật:', request.error);
      reject(request.error);
    };
  });
};

export const deleteCharacterDB = async (id: string): Promise<void> => {
  const db = await dbReadyPromise;
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, 'readwrite');
    const store = transaction.objectStore(STORE_NAME);
    const request = store.delete(id);

    request.onsuccess = () => {
      resolve();
    };

    request.onerror = () => {
      console.error('Lỗi khi xóa nhân vật:', request.error);
      reject(request.error);
    };
  });
};
