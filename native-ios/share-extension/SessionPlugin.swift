import Capacitor
import Foundation

@objc(SessionPlugin)
public class SessionPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "SessionPlugin"
    public let jsName = "NativeSession"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "save", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "load", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "clear", returnType: CAPPluginReturnPromise)
    ]

    @objc func save(_ call: CAPPluginCall) {
        guard let token = call.getString("refreshToken"), !token.isEmpty,
              let data = token.data(using: .utf8) else {
            call.reject("Invalid session")
            return
        }
        do { try SessionKeychain.save(data); call.resolve() }
        catch { call.reject("Unable to save session") }
    }

    @objc func load(_ call: CAPPluginCall) {
        do {
            if let data = try SessionKeychain.load(), let token = String(data: data, encoding: .utf8) {
                call.resolve(["refreshToken": token])
            } else { call.resolve() }
        } catch { call.reject("Unable to load session") }
    }

    @objc func clear(_ call: CAPPluginCall) {
        do { try SessionKeychain.clear(); call.resolve() }
        catch { call.reject("Unable to clear session") }
    }
}

@objc(SessionBridgeViewController)
class SessionBridgeViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(SessionPlugin())
    }
}
