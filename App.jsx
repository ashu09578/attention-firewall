import { useState, useEffect, useRef } from "react";
import {
  BarChart,
  Bar,
  Legend,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { Shield, Bell, Coffee, Play, Pause, RotateCcw, Inbox, Plus, X, Gauge, ListTodo, Check, Timer } from "lucide-react";

const COLORS = {
  bg: "#11151B",
  panel: "#1A2029",
  line: "#2A3340",
  text: "#E7EAEE",
  textDim: "#8B93A1",
  focus: "#6F9CEB",
  allow: "#4FA87C",
  delay: "#D9A441",
  bundle: "#8B7FD1",
  released: "#5FB0C4",
  rejected: "#D9534F",
  block: "#D9534F",
};

const ACTIVITIES = {
  Studying: { focus: 8 },
  Coding: { focus: 9 },
  Gaming: { focus: 6 },
  "In a meeting": { focus: 9 },
  Sleeping: { focus: 10 },
  Casual: { focus: 2 },
};

const APP_SEED = [
  { app: "College Portal", type: "academic", distraction: 8, urgent: true },
  { app: "Bank", type: "financial", distraction: 7, urgent: true },
  { app: "WhatsApp", type: "social", distraction: 6, urgent: false, penalty: 4, msgs: ["hey", "bro where are you?", "call me when free"] },
  { app: "Instagram", type: "social", distraction: 9, urgent: false, penalty: 6, msgs: ["New post from a friend", "Someone you follow went live"] },
  { app: "Gmail", type: "promotional", distraction: 4, urgent: false, penalty: 2, msgs: ["Internship newsletter", "Weekly digest", "Your OTP is 4821"] },
  { app: "LinkedIn", type: "social", distraction: 5, urgent: false, penalty: 3, msgs: ["New connection request", "3 people viewed your profile"] },
  { app: "YouTube", type: "entertainment", distraction: 9, urgent: false, penalty: 7, msgs: ["Recommended: 10 min video", "A channel you watch uploaded"] },
];

const MODES = {
  study: { label: "Study Mode", focusMultiplier: 1 },
  free: { label: "Free Mode", focusMultiplier: 0.25 },
};

const APP_RULE_OPTIONS = ["auto", "allow", "delay", "bundle"];
const PRE_APP_RULE_LIST = ["Twitter", "Instagram", "YouTube", "WhatsApp", "LinkedIn", "Gmail", "Pinterest", "Reddit"];
const DECISION_LETTER = { ALLOW: "A", DELAY: "D", BUNDLE: "B", RELEASED: "R", REJECTED: "X", BLOCK: "X" };
const SPEEDS = [1, 2, 5];
const STORAGE_KEY = "attention-firewall-settings";
const DEFAULT_KEYWORDS = ["otp", "deadline", "mom", "exam"];
const BASE_TICK_MS = 1400;

function loadSettings() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

const SAVED = loadSettings();

function decide(notif, activityFocus, appProfiles, appRules, mode, keywords) {
  const text = `${notif.app} ${notif.message}`.toLowerCase();
  const hit = keywords.find((k) => k.trim() && text.includes(k.trim().toLowerCase()));

  const profile = appProfiles[notif.app] ?? notif.penalty ?? 3;
  const effectiveFocus = activityFocus * (MODES[mode]?.focusMultiplier ?? 1);
  const raw = Math.round(notif.distraction * 4 + effectiveFocus * 4 + profile * 2);
  const risk = Math.max(0, Math.min(100, raw));

  if (hit) return { decision: "ALLOW", risk: Math.min(risk, 15), reason: `keyword "${hit}"` };
  if (notif.urgent) return { decision: "ALLOW", risk: 20, reason: "urgent app" };
  if (mode === "free") return { decision: "ALLOW", risk, reason: "free mode" };

  const rule = appRules[notif.app];
  if (rule && rule !== "auto") {
    return { decision: rule.toUpperCase(), risk, reason: "manual rule" };
  }

  let decision;
  if (risk >= 78) decision = "BUNDLE";
  else if (risk >= 52) decision = "DELAY";
  else decision = "ALLOW";
  return { decision, risk, reason: "auto" };
}

function baselineProfiles(apps) {
  return Object.fromEntries(apps.filter((a) => !a.urgent).map((a) => [a.app, a.penalty ?? 3]));
}

export default function AttentionFirewall() {
  const [apps, setApps] = useState(SAVED.apps ?? APP_SEED);
  const [activity, setActivity] = useState("Studying");
  const [mode, setMode] = useState(SAVED.mode ?? "study");
  const [autoSwitch, setAutoSwitch] = useState(SAVED.autoSwitch ?? true);
  const [autoSwitched, setAutoSwitched] = useState(false);
  const [speed, setSpeed] = useState(SAVED.speed ?? 1);
  const [running, setRunning] = useState(true);
  const [simMinutes, setSimMinutes] = useState(0);
  const [log, setLog] = useState([]);
  const [queue, setQueue] = useState([]);
  const [delayed, setDelayed] = useState([]);
  const [appProfiles, setAppProfiles] = useState(SAVED.appProfiles ?? baselineProfiles(SAVED.apps ?? APP_SEED));
  const [appRules, setAppRules] = useState(SAVED.appRules ?? {});
  const [keywords, setKeywords] = useState(SAVED.keywords ?? DEFAULT_KEYWORDS);
  const [keywordDraft, setKeywordDraft] = useState("");
  const [newApp, setNewApp] = useState({ app: "", distraction: 5, urgent: false });
  const [filterDecision, setFilterDecision] = useState("ALL");
  const [filterApp, setFilterApp] = useState("ALL");
  const [sessionStartMin, setSessionStartMin] = useState(0);
  const [pastSessions, setPastSessions] = useState([]);
  const [recoveryTimes, setRecoveryTimes] = useState([]);
  const [breakSummary, setBreakSummary] = useState(null);
  const [todos, setTodos] = useState(SAVED.todos ?? []);
  const [todoDraft, setTodoDraft] = useState("");
  const [timerEnabled, setTimerEnabled] = useState(SAVED.timerEnabled ?? false);
  const [timerMinutes, setTimerMinutes] = useState(SAVED.timerMinutes ?? 25);
  const [timerStartMin, setTimerStartMin] = useState(0);

  const simMinutesRef = useRef(0);
  const appsRef = useRef(apps);
  const appRulesRef = useRef(appRules);
  const keywordsRef = useRef(keywords);
  const modeRef = useRef(mode);
  const timerEnabledRef = useRef(timerEnabled);
  const timerMinutesRef = useRef(timerMinutes);
  const timerStartRef = useRef(timerStartMin);
  appsRef.current = apps;
  appRulesRef.current = appRules;
  keywordsRef.current = keywords;
  modeRef.current = mode;
  timerEnabledRef.current = timerEnabled;
  timerMinutesRef.current = timerMinutes;
  timerStartRef.current = timerStartMin;

  const activityFocus = ACTIVITIES[activity].focus;

  // ---- persistence -------------------------------------------------------
  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ apps, mode, autoSwitch, speed, appProfiles, appRules, keywords, todos, timerEnabled, timerMinutes })
      );
    } catch {
      /* storage unavailable — settings just won't persist */
    }
  }, [apps, mode, autoSwitch, speed, appProfiles, appRules, keywords, todos, timerEnabled, timerMinutes]);

  // ---- focus timer: mark the start of each study-mode stretch -----------
  useEffect(() => {
    if (mode === "study") {
      setTimerStartMin(simMinutesRef.current);
    }
  }, [mode]);

  // ---- auto mode switching ----------------------------------------------
  useEffect(() => {
    if (!autoSwitch) return;
    const target = activityFocus >= 8 ? "study" : activityFocus <= 3 ? "free" : null;
    if (target && target !== mode) {
      setMode(target);
      setAutoSwitched(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activity, autoSwitch]);

  // ---- simulation loop ---------------------------------------------------
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => {
      const now = simMinutesRef.current + 1 + Math.floor(Math.random() * 2);
      simMinutesRef.current = now;
      setSimMinutes(now);

      // focus timer: once study mode has run for the set limit, drop to free mode
      if (timerEnabledRef.current && modeRef.current === "study") {
        const elapsed = now - timerStartRef.current;
        if (elapsed >= timerMinutesRef.current) {
          modeRef.current = "free";
          setMode("free");
          setAutoSwitched(true);
        }
      }

      // release anything whose delay window has elapsed
      setDelayed((pending) => {
        const due = pending.filter((d) => d.releaseAt <= now);
        if (due.length) {
          setLog((l) => [
            ...l.slice(-80),
            ...due.map((d) => ({ ...d, id: `${d.id}-rel`, time: now, decision: "RELEASED", reason: "delay elapsed" })),
          ]);
          if (activityFocus >= 7) {
            setRecoveryTimes((r) => [...r.slice(-40), ...due.map(() => 1 + Math.floor(Math.random() * 4))]);
          }
        }
        return pending.filter((d) => d.releaseAt > now);
      });

      // gentle decay so penalties don't ratchet to 10 forever
      setAppProfiles((profiles) => {
        const base = baselineProfiles(appsRef.current);
        const next = {};
        let changed = false;
        for (const [app, v] of Object.entries(profiles)) {
          const floor = base[app] ?? 3;
          const decayed = v > floor ? Math.max(floor, v - 0.04) : v;
          next[app] = decayed;
          if (decayed !== v) changed = true;
        }
        return changed ? next : profiles;
      });

      if (Math.random() < 0.65) {
        const pool = appsRef.current;
        const source = pool[Math.floor(Math.random() * pool.length)];
        const message = source.msgs?.length
          ? source.msgs[Math.floor(Math.random() * source.msgs.length)]
          : "Update available";

        setAppProfiles((profiles) => {
          const { decision, risk, reason } = decide(
            { ...source, message },
            activityFocus,
            profiles,
            appRulesRef.current,
            modeRef.current,
            keywordsRef.current
          );
          const entry = {
            id: `${Date.now()}-${Math.random()}`,
            time: now,
            app: source.app,
            type: source.type,
            message,
            risk,
            decision,
            reason,
          };
          setLog((l) => [...l.slice(-80), entry]);
          if (decision === "BUNDLE") setQueue((q) => [...q, entry]);
          if (decision === "DELAY") {
            setDelayed((d) => [...d, { ...entry, releaseAt: now + 3 + Math.floor(Math.random() * 6) }]);
          }
          if (decision === "ALLOW" && !source.urgent && activityFocus >= 7) {
            setRecoveryTimes((r) => [...r.slice(-40), 3 + Math.floor(Math.random() * 9)]);
          }
          if (!source.urgent && activityFocus >= 7 && (decision === "ALLOW" || decision === "DELAY")) {
            return { ...profiles, [source.app]: Math.min(10, (profiles[source.app] ?? 3) + 0.3) };
          }
          return profiles;
        });
      }
    }, BASE_TICK_MS / speed);
    return () => clearInterval(id);
  }, [running, speed, activity, activityFocus]);

  // ---- actions -----------------------------------------------------------
  function releaseFromBundle(entry) {
    setQueue((q) => q.filter((x) => x.id !== entry.id));
    setLog((l) => [
      ...l.slice(-80),
      { ...entry, id: `${entry.id}-rel`, time: simMinutes, decision: "RELEASED", reason: "released manually" },
    ]);
  }

  function rejectFromBundle(entry) {
    setQueue((q) => q.filter((x) => x.id !== entry.id));
    setLog((l) => [
      ...l.slice(-80),
      { ...entry, id: `${entry.id}-rej`, time: simMinutes, decision: "REJECTED", reason: "rejected manually" },
    ]);
  }

  function releaseAllBundled() {
    if (!queue.length) return;
    setLog((l) => [
      ...l.slice(-80),
      ...queue.map((e) => ({ ...e, id: `${e.id}-rel`, time: simMinutes, decision: "RELEASED", reason: "bundle opened" })),
    ]);
    setQueue([]);
  }

  function takeBreak() {
    const sessionLen = simMinutes - sessionStartMin;
    const counts = {};
    queue.forEach((n) => (counts[n.app] = (counts[n.app] ?? 0) + 1));
    setBreakSummary({ counts, total: queue.length, sessionLen });
    setPastSessions((s) => [
      ...s.slice(-9),
      { length: sessionLen, interruptions: log.filter((l) => l.time >= sessionStartMin).length },
    ]);
    releaseAllBundled();
    setSessionStartMin(simMinutes);
  }

  function reset() {
    simMinutesRef.current = 0;
    setLog([]);
    setQueue([]);
    setDelayed([]);
    setSimMinutes(0);
    setSessionStartMin(0);
    setPastSessions([]);
    setRecoveryTimes([]);
    setBreakSummary(null);
    setAppProfiles(baselineProfiles(apps));
    setAppRules({});
    setFilterDecision("ALL");
    setFilterApp("ALL");
    setAutoSwitched(false);
    setTimerStartMin(0);
  }

  function setAppRule(app, rule) {
    setAppRules((r) => ({ ...r, [app]: rule }));
  }

  function toggleTimer(enabled) {
    setTimerEnabled(enabled);
    if (enabled) setTimerStartMin(simMinutesRef.current);
  }

  function addKeyword() {
    const k = keywordDraft.trim().toLowerCase();
    if (!k || keywords.includes(k)) return setKeywordDraft("");
    setKeywords((ks) => [...ks, k]);
    setKeywordDraft("");
  }

  function addTodo() {
    const text = todoDraft.trim();
    if (!text) return;
    setTodos((t) => [...t, { id: `${Date.now()}-${Math.random()}`, text, done: false }]);
    setTodoDraft("");
  }

  function toggleTodo(id) {
    setTodos((t) => t.map((x) => (x.id === id ? { ...x, done: !x.done } : x)));
  }

  function deleteTodo(id) {
    setTodos((t) => t.filter((x) => x.id !== id));
  }

  function clearCompletedTodos() {
    setTodos((t) => t.filter((x) => !x.done));
  }

  function addApp() {
    const name = newApp.app.trim();
    if (!name || apps.some((a) => a.app.toLowerCase() === name.toLowerCase())) return;
    const entry = {
      app: name,
      type: "custom",
      distraction: Number(newApp.distraction),
      urgent: newApp.urgent,
      penalty: newApp.urgent ? undefined : 3,
      msgs: ["New notification", "You have an update"],
    };
    setApps((a) => [...a, entry]);
    if (!newApp.urgent) setAppProfiles((p) => ({ ...p, [name]: 3 }));
    setNewApp({ app: "", distraction: 5, urgent: false });
  }

  function removeApp(name) {
    setApps((a) => a.filter((x) => x.app !== name));
    setAppProfiles((p) => {
      const { [name]: _drop, ...rest } = p;
      return rest;
    });
    setAppRules((r) => {
      const { [name]: _drop, ...rest } = r;
      return rest;
    });
  }

  // ---- derived -----------------------------------------------------------
  const currentSessionLen = simMinutes - sessionStartMin;
  const avgFocusSession =
    pastSessions.length > 0
      ? Math.round(pastSessions.reduce((a, s) => a + s.length, 0) / pastSessions.length)
      : currentSessionLen;
  const avgInterruptions =
    pastSessions.length > 0
      ? (pastSessions.reduce((a, s) => a + s.interruptions, 0) / pastSessions.length).toFixed(1)
      : "—";
  const avgRecovery = recoveryTimes.length
    ? (recoveryTimes.reduce((a, b) => a + b, 0) / recoveryTimes.length).toFixed(1)
    : "—";
  const attentionCost = recoveryTimes.reduce((a, b) => a + b, 0);

  const sourceCounts = {};
  log.forEach((l) => {
    if (l.decision === "DELAY" || l.decision === "BUNDLE") {
      sourceCounts[l.app] = (sourceCounts[l.app] ?? 0) + 1;
    }
  });
  const mostDisruptive = Object.entries(sourceCounts).sort((a, b) => b[1] - a[1])[0]?.[0] ?? "—";

const urgentApps = new Set(apps.filter((a) => a.urgent).map((a) => a.app));
  const ruleApps = [
    ...PRE_APP_RULE_LIST,
    ...apps.filter((a) => !a.urgent && !PRE_APP_RULE_LIST.includes(a.app)).map((a) => a.app),
  ];

  const breakdownMap = {};
  log.forEach((l) => {
    if (!breakdownMap[l.app]) breakdownMap[l.app] = { app: l.app, ALLOW: 0, DELAY: 0, BUNDLE: 0 };
    if (breakdownMap[l.app][l.decision] !== undefined) breakdownMap[l.app][l.decision] += 1;
  });
  const breakdownData = Object.values(breakdownMap);

  const logApps = [...new Set(log.map((l) => l.app))];
  const visibleLog = log.filter(
    (l) =>
      (filterDecision === "ALL" || l.decision === filterDecision) &&
      (filterApp === "ALL" || l.app === filterApp)
  );

  const decisionColor = (d) =>
    ({
      ALLOW: COLORS.allow,
      DELAY: COLORS.delay,
      BUNDLE: COLORS.bundle,
      RELEASED: COLORS.released,
      REJECTED: COLORS.rejected,
      BLOCK: COLORS.block,
    }[d] ?? COLORS.textDim);

  const panel = { background: COLORS.panel, border: `1px solid ${COLORS.line}` };
  const mono = { fontFamily: "'IBM Plex Mono', ui-monospace, monospace" };

  return (
    <div
      style={{ background: COLORS.bg, color: COLORS.text, minHeight: "100vh", fontFamily: "'IBM Plex Sans', ui-sans-serif, system-ui" }}
      className="p-4 md:p-6"
    >
      <div className="max-w-6xl mx-auto">
        <div className="flex items-center justify-between mb-5 flex-wrap gap-3">
          <div className="flex items-center gap-3">
            <Shield size={22} color={COLORS.focus} />
            <div>
              <div className="text-lg" style={{ fontWeight: 600 }}>
                Attention Firewall
              </div>
              <div className="text-xs" style={{ color: COLORS.textDim }}>
                simulated session · {simMinutes} min elapsed
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex items-center gap-1 px-2 py-1 rounded" style={panel}>
              <Gauge size={13} color={COLORS.textDim} />
              {SPEEDS.map((s) => (
                <button
                  key={s}
                  onClick={() => setSpeed(s)}
                  className="px-1.5 py-0.5 rounded text-xs"
                  style={{
                    background: s === speed ? COLORS.focus : "transparent",
                    color: s === speed ? "#0B1220" : COLORS.textDim,
                    fontWeight: s === speed ? 600 : 400,
                  }}
                >
                  {s}×
                </button>
              ))}
            </div>
            <button
              onClick={() => setRunning((r) => !r)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded text-sm"
              style={panel}
            >
              {running ? <Pause size={14} /> : <Play size={14} />} {running ? "Pause" : "Resume"}
            </button>
            <button onClick={reset} className="flex items-center gap-1.5 px-3 py-1.5 rounded text-sm" style={panel}>
              <RotateCcw size={14} /> Reset
            </button>
          </div>
        </div>

        <div style={panel} className="rounded p-4 mb-4">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div>
              <div className="text-xs mb-2" style={{ color: COLORS.textDim }}>
                mode
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {Object.entries(MODES).map(([key, m]) => (
                  <button
                    key={key}
                    onClick={() => {
                      setMode(key);
                      setAutoSwitched(false);
                    }}
                    className="px-3 py-1.5 rounded text-sm"
                    style={{
                      background: key === mode ? COLORS.focus : "transparent",
                      color: key === mode ? "#0B1220" : COLORS.text,
                      border: `1px solid ${key === mode ? COLORS.focus : COLORS.line}`,
                      fontWeight: key === mode ? 600 : 400,
                    }}
                  >
                    {m.label}
                  </button>
                ))}
                {autoSwitched && (
                  <span
                    className="text-xs px-1.5 py-0.5 rounded"
                    style={{ border: `1px solid ${COLORS.line}`, color: COLORS.textDim }}
                  >
                    auto
                  </span>
                )}
              </div>
            </div>
            <label className="flex items-center gap-2 text-xs cursor-pointer" style={{ color: COLORS.textDim }}>
              <input type="checkbox" checked={autoSwitch} onChange={(e) => setAutoSwitch(e.target.checked)} />
              switch mode automatically with activity
            </label>
          </div>
          <div className="text-xs mt-3" style={{ color: COLORS.textDim }}>
            {mode === "study"
              ? "the firewall actively delays and bundles low-priority notifications based on your current activity"
              : "the firewall is off — every notification is allowed through, regardless of app rules"}
          </div>

          <div
            className="mt-3 pt-3 flex flex-wrap items-center gap-3"
            style={{ borderTop: `1px solid ${COLORS.line}` }}
          >
            <label className="flex items-center gap-2 text-xs cursor-pointer" style={{ color: COLORS.textDim }}>
              <input type="checkbox" checked={timerEnabled} onChange={(e) => toggleTimer(e.target.checked)} />
              <Timer size={13} /> auto-switch to free mode after
            </label>
            <input
              type="number"
              min="1"
              max="480"
              value={timerMinutes}
              onChange={(e) => setTimerMinutes(Math.max(1, Number(e.target.value) || 1))}
              className="w-16 px-2 py-1 rounded text-xs"
              style={{ background: COLORS.bg, color: COLORS.text, border: `1px solid ${COLORS.line}` }}
            />
            <span className="text-xs" style={{ color: COLORS.textDim }}>
              minutes of study mode
            </span>
            {timerEnabled && (
              <span
                className="text-xs px-1.5 py-0.5 rounded"
                style={{ border: `1px solid ${COLORS.line}`, color: COLORS.textDim }}
              >
                {mode === "study"
                  ? `${Math.max(0, timerMinutes - (simMinutes - timerStartMin))}m left`
                  : "waiting for study mode"}
              </span>
            )}
          </div>
        </div>

        <div style={panel} className="rounded p-4 mb-4">
          <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
            <div className="text-xs flex items-center gap-1.5" style={{ color: COLORS.textDim }}>
              <ListTodo size={13} /> to-do list
            </div>
            {todos.some((t) => t.done) && (
              <button
                onClick={clearCompletedTodos}
                className="text-xs px-2 py-0.5 rounded"
                style={{ border: `1px solid ${COLORS.line}`, color: COLORS.text }}
              >
                clear completed
              </button>
            )}
          </div>

          <div className="flex gap-2 mb-3">
            <input
              value={todoDraft}
              onChange={(e) => setTodoDraft(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && addTodo()}
              placeholder="add a task for this focus session…"
              className="flex-1 px-2 py-1.5 rounded text-sm"
              style={{ background: COLORS.bg, color: COLORS.text, border: `1px solid ${COLORS.line}` }}
            />
            <button
              onClick={addTodo}
              className="px-3 py-1.5 rounded text-sm flex items-center gap-1"
              style={{ background: COLORS.focus, color: "#0B1220", fontWeight: 600 }}
            >
              <Plus size={14} /> add
            </button>
          </div>

          {todos.length === 0 ? (
            <div className="text-xs" style={{ color: COLORS.textDim }}>
              nothing on the list yet — add what you're working on this session
            </div>
          ) : (
            <div className="space-y-1.5" style={{ maxHeight: "220px", overflowY: "auto" }}>
              {todos.map((t) => (
                <div
                  key={t.id}
                  className="flex items-center gap-2 py-1.5 px-2 rounded"
                  style={{ background: "#00000020" }}
                >
                  <button
                    onClick={() => toggleTodo(t.id)}
                    aria-label={t.done ? `mark "${t.text}" not done` : `mark "${t.text}" done`}
                    style={{
                      width: "18px",
                      height: "18px",
                      flexShrink: 0,
                      borderRadius: "4px",
                      border: `1px solid ${t.done ? COLORS.allow : COLORS.line}`,
                      background: t.done ? COLORS.allow : "transparent",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    {t.done && <Check size={12} color={COLORS.bg} strokeWidth={3} />}
                  </button>
                  <span
                    className="text-sm flex-1"
                    style={{
                      color: t.done ? COLORS.textDim : COLORS.text,
                      textDecoration: t.done ? "line-through" : "none",
                    }}
                  >
                    {t.text}
                  </span>
                  <button onClick={() => deleteTodo(t.id)} aria-label={`delete "${t.text}"`} className="flex-shrink-0">
                    <X size={13} color={COLORS.textDim} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
          {/* ---------------- left column ---------------- */}
          <div className="md:col-span-3 space-y-4">
            <div style={panel} className="rounded p-4">
              <div className="text-xs mb-2" style={{ color: COLORS.textDim }}>
                current activity
              </div>
              <div className="flex flex-wrap gap-2">
                {Object.keys(ACTIVITIES).map((a) => (
                  <button
                    key={a}
                    onClick={() => setActivity(a)}
                    className="px-3 py-1.5 rounded text-sm"
                    style={{
                      background: a === activity ? COLORS.focus : "transparent",
                      color: a === activity ? "#0B1220" : COLORS.text,
                      border: `1px solid ${a === activity ? COLORS.focus : COLORS.line}`,
                    }}
                  >
                    {a}
                  </button>
                ))}
              </div>
              <div className="text-xs mt-3" style={{ color: COLORS.textDim }}>
                cognitive focus level: <span style={{ color: COLORS.text }}>{activityFocus}/10</span> — higher focus
                raises the cost of any interruption
              </div>
            </div>

            <div style={panel} className="rounded p-4">
              <div className="flex items-center justify-between mb-2 flex-wrap gap-2">
                <div className="text-xs flex items-center gap-1.5" style={{ color: COLORS.textDim }}>
                  <Bell size={13} /> live decision log
                </div>
                <div className="text-xs" style={{ color: COLORS.textDim }}>
                  {queue.length} bundled · {delayed.length} delayed
                </div>
              </div>

              <div className="flex items-center gap-2 mb-2 flex-wrap">
                {["ALL", "ALLOW", "DELAY", "BUNDLE", "RELEASED", "REJECTED"].map((d) => (
                  <button
                    key={d}
                    onClick={() => setFilterDecision(d)}
                    className="px-2 py-0.5 rounded text-xs"
                    style={{
                      background: filterDecision === d ? decisionColor(d) : "transparent",
                      color: filterDecision === d ? "#0B1220" : COLORS.textDim,
                      border: `1px solid ${filterDecision === d ? decisionColor(d) : COLORS.line}`,
                      fontWeight: filterDecision === d ? 600 : 400,
                    }}
                  >
                    {d.toLowerCase()}
                  </button>
                ))}
                <select
                  value={filterApp}
                  onChange={(e) => setFilterApp(e.target.value)}
                  className="px-2 py-0.5 rounded text-xs"
                  style={{ background: "transparent", color: COLORS.textDim, border: `1px solid ${COLORS.line}` }}
                >
                  <option value="ALL" style={{ background: COLORS.panel }}>
                    all apps
                  </option>
                  {logApps.map((a) => (
                    <option key={a} value={a} style={{ background: COLORS.panel }}>
                      {a}
                    </option>
                  ))}
                </select>
              </div>

              <div
                className="space-y-1.5 overflow-y-auto pr-1"
                style={{ maxHeight: "320px", ...mono, fontSize: "12.5px" }}
                aria-live="polite"
                aria-label="notification decision log"
              >
                {log.length === 0 && <div style={{ color: COLORS.textDim }}>waiting for notifications…</div>}
                {log.length > 0 && visibleLog.length === 0 && (
                  <div style={{ color: COLORS.textDim }}>no entries match this filter</div>
                )}
                {visibleLog.map((l) => (
                  <div key={l.id} className="flex items-center gap-2 py-1 px-2 rounded" style={{ background: "#00000020" }}>
                    <span style={{ color: COLORS.textDim, width: "34px", flexShrink: 0 }}>{l.time}m</span>
                    <span style={{ width: "108px", flexShrink: 0 }}>{l.app}</span>
                    <span
                      style={{ color: COLORS.textDim, flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
                    >
                      {l.message}
                    </span>
                    <span style={{ color: COLORS.textDim, width: "36px", textAlign: "right" }}>{l.risk}</span>
                    <span
                      aria-hidden="true"
                      style={{
                        width: "18px",
                        height: "18px",
                        flexShrink: 0,
                        borderRadius: "3px",
                        background: decisionColor(l.decision),
                        color: "#0B1220",
                        fontWeight: 700,
                        fontSize: "11px",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      {DECISION_LETTER[l.decision]}
                    </span>
                    <span style={{ color: decisionColor(l.decision), width: "68px", textAlign: "right", fontWeight: 600 }}>
                      {l.decision}
                    </span>
                  </div>
                ))}
              </div>

              <button
                onClick={takeBreak}
                className="mt-3 flex items-center gap-1.5 px-3 py-1.5 rounded text-sm"
                style={{ background: COLORS.focus, color: "#0B1220", fontWeight: 600 }}
              >
                <Coffee size={14} /> Take a break — clear bundle
              </button>
            </div>

            <div style={panel} className="rounded p-4">
              <div className="flex items-center justify-between mb-2">
                <div className="text-xs flex items-center gap-1.5" style={{ color: COLORS.textDim }}>
                  <Inbox size={13} /> bundle inbox
                </div>
                {queue.length > 0 && (
                  <button
                    onClick={releaseAllBundled}
                    className="text-xs px-2 py-0.5 rounded"
                    style={{ border: `1px solid ${COLORS.line}`, color: COLORS.text }}
                  >
                    release all
                  </button>
                )}
              </div>
              {queue.length === 0 ? (
                <div className="text-xs" style={{ color: COLORS.textDim }}>
                  nothing held back right now
                </div>
              ) : (
                <div className="space-y-1.5" style={{ ...mono, fontSize: "12.5px", maxHeight: "180px", overflowY: "auto" }}>
                  {queue.map((q) => (
                    <div key={q.id} className="flex items-center gap-2 py-1 px-2 rounded" style={{ background: "#00000020" }}>
                      <span style={{ color: COLORS.textDim, width: "34px", flexShrink: 0 }}>{q.time}m</span>
                      <span style={{ width: "100px", flexShrink: 0 }}>{q.app}</span>
                      <span
                        style={{ color: COLORS.textDim, flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
                      >
                        {q.message}
                      </span>
                      <button
                        onClick={() => releaseFromBundle(q)}
                        className="text-xs px-2 py-0.5 rounded flex-shrink-0"
                        style={{ border: `1px solid ${COLORS.line}`, color: COLORS.released }}
                      >
                        release
                      </button>
                      <button
                        onClick={() => rejectFromBundle(q)}
                        className="text-xs px-2 py-0.5 rounded flex-shrink-0"
                        style={{ border: `1px solid ${COLORS.line}`, color: COLORS.rejected }}
                      >
                        reject
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {breakSummary && (
              <div style={panel} className="rounded p-4">
                <div className="text-sm mb-2" style={{ fontWeight: 600 }}>
                  break summary
                </div>
                <div className="text-xs mb-2" style={{ color: COLORS.textDim }}>
                  focus session lasted {breakSummary.sessionLen} min · {breakSummary.total} interruptions held back
                </div>
                <div style={{ ...mono, fontSize: "12.5px" }} className="space-y-1">
                  {Object.entries(breakSummary.counts).map(([app, count]) => (
                    <div key={app} className="flex justify-between">
                      <span>{app}</span>
                      <span style={{ color: COLORS.textDim }}>{count}</span>
                    </div>
                  ))}
                  {breakSummary.total === 0 && (
                    <div style={{ color: COLORS.textDim }}>nothing was held back this session</div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* ---------------- right column ---------------- */}
          <div className="md:col-span-2 space-y-4">
            <div style={panel} className="rounded p-4">
              <div className="text-xs mb-3" style={{ color: COLORS.textDim }}>
                attention profile
              </div>
              <div className="grid grid-cols-2 gap-3 text-sm">
                <Stat label="current session" value={`${currentSessionLen} min`} />
                <Stat label="avg focus session" value={`${avgFocusSession} min`} />
                <Stat label="avg interruptions" value={avgInterruptions} />
                <Stat label="avg recovery time" value={avgRecovery === "—" ? "—" : `${avgRecovery} min`} />
                <Stat label="most disruptive" value={mostDisruptive} />
                <Stat label="bundled now" value={queue.length} />
              </div>
              <div className="mt-3 pt-3" style={{ borderTop: `1px solid ${COLORS.line}` }}>
                <div style={{ ...mono, fontSize: "18px", color: attentionCost > 30 ? COLORS.delay : COLORS.text }}>
                  ≈ {attentionCost} min
                </div>
                <div className="text-xs" style={{ color: COLORS.textDim }}>
                  estimated focus lost to interruptions that got through
                </div>
              </div>
            </div>

            <div style={panel} className="rounded p-4">
              <div className="text-xs mb-2" style={{ color: COLORS.textDim }}>
                what happened to each app's notifications
              </div>
              <div style={{ height: "190px" }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={breakdownData} layout="vertical" margin={{ left: 4, right: 8 }}>
                    <CartesianGrid stroke={COLORS.line} strokeDasharray="3 3" horizontal={false} />
                    <XAxis type="number" stroke={COLORS.textDim} fontSize={11} tickLine={false} axisLine={{ stroke: COLORS.line }} allowDecimals={false} />
                    <YAxis type="category" dataKey="app" stroke={COLORS.textDim} fontSize={10} tickLine={false} axisLine={{ stroke: COLORS.line }} width={80} />
                    <Tooltip contentStyle={{ background: COLORS.panel, border: `1px solid ${COLORS.line}`, fontSize: "12px" }} cursor={{ fill: "#ffffff08" }} />
                    <Legend wrapperStyle={{ fontSize: "11px" }} />
                    <Bar dataKey="ALLOW" stackId="d" fill={COLORS.allow} />
                    <Bar dataKey="DELAY" stackId="d" fill={COLORS.delay} />
                    <Bar dataKey="BUNDLE" stackId="d" fill={COLORS.bundle} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div style={panel} className="rounded p-4">
              <div className="text-xs mb-2" style={{ color: COLORS.textDim }}>
                learned app profile (interruption penalty)
              </div>
              <div className="space-y-1.5">
                {Object.entries(appProfiles).map(([app, penalty]) => (
                  <div key={app} className="flex items-center gap-2">
                    <span className="text-xs w-24 flex-shrink-0" style={{ color: COLORS.textDim }}>
                      {app}
                    </span>
                    <div style={{ background: COLORS.line, height: "6px", flex: 1, borderRadius: "3px", overflow: "hidden" }}>
                      <div style={{ width: `${(penalty / 10) * 100}%`, background: COLORS.bundle, height: "100%" }} />
                    </div>
                    <span className="text-xs w-8 text-right" style={{ color: COLORS.textDim }}>
                      {penalty.toFixed(1)}
                    </span>
                  </div>
                ))}
              </div>
              <div className="text-xs mt-2" style={{ color: COLORS.textDim }}>
                penalties rise when an app interrupts deep focus and decay slowly while it stays quiet
              </div>
            </div>

            <div style={panel} className="rounded p-4">
              <div className="text-xs mb-3" style={{ color: COLORS.textDim }}>
                per-app rules — override how each app's notifications are handled
              </div>
              <div className="space-y-2.5">
                {ruleApps.map((app) => (
                  <div key={app} className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-xs" style={{ color: COLORS.text }}>
                      {app}
                    </span>
                    <div className="flex gap-1">
                      {APP_RULE_OPTIONS.map((opt) => {
                        const active = (appRules[app] ?? "auto") === opt;
                        const activeColor = opt === "auto" ? COLORS.focus : decisionColor(opt.toUpperCase());
                        return (
                          <button
                            key={opt}
                            onClick={() => setAppRule(app, opt)}
                            className="px-2 py-1 rounded text-xs capitalize"
                            style={{
                              background: active ? activeColor : "transparent",
                              color: active ? "#0B1220" : COLORS.textDim,
                              border: `1px solid ${active ? activeColor : COLORS.line}`,
                              fontWeight: active ? 600 : 400,
                            }}
                          >
                            {opt}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
              <div className="text-xs mt-3" style={{ color: COLORS.textDim }}>
                "auto" lets the firewall decide from activity + app risk. Urgent apps always bypass rules.
              </div>
            </div>

            <div style={panel} className="rounded p-4">
              <div className="text-xs mb-2" style={{ color: COLORS.textDim }}>
                always-allow keywords
              </div>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {keywords.map((k) => (
                  <span
                    key={k}
                    className="flex items-center gap-1 px-2 py-0.5 rounded text-xs"
                    style={{ border: `1px solid ${COLORS.line}`, color: COLORS.text }}
                  >
                    {k}
                    <button onClick={() => setKeywords((ks) => ks.filter((x) => x !== k))} aria-label={`remove ${k}`}>
                      <X size={11} color={COLORS.textDim} />
                    </button>
                  </span>
                ))}
                {keywords.length === 0 && (
                  <span className="text-xs" style={{ color: COLORS.textDim }}>
                    none set
                  </span>
                )}
              </div>
              <div className="flex gap-2">
                <input
                  value={keywordDraft}
                  onChange={(e) => setKeywordDraft(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && addKeyword()}
                  placeholder="e.g. interview"
                  className="flex-1 px-2 py-1 rounded text-xs"
                  style={{ background: COLORS.bg, color: COLORS.text, border: `1px solid ${COLORS.line}` }}
                />
                <button
                  onClick={addKeyword}
                  className="px-2 py-1 rounded text-xs flex items-center gap-1"
                  style={{ border: `1px solid ${COLORS.line}`, color: COLORS.text }}
                >
                  <Plus size={12} /> add
                </button>
              </div>
              <div className="text-xs mt-2" style={{ color: COLORS.textDim }}>
                any notification whose app or message contains one of these always gets through
              </div>
            </div>

            <div style={panel} className="rounded p-4">
              <div className="text-xs mb-2" style={{ color: COLORS.textDim }}>
                apps being monitored
              </div>
              <div className="space-y-1 mb-3">
                {apps.map((a) => (
                  <div key={a.app} className="flex items-center justify-between text-xs">
                    <span>
                      {a.app}
                      {a.urgent && (
                        <span className="ml-1.5" style={{ color: COLORS.allow }}>
                          urgent
                        </span>
                      )}
                    </span>
                    <div className="flex items-center gap-2">
                      <span style={{ color: COLORS.textDim }}>d{a.distraction}</span>
                      <button onClick={() => removeApp(a.app)} aria-label={`remove ${a.app}`}>
                        <X size={12} color={COLORS.textDim} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  value={newApp.app}
                  onChange={(e) => setNewApp((n) => ({ ...n, app: e.target.value }))}
                  placeholder="app name"
                  className="flex-1 px-2 py-1 rounded text-xs"
                  style={{ background: COLORS.bg, color: COLORS.text, border: `1px solid ${COLORS.line}`, minWidth: "90px" }}
                />
                <label className="flex items-center gap-1 text-xs" style={{ color: COLORS.textDim }}>
                  distraction
                  <input
                    type="number"
                    min="1"
                    max="10"
                    value={newApp.distraction}
                    onChange={(e) => setNewApp((n) => ({ ...n, distraction: e.target.value }))}
                    className="w-12 px-1 py-1 rounded text-xs"
                    style={{ background: COLORS.bg, color: COLORS.text, border: `1px solid ${COLORS.line}` }}
                  />
                </label>
                <label className="flex items-center gap-1 text-xs" style={{ color: COLORS.textDim }}>
                  <input
                    type="checkbox"
                    checked={newApp.urgent}
                    onChange={(e) => setNewApp((n) => ({ ...n, urgent: e.target.checked }))}
                  />
                  urgent
                </label>
                <button
                  onClick={addApp}
                  className="px-2 py-1 rounded text-xs flex items-center gap-1"
                  style={{ border: `1px solid ${COLORS.line}`, color: COLORS.text }}
                >
                  <Plus size={12} /> add
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value }) {
  return (
    <div>
      <div style={{ fontFamily: "'IBM Plex Mono', ui-monospace, monospace", fontSize: "16px" }}>{value}</div>
      <div className="text-xs" style={{ color: "#8B93A1" }}>
        {label}
      </div>
    </div>
  );
}
