export function databaseConnectionString() {
  return process.env.DATABASE_URL || process.env.POSTGRES_URL || process.env.DATABASE_URL_UNPOOLED;
}

export function sharedEnabled() {
  const flag = process.env.FITGROWTH_SHARED;
  return flag === "1" || (flag !== "0" && Boolean(databaseConnectionString()) &&
    (process.env.FITGROWTH_ACCESS_KEY?.trim().length ?? 0) >= 32);
}
