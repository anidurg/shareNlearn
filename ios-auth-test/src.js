import { handleAuthCallback, acceptInvite, login, logout, getUser } from "@netlify/identity";
const $ = id => document.getElementById(id);
const status = $("status"), form = $("auth"), password = $("password");
let invite;
let sessionGeneration = 0;
const panel = document.createElement("section");
panel.hidden = true;
panel.style.cssText = "max-width:720px;margin:2rem 0;padding:1.25rem;border:1px solid #aaa;border-radius:12px;font-family:system-ui";
panel.innerHTML = '<h2>Kannada → English</h2><p>Build 13 · Suvani article translation</p><p>Select the verified Suvani-Kannada-source.txt file.</p><label>Kannada source <input type="file" accept=".txt,text/plain"></label><p>One paid attempt only; saved results are reused. Not published.</p><button type="button">Translate to English</button><p role="status"></p><pre style="white-space:pre-wrap;overflow-wrap:anywhere"></pre>';
document.body.append(panel);
const translate = panel.querySelector("button"), translationStatus = panel.querySelector("[role=status]"), output = panel.querySelector("pre");
translate.addEventListener("click", async () => {
  if (!allowed || panel.hidden || translate.disabled) return;
  const file = panel.querySelector("input").files[0];
  if (!file || file.size !== 8811) { translationStatus.textContent = "Select the verified 8,811-byte Kannada source file."; return; }
  const generation = sessionGeneration;
  translate.disabled = true;
  translationStatus.textContent = "Requesting translation…";
  output.textContent = "";
  try {
    const response = await fetch("/api/native-translation-test", {method:"POST",credentials:"same-origin",headers:{"X-Translation-Test":"suvani-v1","Content-Type":"text/plain;charset=UTF-8"},body:file,cache:"no-store"});
    const data = await response.json();
    if (generation !== sessionGeneration) return;
    if (!response.ok) {
      translationStatus.textContent = "Test not completed: " + (data.code || response.status) + (data.providerStatus ? " (provider HTTP " + data.providerStatus + ")" : "") + ". Do not retry until investigated.";
      if (data.code === "invalid_source") translate.disabled = false;
      return;
    }
    const result = data.result;
    if (!result || typeof result.translation !== "string") throw new Error();
    output.textContent = result.translation;
    translationStatus.textContent = (data.cached ? "Saved result" : "New translation") + " · " + result.model + " · Input: " + result.usage.input_tokens + " tokens · Output: " + result.usage.output_tokens + " tokens · Estimated cost: $" + Number(result.estimatedCostUSD).toFixed(6) + " · Unreviewed";
    translate.disabled = false;
  } catch {
    if (generation === sessionGeneration) translationStatus.textContent = "Request could not be confirmed. Do not retry until investigated.";
  }
});
const allowed = location.origin === "https://share-n-learn-ios-test.netlify.app";
async function render() {
  const user = await getUser();
  const response = await fetch("/api/native-auth-probe", {cache:"no-store"});
  if (!response.ok) throw new Error();
  const verified = (await response.json()).authenticated === true;
  sessionGeneration++;
  panel.hidden = !(user && verified);
  panel.querySelector("input").value = "";
  output.textContent = "";
  translationStatus.textContent = "";
  translate.disabled = false;
  form.hidden = !!user && verified;
  $("logout").hidden = !user;
  status.textContent = user && verified ? "Signed in and verified by server." : "Sign in with your dedicated test account.";
}
async function start() {
  if (!allowed) { status.textContent = "Wrong environment. Authentication disabled."; return; }
  const result = await handleAuthCallback();
  if (result?.type === "invite" && result.token) {
    invite = result.token;
    $("email-label").hidden = true;
    $("submit").textContent = "Accept invitation";
    password.autocomplete = "new-password";
    status.textContent = "Choose a password for your test account.";
    form.hidden = false;
  } else await render();
}
form.addEventListener("submit", async event => {
  event.preventDefault();
  if (!allowed) return;
  $("submit").disabled = true;
  try {
    if (invite) { await acceptInvite(invite, password.value); invite = undefined; $("email-label").hidden = false; $("submit").textContent = "Log in"; }
    else await login($("email").value.trim(), password.value);
    await render();
  } catch { status.textContent = "Authentication failed. Check the invitation or credentials."; }
  finally { password.value = ""; $("submit").disabled = false; }
});
$("logout").addEventListener("click", async () => {
  sessionGeneration++; panel.hidden = true; panel.querySelector("input").value = ""; output.textContent = ""; translationStatus.textContent = "";
  try { await logout(); await render(); } catch { status.textContent = "Sign-out could not be confirmed."; }
});
start().catch(() => { status.textContent = "Unable to initialize authentication."; });
