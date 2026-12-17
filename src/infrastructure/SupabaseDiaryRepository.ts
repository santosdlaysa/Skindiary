import AsyncStorage from "@react-native-async-storage/async-storage";
import { DiaryRepository } from "../application/ports";
import { DiaryState } from "../domain/models";
import { supabase } from "./supabaseClient";

const localKey = (id: string) => `skindiary-account:${id}`;
const pendingKey = (id: string) => `${localKey(id)}:pending`;
export class SupabaseDiaryRepository implements DiaryRepository {
  async clearLocal(id: string) {
    await AsyncStorage.multiRemove([localKey(id), pendingKey(id)]);
  }
  async loadLocal(id: string) {
    const value = await AsyncStorage.getItem(localKey(id));
    return value ? (JSON.parse(value) as DiaryState) : null;
  }
  async syncPending(id: string) {
    if (!(await AsyncStorage.getItem(pendingKey(id)))) return;
    const serialized = await AsyncStorage.getItem(localKey(id));
    if (!serialized) return;

    const { error } = await supabase.from("skindiary_state").upsert({
      user_id: id,
      data: JSON.parse(serialized) as DiaryState,
      updated_at: new Date().toISOString(),
    });
    if (error) throw error;
    if ((await AsyncStorage.getItem(localKey(id))) === serialized) {
      await AsyncStorage.removeItem(pendingKey(id));
    }
  }
  async load(id: string) {
    const local = await this.loadLocal(id);
    if ((await AsyncStorage.getItem(pendingKey(id))) && local) {
      try {
        await this.syncPending(id);
      } catch {
        // Keep the local copy until a later connection can sync it.
      }
      return local;
    }
    const { data, error } = await supabase
      .from("skindiary_state")
      .select("data")
      .eq("user_id", id)
      .maybeSingle();
    if (error) throw error;
    return data?.data as DiaryState | null;
  }
  async saveLocal(id: string, state: DiaryState) {
    await AsyncStorage.multiSet([
      [localKey(id), JSON.stringify(state)],
      [pendingKey(id), "1"],
    ]);
  }
  async save(id: string, state: DiaryState) {
    await this.saveLocal(id, state);
    await this.syncPending(id);
  }
}
