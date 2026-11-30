const plugin = window.Capacitor?.Plugins?.NativeSession;
if (plugin && (await plugin.reactTestEnabled()).enabled) {
  let stage = "login screen";
  const wait = async (predicate) => {
    for (let i = 0; i < 300; i++) {
      const value = predicate();
      if (value) return value;
      await new Promise(resolve => setTimeout(resolve, 200));
    }
    throw new Error("Timeout");
  };
  try {
    const form = await wait(() => document.querySelector("main .auth-modal form"));
    const email = form.querySelector('input[type="email"]');
    const password = form.querySelector('input[type="password"]');
    if (!email || !password || document.querySelector('[role="alert"]')) throw new Error();
    const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
    setValue.call(email, "ios-smoke-" + crypto.randomUUID() + "@example.invalid");
    email.dispatchEvent(new Event("input", { bubbles: true }));
    setValue.call(password, "invalid-simulator-password");
    password.dispatchEvent(new Event("input", { bubbles: true }));
    stage = "failed login";
    form.requestSubmit();
    await wait(() => document.querySelector('[role="alert"]')?.textContent === "Unable to sign in. Check your credentials and connection.");
    stage = "password clearing";
    await wait(() => password.value === "" && !form.querySelector('button[type="submit"]').disabled);
    stage = "session absence";
    const stored = await plugin.load();
    if (stored?.hasSession !== false || stored.refreshToken !== undefined) throw new Error();
    stage = "video details UI";
    await (await import("./video-details-test.js")).testVideoDetails();
    await plugin.reportReactTest({ result: "PASS" });
  } catch {
    await plugin.reportReactTest({ result: "FAIL: " + stage });
  }
}
