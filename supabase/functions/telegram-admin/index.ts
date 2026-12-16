type SignupMetrics = {
  total: number;
  today: number;
  last_7_days: number;
};

type ApiHealth = {
  healthy: boolean;
  authStatus: number | null;
  restStatus: number | null;
};

const requiredEnv = (name: string) => {
  const value = Deno.env.get(name)?.trim();
  if (!value) throw new Error(`Missing ${name}`);
  return value;
};

function readKeySet(name: string): Record<string, string> {
  const raw = Deno.env.get(name);
  if (!raw) return {};
  try {
    return JSON.parse(raw) as Record<string, string>;
  } catch {
    return {};
  }
}

function serviceKey() {
  return (
    readKeySet("SUPABASE_SECRET_KEYS").default ||
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ||
    ""
  );
}

function publishableKey() {
  return (
    readKeySet("SUPABASE_PUBLISHABLE_KEYS").default ||
    Deno.env.get("SUPABASE_ANON_KEY") ||
    ""
  );
}

function constantTimeEqual(left: string, right: string) {
  const length = Math.max(left.length, right.length);
  let difference = left.length ^ right.length;
  for (let index = 0; index < length; index += 1) {
    difference |= (left.charCodeAt(index) || 0) ^ (right.charCodeAt(index) || 0);
  }
  return difference === 0;
}

async function adminFetch(path: string, init: RequestInit = {}) {
  const baseUrl = requiredEnv("SUPABASE_URL").replace(/\/$/, "");
  const key = serviceKey();
  if (!key) throw new Error("Supabase server key is unavailable");
  const keyHeaders: Record<string, string> = { apikey: key };
  if (!key.startsWith("sb_secret_")) {
    keyHeaders.Authorization = `Bearer ${key}`;
  }

  return fetch(`${baseUrl}${path}`, {
    ...init,
    signal: init.signal ?? AbortSignal.timeout(8_000),
    headers: {
      ...keyHeaders,
      ...(init.body ? { "Content-Type": "application/json" } : {}),
      ...init.headers,
    },
  });
}

async function getMetrics(): Promise<SignupMetrics> {
  const response = await adminFetch("/rest/v1/rpc/telegram_signup_metrics", {
    method: "POST",
    body: "{}",
  });
  if (!response.ok) throw new Error("Could not read signup metrics");
  return (await response.json()) as SignupMetrics;
}

async function checkApis(): Promise<ApiHealth> {
  const baseUrl = requiredEnv("SUPABASE_URL").replace(/\/$/, "");
  const key = publishableKey();
  if (!key) throw new Error("Supabase publishable key is unavailable");

  const [auth, rest] = await Promise.allSettled([
    fetch(`${baseUrl}/auth/v1/health`, {
      headers: { apikey: key },
      signal: AbortSignal.timeout(5_000),
    }),
    adminFetch("/rest/v1/skindiary_state?select=user_id&limit=0"),
  ]);

  const authStatus = auth.status === "fulfilled" ? auth.value.status : null;
  const restStatus = rest.status === "fulfilled" ? rest.value.status : null;
  return {
    healthy:
      authStatus !== null && authStatus >= 200 && authStatus < 300 &&
      restStatus !== null && restStatus >= 200 && restStatus < 300,
    authStatus,
    restStatus,
  };
}

async function readPreviousHealth(): Promise<boolean | null> {
  const response = await adminFetch(
    "/rest/v1/telegram_monitor_state?id=eq.1&select=api_ok",
  );
  if (!response.ok) throw new Error("Could not read monitor state");
  const rows = (await response.json()) as Array<{ api_ok: boolean }>;
  return rows[0]?.api_ok ?? null;
}

async function saveHealth(health: ApiHealth) {
  const response = await adminFetch(
    "/rest/v1/telegram_monitor_state?on_conflict=id",
    {
      method: "POST",
      headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify({
        id: 1,
        api_ok: health.healthy,
        auth_status: health.authStatus,
        rest_status: health.restStatus,
        last_checked_at: new Date().toISOString(),
      }),
    },
  );
  if (!response.ok) throw new Error("Could not save monitor state");
}

function formatManausDate(value = new Date()) {
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Manaus",
    dateStyle: "short",
    timeStyle: "short",
  }).format(value);
}

function number(value: number) {
  return new Intl.NumberFormat("pt-BR").format(value);
}

async function sendTelegram(text: string) {
  const token = requiredEnv("TELEGRAM_BOT_TOKEN");
  const chatId = requiredEnv("TELEGRAM_CHAT_ID");
  const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chat_id: chatId,
      text,
      disable_web_page_preview: true,
    }),
    signal: AbortSignal.timeout(8_000),
  });
  if (!response.ok) throw new Error("Telegram rejected the notification");
  const result = (await response.json()) as { ok?: boolean };
  if (!result.ok) throw new Error("Telegram did not confirm the notification");
}

async function notifyHealthTransition(health: ApiHealth) {
  const previous = await readPreviousHealth();
  await saveHealth(health);
  if (previous === health.healthy) return;

  const checkedAt = formatManausDate();
  if (health.healthy) {
    await sendTelegram(
      `🟢 API do Skinlume disponível\nSupabase Auth e REST responderam normalmente.\nVerificado em ${checkedAt}.`,
    );
    return;
  }

  await sendTelegram(
    `🔴 Falha na API do Skinlume\nAuth HTTP: ${health.authStatus ?? "sem resposta"}\nREST HTTP: ${health.restStatus ?? "sem resposta"}\nVerificado em ${checkedAt}.`,
  );
}

async function sendDailyReport() {
  const [metrics, health] = await Promise.all([getMetrics(), checkApis()]);
  await notifyHealthTransition(health);
  await sendTelegram(
    [
      "📊 Resumo diário do Skinlume",
      `Cadastros totais: ${number(metrics.total)}`,
      `Hoje: ${number(metrics.today)}`,
      `Últimos 7 dias: ${number(metrics.last_7_days)}`,
      `API Supabase: ${health.healthy ? "🟢 operacional" : "🔴 com falha"}`,
      `Atualizado em ${formatManausDate()}.`,
    ].join("\n"),
  );
}

Deno.serve(async (request) => {
  if (request.method !== "POST") {
    return Response.json({ error: "Method not allowed" }, { status: 405 });
  }

  const expectedSecret = Deno.env.get("TELEGRAM_WEBHOOK_SECRET")?.trim() || "";
  const suppliedSecret = request.headers.get("x-telegram-hook-secret") || "";
  if (!expectedSecret) {
    return Response.json({ error: "Function secret is not configured" }, { status: 503 });
  }
  if (!constantTimeEqual(expectedSecret, suppliedSecret)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const payload = (await request.json()) as {
      event?: string;
    };

    if (payload.event === "signup") {
      const metrics = await getMetrics();
      await sendTelegram(
        `✨ Novo cadastro no Skinlume\nTotal de contas: ${number(metrics.total)}.`,
      );
    } else if (payload.event === "health_check") {
      await notifyHealthTransition(await checkApis());
    } else if (payload.event === "daily_report") {
      await sendDailyReport();
    } else {
      return Response.json({ error: "Unsupported event" }, { status: 400 });
    }

    return Response.json({ ok: true });
  } catch (error) {
    console.error("Telegram admin notification failed", error);
    return Response.json({ error: "Notification could not be completed" }, { status: 502 });
  }
});
