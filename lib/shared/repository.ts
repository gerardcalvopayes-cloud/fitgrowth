import postgres from "postgres";
import { createDemoData } from "../mock-data";
import type { AppData } from "../types";
import { databaseConnectionString } from "./config";

type Snapshot = { revision: number; data: AppData };
let connection: ReturnType<typeof postgres> | undefined;
let initialized: Promise<void> | undefined;

async function database() {
  const url = databaseConnectionString();
  if (!url) throw new Error("DATABASE_URL is missing");
  const sql = connection ??= postgres(url, { max: 3, prepare: false, connect_timeout: 8, idle_timeout: 20 });
  initialized ??= sql.begin(async tx => {
    await tx.unsafe("select pg_advisory_xact_lock(1060196600)");
    await tx.unsafe(`create table if not exists fitgrowth_workspace (
      singleton boolean primary key default true check (singleton),
      revision integer not null default 0,
      payload jsonb not null check (jsonb_typeof(payload) = 'object')
    )`);
    await tx.unsafe(`create table if not exists fitgrowth_request_limits (
      bucket text primary key, window_start timestamptz not null, hits integer not null
    )`);
    await tx.unsafe(`create table if not exists fitgrowth_landing_media (
      gym_id text not null, asset_id text not null, bytes bytea not null, primary key (gym_id, asset_id)
    )`);
    const [existing] = await tx.unsafe("select singleton from fitgrowth_workspace");
    if (!existing) {
      const demo = createDemoData();
      const initial = { ...demo, leads: [], activities: [], notes: [], tasks: [], conversations: [], bookings: [] };
      await tx.unsafe("insert into fitgrowth_workspace (payload) values ($1::jsonb)", [tx.json(initial as unknown as postgres.JSONValue)]);
    }
  }).then(() => undefined).catch(error => {
    initialized = undefined;
    throw error;
  });
  await initialized;
  return sql;
}

export async function readWorkspace(): Promise<Snapshot> {
  const sql = await database();
  const [snapshot] = await sql<Snapshot[]>`select revision, payload as data from fitgrowth_workspace`;
  return snapshot;
}

export async function writeWorkspace(revision: number, data: AppData) {
  const sql = await database();
  const [updated] = await sql<Pick<Snapshot, "revision">[]>`update fitgrowth_workspace
    set payload = ${sql.json(data as unknown as postgres.JSONValue)}, revision = revision + 1
    where revision = ${revision} returning revision`;
  return updated?.revision;
}

export async function mutateWorkspace<T>(update: (data: AppData) => { data: AppData; result: T }): Promise<T> {
  const sql = await database();
  return sql.begin(async tx => {
    const [row] = await tx.unsafe<Snapshot[]>("select revision, payload as data from fitgrowth_workspace for update");
    const { data, result } = update(row.data);
    if (data !== row.data) {
      await tx.unsafe("update fitgrowth_workspace set payload = $1::jsonb, revision = revision + 1", [tx.json(data as unknown as postgres.JSONValue)]);
    }
    return result;
  }) as Promise<T>;
}

export async function saveImage(gymId: string, assetId: string, bytes: Uint8Array) {
  const sql = await database();
  await sql`insert into fitgrowth_landing_media (gym_id, asset_id, bytes)
    values (${gymId}, ${assetId}, ${bytes}) on conflict do nothing`;
}

export async function loadImage(gymId: string, assetId: string) {
  const sql = await database();
  const [row] = await sql<{ bytes: Uint8Array }[]>`select bytes from fitgrowth_landing_media
    where gym_id = ${gymId} and asset_id = ${assetId}`;
  return row?.bytes;
}

export async function allowRequest(bucket: string, maximum: number) {
  const sql = await database();
  const [row] = await sql<{hits:number}[]>`insert into fitgrowth_request_limits (bucket, window_start, hits)
    values (${bucket}, now(), 1) on conflict (bucket) do update set
    hits = case when fitgrowth_request_limits.window_start < now() - interval '10 minutes' then 1 else fitgrowth_request_limits.hits + 1 end,
    window_start = case when fitgrowth_request_limits.window_start < now() - interval '10 minutes' then now() else fitgrowth_request_limits.window_start end
    returning hits`;
  if (row.hits === 1 && Math.random() < 0.02) {
    await sql`delete from fitgrowth_request_limits where window_start < now() - interval '1 day'`;
  }
  return row.hits <= maximum;
}
