import Capacitor
import Foundation
import AVKit
import AVFoundation

@objc(SessionPlugin)
public class SessionPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "SessionPlugin"
    public let jsName = "NativeSession"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "previewPendingVideo", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "listPendingVideos", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "save", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "load", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "clear", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "reportSmokeTest", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "reactTestEnabled", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "reportReactTest", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "positiveTestInput", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "reportPositiveTest", returnType: CAPPluginReturnPromise)
    ]

    private func requireLocalApp(_ call: CAPPluginCall) -> Bool {
        guard let url = bridge?.webView?.url,
              url.scheme == "capacitor", url.host == "localhost",
              url.port == nil, url.user == nil, url.password == nil else {
            call.reject("Unavailable")
            return false
        }
        return true
    }

    @objc func reportSmokeTest(_ call: CAPPluginCall) {
        guard requireLocalApp(call) else { return }
        #if targetEnvironment(simulator)
        guard ProcessInfo.processInfo.arguments.contains("--native-smoke-test"),
              let result = call.getString("result"), ["PASS", "FAIL: bridge", "FAIL: initial clear", "FAIL: save", "FAIL: load", "FAIL: delete", "FAIL: verify deletion", "FAIL: HTTP request", "FAIL: HTTP status", "FAIL: HTTP response", "FAIL: security rejection", "FAIL: reporting"].contains(result) else {
            call.reject("Unavailable")
            return
        }
        do {
            let url = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
                .appendingPathComponent("native-smoke-result.txt")
            try result.write(to: url, atomically: true, encoding: .utf8)
            call.resolve()
        } catch { call.reject("Unable to report test") }
        #else
        call.reject("Unavailable")
        #endif
    }

    @objc func reactTestEnabled(_ call: CAPPluginCall) {
        guard requireLocalApp(call) else { return }
        #if targetEnvironment(simulator)
        call.resolve(["enabled": ProcessInfo.processInfo.arguments.contains("--native-react-test")])
        #else
        call.resolve(["enabled": false])
        #endif
    }

    @objc func reportReactTest(_ call: CAPPluginCall) {
        guard requireLocalApp(call) else { return }
        #if targetEnvironment(simulator)
        guard ProcessInfo.processInfo.arguments.contains("--native-react-test"),
              let result = call.getString("result"),
              ["PASS", "FAIL: login screen", "FAIL: failed login", "FAIL: password clearing", "FAIL: session absence", "FAIL: unexpected error"].contains(result) else {
            call.reject("Unavailable")
            return
        }
        do {
            let url = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
                .appendingPathComponent("native-react-result.txt")
            try result.write(to: url, atomically: true, encoding: .utf8)
            call.resolve()
        } catch { call.reject("Unable to report test") }
        #else
        call.reject("Unavailable")
        #endif
    }

    @objc func positiveTestInput(_ call: CAPPluginCall) {
        guard requireLocalApp(call) else { return }
        #if targetEnvironment(simulator)
        let args = ProcessInfo.processInfo.arguments
        guard let phase = ["login", "restore", "signed-out", "rejected-refresh"].first(where: { args.contains("--positive-" + $0) }) else {
            call.resolve(["phase": "disabled"])
            return
        }
        if phase != "login" { call.resolve(["phase": phase]); return }
        let url = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0].appendingPathComponent("positive-input.json")
        defer { try? FileManager.default.removeItem(at: url) }
        do {
            let data = try Data(contentsOf: url)
            guard let input = try JSONSerialization.jsonObject(with: data) as? [String: String],
                  let email = input["email"], let password = input["password"] else {
                call.reject("Test input unavailable"); return
            }
            call.resolve(["phase": phase, "email": email, "password": password])
        } catch { call.reject("Test input unavailable") }
        #else
        call.resolve(["phase": "disabled"])
        #endif
    }

    @objc func reportPositiveTest(_ call: CAPPluginCall) {
        guard requireLocalApp(call) else { return }
        #if targetEnvironment(simulator)
        guard ["login", "restore", "signed-out", "rejected-refresh"].contains(where: { ProcessInfo.processInfo.arguments.contains("--positive-" + $0) }),
              let result = call.getString("result"),
              ["PASS", "FAIL: login", "FAIL: restore", "FAIL: logout", "FAIL: expired", "FAIL: rejected-refresh", "FAIL: signed-out", "FAIL: input", "FAIL: login not started", "FAIL: login input validation", "FAIL: login keychain clear", "FAIL: login identity transport", "FAIL: login identity response", "FAIL: login identity HTTP 400", "FAIL: login identity HTTP 400 invalid_grant", "FAIL: login identity HTTP 400 invalid_request", "FAIL: login identity HTTP 400 invalid_credentials", "FAIL: login identity HTTP 400 unsupported_grant_type", "FAIL: login identity HTTP 400 unauthorized_client", "FAIL: login identity HTTP 400 invalid_client", "FAIL: login identity HTTP 400 access_denied", "FAIL: login identity HTTP 400 unknown", "FAIL: login identity HTTP 401 invalid_grant", "FAIL: login identity HTTP 401 invalid_request", "FAIL: login identity HTTP 401 invalid_credentials", "FAIL: login identity HTTP 401 unsupported_grant_type", "FAIL: login identity HTTP 401 unauthorized_client", "FAIL: login identity HTTP 401 invalid_client", "FAIL: login identity HTTP 401 access_denied", "FAIL: login identity HTTP 401 unknown", "FAIL: login identity HTTP 403 invalid_grant", "FAIL: login identity HTTP 403 invalid_request", "FAIL: login identity HTTP 403 invalid_credentials", "FAIL: login identity HTTP 403 unsupported_grant_type", "FAIL: login identity HTTP 403 unauthorized_client", "FAIL: login identity HTTP 403 invalid_client", "FAIL: login identity HTTP 403 access_denied", "FAIL: login identity HTTP 403 unknown", "FAIL: login identity HTTP 401", "FAIL: login identity HTTP 403", "FAIL: login identity HTTP 404", "FAIL: login identity HTTP 422", "FAIL: login identity HTTP 429", "FAIL: login identity HTTP 500", "FAIL: login identity HTTP 502", "FAIL: login identity HTTP 503", "FAIL: login server verification", "FAIL: login keychain save", "FAIL: login complete"].contains(result) else {
            call.reject("Unavailable"); return
        }
        do {
            let url = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0].appendingPathComponent("positive-result.txt")
            try result.write(to: url, atomically: true, encoding: .utf8)
            call.resolve()
        } catch { call.reject("Unable to report test") }
        #else
        call.reject("Unavailable")
        #endif
    }

    @objc func previewPendingVideo(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard self.requireLocalApp(call) else { return }
            guard let id = call.getString("id"), UUID(uuidString: id) != nil,
                  let directory = InboxViewController.inbox(),
                  let presenter = self.bridge?.viewController,
                  presenter.presentedViewController == nil else {
                call.reject("Video unavailable"); return
            }
            do {
                guard let url = try InboxViewController.video(id: id, in: directory) else {
                    call.reject("Video unavailable"); return
                }
                let asset = AVURLAsset(url: url)
                asset.loadValuesAsynchronously(forKeys: ["playable", "tracks"]) {
                    DispatchQueue.main.async {
                        guard self.requireLocalApp(call) else { return }
                        guard asset.statusOfValue(forKey: "playable", error: nil) == .loaded,
                              asset.statusOfValue(forKey: "tracks", error: nil) == .loaded,
                              asset.isPlayable, !asset.tracks(withMediaType: .video).isEmpty,
                              presenter.presentedViewController == nil,
                              presenter.viewIfLoaded?.window != nil else {
                            call.reject("Video cannot be played"); return
                        }
                        let controller = AVPlayerViewController()
                        controller.player = AVPlayer(playerItem: AVPlayerItem(asset: asset))
                        controller.modalPresentationStyle = .fullScreen
                        presenter.present(controller, animated: true) { call.resolve() }
                    }
                }
            } catch { call.reject("Video unavailable") }
        }
    }

    @objc func listPendingVideos(_ call: CAPPluginCall) {
        guard requireLocalApp(call) else { return }
        do {
            let videos: [[String: Any]] = try InboxViewController.pendingVideos().map { url in
                let values = try url.resourceValues(forKeys: [.fileSizeKey])
                guard let size = values.fileSize else { throw CocoaError(.fileReadUnknown) }
                return ["id": url.deletingPathExtension().lastPathComponent, "size": size]
            }
            call.resolve(["videos": videos])
        } catch { call.reject("Unable to read incoming videos") }
    }

    @objc func save(_ call: CAPPluginCall) {
        guard requireLocalApp(call) else { return }
        guard let token = call.getString("refreshToken"), !token.isEmpty,
              let data = token.data(using: .utf8) else {
            call.reject("Invalid session")
            return
        }
        do { try SessionKeychain.save(data); call.resolve() }
        catch { call.reject("Unable to save session") }
    }

    @objc func load(_ call: CAPPluginCall) {
        guard requireLocalApp(call) else { return }
        do {
            guard let data = try SessionKeychain.load() else {
                call.resolve(["hasSession": false])
                return
            }
            guard let token = String(data: data, encoding: .utf8), !token.isEmpty else {
                call.reject("Invalid stored session")
                return
            }
            call.resolve(["hasSession": true, "refreshToken": token])
        } catch { call.reject("Unable to load session") }
    }

    @objc func clear(_ call: CAPPluginCall) {
        guard requireLocalApp(call) else { return }
        do { try SessionKeychain.clear(); call.resolve() }
        catch let failure as SessionKeychain.Failure {
            #if targetEnvironment(simulator)
            if ProcessInfo.processInfo.arguments.contains("--native-smoke-test") {
                let url = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
                    .appendingPathComponent("native-keychain-status.txt")
                try? String(failure.status).write(to: url, atomically: true, encoding: .utf8)
            }
            #endif
            call.reject("Unable to clear session")
        } catch { call.reject("Unable to clear session") }
    }
}

@objc(SessionBridgeViewController)
class SessionBridgeViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(SessionPlugin())
    }
}
