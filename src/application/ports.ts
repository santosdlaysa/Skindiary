import { DiaryState } from "../domain/models";

export interface AuthUser {
  id: string;
  email?: string;
  name?: string;
  onboardingEnabled?: boolean;
}
export type AuthEvent = "signed-out" | "password-recovery" | "changed";

export interface AuthRepository {
  signIn(email: string, password: string): Promise<void>;
  signUp(email: string, password: string, name: string): Promise<boolean>;
  resetPassword(email: string): Promise<void>;
  updatePassword(password: string): Promise<void>;
  signOut(scope?: "local" | "global"): Promise<void>;
  deleteAccount(userId: string): Promise<void>;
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
  saveLocal(userId: string, state: DiaryState): Promise<void>;
  syncPending(userId: string): Promise<void>;
  clearLocal(userId: string): Promise<void>;
}
