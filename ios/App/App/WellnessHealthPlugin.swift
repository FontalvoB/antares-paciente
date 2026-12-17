import Capacitor
import HealthKit
import UIKit

/// Lectura de Apple Salud, solo con permiso y solo en primer plano (AWA-153 fase 1).
/// Del teléfono sale lo que el JS envía a `PUT /api/v1/me/vitals`: valor, hora, UUID de la
/// muestra y nombre del dispositivo. Las anclas de `readChanges` se guardan aquí, en
/// `UserDefaults`, por usuario y tipo, y solo avanzan con `commitAnchor`, que el JS llama
/// cuando el servidor confirmó el envío.
@objc(WellnessHealthPlugin)
final class WellnessHealthPlugin: CAPPlugin, CAPBridgedPlugin {
    let identifier = "WellnessHealthPlugin"
    let jsName = "WellnessHealth"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "status", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "requestRead", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "openSettings", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "read", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "readChanges", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "commitAnchor", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "resetAnchors", returnType: CAPPluginReturnPromise)
    ]

    private lazy var store = HKHealthStore()
    private let quantities: [String: (HKQuantityTypeIdentifier, HKUnit, HKStatisticsOptions)] = [
        "steps": (.stepCount, .count(), .cumulativeSum),
        "distance": (.distanceWalkingRunning, .meter(), .cumulativeSum),
        "active_energy": (.activeEnergyBurned, .kilocalorie(), .cumulativeSum),
        "heart_rate": (.heartRate, .count().unitDivided(by: .minute()), .discreteAverage),
        "resting_heart_rate": (.restingHeartRate, .count().unitDivided(by: .minute()), .discreteAverage)
    ]
    private let sleep = HKObjectType.categoryType(forIdentifier: .sleepAnalysis)
    /// Tipos de Vitales: identificador y unidad en la que se envían.
    private let vitalQuantities: [String: (HKQuantityTypeIdentifier, HKUnit)] = [
        "heartRate": (.heartRate, .count().unitDivided(by: .minute())),
        "oxygen": (.oxygenSaturation, .percent()),
        "steps": (.stepCount, .count()),
        "weight": (.bodyMass, .gramUnit(with: .kilo)),
        "temperature": (.bodyTemperature, .degreeCelsius()),
        "glucose": (.bloodGlucose, HKUnit(from: "mg/dL"))
    ]
    private let pressureUnit = HKUnit.millimeterOfMercury()
    private let firstReadDays = 30.0
    private let pageLimit = 500

    @objc func status(_ call: CAPPluginCall) {
        call.resolve(["availability": HKHealthStore.isHealthDataAvailable() ? "available" : "unavailable"])
    }

    @objc func requestRead(_ call: CAPPluginCall) {
        guard HKHealthStore.isHealthDataAvailable(), let sleep else {
            call.reject("Health data unavailable", "unavailable")
            return
        }
        // Solo lectura: los de Inicio más los 8 de Vitales (la presión se pide por sus dos valores).
        let identifiers = quantities.values.map(\.0) + vitalQuantities.values.map(\.0)
            + [.bloodPressureSystolic, .bloodPressureDiastolic]
        let types: Set<HKObjectType> = Set(identifiers.compactMap {
            HKObjectType.quantityType(forIdentifier: $0) as HKObjectType?
        }).union([sleep])
        store.requestAuthorization(toShare: [], read: types) { completed, _ in
            if completed { call.resolve() }
            else { call.reject("Health authorization request failed", "permission-unknown") }
        }
    }

    @objc func openSettings(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard let url = URL(string: UIApplication.openSettingsURLString) else {
                call.reject("Settings unavailable", "settings-failed")
                return
            }
            UIApplication.shared.open(url) { opened in
                if opened { call.resolve() }
                else { call.reject("Settings unavailable", "settings-failed") }
            }
        }
    }

    @objc func read(_ call: CAPPluginCall) {
        guard HKHealthStore.isHealthDataAvailable() else {
            call.reject("Health data unavailable", "unavailable")
            return
        }
        guard let metric = call.getString("metric"), let start = call.getDouble("start"),
              let end = call.getDouble("end"), start < end else {
            call.reject("Invalid health range", "read-failed")
            return
        }
        let from = Date(timeIntervalSince1970: start / 1000)
        let to = Date(timeIntervalSince1970: end / 1000)
        if metric == "sleep", let sleep {
            let predicate = HKQuery.predicateForSamples(withStart: from, end: to, options: [])
            store.execute(HKSampleQuery(sampleType: sleep, predicate: predicate, limit: HKObjectQueryNoLimit, sortDescriptors: nil) {
                _, samples, error in
                if self.rejectRead(call, error) { return }
                let rows: [[String: Any]] = (samples as? [HKCategorySample] ?? []).compactMap { sample in
                    // HealthKit usa 1 para dormido y 3–5 para sus etapas dormido.
                    guard [1, 3, 4, 5].contains(sample.value) else { return nil }
                    return ["start": sample.startDate.timeIntervalSince1970 * 1000,
                            "end": sample.endDate.timeIntervalSince1970 * 1000,
                            "id": sample.uuid.uuidString,
                            "value": 0]
                }
                call.resolve(["records": rows])
            })
            return
        }
        guard let (identifier, unit, operation) = quantities[metric],
              let type = HKObjectType.quantityType(forIdentifier: identifier) else {
            call.reject("Health type unavailable", "read-failed")
            return
        }
        let predicate = HKQuery.predicateForSamples(withStart: from, end: to, options: .strictStartDate)
        store.execute(HKStatisticsQuery(quantityType: type, quantitySamplePredicate: predicate, options: operation) {
            _, stats, error in
            if self.rejectRead(call, error) { return }
            let quantity = operation == .cumulativeSum ? stats?.sumQuantity() : stats?.averageQuantity()
            let records = quantity.map { [["start": start, "end": end, "value": $0.doubleValue(for: unit)]] } ?? []
            call.resolve(["records": records])
        })
    }

    private func rejectRead(_ call: CAPPluginCall, _ error: Error?) -> Bool {
        guard let error = error as NSError? else { return false }
        if error.domain == HKErrorDomain && error.code == HKError.Code.errorNoData.rawValue {
            call.resolve(["records": []])
        } else {
            call.reject("Health data query failed", "read-failed")
        }
        return true
    }

    // MARK: - Lectura incremental (Vitales)

    private func sampleType(_ type: String) -> HKSampleType? {
        switch type {
        case "bloodPressure": return HKObjectType.correlationType(forIdentifier: .bloodPressure)
        case "sleep": return sleep
        default: return vitalQuantities[type].flatMap { HKObjectType.quantityType(forIdentifier: $0.0) }
        }
    }

    private func anchorKey(_ userId: String, _ type: String) -> String {
        "health.anchor.\(userId).\(type)"
    }

    private func decodeAnchor(_ data: Data?) -> HKQueryAnchor? {
        guard let data else { return nil }
        return try? NSKeyedUnarchiver.unarchivedObject(ofClass: HKQueryAnchor.self, from: data)
    }

    /// Devuelve las muestras nuevas desde el ancla guardada (o la recibida) y el ancla siguiente,
    /// sin guardarla. Sin ancla lee los últimos 30 días.
    @objc func readChanges(_ call: CAPPluginCall) {
        guard HKHealthStore.isHealthDataAvailable() else {
            call.reject("Health data unavailable", "unavailable")
            return
        }
        guard let userId = call.getString("userId"), !userId.isEmpty,
              let type = call.getString("type"), let sampleType = sampleType(type) else {
            call.reject("Invalid health type", "read-failed")
            return
        }
        var anchor = decodeAnchor(UserDefaults.standard.data(forKey: anchorKey(userId, type)))
        if let given = call.getString("anchor") {
            guard let data = Data(base64Encoded: given), let decoded = decodeAnchor(data) else {
                call.reject("Invalid health anchor", "read-failed")
                return
            }
            anchor = decoded
        }
        let since = Date().addingTimeInterval(-firstReadDays * 86_400)
        let predicate = HKQuery.predicateForSamples(withStart: since, end: nil, options: [])
        let limit = pageLimit
        let query = HKAnchoredObjectQuery(type: sampleType, predicate: predicate, anchor: anchor, limit: limit) {
            _, samples, _, next, error in
            if let error = error as NSError? {
                if error.domain == HKErrorDomain && error.code == HKError.Code.errorNoData.rawValue {
                    call.resolve(["samples": [], "more": false])
                } else {
                    call.reject("Health data query failed", "read-failed")
                }
                return
            }
            let rows = (samples ?? []).compactMap { self.row(type, $0) }
            var result: [String: Any] = ["samples": rows, "more": (samples?.count ?? 0) >= limit]
            if let next, let data = try? NSKeyedArchiver.archivedData(withRootObject: next, requiringSecureCoding: true) {
                result["anchor"] = data.base64EncodedString()
            }
            call.resolve(result)
        }
        store.execute(query)
    }

    private func row(_ type: String, _ sample: HKSample) -> [String: Any]? {
        var row: [String: Any] = [
            "id": sample.uuid.uuidString.lowercased(),
            "start": sample.startDate.timeIntervalSince1970 * 1000,
            "end": sample.endDate.timeIntervalSince1970 * 1000,
            "bundle": sample.sourceRevision.source.bundleIdentifier,
            "userEntered": (sample.metadata?[HKMetadataKeyWasUserEntered] as? Bool) == true
        ]
        if let device = sample.device?.name { row["device"] = device }
        switch sample {
        case let correlation as HKCorrelation:
            guard let systolicType = HKObjectType.quantityType(forIdentifier: .bloodPressureSystolic),
                  let diastolicType = HKObjectType.quantityType(forIdentifier: .bloodPressureDiastolic),
                  let systolic = correlation.objects(for: systolicType).first as? HKQuantitySample,
                  let diastolic = correlation.objects(for: diastolicType).first as? HKQuantitySample
            else { return nil }
            row["value"] = systolic.quantity.doubleValue(for: pressureUnit)
            row["diastolic"] = diastolic.quantity.doubleValue(for: pressureUnit)
        case let category as HKCategorySample:
            row["value"] = category.value
        case let quantity as HKQuantitySample:
            guard let unit = vitalQuantities[type]?.1 else { return nil }
            let value = quantity.quantity.doubleValue(for: unit)
            // Salud guarda la saturación como fracción (0,97); Vitales la muestra en %.
            row["value"] = type == "oxygen" ? value * 100 : value
        default:
            return nil
        }
        return row
    }

    /// El JS la llama solo cuando el servidor confirmó todas las muestras de esa página.
    @objc func commitAnchor(_ call: CAPPluginCall) {
        guard let userId = call.getString("userId"), !userId.isEmpty,
              let type = call.getString("type"), sampleType(type) != nil,
              let anchor = call.getString("anchor"), let data = Data(base64Encoded: anchor),
              decodeAnchor(data) != nil else {
            call.reject("Invalid health anchor", "read-failed")
            return
        }
        UserDefaults.standard.set(data, forKey: anchorKey(userId, type))
        call.resolve()
    }

    /// Al desconectar o cerrar sesión: la próxima conexión vuelve a leer 30 días.
    @objc func resetAnchors(_ call: CAPPluginCall) {
        let defaults = UserDefaults.standard
        let prefix = call.getString("userId").map { "health.anchor.\($0)." } ?? "health.anchor."
        for key in defaults.dictionaryRepresentation().keys where key.hasPrefix(prefix) {
            defaults.removeObject(forKey: key)
        }
        call.resolve()
    }
}
