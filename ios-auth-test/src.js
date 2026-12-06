import { handleAuthCallback, acceptInvite, login, logout, getUser } from "@netlify/identity";
const $ = id => document.getElementById(id);
const status = $("status"), form = $("auth"), password = $("password");
let invite;
const allowed = location.origin === "https://share-n-learn-ios-test.netlify.app";
async function render() {
  const user = await getUser();
  const response = await fetch("/api/native-auth-probe", {cache:"no-store"});
  if (!response.ok) throw new Error();
  const verified = (await response.json()).authenticated === true;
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
  try { await logout(); await render(); } catch { status.textContent = "Sign-out could not be confirmed."; }
});
start().catch(() => { status.textContent = "Unable to initialize authentication."; });
