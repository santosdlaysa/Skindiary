import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AppState,
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system/legacy";
import { manipulateAsync, SaveFormat } from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";
import * as Sharing from "expo-sharing";
import Svg, {
  Circle,
  Defs,
  LinearGradient,
  Path,
  Rect,
  Stop,
} from "react-native-svg";
import { DiaryUseCases } from "../application/diaryUseCases";
import { AuthRepository, AuthUser } from "../application/ports";
import {
  Category,
  checkKey,
  dateKey,
  DiaryState,
  emptyDiary,
  JournalEntry,
  Period,
  Product,
  SkinCondition,
  SkinType,
  skinTypes,
  starterProducts,
} from "../domain/models";
import {
  Button,
  Body,
  Card,
  Field,
  Muted,
  Screen,
  SectionTitle,
  styles as ui,
} from "./components/UI";
import { theme } from "./theme";

type Tab = "today" | "products" | "week" | "history" | "journal";
const tabs: { id: Tab; label: string; icon: string }[] = [
  { id: "today", label: "Hoje", icon: "⌂" },
  { id: "products", label: "Produtos", icon: "♡" },
  { id: "week", label: "Semana", icon: "▦" },
  { id: "history", label: "Histórico", icon: "✓" },
  { id: "journal", label: "Diário", icon: "✎" },
];
const days = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const categories: Category[] = [
  "Limpeza",
  "Tratamento",
  "Hidratação",
  "Proteção solar",
  "Outro",
];
const conditions: SkinCondition[] = [
  "Normal",
  "Hidratada",
  "Ressecada",
  "Oleosa",
  "Sensível",
  "Irritada",
];
const categoryIcon: Record<Category, string> = {
  Limpeza: "🫧",
  Tratamento: "✨",
  Hidratação: "💧",
  "Proteção solar": "☀️",
  Outro: "🌸",
};
const routineArtwork: Record<Category, number> = {
  Limpeza: require("../../assets/routine-cleanser.png"),
  Tratamento: require("../../assets/routine-serum.png"),
  Hidratação: require("../../assets/routine-serum.png"),
  "Proteção solar": require("../../assets/routine-sunscreen.png"),
  Outro: require("../../assets/routine-cleanser.png"),
};
const periodLabel: Record<Period, string> = {
  am: "Manhã",
  pm: "Noite",
  both: "Manhã e noite",
};
export function DiaryScreen({
  user,
  auth,
  useCases,
  onAccountDeleted,
}: {
  user: AuthUser;
  auth: AuthRepository;
  useCases: DiaryUseCases;
  onAccountDeleted: (userId: string) => void;
}) {
  const [state, setState] = useState<DiaryState>(emptyDiary());
  const [tab, setTab] = useState<Tab>("today");
  const [selected, setSelected] = useState(new Date());
  const [loaded, setLoaded] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [sync, setSync] = useState("Carregando seus dados…");
  const [editor, setEditor] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [savingSetup, setSavingSetup] = useState(false);
  const deletionInProgress = useRef(false);
  const setupWriteInProgress = useRef(false);
  const onboardingEnabled = user.onboardingEnabled === true;
  const syncPending = useCallback(() => {
    useCases
      .syncPending(user.id)
      .then(() => setSync("Sincronizado"))
      .catch(() => setSync("Salvo no dispositivo · sincronização pendente"));
  }, [user.id, useCases]);
  useEffect(() => {
    let alive = true;
    setLoaded(false);
    setLoadFailed(false);
    useCases
      .load(user.id, !onboardingEnabled)
      .then(async (data) => {
        if (!alive) return;
        const seedProducts = !onboardingEnabled && !data.products.length;
        const seeded = seedProducts ? { ...data, products: starterProducts } : data;
        setState(seeded);
        setLoaded(true);
        setSync("Dados carregados");
        if (seedProducts)
          try {
            await useCases.save(user.id, seeded);
          } catch {}
      })
      .catch(() => {
        if (!alive) return;
        if (onboardingEnabled) {
          setLoadFailed(true);
        } else {
          setState({ ...emptyDiary(), products: starterProducts });
          setLoaded(true);
          setSync("Modo offline · alterações serão sincronizadas depois");
        }
      });
    return () => {
      alive = false;
    };
  }, [user.id, useCases, onboardingEnabled, loadAttempt]);
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (nextState) => {
      if (nextState !== "active" || !loaded || deletionInProgress.current) return;
      syncPending();
    });
    return () => subscription.remove();
  }, [loaded, syncPending]);
  const persist = (next: DiaryState) => {
    if (deletionInProgress.current) return;
    setState(next);
    setSync("Salvando…");
    useCases
      .save(user.id, next)
      .then(() => setSync("Sincronizado"))
      .catch(() => setSync("Salvo no dispositivo · sincronização pendente"));
  };
  const saveSetup = async (next: DiaryState) => {
    if (setupWriteInProgress.current) return;
    setupWriteInProgress.current = true;
    setSavingSetup(true);
    try {
      await useCases.saveLocal(user.id, next);
      setState(next);
      setSync("Sincronizando…");
      syncPending();
    } catch {
      Alert.alert("Não foi possível salvar", "Tente novamente para continuar.");
    } finally {
      setupWriteInProgress.current = false;
      setSavingSetup(false);
    }
  };
  const finishProductStep = (product?: Product) =>
    saveSetup({
      ...state,
      products: product ? [...state.products, product] : state.products,
      onboarding: { productStepDone: true },
    });
  const routine = (date: Date, period: "am" | "pm") =>
    state.products
      .filter(
        (p) =>
          p.enabled &&
          p.days.includes(date.getDay()) &&
          (p.period === period || p.period === "both"),
      )
      .sort(
        (a, b) =>
          categories.indexOf(a.category) - categories.indexOf(b.category),
      );
  const isChecked = (date: Date, period: "am" | "pm", product: Product) =>
    !!state.checks[checkKey(date, period, product.id)];
  const shift = (amount: number) =>
    setSelected((d) => {
      const copy = new Date(d);
      copy.setDate(copy.getDate() + amount);
      return copy;
    });
  const toggle = (date: Date, period: "am" | "pm", product: Product) => {
    if (dateKey(date) > dateKey(new Date())) {
      Alert.alert(
        "Data futura",
        "Não é possível registrar aplicações futuras.",
      );
      return;
    }
    persist(DiaryUseCases.toggleApplication(state, product, date, period));
  };
  const openEditor = (product?: Product) => {
    setEditing(product ?? null);
    setEditor(true);
  };
  const saveProduct = (product: Product) => {
    persist({
      ...state,
      products: editing
        ? state.products.map((p) => (p.id === product.id ? product : p))
        : [...state.products, product],
    });
    setEditor(false);
  };
  const exportBackup = async () => {
    try {
      const uri =
        (FileSystem.cacheDirectory ?? FileSystem.documentDirectory ?? "") +
        "skindiary-backup.json";
      await FileSystem.writeAsStringAsync(uri, JSON.stringify(state, null, 2));
      if (await Sharing.isAvailableAsync())
        await Sharing.shareAsync(uri, {
          mimeType: "application/json",
          dialogTitle: "Exportar backup Skindiary",
        });
      else Alert.alert("Backup salvo", uri);
    } catch {
      Alert.alert("Erro", "Não foi possível exportar o backup.");
    }
  };
  const importBackup = async () => {
    try {
      const picked = await DocumentPicker.getDocumentAsync({
        type: "application/json",
        copyToCacheDirectory: true,
      });
      if (picked.canceled) return;
      const raw = await FileSystem.readAsStringAsync(picked.assets[0].uri);
      const next = JSON.parse(raw) as DiaryState;
      if (!Array.isArray(next.products) || !next.checks || !next.journal)
        throw Error();
      const skinType = next.onboarding?.skinType;
      const onboarding = skinType && skinTypes.includes(skinType)
        ? { productStepDone: true as const, skinType }
        : state.onboarding;
      Alert.alert("Importar backup", "Isso substituirá seus dados atuais.", [
        { text: "Cancelar", style: "cancel" },
        { text: "Importar", onPress: () => persist({ ...next, onboarding }) },
      ]);
    } catch {
      Alert.alert(
        "Backup inválido",
        "Selecione um arquivo JSON exportado pelo Skindiary.",
      );
    }
  };
  const confirmSignOut = () =>
    Alert.alert("Sair da conta", "Deseja sair do Skindiary?", [
      { text: "Cancelar", style: "cancel" },
      {
        text: "Sair",
        style: "destructive",
        onPress: () =>
          auth
            .signOut()
            .catch(() => Alert.alert("Erro", "Não foi possível sair.")),
      },
    ]);

  const deleteAccount = async () => {
    if (deletionInProgress.current) return;
    deletionInProgress.current = true;
    setDeletingAccount(true);

    try {
      await auth.deleteAccount(user.id);
    } catch {
      deletionInProgress.current = false;
      setDeletingAccount(false);
      Alert.alert(
        "Exclusão não confirmada",
        "Verifique sua conexão e tente novamente.",
      );
      return;
    }

    const cleanup = await Promise.allSettled([
      useCases.clearLocal(user.id),
      auth.getSession().then((session) => {
        if (session?.id === user.id) return auth.signOut("local");
      }),
    ]);
    onAccountDeleted(user.id);
    Alert.alert(
      "Conta excluída",
      cleanup.every((result) => result.status === "fulfilled")
        ? "Sua conta e os dados associados foram excluídos."
        : "Sua conta e os dados sincronizados foram excluídos. Desinstale o app para limpar os dados que ainda possam estar neste aparelho.",
    );
  };

  const confirmAccountDeletion = () =>
    Alert.alert(
      "Excluir conta?",
      "Sua conta, rotina, produtos, histórico e diário serão excluídos definitivamente. Os arquivos de backup que você exportou ficam sob seu controle.",
      [
        { text: "Cancelar", style: "cancel" },
        { text: "Excluir conta", style: "destructive", onPress: deleteAccount },
      ],
    );

  if (loadFailed)
    return (
      <Screen>
        <View style={s.loading}>
          <Body>Não foi possível carregar sua rotina.</Body>
          <Button title="Tentar novamente" onPress={() => setLoadAttempt((n) => n + 1)} />
          <Button title="Sair da conta" variant="text" onPress={confirmSignOut} />
        </View>
      </Screen>
    );
  if (!loaded || deletingAccount)
    return (
      <Screen>
        <View style={s.loading}>
          <ActivityIndicator color={theme.colors.primary} />
          <Muted>
            {deletingAccount ? "Excluindo sua conta…" : sync}
          </Muted>
        </View>
      </Screen>
    );
  if (onboardingEnabled && !state.onboarding?.skinType) {
    return (
      <Screen>
        {state.onboarding?.productStepDone ? (
          <ScrollView contentContainerStyle={[s.onboardingForm, s.skinSetup]}>
            <SetupHeading step={2} title="Como é sua pele?" />
            <SkinTypeForm
              buttonTitle="Começar minha rotina"
              saving={savingSetup}
              onSave={(skinType) => saveSetup({
                ...state,
                onboarding: { productStepDone: true, skinType },
              })}
            />
          </ScrollView>
        ) : (
          <ProductForm
            initial={null}
            onSave={finishProductStep}
            onSkip={() => finishProductStep()}
            saving={savingSetup}
          />
        )}
      </Screen>
    );
  }
  const selectedJournal = state.journal[dateKey(selected)] ?? {
    skin: "Normal",
    note: "",
  };
  const firstName = user.name?.trim().split(/\s+/)[0];
  return (
    <SafeAreaView
      edges={["top", "bottom"]}
      style={{ flex: 1, backgroundColor: theme.colors.canvas }}
    >
      <ScrollView
        contentContainerStyle={s.content}
        keyboardShouldPersistTaps="handled"
      >
        {tab === "today" && <View style={s.header}>
          <View style={s.greetingBlock}>
            <Text style={s.greeting}>
              {firstName ? `Olá, ${firstName}! 👋` : "Olá! 👋"}
            </Text>
            <Muted style={s.greetingSubtitle}>
              Bora cuidar da sua pele hoje?
            </Muted>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Lembretes e notificações"
            onPress={() =>
              Alert.alert(
                "Lembretes",
                "As notificações ainda não estão ativadas para sua rotina.",
              )
            }
            style={s.notificationButton}
          >
            <Svg width={22} height={22} viewBox="0 0 24 24">
              <Path
                d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"
                fill="none"
                stroke={theme.colors.primaryDark}
                strokeWidth={1.8}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </Svg>
          </Pressable>
        </View>}
        {tab === "today" && !['Sincronizado', 'Dados carregados'].includes(sync) && (
          <View style={s.syncRow}>
            <View style={s.syncDot} />
            <Muted style={s.sync}>{sync}</Muted>
          </View>
        )}
        {tab === "today" && (
          <TodayView
            date={selected}
            routine={routine}
            isChecked={isChecked}
            toggle={toggle}
            state={state}
            shift={shift}
            onAdd={() => {
              setTab("products");
              openEditor();
            }}
          />
        )}
        {tab === "products" && (
          <ProductsView
            state={state}
            onAdd={() => openEditor()}
            onEdit={openEditor}
            onChange={persist}
          />
        )}
        {tab === "week" && (
          <WeekView
            selected={selected}
            shift={shift}
            routine={routine}
            isChecked={isChecked}
            onOpen={(date) => {
              setSelected(date);
              setTab("today");
            }}
          />
        )}
        {tab === "history" && <HistoryView state={state} />}
        {tab === "journal" && (
          <JournalView
            date={selected}
            value={selectedJournal}
            skinType={state.onboarding?.skinType}
            onSaveSkinType={(skinType) => persist({
              ...state,
              onboarding: { productStepDone: true, skinType },
            })}
            shift={shift}
            onSave={(entry) =>
              persist({
                ...state,
                journal: { ...state.journal, [dateKey(selected)]: entry },
              })
            }
            onExport={exportBackup}
            onImport={importBackup}
            onSignOut={confirmSignOut}
            onDeleteAccount={confirmAccountDeletion}
          />
        )}
      </ScrollView>
      <View style={s.tabbar}>
        {tabs.map((item) => (
          <Pressable
            key={item.id}
            accessibilityRole="tab"
            accessibilityState={{ selected: tab === item.id }}
            onPress={() => setTab(item.id)}
            style={[s.tab, tab === item.id && s.tabActive]}
          >
            <View style={[s.tabIconWrap, tab === item.id && s.tabIconWrapActive]}>
              <Text style={[s.tabIcon, tab === item.id && s.tabTextActive]}>
                {item.icon}
              </Text>
            </View>
            <Text
              numberOfLines={1}
              style={[s.tabLabel, tab === item.id && s.tabTextActive]}
            >
              {item.label}
            </Text>
          </Pressable>
        ))}
      </View>
      <ProductEditor
        visible={editor}
        initial={editing}
        onClose={() => setEditor(false)}
        onSave={saveProduct}
      />
    </SafeAreaView>
  );
}

function TodayView({
  date,
  routine,
  isChecked,
  toggle,
  state,
  shift,
  onAdd,
}: {
  date: Date;
  routine: (d: Date, p: "am" | "pm") => Product[];
  isChecked: (d: Date, p: "am" | "pm", x: Product) => boolean;
  toggle: (d: Date, p: "am" | "pm", x: Product) => void;
  state: DiaryState;
  shift: (n: number) => void;
  onAdd: () => void;
}) {
  const [period, setPeriod] = useState<"am" | "pm">("am");
  const morning = routine(date, "am"),
    night = routine(date, "pm"),
    activeProducts = period === "am" ? morning : night,
    done = activeProducts.filter((p) => isChecked(date, period, p)).length,
    percentage = activeProducts.length
      ? Math.round((done / activeProducts.length) * 100)
      : 0;
  const trend = Array.from({ length: 7 }, (_, index) => {
    const trendDate = new Date();
    trendDate.setHours(0, 0, 0, 0);
    trendDate.setDate(trendDate.getDate() - 6 + index);
    const scheduled = [
      ...routine(trendDate, "am").map((product) => ({
        product,
        period: "am" as const,
      })),
      ...routine(trendDate, "pm").map((product) => ({
        product,
        period: "pm" as const,
      })),
    ];
    const completed = scheduled.filter(({ product, period: scheduledPeriod }) =>
      isChecked(trendDate, scheduledPeriod, product),
    ).length;
    return {
      label: days[trendDate.getDay()],
      total: scheduled.length,
      rate: scheduled.length ? completed / scheduled.length : 0,
    };
  });
  const plannedDays = trend.filter((day) => day.total > 0);
  const weeklyConsistency = plannedDays.length
    ? Math.round(
        (plannedDays.reduce((sum, day) => sum + day.rate, 0) /
          plannedDays.length) *
          100,
      )
    : null;
  const dateLabel = date.toLocaleDateString("pt-BR", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
  return (
    <>
      <Card style={s.routineCard}>
        <View style={s.cardDateNavigation}>
          <Text style={s.dateLabel}>{dateLabel}</Text>
          <View style={s.dateActions}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Dia anterior"
              onPress={() => shift(-1)}
              style={s.dateArrow}
            >
              <Text style={s.dateArrowText}>‹</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Próximo dia"
              onPress={() => shift(1)}
              style={s.dateArrow}
            >
              <Text style={s.dateArrowText}>›</Text>
            </Pressable>
          </View>
        </View>
        <View style={s.routineSummary}>
          <ProgressRing percentage={percentage} />
          <View style={s.routineSummaryText}>
            <Text style={s.routineTitle}>Rotina de hoje</Text>
            <Muted>
              {done} de {activeProducts.length} etapas concluídas
            </Muted>
            <View style={s.progress}>
              <Svg
                width="100%"
                height="100%"
                viewBox="0 0 100 8"
                preserveAspectRatio="none"
              >
                <Defs>
                  <LinearGradient id="routineProgress" x1="0" y1="0" x2="1" y2="0">
                    <Stop offset="0" stopColor={theme.colors.softStrong} />
                    <Stop offset="1" stopColor={theme.colors.primary} />
                  </LinearGradient>
                </Defs>
                <Rect
                  x="0"
                  y="0"
                  width="100"
                  height="8"
                  rx="4"
                  fill={theme.colors.softStrong}
                />
                <Rect
                  x="0"
                  y="0"
                  width={percentage}
                  height="8"
                  rx="4"
                  fill="url(#routineProgress)"
                />
              </Svg>
            </View>
          </View>
        </View>
        <View style={s.periodSwitcher}>
          {([
            { id: "am", label: "☀  Manhã" },
            { id: "pm", label: "☾  Noite" },
          ] as const).map((option) => (
            <Pressable
              key={option.id}
              accessibilityRole="tab"
              accessibilityState={{ selected: period === option.id }}
              onPress={() => setPeriod(option.id)}
              style={[
                s.periodOption,
                period === option.id && s.periodOptionActive,
              ]}
            >
              <Text
                style={[
                  s.periodOptionText,
                  period === option.id && s.periodOptionTextActive,
                ]}
              >
                {option.label}
              </Text>
            </Pressable>
          ))}
        </View>
      </Card>
      {activeProducts.length ? (
        <RoutineGroup
          title={period === "am" ? "Rotina da manhã" : "Rotina da noite"}
          date={date}
          period={period}
          products={activeProducts}
          isChecked={isChecked}
          toggle={toggle}
        />
      ) : (
        <Card style={s.emptyRoutine}>
          <Text style={s.emptyRoutineTitle}>Sua rotina começa aqui</Text>
          <Muted>
            Adicione produtos à sua coleção para organizar este período.
          </Muted>
          <View style={{ marginTop: 12 }}>
            <Button title="＋ Adicionar produto" onPress={onAdd} />
          </View>
        </Card>
      )}
      <Card style={s.consistencyCard}>
        <View style={s.consistencyHeader}>
          <View style={{ flex: 1 }}>
            <Text style={s.consistencyTitle}>Consistência da rotina</Text>
            <Muted>Etapas concluídas nos últimos 7 dias</Muted>
          </View>
          <Text style={s.consistencyValue}>
            {weeklyConsistency === null ? "—" : `${weeklyConsistency}%`}
          </Text>
        </View>
        <View style={s.weekChart}>
          {trend.map((day, index) => (
            <View key={`${day.label}-${index}`} style={s.chartDay}>
              <View style={s.chartTrack}>
                <View
                  style={[
                    s.chartFill,
                    {
                      height: `${Math.max(day.rate * 100, day.total ? 5 : 0)}%`,
                      backgroundColor: day.total
                        ? theme.colors.primary
                        : theme.colors.softStrong,
                    },
                  ]}
                />
              </View>
              <Text style={s.chartLabel}>{day.label}</Text>
            </View>
          ))}
        </View>
      </Card>
      <SectionTitle>Produtos aplicados</SectionTitle>
      <Card>{historyFor(state, date)}</Card>
    </>
  );
}
function ProgressRing({ percentage }: { percentage: number }) {
  const size = 76;
  const stroke = 6;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={`${percentage}% da rotina concluída`}
      accessibilityValue={{ min: 0, max: 100, now: percentage }}
      style={s.progressRing}
    >
      <Svg
        width={size}
        height={size}
        style={StyleSheet.absoluteFill}
        viewBox={`0 0 ${size} ${size}`}
      >
        <Defs>
          <LinearGradient id="ringProgress" x1="0%" y1="0%" x2="100%" y2="0%">
            <Stop offset="0%" stopColor={theme.colors.softStrong} />
            <Stop offset="100%" stopColor={theme.colors.primary} />
          </LinearGradient>
        </Defs>
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={theme.colors.softStrong}
          strokeWidth={stroke}
        />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="url(#ringProgress)"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={[circumference, circumference]}
          strokeDashoffset={circumference * (1 - percentage / 100)}
          rotation={-90}
          originX={size / 2}
          originY={size / 2}
        />
      </Svg>
      <Text style={s.ringValue}>{percentage}%</Text>
    </View>
  );
}
function RoutineGroup({
  title,
  date,
  period,
  products,
  isChecked,
  toggle,
}: {
  title: string;
  date: Date;
  period: "am" | "pm";
  products: Product[];
  isChecked: (d: Date, p: "am" | "pm", x: Product) => boolean;
  toggle: (d: Date, p: "am" | "pm", x: Product) => void;
}) {
  return (
    <>
      <View style={s.groupHeading}>
        <SectionTitle>{title}</SectionTitle>
        <Text style={s.counter}>
          {products.filter((p) => isChecked(date, period, p)).length}/
          {products.length}
        </Text>
      </View>
      <Card style={s.routineList}>
        {products.map((p, index) => {
          const done = isChecked(date, period, p);
          return (
            <Pressable
              key={p.id}
              onPress={() => toggle(date, period, p)}
              style={[
                s.productRow,
                index < products.length - 1 && s.productDivider,
              ]}
            >
              <ProductPicture product={p} compact />
              <View style={{ flex: 1 }}>
                <Text style={s.routineProductTitle}>
                  {categoryLabel[p.category]}
                </Text>
                <Text numberOfLines={1} style={s.routineProductSubtitle}>
                  {routineSubtitle(p)}
                </Text>
              </View>
              <View style={[s.checkbox, done && s.checkboxOn]}>
                {done && (
                  <Text style={{ color: "white", fontWeight: "800" }}>✓</Text>
                )}
              </View>
            </Pressable>
          );
        })}
      </Card>
    </>
  );
}
function ProductPicture({
  product,
  compact = false,
}: {
  product: Product;
  compact?: boolean;
}) {
  const pictureStyle = compact ? s.routineProductPicture : s.productPicture;
  return product.photo ? (
    <Image
      source={{ uri: product.photo }}
      style={pictureStyle}
      resizeMode="cover"
    />
  ) : compact ? (
    <Image
      source={routineArtwork[product.category]}
      style={pictureStyle}
      resizeMode="contain"
    />
  ) : (
    <View style={pictureStyle}>
      <Text style={{ fontSize: 24 }}>{categoryIcon[product.category]}</Text>
    </View>
  );
}
const categoryLabel: Record<Category, string> = {
  Limpeza: "Limpeza facial",
  Tratamento: "Tratamento",
  Hidratação: "Hidratação",
  "Proteção solar": "Proteção solar",
  Outro: "Cuidados extras",
};
function routineSubtitle(product: Product) {
  const name = product.name.toLowerCase();
  if (product.category === "Limpeza" && /gel|foam|cleanser/.test(name))
    return "Gel de limpeza";
  if (product.category === "Hidratação" && /serum|sérum/.test(name))
    return "Sérum facial";
  if (product.category === "Hidratação" && /cream|creme/.test(name))
    return "Creme hidratante";
  if (product.category === "Proteção solar") {
    const fps = product.name.match(/fps\s*\d+/i)?.[0];
    if (fps) return fps.toUpperCase();
  }
  return shortName(product);
}
function shortName(p: Product) {
  if (p.id === "centella") return "Centella SKIN1004";
  if (p.id === "retinal") return "Celimax Retinal";
  if (p.id === "pdrn") return "Medicube PDRN";
  return p.name;
}
function ProductsView({
  state,
  onAdd,
  onEdit,
  onChange,
}: {
  state: DiaryState;
  onAdd: () => void;
  onEdit: (p: Product) => void;
  onChange: (s: DiaryState) => void;
}) {
  const update = (p: Product, kind: "toggle" | "delete") => {
    if (kind === "delete") {
      Alert.alert("Excluir produto", "Este produto será removido da coleção.", [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Excluir",
          style: "destructive",
          onPress: () =>
            onChange({
              ...state,
              products: state.products.filter((x) => x.id !== p.id),
            }),
        },
      ]);
      return;
    }
    onChange({
      ...state,
      products: state.products.map((x) =>
        x.id === p.id ? { ...x, enabled: !x.enabled } : x,
      ),
    });
  };
  return (
    <>
      <View style={s.pageIntro}>
        <Text style={s.pageTitle}>Seus produtos</Text>
        <Text style={s.pageSubtitle}>Tudo o que faz parte do seu cuidado diário.</Text>
      </View>
      <Card style={s.collectionSummary}>
        <View style={s.collectionMetric}>
          <Text style={s.collectionNumber}>{state.products.length}</Text>
          <Muted>na coleção</Muted>
        </View>
        <View style={s.metricDivider} />
        <View style={s.collectionMetric}>
          <Text style={s.collectionNumber}>{state.products.filter((p) => p.enabled).length}</Text>
          <Muted>em uso</Muted>
        </View>
        <Pressable style={s.addProductButton} onPress={onAdd} accessibilityRole="button">
          <Text style={s.addProductText}>＋ Adicionar</Text>
        </Pressable>
      </Card>
      {state.products.length ? state.products.map((p) => (
        <Card key={p.id} style={s.collectionCard}>
          <View style={s.productHeader}>
            <ProductPicture product={p} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text numberOfLines={1} style={s.productName}>{p.name}</Text>
              <Text numberOfLines={1} style={ui.muted}>{p.brand || "Sem marca"}</Text>
              <View style={s.pills}>
                <Pill text={p.category} />
                <Pressable onPress={() => update(p, "toggle")} accessibilityRole="button">
                  <View style={[s.statusPill, p.enabled && s.statusPillOn]}>
                    <View style={[s.statusDot, p.enabled && s.statusDotOn]} />
                    <Text style={[s.statusPillText, p.enabled && s.statusPillTextOn]}>{p.enabled ? "Em uso" : "Pausado"}</Text>
                  </View>
                </Pressable>
              </View>
            </View>
          </View>
          {!!p.notes && <Body style={s.productNotes}>{p.notes}</Body>}
          <View style={s.productMeta}>
            <Text style={s.productMetaText}>◷  {periodLabel[p.period]}</Text>
            <Text style={s.productMetaText}>•  {p.days.map((d) => days[d]).join(", ")}</Text>
          </View>
          {p.expiry && <Muted style={s.expiryText}>Validade: {p.expiry}</Muted>}
          <View style={s.productActions}>
            <Button title="Editar" variant="secondary" onPress={() => onEdit(p)} />
            <Pressable accessibilityRole="button" accessibilityLabel="Excluir produto" onPress={() => update(p, "delete")} style={s.deleteButton}>
              <Text style={s.deleteButtonText}>⌫</Text>
            </Pressable>
          </View>
        </Card>
      )) : (
        <Card style={s.emptyCollection}>
          <View style={s.emptyCollectionIcon}><Text style={{ fontSize: 27 }}>✧</Text></View>
          <Text style={s.emptyTitle}>Sua coleção começa aqui</Text>
          <Muted style={s.emptyDescription}>Adicione os produtos que você usa para organizar sua rotina de skincare.</Muted>
          <Button title="＋ Adicionar primeiro produto" onPress={onAdd} />
        </Card>
      )}
    </>
  );
}
function WeekView({
  selected,
  shift,
  routine,
  isChecked,
  onOpen,
}: {
  selected: Date;
  shift: (n: number) => void;
  routine: (d: Date, p: "am" | "pm") => Product[];
  isChecked: (d: Date, p: "am" | "pm", x: Product) => boolean;
  onOpen: (d: Date) => void;
}) {
  const monday = new Date(selected);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  const weekDays = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday);
    d.setDate(d.getDate() + i);
    const scheduled = [...routine(d, "am").map((p) => ({ p, period: "am" as const })), ...routine(d, "pm").map((p) => ({ p, period: "pm" as const }))];
    return { date: d, scheduled, done: scheduled.filter(({ p, period }) => isChecked(d, period, p)).length };
  });
  const scheduledCount = weekDays.reduce((sum, day) => sum + day.scheduled.length, 0);
  const completedCount = weekDays.reduce((sum, day) => sum + day.done, 0);
  return (
    <>
      <View style={s.pageIntro}>
        <Text style={s.pageTitle}>Sua semana</Text>
        <Text style={s.pageSubtitle}>Acompanhe o ritmo dos seus cuidados.</Text>
      </View>
      <Card style={s.weekSummary}>
        <View style={s.weekSummaryTop}>
          <View><Muted>Consistência da semana</Muted><Text style={s.weekSummaryCount}>{completedCount}<Text style={s.weekSummaryTotal}> / {scheduledCount} etapas</Text></Text></View>
          <View style={s.weekSummaryBadge}><Text style={s.weekSummaryBadgeText}>{scheduledCount ? `${Math.round(completedCount / scheduledCount * 100)}%` : "—"}</Text></View>
        </View>
        <View style={s.weekProgressTrack}><View style={[s.weekProgressFill, { width: `${scheduledCount ? completedCount / scheduledCount * 100 : 0}%` }]} /></View>
        <View style={s.weekNav}>
          <Pressable onPress={() => shift(-7)} style={s.weekNavButton}><Text style={s.weekNavArrow}>‹</Text><Text style={s.weekNavText}>Semana anterior</Text></Pressable>
          <Pressable onPress={() => shift(7)} style={s.weekNavButton}><Text style={s.weekNavText}>Próxima</Text><Text style={s.weekNavArrow}>›</Text></Pressable>
        </View>
      </Card>
      {weekDays.map(({ date: d, scheduled, done: c }) => {
        const a = routine(d, "am"), b = routine(d, "pm"), n = scheduled.length;
        const isSelected = dateKey(d) === dateKey(selected);
        return (
          <Card key={dateKey(d)} style={[s.weekDayCard, isSelected && s.weekDaySelected]}>
            <View style={s.weekTop}>
              <View style={s.weekDateBlock}><Text style={s.weekDateDay}>{days[d.getDay()]}</Text><Text style={s.weekDateNumber}>{d.getDate()}</Text></View>
              <View style={s.weekDayContent}>
                <View style={s.weekDayTitleRow}><Text style={s.weekDayTitle}>{isSelected ? "Dia selecionado" : "Rotina do dia"}</Text><Text style={s.weekDayProgress}>{c}/{n}</Text></View>
                <View style={s.weekDayTrack}><View style={[s.weekDayFill, { width: `${n ? c / n * 100 : 0}%` }]} /></View>
                <Text numberOfLines={1} style={s.weekDaySubtitle}>{n ? `${a.length ? "☀️ " + a.map((p) => p.brand || p.name).join(" · ") : ""}${a.length && b.length ? "   " : ""}${b.length ? "🌙 " + b.map((p) => p.brand || p.name).join(" · ") : ""}` : "Nenhum produto programado"}</Text>
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel={`Abrir ${days[d.getDay()]}`} onPress={() => onOpen(d)} style={s.weekOpenButton}><Text style={s.weekOpenArrow}>›</Text></Pressable>
            </View>
          </Card>
        );
      })}
    </>
  );
}
function HistoryView({ state }: { state: DiaryState }) {
  const keys = Object.keys(state.checks).sort((a, b) => b.localeCompare(a));
  const dayKeys = [...new Set(keys.map((k) => k.split("|")[0]))];
  return (
    <>
      <View style={s.pageIntro}>
        <Text style={s.pageTitle}>Seu histórico</Text>
        <Text style={s.pageSubtitle}>Cada cuidado conta na sua jornada.</Text>
      </View>
      <Card style={s.historySummary}>
        <View style={s.historySummaryIcon}><Text style={{ fontSize: 25 }}>✦</Text></View>
        <View style={s.historySummaryText}><Text style={s.historySummaryNumber}>{keys.length}</Text><Text style={s.historySummaryLabel}>aplicações registradas</Text></View>
        <View style={s.historySummaryDivider} />
        <View style={s.historySummaryText}><Text style={s.historySummaryNumber}>{dayKeys.length}</Text><Text style={s.historySummaryLabel}>dias de cuidado</Text></View>
      </Card>
      {dayKeys.length ? (
        dayKeys.map((day) => (
          <View key={day}>
            <View style={s.historyDateHeading}>
              <View style={s.historyDateIcon}><Text style={s.historyDateDay}>{new Date(`${day}T12:00:00`).getDate()}</Text></View>
              <View style={{ flex: 1 }}><Text style={s.historyDateTitle}>{new Date(`${day}T12:00:00`).toLocaleDateString("pt-BR", {
                weekday: "long",
                day: "numeric",
                month: "long",
              })}</Text><Muted>{keys.filter((k) => k.startsWith(`${day}|`)).length} aplicações</Muted></View>
            </View>
            <Card style={s.historyCard}>
              {keys
                .filter((k) => k.startsWith(`${day}|`))
                .map((key) => {
                  const [, period, id] = key.split("|"),
                    record = state.checks[key],
                    product = state.products.find((p) => p.id === id);
                  return (
                    <View key={key} style={s.historyRow}>
                      <Text style={{ fontSize: 22 }}>
                        {categoryIcon[record.category]}
                      </Text>
                      <View style={{ flex: 1 }}>
                        <Text style={s.productName}>
                          {record.name || product?.name || "Produto removido"}
                        </Text>
                        <Muted>
                          {record.brand || product?.brand} ·{" "}
                          {period === "am" ? "Manhã" : "Noite"} ·{" "}
                          {new Date(record.at).toLocaleTimeString("pt-BR", {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </Muted>
                      </View>
                      <Pill text="✓ Aplicado" />
                    </View>
                  );
                })}
            </Card>
          </View>
        ))
      ) : (
        <Card style={s.emptyCollection}>
          <View style={s.emptyCollectionIcon}><Text style={{ fontSize: 27 }}>◷</Text></View>
          <Text style={s.emptyTitle}>Seu histórico está vazio</Text>
          <Muted style={s.emptyDescription}>Marque um produto como aplicado na rotina para ver seus registros aqui.</Muted>
        </Card>
      )}
    </>
  );
}
function JournalView({
  date,
  value,
  skinType,
  onSaveSkinType,
  shift,
  onSave,
  onExport,
  onImport,
  onSignOut,
  onDeleteAccount,
}: {
  date: Date;
  value: JournalEntry;
  skinType?: SkinType;
  onSaveSkinType: (skinType: SkinType) => void;
  shift: (n: number) => void;
  onSave: (e: JournalEntry) => void;
  onExport: () => void;
  onImport: () => void;
  onSignOut: () => void;
  onDeleteAccount: () => void;
}) {
  const [skin, setSkin] = useState<SkinCondition>(value.skin);
  const [note, setNote] = useState(value.note);
  const [editingSkinType, setEditingSkinType] = useState(false);
  useEffect(() => {
    setSkin(value.skin);
    setNote(value.note);
  }, [dateKey(date), value.skin, value.note]);
  return (
    <>
      <View style={s.pageIntro}>
        <Text style={s.pageTitle}>Diário da pele</Text>
        <Text style={s.pageSubtitle}>Registre como sua pele se sente.</Text>
      </View>
      {skinType && (
        <Card>
          <Text style={ui.label}>Meu tipo de pele</Text>
          {editingSkinType ? (
            <>
              <SkinTypeForm
                initial={skinType}
                buttonTitle="Salvar tipo de pele"
                onSave={(next) => {
                  onSaveSkinType(next);
                  setEditingSkinType(false);
                }}
              />
              <Button title="Cancelar" variant="text" onPress={() => setEditingSkinType(false)} />
            </>
          ) : (
            <View style={s.row}>
              <Body>{skinType}</Body>
              <Button title="Alterar" variant="text" onPress={() => setEditingSkinType(true)} />
            </View>
          )}
        </Card>
      )}
      <Card style={s.journalCard}>
        <View style={s.journalDateBar}>
          <Pressable accessibilityRole="button" accessibilityLabel="Dia anterior" onPress={() => shift(-1)} style={s.dateArrow}><Text style={s.dateArrowText}>‹</Text></Pressable>
          <View style={s.journalDateCenter}><Text style={s.journalDateTitle}>{date.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" })}</Text><Text style={s.journalDateSubtitle}>{dateKey(date) === dateKey(new Date()) ? "HOJE" : "REGISTRO DO DIA"}</Text></View>
          <Pressable accessibilityRole="button" accessibilityLabel="Próximo dia" onPress={() => shift(1)} style={s.dateArrow}><Text style={s.dateArrowText}>›</Text></Pressable>
        </View>
        <View style={s.journalDivider} />
        <Text style={ui.label}>Como está sua pele?</Text>
        <View style={s.chips}>
          {conditions.map((c) => (
            <Pressable
              key={c}
              onPress={() => setSkin(c)}
              style={[s.chip, skin === c && s.chipActive]}
            >
              <Text style={[s.chipText, skin === c && s.chipTextActive]}>
                {c}
              </Text>
            </Pressable>
          ))}
        </View>
        <Field
          label="Observações"
          value={note}
          onChangeText={setNote}
          multiline
          textAlignVertical="top"
          style={s.journalNoteInput}
          placeholder="Conte como sua pele reagiu hoje..."
        />
        <Button title="Salvar registro do dia"
          onPress={() => {
            onSave({ skin, note });
            Alert.alert("Salvo", "Seu registro do diário foi salvo.");
          }}
        />
      </Card>
      <SectionTitle>Seus dados</SectionTitle>
      <Card>
        <Body>
          Exporte um backup JSON ou importe um arquivo anterior para restaurar
          seus dados.
        </Body>
        <View style={s.row}>
          <Button
            title="Exportar backup"
            variant="secondary"
            onPress={onExport}
          />
          <Button
            title="Importar backup"
            variant="secondary"
            onPress={onImport}
          />
        </View>
      </Card>
      <Card style={s.privacyCard}>
        <Text style={s.privacyCardTitle}>Conta e privacidade</Text>
        <Muted style={s.privacyCardDescription}>
          Exclua sua conta e os dados associados ao Skindiary.
        </Muted>
        <Pressable
          accessibilityRole="button"
          onPress={onDeleteAccount}
          style={s.privacyAction}
        >
          <Text style={s.privacyActionText}>Excluir conta</Text>
        </Pressable>
      </Card>
      <Button title="Sair da conta" variant="text" onPress={onSignOut} />
    </>
  );
}
function historyFor(state: DiaryState, date: Date) {
  const records = Object.entries(state.checks).filter(([key]) =>
    key.startsWith(`${dateKey(date)}|`),
  );
  if (!records.length)
    return <Muted>Nenhum produto registrado neste dia.</Muted>;
  return records.map(([key, record]) => (
    <View key={key} style={s.historyRow}>
      <Text style={{ fontSize: 22 }}>{categoryIcon[record.category]}</Text>
      <View style={{ flex: 1 }}>
        <Text style={s.productName}>{record.name}</Text>
        <Muted>
          {record.brand} · {key.split("|")[1] === "am" ? "Manhã" : "Noite"}
        </Muted>
      </View>
      <Pill text="✓ Aplicado" />
    </View>
  ));
}
function Pill({ text }: { text: string }) {
  return (
    <View style={s.pill}>
      <View style={s.pillDot} />
      <Text style={s.pillText}>{text}</Text>
    </View>
  );
}

function ProductEditor({
  visible,
  initial,
  onClose,
  onSave,
}: {
  visible: boolean;
  initial: Product | null;
  onClose: () => void;
  onSave: (p: Product) => void;
}) {
  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      {visible && (
        <ProductForm
          key={initial?.id ?? "new"}
          initial={initial}
          onClose={onClose}
          onSave={onSave}
        />
      )}
    </Modal>
  );
}

function ProductForm({
  initial,
  onClose,
  onSave,
  onSkip,
  saving = false,
}: {
  initial: Product | null;
  onSave: (p: Product) => void;
  onClose?: () => void;
  onSkip?: () => void;
  saving?: boolean;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [brand, setBrand] = useState(initial?.brand ?? "");
  const [category, setCategory] = useState<Category>(
    initial?.category ?? "Limpeza",
  );
  const [period, setPeriod] = useState<Period>(initial?.period ?? "both");
  const [daysSelected, setDays] = useState<number[]>(
    initial?.days ?? [0, 1, 2, 3, 4, 5, 6],
  );
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [expiry, setExpiry] = useState(initial?.expiry ?? "");
  const [enabled, setEnabled] = useState(initial?.enabled ?? true);
  const [photo, setPhoto] = useState(initial?.photo);
  const choosePhoto = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert(
        "Acesso às fotos",
        "Permita acesso à galeria nas configurações do aparelho.",
      );
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      quality: 0.8,
    });
    if (!result.canceled) {
      const image = result.assets[0];
      const ratio = Math.min(1, 500 / Math.max(image.width, image.height));
      const resized = await manipulateAsync(
        image.uri,
        [
          {
            resize: {
              width: Math.round(image.width * ratio),
              height: Math.round(image.height * ratio),
            },
          },
        ],
        { compress: 0.75, format: SaveFormat.JPEG, base64: true },
      );
      if (resized.base64) setPhoto(`data:image/jpeg;base64,${resized.base64}`);
    }
  };
  const submit = () => {
    if (!name.trim()) {
      Alert.alert("Nome obrigatório", "Informe o nome do produto.");
      return;
    }
    if (!daysSelected.length) {
      Alert.alert("Escolha os dias", "Selecione ao menos um dia de uso.");
      return;
    }
    onSave({
      id: initial?.id ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      name: name.trim(),
      brand: brand.trim(),
      category,
      period,
      days: daysSelected,
      notes: notes.trim(),
      expiry,
      enabled,
      photo,
    });
  };
  return (
    <View style={s.modal}>
      <ScrollView
        contentContainerStyle={onSkip ? s.onboardingForm : s.modalForm}
        keyboardShouldPersistTaps="handled"
      >
        {onSkip ? (
          <SetupHeading step={1} title="Cadastre seu primeiro produto" />
        ) : (
          <Text style={s.modalTitle}>
            {initial ? "Editar produto" : "Novo produto"}
          </Text>
        )}
        <Field
          label="Nome do produto"
          placeholder={onSkip ? "Ex.: Protetor solar" : undefined}
          value={name}
          onChangeText={setName}
          maxLength={100}
        />
        {!onSkip && (
          <Field
            label="Marca"
            value={brand}
            onChangeText={setBrand}
            maxLength={60}
          />
        )}
        <Text style={ui.label}>Categoria</Text>
        <ChoiceRow
          values={categories}
          value={category}
          onChange={setCategory}
        />
        <Text style={ui.label}>Horário</Text>
        <ChoiceRow
          values={["both", "am", "pm"] as Period[]}
          labels={["Manhã e noite", "Manhã", "Noite"]}
          value={period}
          onChange={setPeriod}
        />
        {onSkip ? (
          <View style={s.setupActions}>
            <Muted>
              O produto será incluído todos os dias. Você pode alterar os dias
              em Produtos.
            </Muted>
            <Button
              title={saving ? "Salvando…" : "Salvar e continuar"}
              disabled={saving || !name.trim()}
              onPress={submit}
            />
            <Button
              title="Cadastrar depois"
              variant="text"
              disabled={saving}
              onPress={onSkip}
            />
          </View>
        ) : (
          <>
            <Text style={ui.label}>Dias de uso</Text>
            <View style={s.chips}>
              {days.map((d, i) => (
                <Pressable
                  key={d}
                  onPress={() =>
                    setDays((a) =>
                      a.includes(i) ? a.filter((x) => x !== i) : [...a, i],
                    )
                  }
                  style={[s.chip, daysSelected.includes(i) && s.chipActive]}
                >
                  <Text
                    style={[
                      s.chipText,
                      daysSelected.includes(i) && s.chipTextActive,
                    ]}
                  >
                    {d}
                  </Text>
                </Pressable>
              ))}
            </View>
            <Field
              label="Modo de uso / observações"
              value={notes}
              onChangeText={setNotes}
              multiline
              textAlignVertical="top"
              style={{ minHeight: 86 }}
            />
            <Field
              label="Validade (opcional)"
              value={expiry}
              onChangeText={setExpiry}
              placeholder="AAAA-MM-DD"
            />
            <Button
              title={photo ? "Trocar foto" : "Adicionar foto"}
              variant="secondary"
              onPress={choosePhoto}
            />
            {photo && <Image source={{ uri: photo }} style={s.preview} />}
            <Pressable onPress={() => setEnabled((v) => !v)} style={s.enabled}>
              <Text style={s.productName}>
                {enabled ? "☑" : "☐"} Incluir na rotina
              </Text>
            </Pressable>
            <View style={s.row}>
              <Button title="Salvar produto" onPress={submit} />
              <Button title="Cancelar" variant="secondary" onPress={onClose} />
            </View>
          </>
        )}
      </ScrollView>
    </View>
  );
}
function SetupHeading({ step, title }: { step: 1 | 2; title: string }) {
  return (
    <View style={s.setupHeading}>
      <Muted>Passo {step} de 2</Muted>
      <Text accessibilityRole="header" style={s.pageTitle}>
        {title}
      </Text>
    </View>
  );
}
function SkinTypeForm({
  initial,
  buttonTitle,
  onSave,
  saving = false,
}: {
  initial?: SkinType;
  buttonTitle: string;
  onSave: (skinType: SkinType) => void;
  saving?: boolean;
}) {
  const [value, setValue] = useState<SkinType | undefined>(initial);
  return (
    <View style={s.skinTypeForm}>
      <ChoiceRow values={skinTypes} value={value} onChange={setValue} />
      <Button
        title={saving ? "Salvando…" : buttonTitle}
        disabled={!value || saving}
        onPress={() => value && onSave(value)}
      />
    </View>
  );
}
function ChoiceRow<T extends string>({
  values,
  value,
  onChange,
  labels,
}: {
  values: readonly T[];
  value?: T;
  onChange: (v: T) => void;
  labels?: string[];
}) {
  return (
    <View style={s.chips} accessibilityRole="radiogroup">
      {values.map((v, i) => (
        <Pressable
          key={v}
          accessibilityRole="radio"
          accessibilityState={{ checked: value === v }}
          onPress={() => onChange(v)}
          style={[s.chip, value === v && s.chipActive]}
        >
          <Text style={[s.chipText, value === v && s.chipTextActive]}>
            {labels?.[i] ?? v}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  content: { paddingHorizontal: 18, paddingTop: 12, paddingBottom: 22 },
  modalForm: { padding: 20, paddingBottom: 40 },
  onboardingForm: { width: "100%", maxWidth: 560, alignSelf: "center", paddingTop: 26, paddingBottom: 36 },
  skinSetup: { flexGrow: 1, justifyContent: "center" },
  setupHeading: { gap: 8, marginBottom: 20 },
  setupActions: { gap: 12, marginTop: 15 },
  skinTypeForm: { gap: 16 },
  pageIntro: { marginTop: 4, marginBottom: 15 },
  pageTitle: {
    color: theme.colors.ink,
    fontSize: 27,
    lineHeight: 34,
    fontWeight: "800",
    letterSpacing: -0.7,
  },
  pageSubtitle: { color: theme.colors.muted, fontSize: 14, lineHeight: 20, marginTop: 3 },
  collectionSummary: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 14,
    backgroundColor: theme.colors.soft,
    borderColor: theme.colors.soft,
  },
  collectionMetric: { flex: 1, alignItems: "center" },
  collectionNumber: { color: theme.colors.primaryDark, fontSize: 20, fontWeight: "800" },
  metricDivider: { width: 1, height: 34, backgroundColor: theme.colors.border },
  addProductButton: {
    backgroundColor: theme.colors.primaryDark,
    borderRadius: 13,
    paddingHorizontal: 13,
    paddingVertical: 11,
  },
  addProductText: { color: theme.colors.surface, fontSize: 13, fontWeight: "700" },
  collectionCard: { padding: 15 },
  statusPill: { flexDirection: "row", alignItems: "center", gap: 5, backgroundColor: theme.colors.canvas, borderRadius: 14, paddingHorizontal: 8, paddingVertical: 5 },
  statusPillOn: { backgroundColor: theme.colors.soft },
  statusDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: theme.colors.muted },
  statusDotOn: { backgroundColor: theme.colors.primary },
  statusPillText: { color: theme.colors.muted, fontSize: 10, fontWeight: "700" },
  statusPillTextOn: { color: theme.colors.primaryDark },
  productNotes: { marginTop: 11 },
  productMeta: { flexDirection: "row", flexWrap: "wrap", gap: 9, marginTop: 14, paddingTop: 11, borderTopWidth: 1, borderColor: theme.colors.border },
  productMetaText: { color: theme.colors.muted, fontSize: 11, fontWeight: "600" },
  expiryText: { marginTop: 7, fontSize: 11 },
  productActions: { flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: 9, marginTop: 12 },
  deleteButton: { width: 48, height: 48, alignItems: "center", justifyContent: "center", borderRadius: 15, backgroundColor: theme.colors.dangerBg },
  deleteButtonText: { color: theme.colors.danger, fontSize: 22, fontWeight: "700" },
  emptyCollection: { alignItems: "center", padding: 22, marginTop: 6 },
  emptyCollectionIcon: { width: 60, height: 60, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: theme.colors.soft, marginBottom: 13 },
  emptyTitle: { color: theme.colors.ink, fontSize: 17, fontWeight: "800", textAlign: "center" },
  emptyDescription: { textAlign: "center", marginTop: 6, marginBottom: 18, lineHeight: 20 },
  weekSummary: { padding: 17, backgroundColor: theme.colors.primaryDark, borderColor: theme.colors.primaryDark },
  weekSummaryTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  weekSummaryCount: { color: theme.colors.surface, fontSize: 25, fontWeight: "800", marginTop: 5 },
  weekSummaryTotal: { color: "#DADCF0", fontSize: 13, fontWeight: "500" },
  weekSummaryBadge: { width: 52, height: 52, borderRadius: 18, backgroundColor: "rgba(255,255,255,0.14)", alignItems: "center", justifyContent: "center" },
  weekSummaryBadgeText: { color: theme.colors.surface, fontWeight: "800", fontSize: 15 },
  weekProgressTrack: { height: 7, borderRadius: 5, backgroundColor: "rgba(255,255,255,0.2)", overflow: "hidden", marginTop: 14 },
  weekProgressFill: { height: "100%", borderRadius: 5, backgroundColor: theme.colors.softStrong },
  weekNav: { flexDirection: "row", justifyContent: "space-between", marginTop: 10 },
  weekNavButton: { flexDirection: "row", alignItems: "center", gap: 5, paddingVertical: 4 },
  weekNavArrow: { color: theme.colors.surface, fontSize: 21, lineHeight: 23 },
  weekNavText: { color: "#ECEBFA", fontSize: 12, fontWeight: "600" },
  weekDayCard: { padding: 11, borderRadius: 18 },
  weekDaySelected: { borderColor: theme.colors.primary, backgroundColor: "#FCFAFF" },
  weekDateBlock: { width: 42, height: 52, borderRadius: 13, backgroundColor: theme.colors.soft, alignItems: "center", justifyContent: "center" },
  weekDateDay: { color: theme.colors.primaryDark, fontSize: 10, fontWeight: "700" },
  weekDateNumber: { color: theme.colors.ink, fontSize: 17, fontWeight: "800", marginTop: 1 },
  weekDayContent: { flex: 1, minWidth: 0, paddingHorizontal: 10 },
  weekDayTitleRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  weekDayTitle: { color: theme.colors.ink, fontSize: 12, fontWeight: "700" },
  weekDayProgress: { color: theme.colors.primary, fontSize: 11, fontWeight: "800" },
  weekDayTrack: { height: 4, borderRadius: 4, backgroundColor: theme.colors.soft, marginTop: 7, overflow: "hidden" },
  weekDayFill: { height: "100%", borderRadius: 4, backgroundColor: theme.colors.primary },
  weekDaySubtitle: { color: theme.colors.muted, fontSize: 10, marginTop: 7 },
  weekOpenButton: { width: 26, height: 34, alignItems: "center", justifyContent: "center" },
  weekOpenArrow: { fontSize: 26, color: theme.colors.primary, lineHeight: 30 },
  historySummary: { flexDirection: "row", alignItems: "center", padding: 16, backgroundColor: theme.colors.soft, borderColor: theme.colors.soft },
  historySummaryIcon: { width: 46, height: 46, borderRadius: 15, alignItems: "center", justifyContent: "center", backgroundColor: theme.colors.surface, marginRight: 12 },
  historySummaryText: { flex: 1 },
  historySummaryNumber: { color: theme.colors.primaryDark, fontSize: 22, fontWeight: "800" },
  historySummaryLabel: { color: theme.colors.muted, fontSize: 10, marginTop: 2 },
  historySummaryDivider: { width: 1, height: 39, backgroundColor: theme.colors.border, marginHorizontal: 12 },
  historyDateHeading: { flexDirection: "row", alignItems: "center", gap: 11, marginTop: 8, marginBottom: 9 },
  historyDateIcon: { width: 42, height: 42, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: theme.colors.soft },
  historyDateDay: { color: theme.colors.primaryDark, fontSize: 17, fontWeight: "800" },
  historyDateTitle: { color: theme.colors.ink, fontSize: 14, fontWeight: "800", textTransform: "capitalize" },
  historyCard: { paddingVertical: 4, paddingHorizontal: 13 },
  journalCard: { padding: 16 },
  journalDateBar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 15 },
  journalDateCenter: { flex: 1, alignItems: "center", paddingHorizontal: 8 },
  journalDateTitle: { color: theme.colors.ink, fontSize: 14, fontWeight: "800", textTransform: "capitalize", textAlign: "center" },
  journalDateSubtitle: { color: theme.colors.primary, fontSize: 9, fontWeight: "800", letterSpacing: 1.1, marginTop: 4 },
  journalDivider: { height: 1, backgroundColor: theme.colors.border, marginBottom: 16 },
  journalNoteInput: { minHeight: 115, paddingTop: 12, lineHeight: 21 },
  privacyCard: { padding: 16, backgroundColor: theme.colors.soft, borderColor: theme.colors.soft },
  privacyCardTitle: { color: theme.colors.ink, fontSize: 15, fontWeight: "800" },
  privacyCardDescription: { marginTop: 4, marginBottom: 12 },
  privacyAction: { alignSelf: "flex-start", minHeight: 44, justifyContent: "center" },
  privacyActionText: { color: theme.colors.danger, fontSize: 14, fontWeight: "800", textDecorationLine: "underline" },
  loading: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 14,
    marginBottom: 18,
  },
  notificationButton: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 15,
    backgroundColor: theme.colors.soft,
  },
  greetingBlock: { flex: 1 },
  greeting: {
    color: theme.colors.ink,
    fontSize: 22,
    lineHeight: 28,
    fontWeight: "800",
    letterSpacing: -0.55,
  },
  greetingSubtitle: { marginTop: 2, fontSize: 14 },
  syncRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 8,
    marginBottom: 7,
  },
  syncDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: theme.colors.accent,
  },
  sync: { fontSize: 11, lineHeight: 15 },
  cardDateNavigation: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  dateActions: { flexDirection: "row", alignItems: "center", gap: 6 },
  dateArrow: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  dateArrowText: {
    color: theme.colors.primary,
    fontSize: 23,
    lineHeight: 25,
    fontWeight: "600",
  },
  dateLabel: {
    color: theme.colors.muted,
    fontSize: 13,
    fontWeight: "600",
    textTransform: "capitalize",
  },
  routineCard: { padding: 16, marginBottom: 10 },
  routineSummary: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  progressRing: {
    width: 76,
    height: 76,
    borderRadius: 38,
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  ringValue: {
    color: theme.colors.primaryDark,
    fontSize: 17,
    fontWeight: "800",
  },
  routineSummaryText: { flex: 1 },
  routineTitle: {
    color: theme.colors.ink,
    fontSize: 17,
    fontWeight: "800",
    marginBottom: 3,
  },
  hero: { backgroundColor: theme.colors.soft, padding: 21, marginTop: 8 },
  percent: {
    fontSize: 42,
    fontWeight: "800",
    color: theme.colors.primary,
    marginVertical: 6,
  },
  progress: {
    height: 8,
    borderRadius: 10,
    backgroundColor: theme.colors.softStrong,
    overflow: "hidden",
    marginTop: 10,
  },
  periodSwitcher: {
    flexDirection: "row",
    padding: 4,
    borderRadius: 20,
    backgroundColor: theme.colors.canvas,
    marginTop: 16,
  },
  periodOption: {
    flex: 1,
    minHeight: 40,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 16,
  },
  periodOptionActive: { backgroundColor: theme.colors.primaryDark },
  periodOptionText: {
    color: theme.colors.muted,
    fontSize: 13,
    fontWeight: "700",
  },
  periodOptionTextActive: { color: theme.colors.surface },
  emptyRoutine: { marginBottom: 10 },
  emptyRoutineTitle: {
    color: theme.colors.ink,
    fontSize: 16,
    fontWeight: "800",
    marginBottom: 5,
  },
  consistencyCard: { padding: 16, marginTop: 8 },
  consistencyHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  consistencyTitle: {
    color: theme.colors.ink,
    fontSize: 16,
    fontWeight: "800",
    marginBottom: 3,
  },
  consistencyValue: {
    color: theme.colors.primary,
    fontSize: 22,
    fontWeight: "800",
  },
  weekChart: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    height: 106,
    marginTop: 14,
    gap: 8,
  },
  chartDay: { flex: 1, alignItems: "center", gap: 6 },
  chartTrack: {
    width: 18,
    height: 76,
    borderRadius: 10,
    backgroundColor: theme.colors.canvas,
    justifyContent: "flex-end",
    overflow: "hidden",
  },
  chartFill: { width: "100%", borderRadius: 10 },
  chartLabel: {
    color: theme.colors.muted,
    fontSize: 10,
    fontWeight: "600",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    marginTop: 10,
    marginBottom: 8,
  },
  groupHeading: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  counter: { color: theme.colors.primary, fontWeight: "700" },
  routineList: { paddingHorizontal: 12, paddingVertical: 4 },
  productRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 74,
    paddingVertical: 9,
  },
  productDivider: {
    borderBottomWidth: 1,
    borderColor: theme.colors.border,
  },
  routineProductPicture: {
    width: 50,
    height: 50,
    borderRadius: 14,
    backgroundColor: theme.colors.soft,
    alignItems: "center",
    justifyContent: "center",
  },
  routineProductTitle: {
    color: theme.colors.ink,
    fontSize: 14,
    fontWeight: "800",
  },
  routineProductSubtitle: {
    color: theme.colors.muted,
    fontSize: 12,
    marginTop: 3,
  },
  productPicture: {
    width: 54,
    height: 62,
    borderRadius: 13,
    backgroundColor: theme.colors.soft,
    alignItems: "center",
    justifyContent: "center",
    resizeMode: "cover",
  },
  productName: {
    fontSize: 15,
    fontWeight: "700",
    color: theme.colors.ink,
    flexShrink: 1,
  },
  checkbox: {
    width: 27,
    height: 27,
    borderRadius: 15,
    borderWidth: 1.5,
    borderColor: theme.colors.softStrong,
    alignItems: "center",
    justifyContent: "center",
  },
  checkboxOn: {
    backgroundColor: theme.colors.primary,
    borderColor: theme.colors.primary,
  },
  productHeader: { flexDirection: "row", alignItems: "center", gap: 12 },
  pills: { flexDirection: "row", gap: 5, marginTop: 6, flexWrap: "wrap" },
  pill: {
    backgroundColor: theme.colors.soft,
    borderRadius: 30,
    paddingHorizontal: 9,
    paddingVertical: 5,
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  pillDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: theme.colors.accent,
  },
  pillText: {
    fontSize: 11,
    fontWeight: "600",
    color: theme.colors.primaryDark,
  },
  weekTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    marginBottom: 8,
  },
  historyRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderColor: theme.colors.border,
  },
  chips: { flexDirection: "row", gap: 7, flexWrap: "wrap", marginVertical: 9 },
  chip: {
    paddingHorizontal: 11,
    paddingVertical: 9,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surface,
  },
  chipActive: {
    backgroundColor: theme.colors.primary,
    borderColor: theme.colors.primary,
  },
  chipText: { fontSize: 13, color: theme.colors.muted },
  chipTextActive: { color: "white", fontWeight: "700" },
  tabbar: {
    flexDirection: "row",
    paddingHorizontal: 10,
    paddingTop: 8,
    paddingBottom: 10,
    backgroundColor: theme.colors.surface,
    borderTopWidth: 1,
    borderColor: theme.colors.border,
    shadowColor: theme.colors.primaryDark,
    shadowOffset: { width: 0, height: -3 },
    shadowOpacity: 0.04,
    shadowRadius: 10,
    elevation: 8,
  },
  tab: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 2,
    gap: 2,
  },
  tabActive: { backgroundColor: "transparent" },
  tabIconWrap: { width: 40, height: 29, alignItems: "center", justifyContent: "center", borderRadius: 12 },
  tabIconWrapActive: { backgroundColor: theme.colors.soft },
  tabIcon: { fontSize: 19, lineHeight: 23, color: theme.colors.muted },
  tabLabel: { fontSize: 10, color: theme.colors.muted, marginTop: 1 },
  tabTextActive: { color: theme.colors.primary, fontWeight: "700" },
  modal: { flex: 1, backgroundColor: theme.colors.canvas },
  brandLockup: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  brandMark: { width: 44, height: 44, borderRadius: 12 },
  modalTitle: {
    fontSize: 23,
    fontWeight: "800",
    color: theme.colors.ink,
    marginBottom: 15,
  },
  preview: { height: 140, width: "100%", resizeMode: "contain", marginTop: 10 },
  enabled: { paddingVertical: 14 },
});
