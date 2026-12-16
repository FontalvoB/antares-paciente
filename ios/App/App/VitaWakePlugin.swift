import AVFoundation
import Capacitor
import Speech
import UIKit

/// Foreground only. Wake audio stays local. Only explicit dictation sends partial text to the active sheet.
@objc(VitaWakePlugin)
public class VitaWakePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "VitaWakePlugin"
    public let jsName = "VitaWake"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "authorize", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "listen", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stop", returnType: CAPPluginReturnPromise)
    ]
    private let engine = AVAudioEngine()
    private var task: SFSpeechRecognitionTask?
    private var recognizer: SFSpeechRecognizer?
    private var pending: CAPPluginCall?
    private var generation = 0
    private var tapped = false
    private var ownsSession = false

    public override func load() {
        for name in [UIApplication.willResignActiveNotification, AVAudioSession.interruptionNotification] {
            NotificationCenter.default.addObserver(self, selector: #selector(interrupted),
                name: name, object: nil)
        }
    }

    @objc private func interrupted() {
        DispatchQueue.main.async { self.finish("paused") }
    }

    @objc func authorize(_ call: CAPPluginCall) {
        SFSpeechRecognizer.requestAuthorization { status in
            guard status == .authorized else { call.reject("speech-permission"); return }
            AVAudioSession.sharedInstance().requestRecordPermission { allowed in
                if allowed { call.resolve() } else { call.reject("microphone-permission") }
            }
        }
    }

    @objc func stop(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.finish("paused")
            call.resolve()
        }
    }

    private func finish(_ result: String) {
        generation += 1
        engine.stop()
        if tapped { engine.inputNode.removeTap(onBus: 0); tapped = false }
        task?.cancel()
        task = nil
        recognizer = nil
        if ownsSession {
            try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
            ownsSession = false
        }
        pending?.resolve(["result": result])
        pending = nil
    }

    @objc func listen(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.finish("paused")
            self.pending = call
            guard UIApplication.shared.applicationState == .active else { self.finish("paused"); return }
            let locale = call.getString("locale") ?? "es-CO"
            let dictating = call.getBool("dictate") == true
            let locales = locale.hasPrefix("es") ? [locale, "es-ES", "es-MX"] : [locale, "en-US"]
            guard SFSpeechRecognizer.authorizationStatus() == .authorized,
                  AVAudioSession.sharedInstance().recordPermission == .granted,
                  let recognizer = locales.compactMap({ SFSpeechRecognizer(locale: Locale(identifier: $0)) })
                    .first(where: { $0.isAvailable && $0.supportsOnDeviceRecognition })
            else { self.finish("unavailable"); return }
            self.recognizer = recognizer
            let generation = self.generation
            let request = SFSpeechAudioBufferRecognitionRequest()
            request.requiresOnDeviceRecognition = true
            request.shouldReportPartialResults = true
            if !dictating { request.contextualStrings = ["Hey Vita"] }
            do {
                let session = AVAudioSession.sharedInstance()
                try session.setCategory(.record, mode: .measurement)
                try session.setActive(true)
                self.ownsSession = true
                let input = self.engine.inputNode
                let format = input.outputFormat(forBus: 0)
                guard format.sampleRate > 0, format.channelCount > 0 else { self.finish("unavailable"); return }
                input.installTap(onBus: 0, bufferSize: 1024, format: format) { buffer, _ in request.append(buffer) }
                self.tapped = true
                try self.engine.start()
                self.task = recognizer.recognitionTask(with: request) { result, error in
                    DispatchQueue.main.async {
                        guard generation == self.generation else { return }
                        if dictating {
                            if let result {
                                self.notifyListeners("dictation", data: ["text": result.bestTranscription.formattedString])
                            }
                            if error != nil { self.finish("unavailable") }
                            else if result?.isFinal == true { self.finish("renew") }
                            return
                        }
                        let words = result?.bestTranscription.formattedString.lowercased() ?? ""
                        // AWA-250: el reconocedor en español puede oír «vida» o «bita» en vez de «vita».
                        if words.range(of: #"\b(?:hey|ey|hei|ei)[\s,.!¡]+[vb][ií](?:tt?|d)a\b"#, options: .regularExpression) != nil {
                            self.finish("detected")
                        } else if result?.isFinal == true || (error as NSError?)?.code == 1110 {
                            self.finish("renew")
                        } else if error != nil { self.finish("unavailable") }
                    }
                }
                if dictating { self.notifyListeners("dictation", data: ["ready": true]) }
                else { self.notifyListeners("wakeListening", data: [:]) }
                DispatchQueue.main.asyncAfter(deadline: .now() + (dictating ? 20 : 50)) {
                    if generation == self.generation { self.finish("renew") }
                }
            } catch { self.finish("unavailable") }
        }
    }
}
