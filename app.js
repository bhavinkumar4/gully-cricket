const FIREBASE_CDN = "https://www.gstatic.com/firebasejs/10.12.5";
const firebaseConfig = window.firebaseConfig || {};
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const STORE_PREFIX = "gully-cricket-match:";

const appState = {
  firebaseReady: false,
  firebaseError: "",
  localMode: true,
  db: null,
  auth: null,
  user: null,
  firestore: null,
  match: null,
  code: "",
  isOwner: false,
  unsub: null,
  tab: "live",
  setup: {
    teamA: "Street Kings",
    teamB: "Gully Stars",
    overs: 5,
    wickets: 5,
    battingFirst: "A",
    teamAPlayers: "Bhavin\nAarav\nKabir\nRohan\nDev\nYash",
    teamABowlers: "Bhavin\nKabir\nRohan",
    teamBPlayers: "Arjun\nVihaan\nIshaan\nNeil\nOm\nReyansh",
    teamBBowlers: "Arjun\nIshaan\nNeil",
  },
  joinCode: "",
  pendingRuns: 0,
  pendingExtra: "none",
  saving: false,
  error: "",
  lastSnapshot: null,
};

const el = (id) => document.getElementById(id);

const firebaseLooksConfigured = () => {
  return firebaseConfig
    && firebaseConfig.apiKey
    && firebaseConfig.projectId
    && !firebaseConfig.apiKey.includes("PASTE_")
    && !firebaseConfig.projectId.includes("PASTE_");
};

const escapeHtml = (value = "") => String(value)
  .replaceAll("&", "&amp;")
  .replaceAll("<", "&lt;")
  .replaceAll(">", "&gt;")
  .replaceAll('"', "&quot;")
  .replaceAll("'", "&#039;");

const toLines = (text, fallback) => {
  const lines = String(text || "")
    .split(/\n|,/)
    .map((item) => item.trim())
    .filter(Boolean);
  return lines.length ? lines : fallback;
};

const generateCode = () => {
  let code = "";
  for (let i = 0; i < 6; i += 1) {
    code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  }
  return code;
};

const clone = (value) => JSON.parse(JSON.stringify(value));

const ballsToOvers = (balls = 0) => `${Math.floor(balls / 6)}.${balls % 6}`;

const runRate = (runs = 0, balls = 0) => {
  if (!balls) return "0.00";
  return ((runs / balls) * 6).toFixed(2);
};

const strikeRate = (runs = 0, balls = 0) => {
  if (!balls) return "-";
  return ((runs / balls) * 100).toFixed(0);
};

const economy = (runs = 0, balls = 0) => {
  if (!balls) return "-";
  return ((runs / balls) * 6).toFixed(1);
};

const totalBalls = (match) => Number(match.maxOvers || 0) * 6;

const getBattingTeam = (match) => match.teams[match.innings - 1];

const getBowlingTeam = (match) => match.teams[match.innings === 1 ? 1 : 0];

const getTarget = (match) => match.innings === 2 ? match.teams[0].runs + 1 : null;

const normaliseWickets = (wickets, playerCount) => {
  const maxPossible = Math.max(1, playerCount - 1);
  return Math.min(Number(wickets || maxPossible), maxPossible);
};

const makePlayers = (names) => names.map((name, index) => ({
  id: `p${index + 1}`,
  name,
  runs: 0,
  balls: 0,
  fours: 0,
  sixes: 0,
  out: false,
}));

const makeBowlers = (names) => names.map((name, index) => ({
  id: `b${index + 1}`,
  name,
  balls: 0,
  runs: 0,
  wickets: 0,
  wides: 0,
  noBalls: 0,
}));

const makeTeam = (id, name, playerNames, bowlerNames) => ({
  id,
  name,
  players: makePlayers(playerNames),
  bowlers: makeBowlers(bowlerNames),
  runs: 0,
  wickets: 0,
  legalBalls: 0,
  extras: {
    total: 0,
    wides: 0,
    noBalls: 0,
    byes: 0,
    legByes: 0,
  },
  ballLog: [],
  striker: 0,
  nonStriker: 1,
  nextBatter: 2,
  currentBowler: null,
});

const createMatchFromSetup = (scorerUid) => {
  const aPlayers = toLines(appState.setup.teamAPlayers, ["Player 1", "Player 2"]);
  const bPlayers = toLines(appState.setup.teamBPlayers, ["Player 1", "Player 2"]);
  const aBowlers = toLines(appState.setup.teamABowlers, [aPlayers[0]]);
  const bBowlers = toLines(appState.setup.teamBBowlers, [bPlayers[0]]);
  const teamA = makeTeam("A", appState.setup.teamA.trim() || "Team A", aPlayers, aBowlers);
  const teamB = makeTeam("B", appState.setup.teamB.trim() || "Team B", bPlayers, bBowlers);
  const teams = appState.setup.battingFirst === "A" ? [teamA, teamB] : [teamB, teamA];
  const cappedWickets = Math.min(
    normaliseWickets(appState.setup.wickets, teamA.players.length),
    normaliseWickets(appState.setup.wickets, teamB.players.length),
  );

  return {
    code: generateCode(),
    scorerUid,
    status: "live",
    innings: 1,
    needsBowler: true,
    maxOvers: Number(appState.setup.overs),
    maxWickets: cappedWickets,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    version: 1,
    teams,
    result: "",
  };
};

const isInningsOver = (match, team) => {
  if (team.legalBalls >= totalBalls(match)) return true;
  if (team.wickets >= match.maxWickets) return true;
  const target = getTarget(match);
  if (target && team.runs >= target) return true;
  return false;
};

const buildResult = (match) => {
  const first = match.teams[0];
  const second = match.teams[1];
  if (second.runs > first.runs) {
    return `${second.name} won by ${match.maxWickets - second.wickets} wicket(s)`;
  }
  if (first.runs > second.runs) {
    return `${first.name} won by ${first.runs - second.runs} run(s)`;
  }
  return "Match tied";
};

const rotateStrike = (team) => {
  const oldStriker = team.striker;
  team.striker = team.nonStriker;
  team.nonStriker = oldStriker;
};

const findNextBatter = (team) => {
  for (let i = team.nextBatter; i < team.players.length; i += 1) {
    if (!team.players[i].out) return i;
  }
  return null;
};

const addDelivery = (match, input) => {
  const next = clone(match);
  const batting = getBattingTeam(next);
  const bowling = getBowlingTeam(next);
  const batter = batting.players[batting.striker];
  const bowler = bowling.bowlers[batting.currentBowler];
  const extra = input.extra || "none";
  const batRuns = Number(input.runs || 0);
  const isExtra = extra !== "none";
  const isWide = extra === "wide";
  const isNoBall = extra === "noBall";
  const isBye = extra === "bye";
  const isLegBye = extra === "legBye";
  const legalBall = !isWide && !isNoBall;
  const automaticExtra = isWide || isNoBall ? 1 : 0;
  const extraRuns = isWide || isNoBall ? automaticExtra : (isBye || isLegBye ? batRuns : 0);
  const teamRuns = isWide || isNoBall ? batRuns + automaticExtra : batRuns;
  const batterRuns = isBye || isLegBye || isWide ? 0 : batRuns;
  const bowlerRuns = isBye || isLegBye ? 0 : teamRuns;
  const beforeBalls = batting.legalBalls;
  const overNumber = Math.floor(beforeBalls / 6) + 1;
  const ballInOver = legalBall ? (beforeBalls % 6) + 1 : null;

  batting.runs += teamRuns;
  batting.extras.total += extraRuns;
  if (isWide) batting.extras.wides += extraRuns;
  if (isNoBall) batting.extras.noBalls += extraRuns;
  if (isBye) batting.extras.byes += extraRuns;
  if (isLegBye) batting.extras.legByes += extraRuns;

  if (batter) {
    batter.runs += batterRuns;
    if (legalBall) batter.balls += 1;
    if (batterRuns === 4) batter.fours += 1;
    if (batterRuns === 6) batter.sixes += 1;
  }

  if (bowler) {
    bowler.runs += bowlerRuns;
    if (legalBall) bowler.balls += 1;
    if (isWide) bowler.wides += extraRuns;
    if (isNoBall) bowler.noBalls += extraRuns;
  }

  if (legalBall) batting.legalBalls += 1;

  if (input.wicket && batter) {
    batter.out = true;
    batting.wickets += 1;
    if (bowler && !isBye && !isLegBye) bowler.wickets += 1;
    const replacement = findNextBatter(batting);
    batting.striker = replacement === null ? batting.striker : replacement;
    batting.nextBatter = replacement === null ? batting.nextBatter : replacement + 1;
  } else {
    const rotationRuns = isBye || isLegBye || isWide ? teamRuns : batterRuns;
    if (rotationRuns % 2 === 1) rotateStrike(batting);
  }

  const endOfOver = legalBall && batting.legalBalls % 6 === 0;
  if (endOfOver && !isInningsOver(next, batting)) {
    rotateStrike(batting);
    next.needsBowler = true;
  } else {
    next.needsBowler = false;
  }

  batting.ballLog.push({
    overNumber,
    ballInOver,
    legalBall,
    teamRuns,
    batterRuns,
    extra,
    extraRuns,
    wicket: Boolean(input.wicket),
    strikerName: batter ? batter.name : "",
    bowlerName: bowler ? bowler.name : "",
    at: Date.now(),
  });

  if (isInningsOver(next, batting)) {
    if (next.innings === 1) {
      next.innings = 2;
      next.needsBowler = true;
      next.teams[1].currentBowler = null;
    } else {
      next.status = "complete";
      next.needsBowler = false;
      next.result = buildResult(next);
    }
  }

  next.updatedAt = Date.now();
  next.version = Number(next.version || 0) + 1;
  return next;
};

const deliveryText = (ball) => {
  if (!ball) return "";
  if (ball.wicket) return ball.teamRuns ? `${ball.teamRuns}W` : "W";
  if (ball.extra === "wide") return ball.teamRuns > 1 ? `Wd+${ball.teamRuns - 1}` : "Wd";
  if (ball.extra === "noBall") return ball.teamRuns > 1 ? `Nb+${ball.teamRuns - 1}` : "Nb";
  if (ball.extra === "bye") return `B${ball.teamRuns}`;
  if (ball.extra === "legBye") return `Lb${ball.teamRuns}`;
  return ball.teamRuns === 0 ? "0" : String(ball.teamRuns);
};

const deliveryClass = (ball) => {
  if (!ball) return "";
  if (ball.wicket) return "danger";
  if (ball.teamRuns === 6) return "gold";
  if (ball.teamRuns === 4) return "blue";
  if (ball.extra !== "none") return "violet";
  if (ball.teamRuns === 0) return "quiet";
  return "green";
};

const currentOverBalls = (team) => {
  const activeOver = Math.floor(team.legalBalls / 6) + 1;
  return team.ballLog.filter((ball) => ball.overNumber === activeOver);
};

const groupOvers = (team) => {
  return team.ballLog.reduce((groups, ball) => {
    if (!groups[ball.overNumber]) groups[ball.overNumber] = [];
    groups[ball.overNumber].push(ball);
    return groups;
  }, {});
};

const saveLocal = (match) => {
  localStorage.setItem(`${STORE_PREFIX}${match.code}`, JSON.stringify(match));
};

const loadLocal = (code) => {
  const raw = localStorage.getItem(`${STORE_PREFIX}${code}`);
  return raw ? JSON.parse(raw) : null;
};

const saveMatch = async (match) => {
  appState.saving = true;
  render();
  try {
    if (appState.localMode) {
      saveLocal(match);
      appState.match = match;
      appState.code = match.code;
      appState.isOwner = true;
    } else {
      const { doc, setDoc } = appState.firestore;
      await setDoc(doc(appState.db, "matches", match.code), match);
    }
    appState.error = "";
  } catch (error) {
    appState.error = error.message || "Could not save match.";
  } finally {
    appState.saving = false;
    render();
  }
};

const subscribeToMatch = async (code) => {
  if (appState.unsub) appState.unsub();
  const cleanCode = code.trim().toUpperCase();
  appState.code = cleanCode;

  if (appState.localMode) {
    const match = loadLocal(cleanCode);
    if (!match) {
      appState.error = "Match not found on this device. Add Firebase for live joining.";
      render();
      return false;
    }
    appState.match = match;
    appState.isOwner = true;
    appState.error = "";
    render();
    return true;
  }

  const { doc, onSnapshot } = appState.firestore;
  return new Promise((resolve) => {
    appState.unsub = onSnapshot(doc(appState.db, "matches", cleanCode), (snapshot) => {
      if (!snapshot.exists()) {
        appState.error = "Match not found. Check the code.";
        render();
        resolve(false);
        return;
      }
      const match = snapshot.data();
      appState.match = match;
      appState.code = match.code;
      appState.isOwner = appState.user && match.scorerUid === appState.user.uid;
      appState.error = "";
      render();
      resolve(true);
    }, (error) => {
      appState.error = error.message || "Could not load match.";
      render();
      resolve(false);
    });
  });
};

const createMatch = async () => {
  const uid = appState.user ? appState.user.uid : `local-${Date.now()}`;
  const match = createMatchFromSetup(uid);
  await saveMatch(match);
  await subscribeToMatch(match.code);
};

const chooseBowler = async (index) => {
  if (!appState.match || !appState.isOwner) return;
  const next = clone(appState.match);
  getBattingTeam(next).currentBowler = Number(index);
  next.needsBowler = false;
  next.updatedAt = Date.now();
  next.version = Number(next.version || 0) + 1;
  await saveMatch(next);
};

const score = async (wicket = false) => {
  if (!appState.match || !appState.isOwner || appState.match.needsBowler) return;
  appState.lastSnapshot = clone(appState.match);
  const next = addDelivery(appState.match, {
    runs: appState.pendingRuns,
    extra: appState.pendingExtra,
    wicket,
  });
  appState.pendingRuns = 0;
  appState.pendingExtra = "none";
  await saveMatch(next);
};

const undo = async () => {
  if (!appState.lastSnapshot || !appState.isOwner) return;
  const snapshot = clone(appState.lastSnapshot);
  appState.lastSnapshot = null;
  await saveMatch(snapshot);
};

const leaveMatch = () => {
  if (appState.unsub) appState.unsub();
  appState.match = null;
  appState.code = "";
  appState.isOwner = false;
  appState.tab = "live";
  appState.error = "";
  render();
};

const copyCode = async () => {
  if (!appState.match) return;
  try {
    await navigator.clipboard.writeText(appState.match.code);
    appState.error = "Match code copied.";
  } catch {
    appState.error = `Match code: ${appState.match.code}`;
  }
  render();
};

const renderStatusPill = () => {
  if (appState.localMode) {
    return `<span class="pill warn">Demo mode</span>`;
  }
  if (appState.firebaseReady) {
    return `<span class="pill success">Firebase live</span>`;
  }
  return `<span class="pill">Starting</span>`;
};

const renderFooter = () => `
  <footer class="footer">
    <span>© 2026 The Bangalore Donors™</span>
    <span>Built by GBK</span>
  </footer>
`;

const input = (label, id, value, attrs = "") => `
  <label class="field">
    <span>${label}</span>
    <input id="${id}" value="${escapeHtml(value)}" ${attrs} />
  </label>
`;

const textarea = (label, id, value) => `
  <label class="field">
    <span>${label}</span>
    <textarea id="${id}" rows="5">${escapeHtml(value)}</textarea>
  </label>
`;

const renderHome = () => `
  <section class="shell">
    <header class="topbar">
      <div class="brand">
        <img src="./assets/icon.svg" alt="" />
        <div>
          <strong>The Bengaluru Donors Gully Cricket</strong>
          <span>Live score tracker</span>
        </div>
      </div>
      ${renderStatusPill()}
    </header>

    <section class="dashboard">
      <div class="panel intro">
        <div class="eyebrow">Free web app</div>
        <h1>The Bengaluru Donors Gully Cricket</h1>
        <p>Create a match, share a 6-character code, and let friends watch every ball live.</p>
        <div class="mode-note ${appState.localMode ? "visible" : ""}">
          Firebase is not connected yet. You can test on this device now, then paste your Firebase config for live sharing.
        </div>
      </div>

      <div class="panel join-panel">
        <div class="section-title">
          <span>Join match</span>
          <small>Viewer code</small>
        </div>
        <div class="join-row">
          <input id="joinCode" class="code-input" maxlength="6" value="${escapeHtml(appState.joinCode)}" placeholder="ABC123" />
          <button class="btn secondary" data-action="join">Join</button>
        </div>
      </div>
    </section>

    <section class="panel setup-panel">
      <div class="section-title">
        <span>New match</span>
        <small>Scorer device</small>
      </div>

      <div class="setup-grid">
        ${input("Team A", "teamA", appState.setup.teamA)}
        ${input("Team B", "teamB", appState.setup.teamB)}
        ${input("Overs", "overs", appState.setup.overs, 'type="number" min="1" max="20"')}
        ${input("Wickets", "wickets", appState.setup.wickets, 'type="number" min="1" max="10"')}
      </div>

      <div class="field">
        <span>Batting first</span>
        <div class="segmented">
          <button class="${appState.setup.battingFirst === "A" ? "active" : ""}" data-bat-first="A">${escapeHtml(appState.setup.teamA || "Team A")}</button>
          <button class="${appState.setup.battingFirst === "B" ? "active" : ""}" data-bat-first="B">${escapeHtml(appState.setup.teamB || "Team B")}</button>
        </div>
      </div>

      <div class="people-grid">
        ${textarea("Team A players", "teamAPlayers", appState.setup.teamAPlayers)}
        ${textarea("Team A bowlers", "teamABowlers", appState.setup.teamABowlers)}
        ${textarea("Team B players", "teamBPlayers", appState.setup.teamBPlayers)}
        ${textarea("Team B bowlers", "teamBBowlers", appState.setup.teamBBowlers)}
      </div>

      <button class="btn primary full" data-action="create">Create match</button>
    </section>

    ${appState.error ? `<div class="toast">${escapeHtml(appState.error)}</div>` : ""}
    ${renderFooter()}
  </section>
`;

const renderMiniTeam = (team, active) => `
  <div class="mini-team ${active ? "active" : ""}">
    <span>${escapeHtml(team.name)}</span>
    <strong>${team.runs}/${team.wickets}</strong>
    <small>${ballsToOvers(team.legalBalls)} ov</small>
  </div>
`;

const renderScoreHeader = (match) => {
  const batting = getBattingTeam(match);
  const target = getTarget(match);
  const ballsLeft = Math.max(0, totalBalls(match) - batting.legalBalls);
  const runsNeeded = target ? Math.max(0, target - batting.runs) : null;

  return `
    <section class="score-hero">
      <div class="teams-strip">
        ${match.teams.map((team, index) => renderMiniTeam(team, index === match.innings - 1)).join("")}
      </div>
      <div class="score-main">
        <div>
          <span class="eyebrow">${match.status === "complete" ? "Result" : `Innings ${match.innings}`}</span>
          <h2>${escapeHtml(batting.name)}</h2>
        </div>
        <div class="score-number">
          ${batting.runs}<span>/${batting.wickets}</span>
        </div>
      </div>
      <div class="score-meta">
        <span>${ballsToOvers(batting.legalBalls)} overs</span>
        <span>RR ${runRate(batting.runs, batting.legalBalls)}</span>
        <span>Extras ${batting.extras.total}</span>
      </div>
      ${target ? `
        <div class="chase-card">
          ${runsNeeded > 0 && match.status !== "complete"
            ? `<strong>Need ${runsNeeded}</strong><span>${ballsLeft} balls left</span>`
            : `<strong>${escapeHtml(match.result || "Target chased")}</strong><span>Match state</span>`}
        </div>
      ` : `
        <div class="chase-card">
          <strong>Target ${batting.runs + 1}</strong><span>after first innings</span>
        </div>
      `}
    </section>
  `;
};

const renderCurrentPlayers = (match) => {
  const batting = getBattingTeam(match);
  const bowling = getBowlingTeam(match);
  const striker = batting.players[batting.striker];
  const nonStriker = batting.players[batting.nonStriker];
  const bowler = batting.currentBowler === null ? null : bowling.bowlers[batting.currentBowler];
  return `
    <section class="live-people">
      <div>
        <span>Striker</span>
        <strong>${escapeHtml(striker ? striker.name : "-")}</strong>
        <small>${striker ? `${striker.runs} (${striker.balls})` : "-"}</small>
      </div>
      <div>
        <span>Non-striker</span>
        <strong>${escapeHtml(nonStriker ? nonStriker.name : "-")}</strong>
        <small>${nonStriker ? `${nonStriker.runs} (${nonStriker.balls})` : "-"}</small>
      </div>
      <div>
        <span>Bowler</span>
        <strong>${escapeHtml(bowler ? bowler.name : "Select")}</strong>
        <small>${bowler ? `${ballsToOvers(bowler.balls)} - ${bowler.runs}/${bowler.wickets}` : "-"}</small>
      </div>
    </section>
  `;
};

const renderCurrentOver = (match) => {
  const batting = getBattingTeam(match);
  const balls = currentOverBalls(batting);
  const activeOver = Math.floor(batting.legalBalls / 6) + 1;
  return `
    <section class="panel compact">
      <div class="section-title">
        <span>Over ${activeOver}</span>
        <small>${balls.length} event${balls.length === 1 ? "" : "s"}</small>
      </div>
      <div class="ball-row">
        ${balls.length ? balls.map((ball) => `
          <span class="ball ${deliveryClass(ball)}">${escapeHtml(deliveryText(ball))}</span>
        `).join("") : `<span class="empty-state">No balls yet</span>`}
      </div>
    </section>
  `;
};

const renderBowlerPicker = (match) => {
  const batting = getBattingTeam(match);
  const bowling = getBowlingTeam(match);
  if (!appState.isOwner || !match.needsBowler || match.status === "complete") return "";
  return `
    <section class="panel compact bowler-picker">
      <div class="section-title">
        <span>${match.innings === 2 && batting.legalBalls === 0 ? "Start chase" : "Next over"}</span>
        <small>Select bowler</small>
      </div>
      <div class="bowler-grid">
        ${bowling.bowlers.map((bowler, index) => `
          <button class="choice-card" data-bowler="${index}">
            <strong>${escapeHtml(bowler.name)}</strong>
            <span>${ballsToOvers(bowler.balls)} ov | ${bowler.runs}/${bowler.wickets}</span>
          </button>
        `).join("")}
      </div>
    </section>
  `;
};

const renderScoringControls = (match) => {
  if (!appState.isOwner || match.status === "complete") return "";
  if (match.needsBowler) return "";
  const runButtons = [0, 1, 2, 3, 4, 6].map((run) => `
    <button class="run-btn ${appState.pendingRuns === run ? "active" : ""}" data-run="${run}">${run === 0 ? "Dot" : run}</button>
  `).join("");

  const extras = [
    ["none", "None"],
    ["wide", "Wide"],
    ["noBall", "No ball"],
    ["bye", "Bye"],
    ["legBye", "Leg bye"],
  ].map(([key, label]) => `
    <button class="${appState.pendingExtra === key ? "active" : ""}" data-extra="${key}">${label}</button>
  `).join("");

  return `
    <section class="panel scoring-panel">
      <div class="section-title">
        <span>Score ball</span>
        <small>${appState.saving ? "Saving" : "Ready"}</small>
      </div>
      <div class="run-grid">${runButtons}</div>
      <div class="segmented extras">${extras}</div>
      <div class="action-row">
        <button class="btn danger" data-action="wicket">Wicket</button>
        <button class="btn primary" data-action="addBall">Add ball</button>
        <button class="btn ghost" data-action="undo" ${appState.lastSnapshot ? "" : "disabled"}>Undo</button>
      </div>
    </section>
  `;
};

const renderViewerNotice = () => {
  if (appState.isOwner) return "";
  return `
    <section class="panel compact viewer-note">
      <strong>Viewer mode</strong>
      <span>Scores update live when the scorer adds a ball.</span>
    </section>
  `;
};

const renderLiveTab = (match) => `
  ${renderScoreHeader(match)}
  ${match.status === "complete" ? `<section class="result-banner">${escapeHtml(match.result)}</section>` : ""}
  ${renderCurrentPlayers(match)}
  ${renderCurrentOver(match)}
  ${renderBowlerPicker(match)}
  ${renderScoringControls(match)}
  ${renderViewerNotice()}
`;

const renderBattingRows = (team) => team.players.map((player, index) => `
  <tr class="${index === team.striker ? "highlight" : ""}">
    <td>${escapeHtml(player.name)}${player.out ? "" : "*"}</td>
    <td>${player.runs}</td>
    <td>${player.balls}</td>
    <td>${player.fours}</td>
    <td>${player.sixes}</td>
    <td>${strikeRate(player.runs, player.balls)}</td>
  </tr>
`).join("");

const renderBowlingRows = (team) => team.bowlers.map((bowler) => `
  <tr>
    <td>${escapeHtml(bowler.name)}</td>
    <td>${ballsToOvers(bowler.balls)}</td>
    <td>${bowler.runs}</td>
    <td>${bowler.wickets}</td>
    <td>${economy(bowler.runs, bowler.balls)}</td>
  </tr>
`).join("");

const renderScorecardForTeam = (match, inningsIndex) => {
  const batting = match.teams[inningsIndex];
  const bowling = match.teams[inningsIndex === 0 ? 1 : 0];
  if (!batting) return "";
  return `
    <section class="panel scorecard-block">
      <div class="section-title">
        <span>${escapeHtml(batting.name)}</span>
        <small>${batting.runs}/${batting.wickets} (${ballsToOvers(batting.legalBalls)})</small>
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Batter</th><th>R</th><th>B</th><th>4s</th><th>6s</th><th>SR</th></tr></thead>
          <tbody>${renderBattingRows(batting)}</tbody>
        </table>
      </div>
      <div class="extras-line">
        Extras ${batting.extras.total}
        <span>Wd ${batting.extras.wides}</span>
        <span>Nb ${batting.extras.noBalls}</span>
        <span>B ${batting.extras.byes}</span>
        <span>Lb ${batting.extras.legByes}</span>
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Bowler</th><th>O</th><th>R</th><th>W</th><th>Eco</th></tr></thead>
          <tbody>${renderBowlingRows(bowling)}</tbody>
        </table>
      </div>
    </section>
  `;
};

const renderScorecardTab = (match) => `
  ${renderScorecardForTeam(match, 0)}
  ${match.innings === 2 || match.teams[1].legalBalls || match.status === "complete" ? renderScorecardForTeam(match, 1) : ""}
`;

const renderOversTab = (match) => match.teams.map((team, index) => {
  const groups = groupOvers(team);
  const overs = Object.keys(groups);
  return `
    <section class="panel scorecard-block">
      <div class="section-title">
        <span>${index + 1}. ${escapeHtml(team.name)}</span>
        <small>${overs.length} over group${overs.length === 1 ? "" : "s"}</small>
      </div>
      ${overs.length ? overs.map((over) => {
        const balls = groups[over];
        const runs = balls.reduce((sum, ball) => sum + ball.teamRuns, 0);
        const wickets = balls.filter((ball) => ball.wicket).length;
        return `
          <div class="over-card">
            <div>
              <strong>Over ${over}</strong>
              <span>${runs} run${runs === 1 ? "" : "s"}${wickets ? `, ${wickets} wicket${wickets === 1 ? "" : "s"}` : ""}</span>
            </div>
            <div class="ball-row">
              ${balls.map((ball) => `<span class="ball ${deliveryClass(ball)}">${escapeHtml(deliveryText(ball))}</span>`).join("")}
            </div>
          </div>
        `;
      }).join("") : `<span class="empty-state">No over history yet</span>`}
    </section>
  `;
}).join("");

const renderTabs = () => {
  const tabs = [
    ["live", "Live"],
    ["scorecard", "Scorecard"],
    ["overs", "Overs"],
  ];
  return `
    <nav class="tabs">
      ${tabs.map(([id, label]) => `
        <button class="${appState.tab === id ? "active" : ""}" data-tab="${id}">${label}</button>
      `).join("")}
    </nav>
  `;
};

const renderMatch = () => {
  const match = appState.match;
  const body = appState.tab === "scorecard"
    ? renderScorecardTab(match)
    : appState.tab === "overs"
      ? renderOversTab(match)
      : renderLiveTab(match);

  return `
    <section class="shell match-shell">
      <header class="topbar">
        <div class="brand">
        <img src="./assets/icon.svg" alt="" />
        <div>
          <strong>The Bengaluru Donors Gully Cricket</strong>
          <span>${appState.isOwner ? "Scorer" : "Viewer"}</span>
        </div>
      </div>
        <div class="header-actions">
          <button class="code-pill" data-action="copy">${escapeHtml(match.code)}</button>
          <button class="icon-btn" data-action="leave" aria-label="Leave match">Exit</button>
        </div>
      </header>
      ${renderTabs()}
      <div class="tab-body">${body}</div>
      ${appState.error ? `<div class="toast">${escapeHtml(appState.error)}</div>` : ""}
      ${renderFooter()}
    </section>
  `;
};

const syncSetupFromDom = () => {
  const ids = [
    "teamA",
    "teamB",
    "overs",
    "wickets",
    "teamAPlayers",
    "teamABowlers",
    "teamBPlayers",
    "teamBBowlers",
  ];
  ids.forEach((id) => {
    const node = el(id);
    if (node) appState.setup[id] = node.value;
  });
};

const bindHome = () => {
  document.querySelectorAll("[data-bat-first]").forEach((button) => {
    button.addEventListener("click", () => {
      syncSetupFromDom();
      appState.setup.battingFirst = button.dataset.batFirst;
      render();
    });
  });

  const joinInput = el("joinCode");
  if (joinInput) {
    joinInput.addEventListener("input", () => {
      appState.joinCode = joinInput.value.toUpperCase();
      joinInput.value = appState.joinCode;
    });
    joinInput.addEventListener("keydown", (event) => {
      if (event.key === "Enter") subscribeToMatch(appState.joinCode);
    });
  }

  const createBtn = document.querySelector("[data-action='create']");
  if (createBtn) {
    createBtn.addEventListener("click", () => {
      syncSetupFromDom();
      createMatch();
    });
  }

  const joinBtn = document.querySelector("[data-action='join']");
  if (joinBtn) {
    joinBtn.addEventListener("click", () => subscribeToMatch(appState.joinCode));
  }
};

const bindMatch = () => {
  document.querySelectorAll("[data-tab]").forEach((button) => {
    button.addEventListener("click", () => {
      appState.tab = button.dataset.tab;
      render();
    });
  });

  document.querySelectorAll("[data-run]").forEach((button) => {
    button.addEventListener("click", () => {
      appState.pendingRuns = Number(button.dataset.run);
      render();
    });
  });

  document.querySelectorAll("[data-extra]").forEach((button) => {
    button.addEventListener("click", () => {
      appState.pendingExtra = button.dataset.extra;
      render();
    });
  });

  document.querySelectorAll("[data-bowler]").forEach((button) => {
    button.addEventListener("click", () => chooseBowler(button.dataset.bowler));
  });

  document.querySelectorAll("[data-action]").forEach((button) => {
    const action = button.dataset.action;
    if (action === "addBall") button.addEventListener("click", () => score(false));
    if (action === "wicket") button.addEventListener("click", () => score(true));
    if (action === "undo") button.addEventListener("click", undo);
    if (action === "copy") button.addEventListener("click", copyCode);
    if (action === "leave") button.addEventListener("click", leaveMatch);
  });
};

function render() {
  const root = el("app");
  root.innerHTML = appState.match ? renderMatch() : renderHome();
  if (appState.match) bindMatch();
  else bindHome();
}

const startFirebase = async () => {
  if (!firebaseLooksConfigured()) {
    appState.localMode = true;
    render();
    return;
  }

  try {
    const appModule = await import(`${FIREBASE_CDN}/firebase-app.js`);
    const authModule = await import(`${FIREBASE_CDN}/firebase-auth.js`);
    const firestoreModule = await import(`${FIREBASE_CDN}/firebase-firestore.js`);

    const app = appModule.initializeApp(firebaseConfig);
    appState.auth = authModule.getAuth(app);
    appState.db = firestoreModule.getFirestore(app);
    appState.firestore = firestoreModule;

    await authModule.signInAnonymously(appState.auth);
    appState.user = appState.auth.currentUser;
    appState.firebaseReady = true;
    appState.localMode = false;
  } catch (error) {
    appState.firebaseError = error.message || "Firebase could not start.";
    appState.localMode = true;
    appState.error = "Firebase failed. Demo mode is active.";
  }
  render();
};

render();
startFirebase();

if ("serviceWorker" in navigator && window.location.protocol !== "file:") {
  navigator.serviceWorker.register("./service-worker.js").catch(() => {});
}
