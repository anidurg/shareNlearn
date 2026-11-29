# Share & Learn iOS foundation

This isolated Capacitor 7 smoke-test project does not change the production web app or Android sharing. It generates a placeholder web page and an iOS project on a macOS runner. The proposed bundle identifier is `com.sharenlearn.app`; confirm availability before Apple registration.

Run the **iOS unsigned build** workflow on `feature/ios-app`. It installs dependencies, generates the Xcode project, compiles for the iOS Simulator without signing, and uploads the simulator app. No Apple credentials are required. The artifact cannot be installed on a physical iPhone. macOS runner usage may incur GitHub Actions charges.

The generated native project is intentionally not committed yet. Before implementing the Share Extension, retain a reproducible native project and lockfile, decide how the real React app connects to Netlify (including authentication, cookies, API origin and file access), and test that integration. Do not embed credentials or bypass existing access checks. A native Share Extension, App Group, signing, TestFlight, and App Store review remain future work.

## Phase 3A: development-only live web prototype

The unsigned simulator workflow sets IOS_REMOTE_PROTOTYPE=1 when generating the project. This configures Capacitor to load https://share-n-learn.netlify.app over HTTPS, preserving the existing web origin, Netlify Identity cookies and relative API URLs. No new native plugins or credentials are added. This is a development experiment, not a distribution architecture; Capacitor server.url is intended for development. The app uses the live production backend, so use a test account and avoid modifying real member data. Login, session persistence, navigation, attachments and external email links still require runtime testing. Do not ship this remote configuration to the App Store. Before distribution, implement a bundled frontend with a reviewed authentication/API strategy and restricted native bridge, and resolve outstanding privacy issues. The share extension is not implemented.

## Phase 3B: native extension foundation

The Ruby xcodeproj generator adds and embeds the Swift ShareExtension target after Capacitor sync, using the shared App Group entitlement on both targets. The extension accepts a single MP4 representation up to 50 MiB and stages it in a protected App Group inbox. It does not launch the host app or upload anything. The host inbox reader, safe bridge into the bundled React app, user confirmation, cleanup/expiry and aggregate storage limits, content verification, MOV handling, and signed device testing are still required. The provisional App Group must be registered and provisioned before device testing. The unsigned build only verifies compilation and embedding, not entitlement access or Share Sheet behavior. Do not distribute this prototype.

## Phase 3D: bundled frontend build checkpoint

The workflow now builds the root React frontend with npm ci and npm run build, copies dist into native-ios/www, removes remote server configuration, and verifies packaged frontend assets. This supersedes the remote prototype. Relative Netlify API and Identity requests are not yet connected to the backend from the local Capacitor origin. No native inbox bridge is exposed. This is a compile/package checkpoint only, not a usable signed app. Authentication, explicit backend origin and authorization, native file transfer, cleanup and runtime tests remain required.

## Phase 3D.1: authentication transport review

The existing API request helper uses same-origin credentials and retries once after session refresh. Server access.ts uses @netlify/identity getUser() before applying account suspension and sharing gates. Preserve these gates. Native transport must not assume Authorization bearer support until verified against the installed Identity implementation and a staging deployment. Verify valid, expired, forged and absent credentials, suspended accounts and private Circle access before enabling writes. Do not forward refresh tokens to content endpoints or globally rewrite fetch. Native login, secure token storage, email/OAuth callbacks and protected media URLs require separate review. No production authentication changes in this checkpoint.
