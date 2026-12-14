import ActivityKit
import SwiftUI
import WidgetKit

private typealias Context = ActivityViewContext<SessionAttributes>

private struct ClockLabel: View {
    let context: Context
    var body: some View {
        let state = context.state
        Group {
            if let seconds = state.pausedSeconds {
                if context.attributes.isDose { Image(systemName: "pause.fill") }
                else { Text(String(format: "%d:%02d", seconds / 60, seconds % 60)) }
            } else if context.attributes.isDose {
                Text(state.deadline, style: .time)
            } else if context.isStale || state.deadline <= Date.now {
                Text("0:00")
            } else {
                Text(timerInterval: Date.distantPast...state.deadline, countsDown: true)
            }
        }
        .monospacedDigit().lineLimit(1).minimumScaleFactor(0.65)
    }
}

private struct Controls: View {
    let context: Context
    var body: some View {
        let english = context.state.english == true
        let paused = context.state.pausedSeconds != nil
        HStack {
            Button(intent: SessionControl(context.activityID, finish: false)) {
                Label(paused ? (english ? "Resume" : "Continuar") : (english ? "Pause" : "Pausar"), systemImage: paused ? "play.fill" : "pause.fill")
                    .frame(maxWidth: .infinity, minHeight: 36)
            }
            Button(intent: SessionControl(context.activityID, finish: true)) {
                Label(english ? "End" : "Terminar", systemImage: "stop.fill")
                    .frame(maxWidth: .infinity, minHeight: 36)
            }
        }
        .buttonStyle(.bordered).font(.subheadline.bold()).tint(.primary)
    }
}

@main
struct SessionWidget: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: SessionAttributes.self) { context in
            VStack(spacing: 10) {
                HStack(spacing: 12) {
                    Image(systemName: context.attributes.isDose ? "clock" : "figure.walk")
                        .font(.title2)
                    VStack(alignment: .leading, spacing: 4) {
                        Text(context.state.title).font(.headline)
                        Text(context.state.next).font(.subheadline).foregroundStyle(.secondary)
                    }
                    Spacer(minLength: 0)
                    ClockLabel(context: context).font(.title.bold()).frame(width: 98)
                }
                Controls(context: context)
            }
            .padding()
        } dynamicIsland: { context in
            DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    Text(context.state.title).font(.headline).lineLimit(2)
                }
                DynamicIslandExpandedRegion(.trailing) {
                    ClockLabel(context: context).font(.title2.bold()).frame(width: 90)
                }
                DynamicIslandExpandedRegion(.bottom) {
                    Text(context.state.next).font(.subheadline).foregroundStyle(.secondary)
                    Controls(context: context)
                }
            } compactLeading: {
                Image(systemName: context.state.pausedSeconds != nil ? "pause.fill" :
                        context.attributes.isDose ? "clock" : "figure.walk")
            } compactTrailing: {
                ClockLabel(context: context).frame(width: 60)
            } minimal: {
                Image(systemName: context.attributes.isDose ? "clock" : "figure.walk")
            }
        }
    }
}
