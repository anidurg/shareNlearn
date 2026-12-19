import Darwin
import AuthenticationServices
import Capacitor
import Foundation
import AVKit
import AVFoundation
import PDFKit
import CryptoKit

@objc(SessionPlugin)
public class SessionPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "SessionPlugin"
    public let jsName = "NativeSession"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "openAttachment", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "readImport", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "removeImport", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "previewPendingVideo", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "listPendingVideos", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "save", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "load", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "clear", returnType: CAPPluginReturnPromise),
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

    private let uploadQueue = DispatchQueue(label: "com.sharenlearn.preview-upload")
    private final class NoRedirect: NSObject, URLSessionTaskDelegate {
        func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse, newRequest request: URLRequest, completionHandler: @escaping (URLRequest?) -> Void) {
            completionHandler(nil)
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
            guard let token = call.getString("token"), !token.isEmpty else {
                call.reject("Sign in required"); return
            }
            let path: String
            let ext: String
            let recording = call.getString("recordingPath")
            if let recording {
                guard recording.range(of: #"^/api/(audio/[1-9][0-9]{0,15}|shared/[A-Za-z0-9_-]{8,256}/audio)$"#, options: .regularExpression) != nil
                else { call.reject("Invalid recording"); return }
                path = recording
                ext = "m4a"
            } else {
                guard let key = call.getString("key"), key.range(of: "^[a-zA-Z0-9_-]{8,128}$", options: .regularExpression) != nil,
                      let suffix = call.getString("ext"), ["mp4","m4a","mp3","pdf"].contains(suffix)
                else { call.reject("Invalid file"); return }
                path = "/api/files/" + key
                ext = suffix
            }
            guard let url = URL(string: "https://share-n-learn.netlify.app" + path)
            else { call.reject("Invalid file"); return }
            var request = URLRequest(url: url)
            request.httpShouldHandleCookies = false
            request.setValue("Bearer " + token, forHTTPHeaderField: "Authorization")
            let session = URLSession(configuration: .ephemeral, delegate: NoRedirect(), delegateQueue: nil)
            session.downloadTask(with: request) { temp, response, error in
                defer { session.finishTasksAndInvalidate() }
                guard error == nil, let temp, let http = response as? HTTPURLResponse,
                      http.statusCode == 200, http.url == url,
                      let size = try? temp.resourceValues(forKeys: [.fileSizeKey]).fileSize,
                      size > 0, size <= 50 * 1024 * 1024 else { call.reject("File unavailable"); return }
                var suffix = ext
                if recording != nil {
                    // Older uploads may have a generic or default MIME type.
                    guard let stream = try? FileHandle(forReadingFrom: temp) else { call.reject("Cannot read recording"); return }
                    let header = stream.readData(ofLength: 12)
                    stream.closeFile()
                    if header.dropFirst(4).prefix(4).elementsEqual("ftyp".utf8) { suffix = "m4a" }
                    else if header.starts(with: "ID3".utf8) || http.mimeType == "audio/mpeg" { suffix = "mp3" }
                    else if header.starts(with: "RIFF".utf8) { suffix = "wav" }
                    else if http.mimeType == "audio/aac" { suffix = "aac" }
                }
                let copy = TemporaryAttachment(FileManager.default.temporaryDirectory
                    .appendingPathComponent(UUID().uuidString).appendingPathExtension(suffix))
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
                guard (["mp3", "m4a", "wav", "aac"].contains(url.pathExtension) ? (asset.statusOfValue(forKey: "playable", error: nil) == .loaded && asset.statusOfValue(forKey: "tracks", error: nil) == .loaded && asset.isPlayable && !asset.tracks(withMediaType: .audio).isEmpty) : InboxViewController.isPlayableVideo(asset)),
                      presenter.presentedViewController == nil,
                      presenter.viewIfLoaded?.window != nil else {
                    call.reject("Media cannot be played"); return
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
            guard let directory = InboxViewController.inbox() else { throw CocoaError(.fileReadNoPermission) }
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
