import { checkKey, DiaryState, emptyDiary, Product } from "../domain/models";
import { DiaryRepository } from "./ports";

export class DiaryUseCases {
  private readonly writeQueues = new Map<string, Promise<void>>();
  constructor(private readonly repository: DiaryRepository) {}
  async load(userId: string, allowOfflineEmpty = true): Promise<DiaryState> {
    const local = await this.repository.loadLocal(userId);
    try {
      return (await this.repository.load(userId)) ?? local ?? emptyDiary();
    } catch (error) {
      if (!local && !allowOfflineEmpty) throw error;
      return local ?? emptyDiary();
    }
  }
  save(userId: string, state: DiaryState) {
    return this.queueWrite(userId, () => this.repository.save(userId, state));
  }
  saveLocal(userId: string, state: DiaryState) {
    return this.queueWrite(userId, () =>
      this.repository.saveLocal(userId, state),
    );
  }
  syncPending(userId: string) {
    return this.queueWrite(userId, () => this.repository.syncPending(userId));
  }
  clearLocal(userId: string) {
    return this.queueWrite(userId, () => this.repository.clearLocal(userId));
  }
  private async queueWrite(userId: string, write: () => Promise<void>) {
    const previous = this.writeQueues.get(userId) ?? Promise.resolve();
    const queued = previous.catch(() => {}).then(write);
    this.writeQueues.set(userId, queued);
    try {
      await queued;
    } finally {
      if (this.writeQueues.get(userId) === queued)
        this.writeQueues.delete(userId);
    }
  }
  static toggleApplication(
    state: DiaryState,
    product: Product,
    date: Date,
    period: "am" | "pm",
  ) {
    const key = checkKey(date, period, product.id);
    if (state.checks[key]) {
      const checks = { ...state.checks };
      delete checks[key];
      return { ...state, checks };
    }
    return {
      ...state,
      checks: {
        ...state.checks,
        [key]: {
          at: new Date().toISOString(),
          name: product.name,
          brand: product.brand,
          category: product.category,
        },
      },
    };
  }
}
