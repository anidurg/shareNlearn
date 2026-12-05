import UIKit
import UniformTypeIdentifiers
import AVFoundation

final class ShareViewController: UIViewController {
    private var started = false
    private let group = "group.com.sharenlearn.app"
    private let limit = 50 * 1024 * 1024

    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        guard !started else { return }
        started = true
        view.backgroundColor = .systemBackground
        let providers = (extensionContext?.inputItems as? [NSExtensionItem] ?? []).flatMap { $0.attachments ?? [] }
        guard providers.count == 1, let provider = providers.first else {
            finish("Choose one MP4 video or MP3 recording.")
            return
        }
        let type: UTType
        if provider.hasItemConformingToTypeIdentifier(UTType.mpeg4Movie.identifier) {
            type = .mpeg4Movie
        } else if provider.hasItemConformingToTypeIdentifier(UTType.mp3.identifier) {
            type = .mp3
        } else {
            finish("Choose one MP4 video or MP3 recording.")
            return
        }
        provider.loadFileRepresentation(forTypeIdentifier: type.identifier) { [weak self] url, error in
            guard let self else { return }
            do {
                guard error == nil, let url else { throw ImportError.invalid }
                let fm = FileManager.default
                let values = try url.resourceValues(forKeys: [.fileSizeKey, .isRegularFileKey])
                guard values.isRegularFile == true, let size = values.fileSize, size > 0, size <= self.limit else { throw ImportError.size }
                guard let container = fm.containerURL(forSecurityApplicationGroupIdentifier: self.group) else { throw ImportError.container }
                let inbox = container.appendingPathComponent("IncomingVideos", isDirectory: true)
                try fm.createDirectory(at: inbox, withIntermediateDirectories: true, attributes: [.protectionKey: FileProtectionType.complete])
                let id = UUID().uuidString
                let temp = inbox.appendingPathComponent(id + ".partial")
                let final = inbox.appendingPathComponent(id + (type == .mp3 ? ".mp3" : ".mp4"))
                defer { try? fm.removeItem(at: temp) }
                try fm.copyItem(at: url, to: temp)
                try fm.setAttributes([.protectionKey: FileProtectionType.complete], ofItemAtPath: temp.path)
                let copied = try temp.resourceValues(forKeys: [.fileSizeKey])
                guard copied.fileSize == size else { throw ImportError.invalid }
                if type == .mp3 {
                    let player = try AVAudioPlayer(contentsOf: temp, fileTypeHint: UTType.mp3.identifier)
                    guard player.duration > 0, player.prepareToPlay() else { throw ImportError.invalid }
                }
                try fm.moveItem(at: temp, to: final)
                self.finish(type == .mp3 ? "Audio saved to the private import inbox. Open Share & Learn to add details." : "Video saved to the private import inbox. Open Share & Learn to add details.", success: true)
            } catch ImportError.size {
                self.finish("Choose a nonempty MP4 or MP3 file no larger than 50 MB.")
            } catch {
                self.finish("Unable to prepare the recording. Nothing was shared to a Circle.")
            }
        }
    }

    private enum ImportError: Error { case invalid, size, container }

    private func finish(_ message: String, success: Bool = false) {
        DispatchQueue.main.async {
            let alert = UIAlertController(title: "Share & Learn", message: message, preferredStyle: .alert)
            alert.addAction(UIAlertAction(title: "Done", style: .default) { _ in
                if success { self.extensionContext?.completeRequest(returningItems: nil) }
                else { self.extensionContext?.cancelRequest(withError: NSError(domain: "ShareNLearnImport", code: 1, userInfo: [NSLocalizedDescriptionKey: message])) }
            })
            self.present(alert, animated: true)
        }
    }
}
