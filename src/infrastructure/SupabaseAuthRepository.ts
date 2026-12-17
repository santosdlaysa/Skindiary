import { AuthEvent, AuthRepository, AuthUser } from "../application/ports";
import { supabase } from "./supabaseClient";

export class SupabaseAuthRepository implements AuthRepository {
  private mapUser(user: {
    id: string;
    email?: string;
    user_metadata?: Record<string, unknown>;
  }): AuthUser {
    const name = user.user_metadata?.name;
    return {
      id: user.id,
      email: user.email,
      name: typeof name === "string" ? name : undefined,
      onboardingEnabled: user.user_metadata?.onboarding_version === 1,
    };
  }
  async signIn(email: string, password: string) {
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    if (error) throw error;
  }
  async signUp(email: string, password: string, name: string) {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { name, onboarding_version: 1 },
        emailRedirectTo: "skindiary://auth/callback?flow=signup",
      },
    });
    if (error) throw error;
    return !!data.session;
  }
  async resetPassword(email: string) {
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: "skindiary://auth/callback?flow=recovery",
    });
    if (error) throw error;
  }
  async updatePassword(password: string) {
    const { error } = await supabase.auth.updateUser({ password });
    if (error) throw error;
  }
  async signOut(scope: "local" | "global" = "global") {
    const { error } = await supabase.auth.signOut({ scope });
    if (error) throw error;
  }
  async deleteAccount(userId: string) {
    const {
      data: { session },
      error: sessionError,
    } = await supabase.auth.getSession();
    if (sessionError) throw sessionError;
    if (session?.user.id !== userId) {
      throw new Error("A sessão da conta foi encerrada.");
    }

    const { error, response } = await supabase.functions.invoke(
      "delete-account",
      {
        headers: { Authorization: `Bearer ${session.access_token}` },
      },
    );
    if (error) throw error;
    if (response?.status !== 204)
      throw new Error("A exclusão da conta não foi confirmada.");
  }
  async getSession() {
    const { data, error } = await supabase.auth.getSession();
    if (error) throw error;
    return data.session ? this.mapUser(data.session.user) : null;
  }
  subscribe(callback: Parameters<AuthRepository["subscribe"]>[0]) {
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      const normalizedEvent: AuthEvent =
        event === "SIGNED_OUT"
          ? "signed-out"
          : event === "PASSWORD_RECOVERY"
            ? "password-recovery"
            : "changed";
      callback(
        session?.user ? this.mapUser(session.user) : null,
        normalizedEvent,
      );
    });
    return () => data.subscription.unsubscribe();
  }
  async handleDeepLink(url: string) {
    const parsed = new URL(url);
    const query = new URLSearchParams(parsed.search);
    const hash = new URLSearchParams(parsed.hash.replace(/^#/, ""));
    const params = hash.has("access_token") ? hash : query;
    const recovery =
      query.get("flow") === "recovery" || params.get("type") === "recovery";
    const code = query.get("code");
    if (code) {
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (error) throw error;
    } else {
      const access_token = params.get("access_token");
      const refresh_token = params.get("refresh_token");
      if (access_token && refresh_token) {
        const { error } = await supabase.auth.setSession({
          access_token,
          refresh_token,
        });
        if (error) throw error;
      }
    }
    return recovery;
  }
}
