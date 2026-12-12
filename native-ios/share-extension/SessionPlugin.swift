import Darwin
import AuthenticationServices
import Capacitor
import Foundation
import AVKit
import AVFoundation
import PDFKit
import CryptoKit

@objc(SessionPlugin)
public class SessionPlugin: CAPPlugin, CAPBridgedPlugin, ASWebAuthenticationPresentationContextProviding {
    public let identifier = "SessionPlugin"
    public let jsName = "NativeSession"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "openAttachment", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "readImport", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "removeImport", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "googleLogin", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "seedUploadTestVideo", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "uploadPreviewVideo", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "testVideoInbox", returnType: CAPPluginReturnPromise),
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
              let result = call.getString("result"), ["PASS", "FAIL: bridge", "FAIL: initial clear", "FAIL: save", "FAIL: load", "FAIL: delete", "FAIL: verify deletion", "FAIL: HTTP request", "FAIL: HTTP status", "FAIL: HTTP response", "FAIL: security rejection", "FAIL: video inbox", "FAIL: circle rejection", "FAIL: reporting"].contains(result) else {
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
              ["PASS", "FAIL: login screen", "FAIL: failed login", "FAIL: password clearing", "FAIL: session absence", "FAIL: video details UI", "FAIL: unexpected error"].contains(result) else {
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
              ["PASS", "FAIL: login", "FAIL: restore", "FAIL: circles", "FAIL: native upload", "FAIL: upload fixture", "FAIL: upload invalid destination", "FAIL: upload valid", "FAIL: upload retry", "FAIL: upload conflict", "FAIL: logout", "FAIL: expired", "FAIL: rejected-refresh", "FAIL: signed-out", "FAIL: input", "FAIL: login not started", "FAIL: login input validation", "FAIL: login keychain clear", "FAIL: login identity transport", "FAIL: login identity response", "FAIL: login identity HTTP 400", "FAIL: login identity HTTP 400 invalid_grant", "FAIL: login identity HTTP 400 invalid_request", "FAIL: login identity HTTP 400 invalid_credentials", "FAIL: login identity HTTP 400 unsupported_grant_type", "FAIL: login identity HTTP 400 unauthorized_client", "FAIL: login identity HTTP 400 invalid_client", "FAIL: login identity HTTP 400 access_denied", "FAIL: login identity HTTP 400 unknown", "FAIL: login identity HTTP 401 invalid_grant", "FAIL: login identity HTTP 401 invalid_request", "FAIL: login identity HTTP 401 invalid_credentials", "FAIL: login identity HTTP 401 unsupported_grant_type", "FAIL: login identity HTTP 401 unauthorized_client", "FAIL: login identity HTTP 401 invalid_client", "FAIL: login identity HTTP 401 access_denied", "FAIL: login identity HTTP 401 unknown", "FAIL: login identity HTTP 403 invalid_grant", "FAIL: login identity HTTP 403 invalid_request", "FAIL: login identity HTTP 403 invalid_credentials", "FAIL: login identity HTTP 403 unsupported_grant_type", "FAIL: login identity HTTP 403 unauthorized_client", "FAIL: login identity HTTP 403 invalid_client", "FAIL: login identity HTTP 403 access_denied", "FAIL: login identity HTTP 403 unknown", "FAIL: login identity HTTP 401", "FAIL: login identity HTTP 403", "FAIL: login identity HTTP 404", "FAIL: login identity HTTP 422", "FAIL: login identity HTTP 429", "FAIL: login identity HTTP 500", "FAIL: login identity HTTP 502", "FAIL: login identity HTTP 503", "FAIL: login server verification", "FAIL: login keychain save", "FAIL: login complete"].contains(result) else {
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

    @objc func testVideoInbox(_ call: CAPPluginCall) {
        guard requireLocalApp(call) else { return }
        #if targetEnvironment(simulator)
        guard ProcessInfo.processInfo.arguments.contains("--native-smoke-test") else {
            call.reject("Unavailable"); return
        }
        let fm = FileManager.default
        let directory = fm.temporaryDirectory.appendingPathComponent(UUID().uuidString, isDirectory: true)
        DispatchQueue.global(qos: .userInitiated).async {
            defer { try? fm.removeItem(at: directory) }
            do {
                try fm.createDirectory(at: directory, withIntermediateDirectories: false)
                let valid = UUID().uuidString
                let corrupt = UUID().uuidString
                let fixture = Bundle.main.bundleURL.appendingPathComponent("public/inbox-test.mp4")
                let good = directory.appendingPathComponent(valid + ".mp4")
                let bad = directory.appendingPathComponent(corrupt + ".mp4")
                try fm.copyItem(at: fixture, to: good)
                try Data("not a video".utf8).write(to: bad)
                try Data().write(to: directory.appendingPathComponent(UUID().uuidString + ".mp4"))
                try Data([1]).write(to: directory.appendingPathComponent(UUID().uuidString + ".mov"))
                try Data([1]).write(to: directory.appendingPathComponent("invalid.mp4"))
                try Data([1]).write(to: directory.appendingPathComponent(UUID().uuidString + ".partial"))
                let oversized = directory.appendingPathComponent(UUID().uuidString + ".mp4")
                try Data([1]).write(to: oversized)
                let handle = try FileHandle(forWritingTo: oversized)
                handle.truncateFile(atOffset: 50 * 1024 * 1024 + 1)
                handle.closeFile()
                try fm.createSymbolicLink(at: directory.appendingPathComponent(UUID().uuidString + ".mp4"), withDestinationURL: good)
                let listed = try InboxViewController.pendingVideos(in: directory)
                guard Set(listed.map { $0.lastPathComponent }) == Set([good.lastPathComponent, bad.lastPathComponent]),
                      try InboxViewController.video(id: valid, in: directory) == good,
                      try InboxViewController.video(id: "../" + valid, in: directory) == nil,
                      try InboxViewController.video(id: UUID().uuidString, in: directory) == nil else {
                    call.reject("Inbox validation failed"); return
                }
                for (url, expected) in [(good, true), (bad, false)] {
                    let asset = AVURLAsset(url: url)
                    let semaphore = DispatchSemaphore(value: 0)
                    asset.loadValuesAsynchronously(forKeys: ["playable", "tracks"]) { semaphore.signal() }
                    guard semaphore.wait(timeout: .now() + 15) == .success,
                          InboxViewController.isPlayableVideo(asset) == expected else {
                        call.reject("Asset validation failed"); return
                    }
                }
                // Extend the valid MP4 with a legal ISO BMFF free box to cross
                // two chunk boundaries without needing a large encoded fixture.
                let padding = 8 * 1024 * 1024 + 8
                var boxSize = UInt32(padding).bigEndian
                let writer = try FileHandle(forWritingTo: good)
                writer.seekToEndOfFile()
                writer.write(Data(bytes: &boxSize, count: 4))
                writer.write(Data("free".utf8))
                writer.write(Data(repeating: 0x5a, count: padding - 8))
                writer.closeFile()
                let expected = try Data(contentsOf: good)
                var received = Data()
                var nextIndex = 0
                try InboxViewController.readVideoChunks(id: valid, in: directory) { index, bytes in
                    guard index == nextIndex, bytes.count == min(InboxViewController.chunkBytes, expected.count - received.count) else {
                        throw CocoaError(.fileReadCorruptFile)
                    }
                    received.append(bytes)
                    nextIndex += 1
                }
                guard received == expected, nextIndex == 3 else {
                    call.reject("Chunk integrity failed"); return
                }
                for id in [corrupt, "../" + valid, UUID().uuidString, oversized.deletingPathExtension().lastPathComponent] {
                    var consumed = false
                    var rejected = false
                    do {
                        try InboxViewController.readVideoChunks(id: id, in: directory) { _, _ in consumed = true }
                    } catch { rejected = true }
                    guard rejected, !consumed else { call.reject("Chunk rejection failed"); return }
                }
                var stopped = false
                do {
                    try InboxViewController.readVideoChunks(id: valid, in: directory) { _, _ in
                        throw CocoaError(.fileReadUnknown)
                    }
                } catch { stopped = true }
                guard stopped, fm.fileExists(atPath: good.path) else {
                    call.reject("Chunk failure retention failed"); return
                }
                try fm.removeItem(at: good)
                guard try InboxViewController.video(id: valid, in: directory) == nil else {
                    call.reject("Missing video validation failed"); return
                }
                call.resolve(["passed": true])
            } catch { call.reject("Inbox test failed") }
        }
        #else
        call.reject("Unavailable")
        #endif
    }

    @objc func seedUploadTestVideo(_ call: CAPPluginCall) {
        guard requireLocalApp(call) else { return }
        #if targetEnvironment(simulator)
        guard ProcessInfo.processInfo.arguments.contains("--positive-login") else { call.reject("Unavailable"); return }
        do {
            let directory = FileManager.default.temporaryDirectory.appendingPathComponent("UploadTest", isDirectory: true)
            try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
            let id = UUID().uuidString
            let file = directory.appendingPathComponent(id + ".mp4")
            try FileManager.default.copyItem(at: Bundle.main.bundleURL.appendingPathComponent("public/inbox-test.mp4"), to: file)
            let writer = try FileHandle(forWritingTo: file)
            let padding = 8 * 1024 * 1024 + 8
            var boxSize = UInt32(padding).bigEndian
            writer.seekToEndOfFile()
            writer.write(Data(bytes: &boxSize, count: 4))
            writer.write(Data("free".utf8))
            writer.write(Data(repeating: 0x5a, count: padding - 8))
            writer.closeFile()
            call.resolve(["id":id])
        } catch { call.reject("Fixture unavailable") }
        #else
        call.reject("Unavailable")
        #endif
    }

    private func uploadDirectory() -> URL? {
        #if targetEnvironment(simulator)
        if ProcessInfo.processInfo.arguments.contains("--positive-login") {
            return FileManager.default.temporaryDirectory.appendingPathComponent("UploadTest", isDirectory: true)
        }
        #endif
        return InboxViewController.inbox()
    }

    private let uploadQueue = DispatchQueue(label: "com.sharenlearn.preview-upload")
    private final class NoRedirect: NSObject, URLSessionTaskDelegate {
        func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse, newRequest request: URLRequest, completionHandler: @escaping (URLRequest?) -> Void) {
            completionHandler(nil)
        }
    }
    @objc func uploadPreviewVideo(_ call: CAPPluginCall) {
        guard requireLocalApp(call), let id = call.getString("id"), UUID(uuidString: id) != nil,
              let token = call.getString("token"), !token.isEmpty, token.rangeOfCharacter(from: .whitespacesAndNewlines) == nil,
              let circle = call.getString("circle"), let category = call.getString("category"),
              let folder = call.getString("folder"), let title = call.getString("title"), let note = call.getString("note"),
              let directory = uploadDirectory() else { call.reject("Invalid upload"); return }
        uploadQueue.async {
            let config = URLSessionConfiguration.ephemeral
            config.httpShouldSetCookies = false
            config.urlCache = nil
            config.timeoutIntervalForRequest = 45
            let session = URLSession(configuration: config, delegate: NoRedirect(), delegateQueue: nil)
            defer { session.invalidateAndCancel() }
            enum UploadFailure: Error { case conflict, metadataUnavailable, http(Int) }
            func send(_ action: String, _ method: String, _ body: Data, _ type: String) throws -> [String: Any] {
                guard let url = URL(string: "https://share-n-learn-ios-test.netlify.app/api/native-video-preview/" + id + "/" + action) else { throw CocoaError(.fileReadUnknown) }
                var request = URLRequest(url: url)
                request.httpMethod = method
                request.setValue("Bearer " + token, forHTTPHeaderField: "Authorization")
                request.setValue(type, forHTTPHeaderField: "Content-Type")
                let done = DispatchSemaphore(value: 0)
                var result: [String: Any]?
                var status = 0
                var conflict = false
                var metadataUnavailable = false
                let task = session.uploadTask(with: request, from: body) { data, response, error in
                    defer { done.signal() }
                    status = (response as? HTTPURLResponse)?.statusCode ?? 0
                    if error == nil, status == 409, let data = data,
                       let payload = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] {
                        conflict = payload["code"] as? String == "already_stored_conflict"
                        metadataUnavailable = payload["code"] as? String == "stored_metadata_unavailable"
                    }
                    if error == nil, (response as? HTTPURLResponse)?.statusCode == 200, let data = data {
                        result = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any]
                    }
                }
                task.resume()
                guard done.wait(timeout: .now() + 60) == .success else { task.cancel(); throw CocoaError(.fileReadUnknown) }
                #if targetEnvironment(simulator)
                if ProcessInfo.processInfo.arguments.contains("--positive-login") {
                    let log = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0].appendingPathComponent("upload-diagnostic.txt")
                    let previous = (try? String(contentsOf: log, encoding: .utf8)) ?? ""
                    try? (previous + action + ": HTTP " + String(status) + "\n").write(to: log, atomically: true, encoding: .utf8)
                }
                #endif
                if conflict { throw UploadFailure.conflict }
                if metadataUnavailable { throw UploadFailure.metadataUnavailable }
                guard let result = result else { throw UploadFailure.http(status) }
                return result
            }
            do {
                guard let source = try InboxViewController.video(id: id, in: directory) else { throw CocoaError(.fileReadNoSuchFile) }
                var digest = SHA256()
                var size = 0
                try InboxViewController.readVideoChunks(id: id, in: directory) { index, bytes in
                    digest.update(data: bytes)
                    size += bytes.count
                }
                let checksum = digest.finalize().map { String(format: "%02x", $0) }.joined()
                let body = try JSONSerialization.data(withJSONObject: ["circle":circle,"category":category,"folder":folder,"title":title,"note":note,"size":size,"sha256":checksum,"format":source.pathExtension] as [String: Any])
                let status = try send("status", "POST", body, "application/json")
                guard let stored = status["stored"] as? Bool else { throw CocoaError(.fileReadUnknown) }
                if stored {
                    guard status["sha256"] as? String == checksum else { throw CocoaError(.fileReadUnknown) }
                    call.resolve(["stored":true,"alreadyStored":true]); return
                }
                var uploadDigest = SHA256()
                var uploadSize = 0
                try InboxViewController.readVideoChunks(id: id, in: directory) { index, bytes in
                    let ack = try send(String(index), "PUT", bytes, "application/octet-stream")
                    guard ack["index"] as? Int == index, ack["bytes"] as? Int == bytes.count else { throw CocoaError(.fileReadUnknown) }
                    uploadDigest.update(data: bytes)
                    uploadSize += bytes.count
                }
                guard uploadSize == size, uploadDigest.finalize().map({ String(format: "%02x", $0) }).joined() == checksum else { throw CocoaError(.fileReadUnknown) }
                let ack = try send("complete", "POST", body, "application/json")
                guard ack["stored"] as? Bool == true, ack["sha256"] as? String == checksum else { throw CocoaError(.fileReadUnknown) }
                // Keep the local copy during the private preview milestone.
                call.resolve(["stored":true,"alreadyStored":ack["alreadyStored"] as? Bool ?? false])
            } catch UploadFailure.conflict {
                call.reject("Recording already stored with different details. Local copy retained.", "ALREADY_STORED_CONFLICT")
            } catch UploadFailure.metadataUnavailable {
                call.reject("Stored details could not be verified. Local copy retained.", "STORED_METADATA_UNAVAILABLE")
            } catch UploadFailure.http(let status) {
                call.reject("Upload could not be confirmed. Recording retained.", "UPLOAD_HTTP_" + String(status))
            } catch { call.reject("Upload could not be confirmed. Recording retained.") }
        }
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
                self.presentFile(url, presenter: presenter, call: call)
            } catch { call.reject("Video unavailable") }
        }
    }

    // The controller (or the pending asset load) owns the downloaded copy.
    private final class TemporaryAttachment {
        let url: URL
        init(_ url: URL) { self.url = url }
        deinit { try? FileManager.default.removeItem(at: url) }
    }
    private static var attachmentKey: UInt8 = 0

    @objc func openAttachment(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard self.requireLocalApp(call) else { return }
            guard let key = call.getString("key"), key.range(of: "^[a-zA-Z0-9_-]{8,128}$", options: .regularExpression) != nil,
                  let ext = call.getString("ext"), ["mp4","m4a","mp3","pdf"].contains(ext),
                  let token = call.getString("token"), !token.isEmpty,
                  let url = URL(string: "https://share-n-learn-ios-test.netlify.app/api/files/" + key)
            else { call.reject("Invalid file"); return }
            var request = URLRequest(url: url)
            request.setValue("Bearer " + token, forHTTPHeaderField: "Authorization")
            let session = URLSession(configuration: .ephemeral, delegate: NoRedirect(), delegateQueue: nil)
            session.downloadTask(with: request) { temp, response, error in
                defer { session.finishTasksAndInvalidate() }
                guard error == nil, let temp, let http = response as? HTTPURLResponse,
                      http.statusCode == 200, http.url == url,
                      let size = try? temp.resourceValues(forKeys: [.fileSizeKey]).fileSize,
                      size > 0, size <= 50 * 1024 * 1024 else { call.reject("File unavailable"); return }
                let copy = TemporaryAttachment(FileManager.default.temporaryDirectory
                    .appendingPathComponent(UUID().uuidString).appendingPathExtension(ext))
                do {
                    try FileManager.default.moveItem(at: temp, to: copy.url)
                    try FileManager.default.setAttributes([.protectionKey: FileProtectionType.complete], ofItemAtPath: copy.url.path)
                } catch { call.reject("Cannot open file"); return }
                DispatchQueue.main.async {
                    guard self.requireLocalApp(call) else { return }
                    guard let presenter = self.bridge?.viewController, presenter.presentedViewController == nil
                    else { call.reject("Viewer busy"); return }
                    self.presentFile(copy.url, presenter: presenter, call: call, temporary: copy)
                }
            }.resume()
        }
    }

    private func presentFile(_ url: URL, presenter: UIViewController, call: CAPPluginCall,
                             temporary: TemporaryAttachment? = nil) {
        if url.pathExtension == "pdf" {
            guard let document = PDFDocument(url: url), !document.isLocked, document.pageCount > 0 else {
                call.reject("PDF cannot be opened"); return
            }
            let controller = UIViewController()
            objc_setAssociatedObject(controller, &Self.attachmentKey, temporary, .OBJC_ASSOCIATION_RETAIN_NONATOMIC)
            let pdfView = PDFView()
            pdfView.document = document
            pdfView.autoScales = true
            pdfView.displayMode = .singlePageContinuous
            pdfView.translatesAutoresizingMaskIntoConstraints = false
            controller.view.backgroundColor = .systemBackground
            controller.view.addSubview(pdfView)
            NSLayoutConstraint.activate([
                pdfView.topAnchor.constraint(equalTo: controller.view.safeAreaLayoutGuide.topAnchor),
                pdfView.bottomAnchor.constraint(equalTo: controller.view.safeAreaLayoutGuide.bottomAnchor),
                pdfView.leadingAnchor.constraint(equalTo: controller.view.leadingAnchor),
                pdfView.trailingAnchor.constraint(equalTo: controller.view.trailingAnchor)
            ])
            controller.title = "PDF Preview"
            controller.navigationItem.rightBarButtonItem = UIBarButtonItem(systemItem: .done, primaryAction: UIAction { [weak controller] _ in controller?.dismiss(animated: true) })
            let navigation = UINavigationController(rootViewController: controller)
            navigation.modalPresentationStyle = .fullScreen
            presenter.present(navigation, animated: true) { call.resolve() }
            return
        }
        let asset = AVURLAsset(url: url)
        asset.loadValuesAsynchronously(forKeys: ["playable", "tracks"]) {
            DispatchQueue.main.async {
                guard self.requireLocalApp(call) else { return }
                guard (["mp3", "m4a"].contains(url.pathExtension) ? (asset.statusOfValue(forKey: "playable", error: nil) == .loaded && asset.statusOfValue(forKey: "tracks", error: nil) == .loaded && asset.isPlayable && !asset.tracks(withMediaType: .audio).isEmpty) : InboxViewController.isPlayableVideo(asset)),
                      presenter.presentedViewController == nil,
                      presenter.viewIfLoaded?.window != nil else {
                    call.reject("Video cannot be played"); return
                }
                do {
                    let audioSession = AVAudioSession.sharedInstance()
                    try audioSession.setCategory(.playback, mode: .default)
                    try audioSession.setActive(true)
                } catch {
                    call.reject("Unable to activate media playback"); return
                }
                let controller = AVPlayerViewController()
                objc_setAssociatedObject(controller, &Self.attachmentKey, temporary, .OBJC_ASSOCIATION_RETAIN_NONATOMIC)
                controller.player = AVPlayer(playerItem: AVPlayerItem(asset: asset))
                controller.modalPresentationStyle = .fullScreen
                presenter.present(controller, animated: true) { call.resolve() }
            }
        }
    }

    private var loginSession: ASWebAuthenticationSession?

    public func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor {
        bridge?.webView?.window ?? ASPresentationAnchor()
    }

    @objc func googleLogin(_ call: CAPPluginCall) {
        guard requireLocalApp(call) else { return }
        DispatchQueue.main.async {
            guard self.loginSession == nil else { call.reject("Login in progress"); return }
            let state = UUID().uuidString
            let url = URL(string: "https://share-n-learn-ios-test.netlify.app/#ios-google=" + state)!
            let session = ASWebAuthenticationSession(url: url, callbackURLScheme: "com.sharenlearn.app") { callback, _ in
                self.loginSession = nil
                guard let callback, callback.scheme == "com.sharenlearn.app", callback.host == "login",
                      let fragment = callback.fragment else { call.reject("Login cancelled"); return }
                var params = URLComponents()
                params.percentEncodedQuery = fragment
                let items = params.queryItems ?? []
                guard items.first(where: { $0.name == "state" })?.value == state,
                      let token = items.first(where: { $0.name == "refresh_token" })?.value,
                      !token.isEmpty else { call.reject("Invalid login"); return }
                call.resolve(["refreshToken": token])
            }
            session.prefersEphemeralWebBrowserSession = true
            session.presentationContextProvider = self
            self.loginSession = session
            if !session.start() { self.loginSession = nil; call.reject("Login unavailable") }
        }
    }

    // Resolve only validated inbox UUIDs. Keep each bridge message bounded.
    @objc func readImport(_ call: CAPPluginCall) {
        guard requireLocalApp(call) else { return }
        uploadQueue.async {
            do {
                guard let id = call.getString("id"), let offset = call.getInt("offset"),
                      offset >= 0, offset < 50 * 1024 * 1024,
                      let directory = InboxViewController.inbox(),
                      let url = try InboxViewController.video(id: id, in: directory)
                else { throw CocoaError(.fileReadNoPermission) }
                let fd = Darwin.open(url.path, O_RDONLY | O_NOFOLLOW | O_NONBLOCK)
                guard fd >= 0 else { throw CocoaError(.fileReadNoPermission) }
                let file = FileHandle(fileDescriptor: fd, closeOnDealloc: true)
                defer { file.closeFile() }
                try file.seek(toOffset: UInt64(offset))
                guard let data = try file.read(upToCount: 512 * 1024), !data.isEmpty
                else { throw CocoaError(.fileReadCorruptFile) }
                call.resolve(["chunk": data.base64EncodedString()])
            } catch { call.reject("Unable to read import") }
        }
    }

    @objc func removeImport(_ call: CAPPluginCall) {
        guard requireLocalApp(call) else { return }
        do {
            guard let id = call.getString("id"), let directory = InboxViewController.inbox(),
                  let url = try InboxViewController.video(id: id, in: directory)
            else { throw CocoaError(.fileReadNoPermission) }
            try FileManager.default.removeItem(at: url)
            call.resolve()
        } catch { call.reject("Unable to remove import") }
    }

    @objc func listPendingVideos(_ call: CAPPluginCall) {
        guard requireLocalApp(call) else { return }
        do {
            guard let directory = uploadDirectory() else { throw CocoaError(.fileReadNoPermission) }
            let pending = try InboxViewController.pendingVideos(in: directory)
            let videos: [[String: Any]] = try pending.sorted {
                let first = try $0.resourceValues(forKeys: [.creationDateKey]).creationDate ?? .distantPast
                let second = try $1.resourceValues(forKeys: [.creationDateKey]).creationDate ?? .distantPast
                return first > second
            }.map { url in
                let values = try url.resourceValues(forKeys: [.fileSizeKey])
                guard let size = values.fileSize else { throw CocoaError(.fileReadUnknown) }
                return ["id": url.deletingPathExtension().lastPathComponent, "size": size, "format": url.pathExtension]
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
        NotificationCenter.default.addObserver(self, selector: #selector(refreshSharedFiles),
                                               name: UIApplication.didBecomeActiveNotification, object: nil)
    }

    @objc private func refreshSharedFiles() {
        bridge?.triggerWindowJSEvent(eventName: "ios-active")
    }
}
