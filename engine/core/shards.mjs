// Players' match logs are split over this many small files.
export const SHARDS = 48, shardOf = (id) => +id.slice(1) % SHARDS;
