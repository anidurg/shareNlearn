import UIKit
import AVFoundation

// Local-only prototype: never exposes the App Group to a remote web page.
final class InboxViewController: UIViewController {
    private let group = "group.com.sharenlearn.app"
    private let limit = 50 * 1024 * 1024

    static func inbox() -> URL? {
        FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: "group.com.sharenlearn.app")?.appendingPathComponent("IncomingVideos", isDirectory: true)
    }

    static func pendingVideos() throws -> [URL] {
        guard let directory = inbox() else { throw CocoaError(.fileReadNoPermission) }
        return try pendingVideos(in: directory)
    }

    static func pendingVideos(in directory: URL) throws -> [URL] {
        let fm = FileManager.default
        guard fm.fileExists(atPath: directory.path) else { return [] }
        return try fm.contentsOfDirectory(at: directory, includingPropertiesForKeys: [.isRegularFileKey, .isSymbolicLinkKey, .fileSizeKey], options: [.skipsHiddenFiles]).filter { url in
            guard url.pathExtension == "mp4", UUID(uuidString: url.deletingPathExtension().lastPathComponent) != nil,
                  let values = try? url.resourceValues(forKeys: [.isRegularFileKey, .isSymbolicLinkKey, .fileSizeKey]),
                  values.isRegularFile == true, values.isSymbolicLink != true,
                  let size = values.fileSize, size > 0, size <= 50 * 1024 * 1024 else { return false }
            return true
        }.sorted { $0.lastPathComponent < $1.lastPathComponent }
    }

    static func isPlayableVideo(_ asset: AVURLAsset) -> Bool {
        asset.statusOfValue(forKey: "playable", error: nil) == .loaded &&
        asset.statusOfValue(forKey: "tracks", error: nil) == .loaded &&
        asset.isPlayable && !asset.tracks(withMediaType: .video).isEmpty
    }

    static func video(id: String, in directory: URL) throws -> URL? {
        guard UUID(uuidString: id) != nil else { return nil }
        return try pendingVideos(in: directory).first { $0.deletingPathExtension().lastPathComponent == id }
    }
}
