import ActivityKit
import Capacitor

@objc(SessionPlugin)
public class SessionPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "SessionPlugin"
    public let jsName = "SessionActivity"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "sync", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stop", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "previewControl", returnType: CAPPluginReturnPromise)
    ]

    public override func load() {
        NotificationCenter.default.addObserver(self, selector: #selector(control),
            name: .sessionControl, object: nil)
    }

    @objc private func control(_ note: Notification) {
        guard let id = note.object as? String, var data = note.userInfo as? [String: Any] else { return }
        data["id"] = id
        notifyListeners("control", data: data)
    }

    @objc func sync(_ call: CAPPluginCall) {
        guard ActivityAuthorizationInfo().areActivitiesEnabled,
              let title = call.getString("title"), let next = call.getString("next") else {
            call.reject("unavailable")
            return
        }
        let dose = call.getBool("dose") == true
        let state = SessionAttributes.ContentState(english: call.getString("language") == "en", title: title, next: next,
            deadline: call.getDouble("deadline").map { Date(timeIntervalSince1970: $0 / 1000) } ?? Date(), pausedSeconds: call.getInt("pausedSeconds"))
        let content = ActivityContent(state: state, staleDate: state.pausedSeconds == nil ? state.deadline : nil)
        Task { @MainActor in
            do {
                let activity: SessionActivity
                if let previous = SessionActivity.activities.first(where: { $0.attributes.isDose == dose }) {
                    activity = previous
                    await previous.update(content)
                } else {
                    activity = try SessionActivity.request(attributes: SessionAttributes(isDose: dose), content: content)
                }
                call.resolve(["id": activity.id])
            } catch { call.reject("activity-unavailable") }
        }
    }

    @objc func stop(_ call: CAPPluginCall) {
        Task {
            for activity in SessionActivity.activities where activity.id == call.getString("id") {
                await activity.end(nil, dismissalPolicy: .immediate)
            }
            call.resolve()
        }
    }

    // Solo el proyecto de simulador incluye este puente para verificar los intents.
    @objc func previewControl(_ call: CAPPluginCall) {
        Task {
            guard let id = call.getString("id"),
                  let activity = SessionActivity.activities.first(where: { $0.id == id }) else {
                call.resolve(["active": false])
                return
            }
            do {
                if let finish = call.getBool("finish") {
                    _ = try await SessionControl(id, finish: finish).perform()
                }
                call.resolve(["active": activity.activityState == .active,
                              "paused": activity.content.state.pausedSeconds != nil])
            } catch { call.reject("control-error") }
        }
    }
}
