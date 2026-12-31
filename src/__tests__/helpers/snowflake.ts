const DISCORD_EPOCH_MS = BigInt(1420070400000);

/** その時刻に Discord が付ける ID（Snowflake）。同じ時刻の ID は sequence で分ける */
export const toSnowflake = (now: Date, sequence: number): string =>
  (
    ((BigInt(now.getTime()) - DISCORD_EPOCH_MS) << BigInt(22)) +
    BigInt(sequence)
  ).toString();
