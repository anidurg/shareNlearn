// Exercise the actual extension predicate using Apple's Foundation evaluator.
// The same check runs against the signed, embedded extension, after export.
import Foundation
import UniformTypeIdentifiers

let plist = try Data(contentsOf: URL(fileURLWithPath: CommandLine.arguments[1]))
let root = try PropertyListSerialization.propertyList(from: plist, format: nil) as! [String: Any]
let ext = root["NSExtension"] as! [String: Any]
let attrs = ext["NSExtensionAttributes"] as! [String: Any]
let predicate = NSPredicate(format: attrs["NSExtensionActivationRule"] as! String)
func check(_ name: String, _ items: [[[String]]], _ expected: Bool) {
    let input = items.map { providers in
        ["attachments": providers.map { ["registeredTypeIdentifiers": $0] }]
    }
    precondition(predicate.evaluate(with: ["extensionItems": input]) == expected, name)
    print("PASS", name)
}
let mp3 = UTType.mp3.identifier
let m4a = UTType.mpeg4Audio.identifier
let pdf = UTType.pdf.identifier
let video = UTType.mpeg4Movie.identifier
let text = UTType.plainText.identifier
for type in [mp3, m4a, pdf, video, "public.audio", "public.movie", "public.data", "public.file-url"] {
    check(type, [[[type]]], true)
    check(type + " with caption", [[[type], [text]]], true)
}
check("separate caption item", [[[text]], [[mp3]]], true)
check("several representations of one file", [[[text, m4a, "public.file-url"]]], true)
check("empty", [], false)
check("text only", [[[text]]], false)
check("web link only", [[["public.url"]]], false)
check("photo only", [[["public.jpeg"]]], false)
check("two files", [[[mp3], [pdf]]], false)
check("two items", [[[mp3]], [[m4a]]], false)
