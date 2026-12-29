// Notes problems on the phone and sends them to the logs table, so they can be found without anyone reporting them.
// Never pass in a location, email, name or score. It loads first and on its own, so it can report the rest of the app not starting.
export const SERVER = "https://czmlzkigzgcrdfbsujln.supabase.co";
// This key is meant to be public. The database rules (supabase/migrations) decide who can see what.
export const KEY = "sb_publishable_lFFOT5zpctfwzyWhUp5mCA_PgFAwdP4";

const waiting = () => JSON.parse(localStorage.getItem("logs")) ?? [];
const keep = logs => localStorage.setItem("logs", JSON.stringify(logs));
// Emails, and anything after a ? in an address (it can hold a sign-in code), are taken out.
const clean = text => text.replace(/[^\s"'<>]+@[^\s"'<>]+/g, "[email]").replace(/(https?:\/\/[^\s?#]+)[?#]\S*/g, "$1");
// The first few places in our code, like "index.html:512:9 < online.js:80:3".
const where = stack => (stack?.match(/https?:\/\/[^\s)]+:\d+:\d+/g) ?? []).slice(0, 4)
  .map(at => at.replace(/[?#].*?(?=:\d+:\d+$)/, "").replace(/.*\//, "").replace(/^:/, "index.html:")).join(" < ");

const noted = new Set(); // the same problem is only noted once each time the app is open
// kind is crash, start, sync, sign-in, action or map. problem is an error or a message.
export function log(kind, problem) {
  try {
    const { name, message = String(problem), code, status, stack } = problem ?? {};
    const text = clean([name, message, code ?? status, where(stack)].filter(Boolean).join(" | ")).slice(0, 500);
    const logs = waiting();
    if (noted.has(kind + text) || logs.length >= 50) return;
    noted.add(kind + text);
    let phone = localStorage.getItem("phone"); // a random id, not linked to an account
    if (!phone) localStorage.setItem("phone", phone = crypto.randomUUID());
    keep([...logs, { at: new Date().toISOString(), env: location.hostname === "heyimgary.github.io" ? "prod" : "dev", phone, kind, message: text,
      version: new Date(document.lastModified).toISOString(), // when this copy of the app was published
      browser: navigator.userAgent.slice(0, 200) }]);
    sendLogs();
  } catch {} // logging must never break the app
}
let sending = false;
export async function sendLogs() {
  let sent = false;
  try {
    const logs = waiting();
    if (sending || !logs.length) return;
    sending = true;
    const { ok, status } = await fetch(SERVER + "/rest/v1/logs", { method: "POST", headers: { apikey: KEY, "Content-Type": "application/json" }, body: JSON.stringify(logs) });
    sent = ok || status >= 400 && status < 500 && status !== 429; // one the database won't take would block the rest for ever
    if (sent) keep(waiting().slice(logs.length));
  } catch {} // no signal: they wait on the phone
  sending = false;
  if (sent) sendLogs(); // any noted meanwhile
}

addEventListener("error", e => log("crash", e.error ?? e.message));
addEventListener("unhandledrejection", e => log("crash", e.reason));
addEventListener("online", sendLogs);
// Google only says its daily limit is used up in the console.
for (const level of ["warn", "error"]) {
  const say = console[level];
  console[level] = (...all) => { say.apply(console, all); if (/^(Google )?Maps /.test(all[0])) log("map", all[0]); };
}
sendLogs();
