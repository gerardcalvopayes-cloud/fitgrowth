import { current, scenarios, type Run } from "./session";
export type Entry = Pick<Run, "id" | "started" | "config"> & { complete: boolean };
let connection: Promise<IDBDatabase> | undefined;
function database() {
  return (connection ??= new Promise((resolve, reject) => {
    const request = indexedDB.open("fitgrowth-presentaciones", 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore("runs", { keyPath: "id" });
      request.result.createObjectStore("history", { keyPath: "id" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  }));
}
export async function persist(run: Run) {
  const db = await database();
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction(["runs", "history"], "readwrite");
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);
    tx.objectStore("runs").put(run);
    tx.objectStore("history").put({
      id: run.id,
      started: run.started,
      config: run.config,
      complete: run.frames.at(-1)?.stage === "results",
    });
  });
}
async function read<T>(store: string, id?: string) {
  const db = await database();
  return new Promise<T>((resolve, reject) => {
    const items = db.transaction(store).objectStore(store);
    const request = id ? items.get(id) : items.getAll();
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
export async function historyEntries() {
  return (await read<Entry[]>("history"))
    .filter((e) => e.config?.scenario in scenarios)
    .sort((a, b) => b.started.localeCompare(a.started));
}
export async function loadRun(id: string) {
  const run = await read<Run>("runs", id);
  if (run?.version !== 1 || !run.frames?.[run.index] || !current(run).service)
    throw Error("Esta sesión es incompatible. Inicia otra demostración.");
  return run;
}
