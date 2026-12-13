// Use an ephemeral ASWebAuthenticationSession. Never persist OAuth tokens in
// browser storage or pass them through the server, query string or app logs.
const params = new URLSearchParams(location.hash.slice(1));
const state = params.get("ios-google");
const pending = sessionStorage.getItem("ios-google");
if (location.hostname === "share-n-learn-ios-test.netlify.app" &&
    state && /^[a-f0-9-]{36}$/i.test(state)) {
  sessionStorage.setItem("ios-google", state);
  location.replace("/.netlify/identity/authorize?provider=google");
} else if (pending && params.has("refresh_token") && params.has("access_token")) {
  sessionStorage.removeItem("ios-google");
  history.replaceState(null, "", "/");
  const response = new URLSearchParams({state:pending, refresh_token:params.get("refresh_token")});
  location.replace("com.sharenlearn.app://login#" + response);
} else {
  sessionStorage.removeItem("ios-google");
  void import("./src.js");
}
