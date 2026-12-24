// Login and saved rounds. The app works without this: finished rounds wait on the phone until they can be sent.
// supabase.js is the official @supabase/supabase-js 2.121.0, kept here so the app still opens with no signal.
// This key is meant to be public. The database rules (supabase/migrations) decide who can see what.
const client = window.supabase?.createClient("https://czmlzkigzgcrdfbsujln.supabase.co",
  "sb_publishable_lFFOT5zpctfwzyWhUp5mCA_PgFAwdP4", { auth: { flowType: "pkce" } });

const read = name => JSON.parse(localStorage.getItem(name)) ?? [];
const write = (name, list) => localStorage.setItem(name, JSON.stringify(list));
// "rounds" are waiting to be sent. "savedRounds" is this phone's copy of the ones already online.
export let user = null;
export const waiting = () => read("rounds");
export function pastRounds() {
  const online = read("savedRounds"), ids = new Set(online.map(r => r.id));
  return [...online, ...waiting().filter(r => !ids.has(r.id)).map(r => ({ ...r, waiting: true }))].sort((a, b) => b.date - a.date);
}
export const keep = round => write("rounds", [{ id: crypto.randomUUID(), ...round }, ...waiting()]);

async function send() {
  const me = user?.id;
  if (!me) return;
  const rounds = waiting().map(r => ({ id: crypto.randomUUID(), ...r })); // rounds from before logins had no id
  if (rounds.length) {
    write("rounds", rounds);
    const { error } = await client.from("rounds").upsert(
      rounds.map(r => ({ id: r.id, played_at: new Date(r.date).toISOString(), tees: r.tees, scores: r.scores })),
      { onConflict: "id", ignoreDuplicates: true });
    if (error) throw error;
  }
  const { data, error } = await client.from("rounds").select("id, played_at, tees, scores").order("played_at", { ascending: false });
  if (error) throw error;
  if (user?.id !== me) return;
  write("savedRounds", data.map(r => ({ id: r.id, date: Date.parse(r.played_at), tees: r.tees, scores: r.scores })));
  const online = new Set(data.map(r => r.id)); // only let go of a round once we've seen it come back
  write("rounds", waiting().filter(r => !online.has(r.id)));
}
let queue = Promise.resolve(true);
// One at a time. Gives true if everything is up to date.
export const sync = () => queue = queue.then(send).then(() => true, e => { console.warn("Rounds not sent yet:", e.message); return false; });

export async function remove(round) {
  if (!round.waiting) {
    const { error } = await client.from("rounds").delete().eq("id", round.id);
    if (error) throw error;
  }
  for (const name of ["rounds", "savedRounds"]) write(name, read(name).filter(r => r.id !== round.id));
}

export const signIn = () => client.auth.signInWithOAuth({ provider: "google", options: { redirectTo: location.origin + location.pathname } });
export async function signOut() {
  await client.auth.signOut({ scope: "local" });
  localStorage.removeItem("savedRounds");
}

export function start(changed) {
  const update = () => sync().then(changed);
  client?.auth.onAuthStateChange((event, session) => {
    user = session?.user ?? null;
    changed();
    if (event === "INITIAL_SESSION" || event === "SIGNED_IN") setTimeout(update); // Supabase must finish this callback first
  });
  addEventListener("online", update);
}
