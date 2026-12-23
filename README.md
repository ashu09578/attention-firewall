# Attention Firewall — Version B prototype

A simulated notification firewall that decides ALLOW / DELAY / BUNDLE based on
your current activity's focus level, the notification's distraction score,
and a "learned" per-app interruption penalty that grows over the session.

## Run it

```bash
npm install
npm run dev
```

Then open the local URL Vite prints (usually http://localhost:5173).

## Project structure

```
attention-firewall/
├── index.html          entry HTML Vite serves
├── src/
│   ├── main.jsx         mounts the app
│   ├── App.jsx           all the simulation logic + UI
│   └── index.css         Tailwind + fonts
├── tailwind.config.js
├── postcss.config.js
├── vite.config.js
└── package.json
```

## Where to tweak the decision model

Everything about the scoring lives in `decide()` near the top of `src/App.jsx`:

```js
const risk = Math.round(notif.distraction * 4 + activityFocus * 4 + profile * 2);
```

- `notif.distraction` — how attention-grabbing the notification type is (set per app in `APP_SEED`)
- `activityFocus` — how deep the current activity is (set per activity in `ACTIVITIES`)
- `profile` — the "learned" penalty for that app, which increases over the session
  every time it interrupts you during high-focus work

Thresholds for ALLOW / DELAY / BUNDLE are just below that line — adjust the
78 / 52 cutoffs to make the firewall stricter or looser.

## Next steps

- Swap the interval-based simulator for a real notification source
  (e.g. Android's `NotificationListenerService`) to move toward Version A
- Persist `appProfiles` and `pastSessions` to local storage or a backend so
  the "learning" survives a page refresh
- Add a settings panel so the user can see and override the firewall's rules,
  in line with the "recommend, don't control" design principle
