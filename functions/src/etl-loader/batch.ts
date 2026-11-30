import type { Item } from "./parsers.js";

export const BATCH_SIZE = 25;
export const MAX_ATTEMPTS = 8;

/** Sends one BatchWriteItem request; returns the items DynamoDB did not process. */
export type SendBatch = (items: Item[]) => Promise<Item[]>;

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

/**
 * Buffers items into chunks of 25 (deduplicated by PK+SK, last write wins, since
 * BatchWriteItem rejects duplicate keys in one request) and retries unprocessed items
 * with exponential backoff.
 */
export class BatchWriter {
  private pending = new Map<string, Item>();
  written = 0;

  constructor(
    private readonly send: SendBatch,
    private readonly baseDelayMs = 100,
  ) {}

  async add(item: Item): Promise<void> {
    this.pending.set(`${item.PK}\u0000${item.SK}`, item);
    if (this.pending.size >= BATCH_SIZE) await this.flush();
  }

  async flush(): Promise<void> {
    if (this.pending.size === 0) return;
    let items = [...this.pending.values()];
    this.pending = new Map();
    const total = items.length;
    for (let attempt = 0; items.length > 0; attempt++) {
      if (attempt >= MAX_ATTEMPTS) throw new Error(`${items.length} items still unprocessed after ${MAX_ATTEMPTS} attempts`);
      if (attempt > 0) await sleep(this.baseDelayMs * 2 ** (attempt - 1));
      items = await this.send(items);
    }
    this.written += total;
  }
}
