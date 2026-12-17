import AsyncStorage from "@react-native-async-storage/async-storage";
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { AuthRepository } from "../application/ports";
import { Body, Button, Card, Field, Muted, Screen } from "./components/UI";
import { theme } from "./theme";
import { WelcomeScreen } from "./WelcomeScreen";

type Mode = "login" | "signup" | "forgot" | "recovery";
const welcomeSeenKey = "skindiary:welcome-seen:v1";
export function AuthScreen({
  auth,
  recovery = false,
  onRecoveryComplete,
}: {
  auth: AuthRepository;
  recovery?: boolean;
  onRecoveryComplete?: () => void;
}) {
  const [mode, setMode] = useState<Mode>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmationEmail, setConfirmationEmail] = useState<string>();
  const [welcomeSeen, setWelcomeSeen] = useState<boolean | null>(null);
  const activeMode = recovery ? "recovery" : mode;
  useEffect(() => {
    if (recovery || welcomeSeen !== null) return;
    let active = true;
    AsyncStorage.getItem(welcomeSeenKey).then(
      (seen) => {
        if (active) setWelcomeSeen(seen === "1");
      },
      () => {
        if (active) setWelcomeSeen(false);
      },
    );
    return () => {
      active = false;
    };
  }, [recovery, welcomeSeen]);
  const submit = async () => {
    if (
      (activeMode !== "recovery" && !email.trim()) ||
      (activeMode !== "forgot" && password.length < 8)
    ) {
      Alert.alert(
        "Confira seus dados",
        activeMode === "forgot"
          ? "Informe seu e-mail."
          : "Informe uma senha com pelo menos 8 caracteres.",
      );
      return;
    }
    setBusy(true);
    try {
      if (activeMode === "login") {
        await auth.signIn(email.trim(), password);
      } else if (activeMode === "signup") {
        const submittedEmail = email.trim();
        const loggedIn = await auth.signUp(
          submittedEmail,
          password,
          name.trim(),
        );
        if (loggedIn) {
          Alert.alert("Conta criada", "Sua conta está pronta.");
        } else {
          Keyboard.dismiss();
          setEmail(submittedEmail);
          setPassword("");
          setShowPassword(false);
          setConfirmationEmail(submittedEmail);
        }
      } else if (activeMode === "forgot") {
        await auth.resetPassword(email.trim());
        Alert.alert(
          "E-mail enviado",
          "Se a conta existir, você receberá um link para redefinir sua senha.",
        );
      } else {
        await auth.updatePassword(password);
        Alert.alert("Senha atualizada", "Entre novamente com sua nova senha.");
        await auth.signOut();
        onRecoveryComplete?.();
      }
    } catch (error) {
      Alert.alert(
        "Não foi possível continuar",
        error instanceof Error
          ? error.message
          : "Verifique sua conexão e tente novamente.",
      );
    } finally {
      setBusy(false);
    }
  };
  if (!recovery && welcomeSeen === null) {
    return (
      <Screen>
        <View style={st.loading}>
          <ActivityIndicator color={theme.colors.primary} />
        </View>
      </Screen>
    );
  }
  if (!recovery && welcomeSeen === false) {
    return (
      <WelcomeScreen
        onChoose={(nextMode) => {
          setMode(nextMode);
          setWelcomeSeen(true);
          AsyncStorage.setItem(welcomeSeenKey, "1").catch(() => {});
        }}
      />
    );
  }
  if (!recovery && confirmationEmail) {
    return (
      <Screen>
        <ScrollView contentContainerStyle={st.container}>
          <Card style={[st.card, st.confirmationCard]}>
            <Text
              accessibilityRole="header"
              accessibilityLiveRegion="polite"
              style={st.heading}
            >
              E-mail de confirmação enviado
            </Text>
            <Body>
              Enviamos um link de confirmação para{" "}
              <Text style={st.confirmationAddress}>{confirmationEmail}</Text>.
              Abra o e-mail e toque no link para ativar sua conta.
            </Body>
            <Muted>Se a mensagem não aparecer, confira a pasta de spam.</Muted>
            <Button
              title="Voltar ao login"
              onPress={() => {
                setMode("login");
                setConfirmationEmail(undefined);
              }}
            />
          </Card>
        </ScrollView>
      </Screen>
    );
  }
  return (
    <Screen>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          contentContainerStyle={st.container}
          keyboardShouldPersistTaps="handled"
        >
          <View style={st.brandRow}>
            <View style={st.brandBadge}>
              <Image
                source={require("../../adaptive-icon.png")}
                style={st.brandMark}
              />
            </View>
            <View>
              <Text style={st.wordmark}>Skindiary</Text>
              <Text style={st.brandDescriptor}>SKINCARE, COM INTENÇÃO</Text>
            </View>
          </View>

          <View style={st.intro}>
            <Text style={st.eyebrow}>
              {activeMode === "login" ? "SEU ESPAÇO DE CUIDADO" : "SKINDIARY"}
            </Text>
            <Text style={st.heroTitle}>
              {activeMode === "login"
                ? "Sua rotina, em equilíbrio."
                : activeMode === "signup"
                  ? "Comece seu ritual."
                  : activeMode === "recovery"
                    ? "Proteja sua conta."
                    : "Recupere seu acesso."}
            </Text>
            <Muted style={st.tagline}>
              {activeMode === "login"
                ? "Organize produtos, rotina e histórico de cuidados em um só lugar."
                : activeMode === "signup"
                  ? "Crie sua conta para acompanhar seus cuidados de pele."
                  : activeMode === "recovery"
                    ? "Escolha uma nova senha para voltar ao seu espaço."
                    : "Enviaremos instruções para o e-mail associado à sua conta."}
            </Muted>
          </View>

          <Card style={st.card}>
            <View style={st.cardHeader}>
              <Text style={st.heading}>
                {activeMode === "login"
                  ? "Acesse sua conta"
                  : activeMode === "signup"
                    ? "Criar conta"
                    : activeMode === "recovery"
                      ? "Nova senha"
                      : "Redefinir senha"}
              </Text>
              <Muted>
                {activeMode === "login"
                  ? "Informe seus dados para continuar."
                  : activeMode === "signup"
                    ? "Leva só um momento para começar."
                    : activeMode === "recovery"
                      ? "Use pelo menos 8 caracteres."
                      : "Digite seu e-mail cadastrado."}
              </Muted>
            </View>

            {activeMode === "signup" && (
              <Field
                label="Nome"
                value={name}
                onChangeText={setName}
                autoComplete="name"
                placeholder="Como podemos chamar você?"
              />
            )}
            {activeMode !== "recovery" && (
              <Field
                label="E-mail"
                value={email}
                onChangeText={setEmail}
                autoCapitalize="none"
                keyboardType="email-address"
                autoComplete="email"
                placeholder="voce@exemplo.com"
              />
            )}
            {activeMode !== "forgot" && (
              <Field
                label="Senha"
                value={password}
                onChangeText={setPassword}
                secureTextEntry={!showPassword}
                autoComplete={
                  activeMode === "login" ? "current-password" : "new-password"
                }
                placeholder="Mínimo de 8 caracteres"
                trailing={
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={
                      showPassword ? "Ocultar senha" : "Mostrar senha"
                    }
                    hitSlop={8}
                    onPress={() => setShowPassword((visible) => !visible)}
                    style={st.passwordToggle}
                  >
                    <Text style={st.passwordToggleText}>
                      {showPassword ? "Ocultar" : "Mostrar"}
                    </Text>
                  </Pressable>
                }
              />
            )}

            {activeMode === "login" && (
              <Pressable
                accessibilityRole="button"
                onPress={() => setMode("forgot")}
                style={st.forgotLink}
              >
                <Text style={st.linkText}>Esqueceu a senha?</Text>
              </Pressable>
            )}
            <Button
              title={
                busy
                  ? "Aguarde…"
                  : activeMode === "login"
                    ? "Entrar na minha conta"
                    : activeMode === "signup"
                      ? "Criar minha conta"
                      : activeMode === "recovery"
                        ? "Salvar nova senha"
                        : "Enviar instruções"
              }
              onPress={submit}
              disabled={busy}
            />

            {!recovery && (
              <View style={st.accountPrompt}>
                <Text style={st.accountPromptText}>
                  {mode === "login"
                    ? "Ainda não tem uma conta?"
                    : mode === "signup"
                      ? "Já tem uma conta?"
                      : "Lembrou sua senha?"}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setMode(mode === "login" ? "signup" : "login")}
                  hitSlop={8}
                >
                  <Text style={st.linkText}>
                    {mode === "login" ? "Criar conta" : "Voltar ao login"}
                  </Text>
                </Pressable>
              </View>
            )}
          </Card>

          <View style={st.privacyNote}>
            <Text style={st.privacyMark}>✦</Text>
            <Muted style={st.privacyText}>
              Seus registros ficam associados à sua conta e sincronizados com
              segurança.
            </Muted>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}
const st = StyleSheet.create({
  loading: { flex: 1, alignItems: "center", justifyContent: "center" },
  container: {
    flexGrow: 1,
    justifyContent: "center",
    paddingTop: 24,
    paddingBottom: 28,
  },
  brandRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 13,
    marginBottom: 32,
  },
  brandBadge: {
    width: 58,
    height: 58,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 19,
    backgroundColor: theme.colors.soft,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  brandMark: { width: 42, height: 42, borderRadius: 12 },
  wordmark: {
    fontSize: 23,
    fontWeight: "800",
    color: theme.colors.primaryDark,
    letterSpacing: -0.65,
  },
  brandDescriptor: {
    color: theme.colors.muted,
    fontSize: 9,
    fontWeight: "700",
    letterSpacing: 1.15,
    marginTop: 3,
  },
  intro: { marginBottom: 22 },
  eyebrow: {
    color: theme.colors.primary,
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 1.1,
    marginBottom: 8,
  },
  heroTitle: {
    color: theme.colors.ink,
    fontSize: 30,
    lineHeight: 36,
    fontWeight: "800",
    letterSpacing: -0.8,
  },
  tagline: {
    fontSize: 15,
    lineHeight: 22,
    marginTop: 8,
    maxWidth: 360,
  },
  card: { padding: 22, borderRadius: 25, marginBottom: 0 },
  confirmationCard: {
    width: "100%",
    maxWidth: 460,
    alignSelf: "center",
    gap: 14,
  },
  confirmationAddress: { fontWeight: "700" },
  cardHeader: { marginBottom: 21 },
  heading: {
    fontSize: 20,
    fontWeight: "800",
    color: theme.colors.ink,
    marginBottom: 5,
  },
  passwordToggle: { paddingLeft: 9, paddingVertical: 8 },
  passwordToggleText: {
    color: theme.colors.primary,
    fontSize: 12,
    fontWeight: "700",
  },
  forgotLink: { alignSelf: "flex-end", marginTop: -6, marginBottom: 14 },
  linkText: { color: theme.colors.primary, fontWeight: "700", fontSize: 13 },
  accountPrompt: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 5,
    marginTop: 19,
  },
  accountPromptText: { color: theme.colors.muted, fontSize: 13 },
  privacyNote: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "center",
    gap: 8,
    marginTop: 20,
    paddingHorizontal: 8,
  },
  privacyMark: { color: theme.colors.accent, fontSize: 14, fontWeight: "800" },
  privacyText: { flex: 1, fontSize: 12, lineHeight: 18 },
});
