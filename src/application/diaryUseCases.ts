import { checkKey, DiaryState, Product } from "../domain/models";
import { DiaryRepository } from "./ports";

export class DiaryUseCases {
  private readonly saveQueues = new Map<string, Promise<void>>();
  constructor(private readonly repository: DiaryRepository) {}
  async load(userId: string): Promise<DiaryState> {
    const local = await this.repository.loadLocal(userId);
    try {
      return (
        (await this.repository.load(userId)) ??
        local ?? { products: [], checks: {}, journal: {} }
      );
    } catch {
      return local ?? { products: [], checks: {}, journal: {} };
    }
  }
  save(userId: string, state: DiaryState) {
    const previous = this.saveQueues.get(userId) ?? Promise.resolve();
    const queued = previous
      .catch(() => {})
      .then(() => this.repository.save(userId, state));
    this.saveQueues.set(userId, queued);
    return queued;
  }
  syncPending(userId: string) {
    return this.repository.syncPending(userId);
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
