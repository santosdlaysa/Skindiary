import React, { useEffect, useState } from "react";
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
  Title,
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
}: {
  user: AuthUser;
  auth: AuthRepository;
  useCases: DiaryUseCases;
}) {
  const [state, setState] = useState<DiaryState>(emptyDiary());
  const [tab, setTab] = useState<Tab>("today");
  const [selected, setSelected] = useState(new Date());
  const [loaded, setLoaded] = useState(false);
  const [sync, setSync] = useState("Carregando seus dados…");
  const [editor, setEditor] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  useEffect(() => {
    let alive = true;
    setLoaded(false);
    useCases
      .load(user.id)
      .then(async (data) => {
        if (!alive) return;
        const seeded = {
          ...data,
          products: data.products.length ? data.products : starterProducts,
        };
        setState(seeded);
        setLoaded(true);
        setSync("Dados carregados");
        if (!data.products.length)
          try {
            await useCases.save(user.id, seeded);
          } catch {}
      })
      .catch(() => {
        if (alive) {
          setState({ ...emptyDiary(), products: starterProducts });
          setLoaded(true);
          setSync("Modo offline · alterações serão sincronizadas depois");
        }
      });
    return () => {
      alive = false;
    };
  }, [user.id, useCases]);
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (nextState) => {
      if (nextState !== "active" || !loaded) return;
      useCases
        .syncPending(user.id)
        .then(() => setSync("Sincronizado"))
        .catch(() => setSync("Salvo no dispositivo · sincronização pendente"));
    });
    return () => subscription.remove();
  }, [loaded, user.id, useCases]);
  const persist = (next: DiaryState) => {
    setState(next);
    setSync("Salvando…");
    useCases
      .save(user.id, next)
      .then(() => setSync("Sincronizado"))
      .catch(() => setSync("Salvo no dispositivo · sincronização pendente"));
  };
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
      Alert.alert("Importar backup", "Isso substituirá seus dados atuais.", [
        { text: "Cancelar", style: "cancel" },
        { text: "Importar", onPress: () => persist(next) },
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

  if (!loaded)
    return (
      <Screen>
        <View style={s.loading}>
          <ActivityIndicator color={theme.colors.primary} />
          <Muted>{sync}</Muted>
        </View>
      </Screen>
    );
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
        <View style={s.header}>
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
        </View>
        {!['Sincronizado', 'Dados carregados'].includes(sync) && (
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
            state={state}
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
            <Text style={[s.tabIcon, tab === item.id && s.tabTextActive]}>
              {item.icon}
            </Text>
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
      <Title>Minha coleção</Title>
      <Button title="＋ Adicionar produto" onPress={onAdd} />
      {state.products.map((p) => (
        <Card key={p.id}>
          <View style={s.productHeader}>
            <ProductPicture product={p} />
            <View style={{ flex: 1 }}>
              <Text style={s.productName}>{p.name}</Text>
              <Muted>{p.brand || "Sem marca"}</Muted>
              <View style={s.pills}>
                <Pill text={p.category} />
                <Pill text={p.enabled ? "Ativo" : "Pausado"} />
              </View>
            </View>
          </View>
          {!!p.notes && <Body style={{ marginTop: 10 }}>{p.notes}</Body>}
          <Muted style={{ marginTop: 8 }}>
            {periodLabel[p.period]} · {p.days.map((d) => days[d]).join(", ")}
            {p.expiry ? ` · Validade ${p.expiry}` : ""}
          </Muted>
          <View style={s.row}>
            <Button
              title="Editar"
              variant="secondary"
              onPress={() => onEdit(p)}
            />
            <Button
              title={p.enabled ? "Pausar" : "Ativar"}
              variant="secondary"
              onPress={() => update(p, "toggle")}
            />
            <Button
              title="Excluir"
              variant="danger"
              onPress={() => update(p, "delete")}
            />
          </View>
        </Card>
      ))}
    </>
  );
}
function WeekView({
  selected,
  shift,
  state,
  routine,
  isChecked,
  onOpen,
}: {
  selected: Date;
  shift: (n: number) => void;
  state: DiaryState;
  routine: (d: Date, p: "am" | "pm") => Product[];
  isChecked: (d: Date, p: "am" | "pm", x: Product) => boolean;
  onOpen: (d: Date) => void;
}) {
  const monday = new Date(selected);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  return (
    <>
      <Title>Minha semana</Title>
      <View style={s.row}>
        <Button
          title="‹ Semana anterior"
          variant="secondary"
          onPress={() => shift(-7)}
        />
        <Button
          title="Próxima ›"
          variant="secondary"
          onPress={() => shift(7)}
        />
      </View>
      {Array.from({ length: 7 }, (_, i) => {
        const d = new Date(monday);
        d.setDate(d.getDate() + i);
        const a = routine(d, "am"),
          b = routine(d, "pm"),
          n = a.length + b.length,
          c =
            a.filter((p) => isChecked(d, "am", p)).length +
            b.filter((p) => isChecked(d, "pm", p)).length;
        return (
          <Card key={dateKey(d)}>
            <View style={s.weekTop}>
              <Text style={s.productName}>
                {days[d.getDay()]} · {d.getDate()}/{d.getMonth() + 1}
              </Text>
              <Pill text={`${c}/${n}`} />
              <Button
                title="Abrir"
                variant="secondary"
                onPress={() => onOpen(d)}
              />
            </View>
            <Muted>
              ☀️ {a.map((p) => p.brand || p.name).join(" → ") || "—"}
            </Muted>
            <Muted>
              🌙 {b.map((p) => p.brand || p.name).join(" → ") || "—"}
            </Muted>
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
      <Title>Histórico de check-ins</Title>
      <Card style={s.hero}>
        <Muted>Aplicações registradas</Muted>
        <Text style={s.percent}>{keys.length}</Text>
        <Muted>{dayKeys.length} dias de autocuidado</Muted>
      </Card>
      {dayKeys.length ? (
        dayKeys.map((day) => (
          <View key={day}>
            <SectionTitle>
              {new Date(`${day}T12:00:00`).toLocaleDateString("pt-BR", {
                weekday: "long",
                day: "numeric",
                month: "long",
              })}
            </SectionTitle>
            <Card>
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
        <Card>
          <Muted>
            Marque um produto na rotina para registrar sua aplicação.
          </Muted>
        </Card>
      )}
    </>
  );
}
function JournalView({
  date,
  value,
  shift,
  onSave,
  onExport,
  onImport,
  onSignOut,
}: {
  date: Date;
  value: JournalEntry;
  shift: (n: number) => void;
  onSave: (e: JournalEntry) => void;
  onExport: () => void;
  onImport: () => void;
  onSignOut: () => void;
}) {
  const [skin, setSkin] = useState<SkinCondition>(value.skin);
  const [note, setNote] = useState(value.note);
  useEffect(() => {
    setSkin(value.skin);
    setNote(value.note);
  }, [dateKey(date), value.skin, value.note]);
  return (
    <>
      <Title>Diário da pele</Title>
      <View style={s.row}>
        <Button
          title="‹ Dia anterior"
          variant="secondary"
          onPress={() => shift(-1)}
        />
        <Pill text={dateKey(date)} />
        <Button
          title="Próximo ›"
          variant="secondary"
          onPress={() => shift(1)}
        />
      </View>
      <Card>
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
          style={{ minHeight: 100 }}
          placeholder="Como sua pele reagiu hoje?"
        />
        <Button
          title="Salvar registro"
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
  const [name, setName] = useState(""),
    [brand, setBrand] = useState(""),
    [category, setCategory] = useState<Category>("Limpeza"),
    [period, setPeriod] = useState<Period>("both"),
    [daysSelected, setDays] = useState<number[]>([0, 1, 2, 3, 4, 5, 6]),
    [notes, setNotes] = useState(""),
    [expiry, setExpiry] = useState(""),
    [enabled, setEnabled] = useState(true),
    [photo, setPhoto] = useState<string | undefined>();
  useEffect(() => {
    if (visible) {
      setName(initial?.name ?? "");
      setBrand(initial?.brand ?? "");
      setCategory(initial?.category ?? "Limpeza");
      setPeriod(initial?.period ?? "both");
      setDays(initial?.days ?? [0, 1, 2, 3, 4, 5, 6]);
      setNotes(initial?.notes ?? "");
      setExpiry(initial?.expiry ?? "");
      setEnabled(initial?.enabled ?? true);
      setPhoto(initial?.photo);
    }
  }, [visible, initial]);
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
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <View style={s.modal}>
        <ScrollView
          contentContainerStyle={{ padding: 20, paddingBottom: 40 }}
          keyboardShouldPersistTaps="handled"
        >
          <Text style={s.modalTitle}>
            {initial ? "Editar produto" : "Novo produto"}
          </Text>
          <Field
            label="Nome do produto"
            value={name}
            onChangeText={setName}
            maxLength={100}
          />
          <Field
            label="Marca"
            value={brand}
            onChangeText={setBrand}
            maxLength={60}
          />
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
        </ScrollView>
      </View>
    </Modal>
  );
}
function ChoiceRow<T extends string>({
  values,
  value,
  onChange,
  labels,
}: {
  values: T[];
  value: T;
  onChange: (v: T) => void;
  labels?: string[];
}) {
  return (
    <View style={s.chips}>
      {values.map((v, i) => (
        <Pressable
          key={v}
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
    paddingHorizontal: 6,
    paddingTop: 7,
    paddingBottom: 10,
    backgroundColor: theme.colors.surface,
    borderTopWidth: 1,
    borderColor: theme.colors.border,
  },
  tab: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 4,
    borderRadius: 12,
  },
  tabActive: { backgroundColor: theme.colors.soft },
  tabIcon: { fontSize: 20, color: theme.colors.muted },
  tabLabel: { fontSize: 10, color: theme.colors.muted, marginTop: 2 },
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
