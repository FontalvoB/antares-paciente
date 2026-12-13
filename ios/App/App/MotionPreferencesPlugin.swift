import Capacitor
import UIKit

@objc(MotionPreferencesPlugin)
public final class MotionPreferencesPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "MotionPreferencesPlugin"
    public let jsName = "MotionPreferences"
    public let pluginMethods: [CAPPluginMethod] = [CAPPluginMethod(name: "getCurrent", returnType: CAPPluginReturnPromise)]

    public override func load() {
        let center = NotificationCenter.default
        for name in [UIAccessibility.reduceMotionStatusDidChangeNotification,
                     UIAccessibility.reduceTransparencyStatusDidChangeNotification,
                     UIApplication.didBecomeActiveNotification,
                     UIScene.didActivateNotification] {
            center.addObserver(self, selector: #selector(preferencesDidChange(_:)), name: name, object: nil)
        }
    }

    deinit {
        NotificationCenter.default.removeObserver(self)
    }

    @objc func getCurrent(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            call.resolve(Self.currentPreferences())
        }
    }

    @objc private func preferencesDidChange(_ notification: Notification) {
        let becameActive = notification.name == UIApplication.didBecomeActiveNotification
            || notification.name == UIScene.didActivateNotification
        DispatchQueue.main.async { [weak self] in
            self?.publishPreferences()
            // Los valores de accesibilidad pueden actualizarse después de activar la escena.
            if becameActive {
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.75) { [weak self] in
                    self?.publishPreferences()
                }
            }
        }
    }

    private func publishPreferences() {
        notifyListeners("change", data: Self.currentPreferences())
    }

    private static func currentPreferences() -> [String: Bool] {
        ["reducedMotion": UIAccessibility.isReduceMotionEnabled,
         "reducedTransparency": UIAccessibility.isReduceTransparencyEnabled]
    }
}
