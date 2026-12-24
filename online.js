// Login, saved rounds and rounds played together. The app works without this: scores wait on the phone until they can be sent.
// supabase.js is the official @supabase/supabase-js 2.121.0, kept here so the app still opens with no signal.
// This key is meant to be public. The database rules (supabase/migrations) decide who can see what.
const client = window.supabase?.createClient("https://czmlzkigzgcrdfbsujln.supabase.co",
  "sb_publishable_lFFOT5zpctfwzyWhUp5mCA_PgFAwdP4", { auth: { flowType: "pkce" } });

const read = (name, empty) => JSON.parse(localStorage.getItem(name)) ?? empty;
const write = (name, value) => localStorage.setItem(name, JSON.stringify(value));
// Kept on the phone:
//   rounds  finished rounds played alone, waiting to be sent
//   edits   scores in a shared round waiting to be sent: { "card id:hole": { strokes, at } }
//   cards   a copy of every card you can see online: yours, and those of people you've played with
//   clubs   a copy of your clubs online: { "club name": carry in yards }
//   clubEdits  changes to your clubs waiting to be sent, null for one taken out
//   me      your user id, so a shared round still shows when there's no signal to check your login
export let user = null, ready = false;
let changed = () => {}, channel, watching;

export const waiting = () => read("rounds", []);
const mine = c => c.user_id === read("me", null);
function cards() {
  const edits = read("edits", {});
  return read("cards", []).map(c => {
    const scores = { ...c.scores };
    for (const [key, { strokes }] of Object.entries(edits)) {
      const [id, hole] = key.split(":");
      if (id === c.id) if (strokes) scores[hole] = strokes; else delete scores[hole];
    }
    return { course: "west-end", ...c, scores }; // a copy saved before there were other courses has no course
  });
}
const others = (all, card) => card.game_id ? all.filter(c => c.game_id === card.game_id && c.id !== card.id) : [];

// The shared round you're in now, or null.
export function live() {
  const all = cards(), card = all.find(c => mine(c) && c.game_id && !c.finished);
  return card ? { mine: card, code: card.code, cards: [card, ...others(all, card).sort((a, b) => a.name.localeCompare(b.name))] } : null;
}
export function pastRounds() {
  const all = cards(), done = all.filter(c => mine(c) && c.finished), ids = new Set(done.map(r => r.id));
  return [...done.map(r => ({ ...r, others: others(all, r) })),
    ...waiting().filter(r => !ids.has(r.id)).map(r => ({ course: "west-end", ...r, others: [], waiting: true }))].sort((a, b) => b.date - a.date);
}

const bag = (saved, edits) => Object.fromEntries(Object.entries({ ...saved, ...edits }).filter(([, carry]) => carry));
// Longest first: [["Driver", 230], …]
export const clubs = () => Object.entries(bag(read("clubs", {}), read("clubEdits", {}))).sort((a, b) => b[1] - a[1]);

const check = ({ data, error }) => { if (error) throw error; return data; };
async function send() {
  if (!client) return;
  const { data: { session } } = await client.auth.getSession();
  user = session?.user ?? null;
  if (!user) return;
  const me = user.id;

  const rounds = waiting().map(r => ({ id: crypto.randomUUID(), ...r })); // rounds from before logins had no id
  if (rounds.length) {
    write("rounds", rounds);
    check(await client.from("rounds").upsert(
      rounds.map(r => ({ id: r.id, played_at: new Date(r.date).toISOString(), course: r.course ?? "west-end", tees: r.tees, scores: r.scores })),
      { onConflict: "id", ignoreDuplicates: true }));
  }
  for (const [key, edit] of Object.entries(read("edits", {}))) {
    const [card, hole] = key.split(":");
    const { error } = await client.rpc("set_score", { card, hole: +hole, strokes: edit.strokes, age_ms: Date.now() - edit.at });
    if (error && error.code !== "P0001") throw error; // P0001 is our own "no": that card is finished, so drop it
    const edits = read("edits", {});
    if (edits[key]?.at === edit.at) { delete edits[key]; write("edits", edits); } // unless it was changed again meanwhile
  }
  const edits = read("clubEdits", {});
  let saved = check(await client.from("bags").select("clubs").maybeSingle())?.clubs ?? {};
  if (Object.keys(edits).length) check(await client.from("bags").upsert({ user_id: me, clubs: saved = bag(saved, edits) }));
  if (user?.id !== me) return;
  write("clubs", saved);
  write("clubEdits", Object.fromEntries(Object.entries(read("clubEdits", {})).filter(([name, carry]) => edits[name] !== carry))); // keep any made meanwhile
  // shortcut: the server gives 1,000 cards at most, load in pages if anyone ever gets near that
  const rows = check(await client.from("rounds").select("id, user_id, name, played_at, course, tees, scores, entered, finished, game_id, games(code)")
    .order("played_at", { ascending: false }));
  if (user?.id !== me) return;
  write("me", me);
  write("cards", rows.map(({ played_at, games, ...r }) => ({ ...r, date: Date.parse(played_at), code: games?.code })));
  const online = new Set(rows.map(r => r.id)); // only let go of a round once we've seen it come back
  write("rounds", waiting().filter(r => !online.has(r.id)));
  watch(live()?.mine.game_id);
}
// Hear about it when anyone in the round changes a score.
function watch(game) {
  if (game === watching) return;
  if (channel) client.removeChannel(channel);
  watching = game;
  channel = game && client.channel("game-" + game)
    .on("postgres_changes", { event: "*", schema: "public", table: "rounds", filter: "game_id=eq." + game }, () => sync())
    .subscribe(status => { if (status === "SUBSCRIBED") sync(); }); // also catches up after losing signal
}
let queue = Promise.resolve(), next = null;
// One at a time, and calls that arrive while one is waiting share it. Gives true if everything is up to date.
export const sync = () => next ??= queue = queue.then(() => { next = null; return send(); })
  .then(() => true, e => { console.warn("Not up to date yet:", e.message); return false; })
  .then(ok => { changed(); return ok; });

export const keep = round => write("rounds", [{ id: crypto.randomUUID(), ...round }, ...waiting()]);
export function setScore(card, hole, strokes) {
  write("edits", { ...read("edits", {}), [`${card}:${hole}`]: { strokes, at: Date.now() } });
  sync();
}
export function setClub(name, carry) {
  write("clubEdits", { ...read("clubEdits", {}), [name]: carry });
  sync();
}
// These need signal, and throw if it doesn't work.
export async function startGame(tees, scores, course) { check(await client.rpc("start_game", { tees, scores, course })); await sync(); }
export async function joinGame(code, tees, scores, course) { check(await client.rpc("join_game", { code, tees, scores, course })); await sync(); }
export async function setTees(tees) { check(await client.from("rounds").update({ tees }).eq("id", live().mine.id)); await sync(); }
export async function finishGame() {
  if (!await sync() || Object.keys(read("edits", {})).length) throw Error("Scores not sent yet");
  check(await client.from("rounds").update({ finished: true }).eq("id", live().mine.id));
  await sync();
}
export async function remove(round) {
  if (!round.waiting) check(await client.from("rounds").delete().eq("id", round.id));
  write("rounds", waiting().filter(r => r.id !== round.id));
  write("cards", read("cards", []).filter(r => r.id !== round.id));
  await sync();
}

export const signIn = () => client.auth.signInWithOAuth({ provider: "google", options: { redirectTo: location.origin + location.pathname } });
export async function signOut() {
  await client.auth.signOut({ scope: "local" });
  watch();
  for (const name of ["cards", "edits", "clubs", "clubEdits", "me"]) localStorage.removeItem(name);
  changed();
}

export function start(callback) {
  changed = callback;
  changed();
  client?.auth.onAuthStateChange((event, session) => {
    user = session?.user ?? null;
    ready = true;
    if (event !== "SIGNED_OUT") setTimeout(sync); // Supabase must finish this callback first
  });
  addEventListener("online", sync);
  addEventListener("visibilitychange", () => { if (!document.hidden) sync(); });
}
