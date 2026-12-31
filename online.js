// Login, saved rounds and rounds played together. The app works without this: scores wait on the phone until they can be sent.
// supabase.js is the official @supabase/supabase-js 2.121.0, kept here so the app still opens with no signal.
import { SERVER, KEY, log } from "./log.js";
const client = window.supabase?.createClient(SERVER, KEY, { auth: { flowType: "pkce" } });

const read = (name, empty) => JSON.parse(localStorage.getItem(name)) ?? empty;
const write = (name, value) => localStorage.setItem(name, JSON.stringify(value));
// Kept on the phone:
//   rounds  finished rounds played alone, waiting to be sent
//   edits   scores in a shared round waiting to be sent: { "card id:hole": { strokes, at } }
//   cards   a copy of every card you can see online: yours, and those of people you've played with
//   clubs   a copy of your clubs online: { "club name": carry in yards }
//   notes   a copy of what else you've told the app: { "handicap": 14.2, "home": "outlane", "miss 7 iron": "right", "shots 7 iron": [158, 163] }
//   clubEdits, noteEdits  changes to those waiting to be sent, null for one taken out
//   friends a copy of your friend code, friends, asks and rounds you're asked into: { code, hide, findable, list: [{ id, name, state }], invites: [{ game, code, course, name }] }
//   me      your user id, so a shared round still shows when there's no signal to check your login
export let user = null, ready = false;
let changed = () => {}, handicap = () => null, channel, watching;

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

const bag = (saved, edits) => Object.fromEntries(Object.entries({ ...saved, ...edits }).filter(([, value]) => value !== null));
// Longest first: [["Driver", 230], …]
export const clubs = () => Object.entries(bag(read("clubs", {}), read("clubEdits", {}))).sort((a, b) => b[1] - a[1]);
export const notes = () => bag(read("notes", {}), read("noteEdits", {}));

// Past rounds hardly change, so the full list is only asked for when you open the app, start or join a round, or every 5 minutes outside one.
// While you play, only the round you're in is.
let listed = { at: 0 }; // when we last asked for the full list, and for whom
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
      rounds.map(r => ({ id: r.id, played_at: new Date(r.date).toISOString(), course: r.course ?? "west-end", tees: r.tees, scores: r.scores,
        handicap: r.handicap ?? null, stats: r.stats ?? {}, hidden: r.hidden ?? false })),
      { onConflict: "id", ignoreDuplicates: true }));
  }
  for (const [key, edit] of Object.entries(read("edits", {}))) {
    const [card, hole] = key.split(":");
    const { error } = await client.rpc("set_score", { card, hole: +hole, strokes: edit.strokes, age_ms: Date.now() - edit.at });
    if (error && error.code !== "P0001") throw error; // P0001 is our own "no": that card is finished, so drop it
    const edits = read("edits", {});
    if (edits[key]?.at === edit.at) { delete edits[key]; write("edits", edits); } // unless it was changed again meanwhile
  }
  const edits = { clubs: read("clubEdits", {}), notes: read("noteEdits", {}) };
  const row = check(await client.from("bags").select("clubs, notes").maybeSingle());
  const saved = { clubs: bag(row?.clubs, edits.clubs), notes: bag(row?.notes, edits.notes) };
  if (Object.keys({ ...edits.clubs, ...edits.notes }).length) check(await client.from("bags").upsert({ user_id: me, ...saved }));
  if (user?.id !== me) return;
  for (const [kind, name] of [["clubs", "clubEdits"], ["notes", "noteEdits"]]) {
    write(kind, saved[kind]);
    write(name, Object.fromEntries(Object.entries(read(name, {})).filter(([k, v]) => JSON.stringify(edits[kind][k]) !== JSON.stringify(v)))); // keep any made meanwhile
  }
  const game = live()?.mine.game_id, before = listed;
  const all = rounds.length || listed.me !== me || !game && Date.now() - listed.at > 300e3;
  if (all || game) {
    if (all) listed = { me, at: Date.now() }; // before asking, so a round started meanwhile still gets a fresh list
    const query = client.from("rounds").select("id, user_id, name, played_at, course, tees, scores, entered, finished, game_id, handicap, stats, hidden, games(code)");
    // shortcut: the server gives 1,000 cards at most, load in pages if anyone ever gets near that
    const { data: rows, error } = await (all ? query.order("played_at", { ascending: false }) : query.eq("game_id", game));
    if (error) { if (all) listed = before; throw error; }
    if (user?.id !== me) return;
    write("me", me);
    write("cards", [...rows.map(({ played_at, games, ...r }) => ({ ...r, date: Date.parse(played_at), code: games?.code })), ...(all ? [] : read("cards", []).filter(c => c.game_id !== game))]);
    const online = new Set(rows.map(r => r.id)); // only let go of a round once we've seen it come back
    write("rounds", waiting().filter(r => !online.has(r.id)));
    if (all) await getFriends().catch(e => log("sync", e)); // scores matter more, so this can't stop them
  }
  watch(live()?.mine.game_id);
  const card = live()?.mine, now = handicap(); // friends' phones need it to work out your points
  if (!card || (card.handicap ?? null) === now) return;
  check(await client.from("rounds").update({ handicap: now }).eq("id", card.id));
  write("cards", read("cards", []).map(c => c.id === card.id ? { ...c, handicap: now } : c));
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
  .then(() => true, e => { console.warn("Not up to date yet:", e.message); log("sync", e); return false; })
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
export function setNote(name, value) {
  write("noteEdits", { ...read("noteEdits", {}), [name]: value });
  sync();
}
export const friends = () => read("friends", null);
// Everyone you've shared a round with who isn't on your friends list yet: [{ id, name }]
export function playedWith() {
  const known = new Set([read("me", null), ...(friends()?.list ?? []).map(f => f.id)]);
  // Cards are newest first, so going backwards keeps their latest name.
  return [...new Map(read("cards", []).filter(c => !known.has(c.user_id)).reverse().map(c => [c.user_id, { id: c.user_id, name: c.name }])).values()];
}
// These need signal, and throw if it doesn't work.
export async function getFriends() {
  const me = user?.id, list = check(await client.rpc("my_friends"));
  if (user?.id === me) write("friends", list);
}
export async function askFriend(who) { check(await client.rpc("ask_friend", who)); await getFriends(); } // { code } or { person }
export async function answerFriend(person, yes) { check(await client.rpc("answer_friend", { person, yes })); await getFriends(); }
export async function inviteFriends(people) { check(await client.rpc("invite_friends", { game: live().mine.game_id, people })); }
export async function declineInvite(game) { check(await client.rpc("decline_invite", { game })); await getFriends(); }
export const findPeople = async looking => check(await client.rpc("find_people", { looking })); // [{ id, name }]
export async function letFind(findable) { check(await client.rpc("let_find", { findable })); await getFriends(); }
export async function hideAll(hide) { check(await client.rpc("hide_rounds", { hide })); await getFriends(); }
export async function hideRound(id, hidden) {
  check(await client.from("rounds").update({ hidden }).eq("id", id));
  write("cards", read("cards", []).map(c => c.id === id ? { ...c, hidden } : c));
}
// Puts right a finished round of yours. change is { tees } or { scores, stats }.
export async function editRound(id, change) {
  await sync(); // a round still on this phone may be on its way
  const fix = list => list.map(r => r.id === id ? { ...r, ...change } : r);
  if (waiting().some(r => r.id === id)) return write("rounds", fix(waiting()));
  check(await client.from("rounds").update(change).eq("id", id));
  write("cards", fix(read("cards", [])));
}
const dated = ({ played_at, ...r }) => ({ ...r, date: Date.parse(played_at) });
export const friendRounds = async person => check(await client.rpc("friend_rounds", { person })).map(dated);
// { playing, rounds }: what friends are playing now, and their newest finished rounds
export async function friendsFeed() {
  const { playing, rounds } = check(await client.rpc("friends_feed"));
  return { playing: playing.map(dated), rounds: rounds.map(dated) };
}
export async function startGame(tees, scores, course, hidden) { check(await client.rpc("start_game", { tees, scores, course, hidden })); listed = { at: 0 }; await sync(); }
export async function joinGame(code, tees, scores, course, hidden) { check(await client.rpc("join_game", { code, tees, scores, course, hidden })); listed = { at: 0 }; await sync(); }
export async function setTees(tees) { check(await client.from("rounds").update({ tees }).eq("id", live().mine.id)); await sync(); }
export async function finishGame(stats) {
  if (!await sync() || Object.keys(read("edits", {})).length) throw Error("Scores not sent yet");
  check(await client.from("rounds").update({ finished: true, stats }).eq("id", live().mine.id));
  await sync();
}
export async function remove(round) {
  if (!round.waiting) check(await client.from("rounds").delete().eq("id", round.id));
  write("rounds", waiting().filter(r => r.id !== round.id));
  write("cards", read("cards", []).filter(r => r.id !== round.id));
  await sync();
}

export const signIn = () => client.auth.signInWithOAuth({ provider: "google", options: { redirectTo: location.origin + location.pathname } });
// The same email always gets you the same account, whether you use a code or Google.
export const sendCode = email => client.auth.signInWithOtp({ email });
export const useCode = (email, token) => client.auth.verifyOtp({ email, token, type: "email" });
export const setName = name => client.auth.updateUser({ data: { full_name: name } }); // Google gives us this, an email doesn't
export async function signOut() {
  await client.auth.signOut({ scope: "local" });
  watch();
  listed = { at: 0 };
  for (const name of ["cards", "edits", "clubs", "clubEdits", "notes", "noteEdits", "friends", "me"]) localStorage.removeItem(name);
  changed();
}

export function start(callback, myHandicap) {
  changed = callback;
  handicap = myHandicap;
  changed();
  client?.auth.onAuthStateChange((event, session) => {
    user = session?.user ?? null;
    ready = true;
    if (event !== "SIGNED_OUT") setTimeout(sync); // Supabase must finish this callback first
  });
  addEventListener("online", sync);
  addEventListener("visibilitychange", () => { if (!document.hidden) sync(); });
}
