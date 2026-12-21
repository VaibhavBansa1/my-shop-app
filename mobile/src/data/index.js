// One backend instance for the whole app, over the phone's SQLite file.
import { createLocalBackend } from './localBackend.js';
import { createSqliteStore } from './sqliteStore.js';

let backend = null;
let store = null;

export function getStore() { store ??= createSqliteStore(); return store; }
export function getBackend() { backend ??= createLocalBackend(getStore()); return backend; }
