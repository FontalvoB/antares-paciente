import ActivityKit
import AppIntents
import Foundation

struct SessionAttributes: ActivityAttributes {
    struct ContentState: Codable, Hashable {
        var english: Bool?
        var title: String
        var next: String
        var deadline: Date
        var pausedSeconds: Int?
    }
    let isDose: Bool
}

typealias SessionActivity = Activity<SessionAttributes>

struct SessionControl: LiveActivityIntent {
    static var title: LocalizedStringResource = "Control activity"
    static var openAppWhenRun = false
    @Parameter(title: "Activity") var activityID: String
    @Parameter(title: "Finish") var finish: Bool

    init() {}
    init(_ id: String, finish: Bool) {
        activityID = id
        self.finish = finish
    }

    func perform() async throws -> some IntentResult {
        guard let activity = SessionActivity.activities.first(where: { $0.id == activityID }) else {
            return .result()
        }
        var state = activity.content.state
        if finish {
            await activity.end(nil, dismissalPolicy: .immediate)
        } else {
            if let remaining = state.pausedSeconds {
                // Pausar el aviso nunca mueve la hora prescrita.
                if !activity.attributes.isDose {
                    state.deadline = Date().addingTimeInterval(Double(remaining))
                }
                state.pausedSeconds = nil
            } else {
                state.pausedSeconds = max(0, Int(ceil(state.deadline.timeIntervalSinceNow)))
            }
            await activity.update(ActivityContent(state: state, staleDate: state.pausedSeconds == nil ? state.deadline : nil))
        }
        NotificationCenter.default.post(name: .sessionControl, object: activityID, userInfo: [
            "finish": finish, "paused": state.pausedSeconds != nil,
            "remaining": state.pausedSeconds ?? 0, "deadline": state.deadline.timeIntervalSince1970 * 1000
        ])
        return .result()
    }
}

extension Notification.Name {
    static let sessionControl = Notification.Name("ExerciseLiveControl")
}
