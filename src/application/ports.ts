import { DiaryState } from "../domain/models";

export interface AuthUser {
  id: string;
  email?: string;
  name?: string;
}
export type AuthEvent = "signed-out" | "password-recovery" | "changed";

export interface AuthRepository {
  signIn(email: string, password: string): Promise<void>;
  signUp(email: string, password: string, name: string): Promise<boolean>;
  resetPassword(email: string): Promise<void>;
  updatePassword(password: string): Promise<void>;
  signOut(): Promise<void>;
  getSession(): Promise<AuthUser | null>;
  subscribe(
    callback: (user: AuthUser | null, event: AuthEvent) => void,
  ): () => void;
  handleDeepLink(url: string): Promise<boolean>;
}
export interface DiaryRepository {
  load(userId: string): Promise<DiaryState | null>;
  save(userId: string, state: DiaryState): Promise<void>;
  loadLocal(userId: string): Promise<DiaryState | null>;
  syncPending(userId: string): Promise<void>;
}
