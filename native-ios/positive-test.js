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
      stage = "circles";
      const auth = await import("/native-http.js");
      const access = await auth.authenticatedIOSRequest("/api/my-access");
      if (!access.ok || !(await access.json()).loggedIn) throw new Error();
      const listing = await auth.authenticatedIOSRequest("/api/circles");
      const circles = (await listing.json()).circles;
      if (!listing.ok || !circles?.length) throw new Error();
      for (const resource of ["categories", "folders"]) {
        const dest = await auth.authenticatedIOSRequest("/api/circles/" + circles[0].id + "/" + resource);
        if (!dest.ok || !Array.isArray((await dest.json())[resource])) throw new Error();
      }
      stage = "native upload";
      const fixture = await (await fetch("/inbox-test.mp4")).blob();
      async function uploadFixture() {
        const uploadId = crypto.randomUUID();
        const part = await auth.authenticatedIOSRequest("/api/uploads/" + uploadId + "/parts/0", {
          method:"PUT", headers:{"Content-Type":"application/octet-stream"}, body:fixture,
        });
        if (!part.ok || (await part.json()).bytes !== fixture.size) throw new Error();
        const claim = await auth.authenticatedIOSRequest("/api/field-video", {
          method:"POST", headers:{"Content-Type":"application/json"},
          body:JSON.stringify({uploadId,parts:1,name:"simulator.mp4",contentType:"video/mp4"}),
        });
        const file = (await claim.json()).file;
        if (!claim.ok || !file?.key || file.size !== fixture.size) throw new Error();
        return file.key;
      }
      if (await uploadFixture() !== await uploadFixture()) throw new Error();
      stage = "circles";
      const response = await auth.authenticatedIOSRequest("/api/native-test-circles");
      if (response.status !== 200) throw new Error();
      const data = await response.json();
      if (!Array.isArray(data.circles) || data.circles.length !== 2 ||
          data.circles.map(row => row.id).sort().join(",") !== "test-learning,test-music" ||
          data.circles.some(row => typeof row.name !== "string" || Object.keys(row).sort().join(",") !== "id,name")) throw new Error();
      const expected = {"test-music":["music-songs","music-lessons"],"test-learning":["learning-clips","learning-practice"]};
      if (Object.keys(data.options ?? {}).sort().join(",") !== "test-learning,test-music") throw new Error();
      for (const [id, [category,folder]] of Object.entries(expected)) {
        const destination = data.options[id];
        if (destination.categories.map(row=>row.id).join(",") !== category ||
            destination.folders.map(row=>row.id).join(",") !== folder) throw new Error();
      }
      stage = "upload fixture";
      const {id} = await plugin.seedUploadTestVideo();
      // Simulate a return from WhatsApp while the signed-in app is open.
      window.dispatchEvent(new Event("ios-active"));
      const incoming = await wait(() => document.querySelector(".incoming-screen"));
      if (!incoming.textContent.includes("Add details") || !incoming.textContent.includes(id.slice(0,8))) throw new Error();
      const button = label => [...incoming.querySelectorAll("button")].find(b => b.textContent === label);
      await wait(() => button("Upload file"));
      if (!button("Preview") || !button("Not now")) throw new Error();
      button("Not now").click();
      await wait(signedIn);
      window.dispatchEvent(new Event("ios-active"));
      await new Promise(resolve => setTimeout(resolve, 500));
      if (document.querySelector(".incoming-screen")) throw new Error();
      const details = {id,circle:"test-music",category:"music-songs",folder:"music-lessons",title:"Generated simulator fixture",note:"Synthetic MP4"};
      stage = "upload invalid destination";
      let rejected = false;
      try { await auth.uploadPreviewVideo({...details,category:"music-notes"}); } catch { rejected = true; }
      if (!rejected) throw new Error();
      stage = "upload valid";
      if (!(await auth.uploadPreviewVideo(details)).stored) throw new Error();
      stage = "upload retry";
      if (!(await auth.uploadPreviewVideo(details)).stored) throw new Error();
      stage = "upload conflict";
      rejected = false;
      try { await auth.uploadPreviewVideo({...details,title:"Conflicting retry"}); } catch { rejected = true; }
      if (!rejected) throw new Error();
      await plugin.reportPositiveTest({result:"PASS"});
    } else if (input.phase === "restore") {
      stage = "restore";
      const logout = await wait(signedIn);
      if ((await plugin.load()).hasSession !== true) throw new Error();
      stage = "expired";
      const auth = await import("/native-http.js");
      const realNow = Date.now;
      try {
        // Advance only the JavaScript clock, not the simulator or server.
        Date.now = () => realNow() + 365 * 24 * 60 * 60 * 1000;
        const response = await auth.authenticatedIOSRequest("/api/native-auth-probe");
        if (!response.ok || (await response.json()).authenticated !== true ||
            auth.nativeLoginDiagnostic() !== "identity response") throw new Error();
      } finally { Date.now = realNow; }
      stage = "logout";
      logout.click();
      await wait(form);
      if (document.querySelector('[role="alert"]') || (await plugin.load()).hasSession !== false) throw new Error();
      await plugin.reportPositiveTest({result:"PASS"});
    } else if (input.phase === "signed-out") {
      stage = "signed-out";
      await wait(form);
      if (document.querySelector('[role="alert"]') || (await plugin.load()).hasSession !== false) throw new Error();
      await plugin.save({refreshToken:"invalid-simulator-refresh-token"});
      await plugin.reportPositiveTest({result:"PASS"});
    } else if (input.phase === "rejected-refresh") {
      stage = "rejected-refresh";
      await wait(form);
      const stored = await plugin.load();
      if (document.querySelector('[role="alert"]') || stored.hasSession !== false || stored.refreshToken !== undefined) throw new Error();
      await plugin.reportPositiveTest({result:"PASS"});
    }
  } catch {
    if (stage === "login") {
      try { stage += " " + (await import("/native-http.js")).nativeLoginDiagnostic(); } catch {}
    }
    await plugin.reportPositiveTest({result:"FAIL: " + stage});
  }
}
