import CryptoKit
import UIKit
import UniformTypeIdentifiers
import AVFoundation
import PDFKit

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
        // Ignore only clearly textual ancillary providers, not ambiguous file attachments.
        let candidates = providers.filter { provider in
            let types = provider.registeredTypeIdentifiers.compactMap { UTType($0) }
            return types.isEmpty || !types.allSatisfy { $0.conforms(to: .text) && !$0.conforms(to: .fileURL) }
        }
        let diagnostic = "Attachments: \(providers.count); candidates: \(candidates.count). Types: " +
            providers.prefix(8).map { $0.registeredTypeIdentifiers.prefix(8).joined(separator: ", ") }.joined(separator: " | ")
        guard candidates.count == 1, let provider = candidates.first else {
            finish("Choose one MP4, MP3, M4A or PDF file.\n" + diagnostic)
            return
        }
        let identifier: String
        let declaredType: UTType?
        if provider.hasItemConformingToTypeIdentifier(UTType.mpeg4Movie.identifier) {
            identifier = UTType.mpeg4Movie.identifier
            declaredType = .mpeg4Movie
        } else if provider.hasItemConformingToTypeIdentifier(UTType.mp3.identifier) {
            identifier = UTType.mp3.identifier
            declaredType = .mp3
        } else if provider.hasItemConformingToTypeIdentifier(UTType.mpeg4Audio.identifier) {
            identifier = UTType.mpeg4Audio.identifier
            declaredType = .mpeg4Audio
        } else if provider.hasItemConformingToTypeIdentifier(UTType.pdf.identifier) {
            identifier = UTType.pdf.identifier
            declaredType = .pdf
        } else if let candidate = provider.registeredTypeIdentifiers.first(where: {
            guard let t = UTType($0) else { return false }
            return t.conforms(to: .pdf) || t.conforms(to: .audio) || t.conforms(to: .movie) || t.conforms(to: .data) || t.conforms(to: .fileURL)
        }) {
            identifier = candidate
            declaredType = nil
        } else {
            finish("Unsupported recording attachment. Try saving to Files first.\n" + diagnostic)
            return
        }
        provider.loadFileRepresentation(forTypeIdentifier: identifier) { [weak self] url, error in
            guard let self else { return }
            do {
                guard error == nil, let url else { throw ImportError.invalid }
                let ext = url.pathExtension.lowercased()
                let suggestedExt = (provider.suggestedName ?? "") as NSString
                let type: UTType
                if let declaredType { type = declaredType }
                else if ext == "mp3" || suggestedExt.pathExtension.lowercased() == "mp3" { type = .mp3 }
                else if ext == "m4a" || suggestedExt.pathExtension.lowercased() == "m4a" { type = .mpeg4Audio }
                else if ext == "pdf" || suggestedExt.pathExtension.lowercased() == "pdf" { type = .pdf }
                else if ext == "mp4" || suggestedExt.pathExtension.lowercased() == "mp4" { type = .mpeg4Movie }
                else { throw ImportError.invalid }
                let fm = FileManager.default
                let values = try url.resourceValues(forKeys: [.fileSizeKey, .isRegularFileKey, .isSymbolicLinkKey])
                guard values.isSymbolicLink == false, values.isRegularFile == true, let size = values.fileSize, size > 0, size <= self.limit else { throw ImportError.size }
                guard let container = fm.containerURL(forSecurityApplicationGroupIdentifier: self.group) else { throw ImportError.container }
                let inbox = container.appendingPathComponent("IncomingVideos", isDirectory: true)
                try fm.createDirectory(at: inbox, withIntermediateDirectories: true, attributes: [.protectionKey: FileProtectionType.complete])
                let id = UUID().uuidString
                let temp = inbox.appendingPathComponent(id + ".partial")
                let suffix = type == .pdf ? ".pdf" : type == .mpeg4Audio ? ".m4a" : type == .mp3 ? ".mp3" : ".mp4"
                defer { try? fm.removeItem(at: temp) }
                try fm.copyItem(at: url, to: temp)
                try fm.setAttributes([.protectionKey: FileProtectionType.complete], ofItemAtPath: temp.path)
                let copied = try temp.resourceValues(forKeys: [.fileSizeKey])
                guard copied.fileSize == size else { throw ImportError.invalid }
                if type == .pdf {
                    guard let document = PDFDocument(url: temp), !document.isLocked, document.pageCount > 0 else { throw ImportError.invalid }
                } else if type == .mp3 || type == .mpeg4Audio {
                    let player = try AVAudioPlayer(contentsOf: temp, fileTypeHint: type.identifier)
                    guard player.duration > 0, player.prepareToPlay() else { throw ImportError.invalid }
                } else {
                    let handle = try FileHandle(forReadingFrom: temp)
                    defer { handle.closeFile() }
                    let header = try handle.read(upToCount: 12) ?? Data()
                    guard header.count >= 12, String(data: header.subdata(in: 4..<8), encoding: .ascii) == "ftyp" else { throw ImportError.invalid }
                }
                // A repeat share from WhatsApp can arrive with a fresh provider URL.
                // Derive a stable local UUID without loading the entire movie in RAM.
                let reader = try FileHandle(forReadingFrom: temp)
                defer { reader.closeFile() }
                var hash = SHA256()
                while let bytes = try reader.read(upToCount: 256 * 1024), !bytes.isEmpty {
                    hash.update(data: bytes)
                }
                let hex = hash.finalize().prefix(16).map { String(format: "%02x", $0) }.joined()
                let stable = [0..<8, 8..<12, 12..<16, 16..<20, 20..<32].map {
                    String(hex.dropFirst($0.lowerBound).prefix($0.count))
                }.joined(separator: "-")
                let final = inbox.appendingPathComponent(stable + suffix)
                do { try fm.moveItem(at: temp, to: final) }
                catch let error as CocoaError where error.code == .fileWriteFileExists {
                    self.finish("This file is already in your inbox. Open Share & Learn to add details.", success: true)
                    return
                }
                self.finish(type == .pdf ? "PDF saved to the private import inbox. Open Share & Learn to add details." : (type == .mp3 || type == .mpeg4Audio) ? "Audio saved to the private import inbox. Open Share & Learn to add details." : "Video saved to the private import inbox. Open Share & Learn to add details.", success: true)
            } catch ImportError.size {
                self.finish("Choose a nonempty MP4, MP3, M4A or PDF file no larger than 50 MB.")
            } catch {
                self.finish("Unable to prepare the recording. Nothing was shared to a Circle.\n" + diagnostic)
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
