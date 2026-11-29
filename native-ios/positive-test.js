const plugin = window.Capacitor?.Plugins?.NativeSession;
if (plugin) {
  let stage = "input";
  const wait = async predicate => {
    for (let i = 0; i < 300; i++) {
      const value = predicate();
      if (value) return value;
      if (document.querySelector('[role="alert"]')) throw new Error("UI error");
      await new Promise(resolve => setTimeout(resolve, 200));
    }
    throw new Error("Timeout");
  };
  const signedIn = () => [...document.querySelectorAll("button")].find(b => b.textContent === "Sign out" && !b.disabled);
  const form = () => document.querySelector("main .auth-modal form");
  try {
    const input = await plugin.positiveTestInput();
    if (input.phase === "login") {
      stage = "login";
      const loginForm = await wait(form);
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
      for (const [type, value] of [["email", input.email], ["password", input.password]]) {
        const field = loginForm.querySelector('input[type="' + type + '"]');
        setter.call(field, value);
        field.dispatchEvent(new Event("input", {bubbles:true}));
      }
      delete input.email;
      delete input.password;
      loginForm.requestSubmit();
      await wait(signedIn);
      if ((await plugin.load()).hasSession !== true) throw new Error();
      await plugin.reportPositiveTest({result:"PASS"});
    } else if (input.phase === "restore") {
      stage = "restore";
      const logout = await wait(signedIn);
      if ((await plugin.load()).hasSession !== true) throw new Error();
      stage = "logout";
      logout.click();
      await wait(form);
      if (document.querySelector('[role="alert"]') || (await plugin.load()).hasSession !== false) throw new Error();
      await plugin.reportPositiveTest({result:"PASS"});
    } else if (input.phase === "signed-out") {
      stage = "signed-out";
      await wait(form);
      if (document.querySelector('[role="alert"]') || (await plugin.load()).hasSession !== false) throw new Error();
      await plugin.reportPositiveTest({result:"PASS"});
    }
  } catch {
    if (stage === "login") {
      try { stage += " " + (await import("/native-http.js")).nativeLoginDiagnostic(); } catch {}
    }
    await plugin.reportPositiveTest({result:"FAIL: " + stage});
  }
}
