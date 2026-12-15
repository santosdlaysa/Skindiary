import AsyncStorage from "@react-native-async-storage/async-storage";
import { DiaryRepository } from "../application/ports";
import { DiaryState } from "../domain/models";
import { supabase } from "./supabaseClient";

const localKey = (id: string) => `skindiary-account:${id}`;
const pendingKey = (id: string) => `${localKey(id)}:pending`;
export class SupabaseDiaryRepository implements DiaryRepository {
  async loadLocal(id: string) {
    const value = await AsyncStorage.getItem(localKey(id));
    return value ? (JSON.parse(value) as DiaryState) : null;
  }
  async syncPending(id: string) {
    if (!(await AsyncStorage.getItem(pendingKey(id)))) return;
    const local = await this.loadLocal(id);
    if (local) await this.save(id, local);
  }
  async load(id: string) {
    const local = await this.loadLocal(id);
    if ((await AsyncStorage.getItem(pendingKey(id))) && local) {
      try {
        await this.save(id, local);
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
  async save(id: string, state: DiaryState) {
    const serialized = JSON.stringify(state);
    await AsyncStorage.setItem(localKey(id), serialized);
    await AsyncStorage.setItem(pendingKey(id), "1");
    const { error } = await supabase.from("skindiary_state").upsert({
      user_id: id,
      data: state,
      updated_at: new Date().toISOString(),
    });
    if (error) throw error;
    if ((await AsyncStorage.getItem(localKey(id))) === serialized) {
      await AsyncStorage.removeItem(pendingKey(id));
    }
  }
}
