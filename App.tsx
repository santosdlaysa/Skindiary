import React, { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Linking, Text, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { DiaryUseCases } from "./src/application/diaryUseCases";
import { AuthUser } from "./src/application/ports";
import { SupabaseAuthRepository } from "./src/infrastructure/SupabaseAuthRepository";
import { SupabaseDiaryRepository } from "./src/infrastructure/SupabaseDiaryRepository";
import { AuthScreen } from "./src/presentation/AuthScreen";
import { DiaryScreen } from "./src/presentation/DiaryScreen";
import { theme } from "./src/presentation/theme";

export default function App() {
  const auth = useMemo(() => new SupabaseAuthRepository(), []);
  const diary = useMemo(
    () => new DiaryUseCases(new SupabaseDiaryRepository()),
    [],
  );
  const [user, setUser] = useState<AuthUser | null>(null);
  const [ready, setReady] = useState(false);
  const [recovering, setRecovering] = useState(false);
  useEffect(() => {
    let mounted = true;
    const onUrl = (url: string) => {
      auth
        .handleDeepLink(url)
        .then((recovery) => {
          if (mounted && recovery) setRecovering(true);
        })
        .catch(() => {});
    };
    Linking.getInitialURL().then((url) => {
      if (url) onUrl(url);
    });
    const linkSubscription = Linking.addEventListener("url", (event) =>
      onUrl(event.url),
    );
    const unsubscribe = auth.subscribe((next, event) => {
      if (mounted) {
        setUser(next);
        if (event === "signed-out") setRecovering(false);
        if (event === "password-recovery") setRecovering(true);
        setReady(true);
      }
    });
    auth
      .getSession()
      .then((session) => {
        if (mounted) {
          setUser(session);
          setReady(true);
        }
      })
      .catch(() => {
        if (mounted) setReady(true);
      });
    return () => {
      mounted = false;
      unsubscribe();
      linkSubscription.remove();
    };
  }, [auth]);
  return (
    <SafeAreaProvider>
      <View style={{ flex: 1, backgroundColor: theme.colors.canvas }}>
        <StatusBar style="dark" />
        {ready ? (
          recovering ? (
            <AuthScreen
              auth={auth}
              recovery
              onRecoveryComplete={() => setRecovering(false)}
            />
          ) : user ? (
            <DiaryScreen
              key={user.id}
              user={user}
              auth={auth}
              useCases={diary}
              onAccountDeleted={(userId) =>
                setUser((current) => (current?.id === userId ? null : current))
              }
            />
          ) : (
            <AuthScreen auth={auth} />
          )
        ) : (
          <SafeAreaView
            edges={["top", "bottom"]}
            style={{
              flex: 1,
              alignItems: "center",
              justifyContent: "center",
              gap: 12,
            }}
          >
            <ActivityIndicator color={theme.colors.primary} />
            <Text style={{ color: theme.colors.muted }}>
              Abrindo seu Skindiary…
            </Text>
          </SafeAreaView>
        )}
      </View>
    </SafeAreaProvider>
  );
}
