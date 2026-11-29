# Share & Learn iOS foundation

This isolated Capacitor 7 smoke-test project does not change the production web app or Android sharing. It generates a placeholder web page and an iOS project on a macOS runner. The proposed bundle identifier is `com.sharenlearn.app`; confirm availability before Apple registration.

Run the **iOS unsigned build** workflow on `feature/ios-app`. It installs dependencies, generates the Xcode project, compiles for the iOS Simulator without signing, and uploads the simulator app. No Apple credentials are required. The artifact cannot be installed on a physical iPhone. macOS runner usage may incur GitHub Actions charges.

The generated native project is intentionally not committed yet. Before implementing the Share Extension, retain a reproducible native project and lockfile, decide how the real React app connects to Netlify (including authentication, cookies, API origin and file access), and test that integration. Do not embed credentials or bypass existing access checks. A native Share Extension, App Group, signing, TestFlight, and App Store review remain future work.
