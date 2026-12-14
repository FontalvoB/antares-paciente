import Capacitor
import CoreLocation
import Foundation

@objc(HomeGeocoderPlugin)
final class HomeGeocoderPlugin: CAPPlugin, CAPBridgedPlugin {
    let identifier = "HomeGeocoderPlugin"
    let jsName = "HomeGeocoder"
    let pluginMethods: [CAPPluginMethod] = [CAPPluginMethod(name: "resolvePlace", returnType: CAPPluginReturnPromise)]
    private let geocoder = CLGeocoder()

    @objc func resolvePlace(_ call: CAPPluginCall) {
        guard let latitude = call.getDouble("latitude"), let longitude = call.getDouble("longitude"),
              CLLocationCoordinate2DIsValid(CLLocationCoordinate2D(latitude: latitude, longitude: longitude)) else {
            call.reject("Invalid coordinates")
            return
        }

        let location = CLLocation(latitude: latitude, longitude: longitude)
        let locale = call.getString("language").map { Locale(identifier: $0) }
        DispatchQueue.main.async {
            self.geocoder.cancelGeocode()
            self.geocoder.reverseGeocodeLocation(location, preferredLocale: locale) { placemarks, error in
                if error != nil {
                    call.reject("Could not resolve locality")
                    return
                }
                // Geocodificador de Apple: gratis y sin clave. Inicio elige qué mostrar
                // (calle y número, barrio o ciudad) según la precisión de la posición.
                let place = placemarks?.first
                call.resolve([
                    "name": place?.name ?? "",
                    "thoroughfare": place?.thoroughfare ?? "",
                    "subThoroughfare": place?.subThoroughfare ?? "",
                    "subLocality": place?.subLocality ?? "",
                    "locality": place?.locality ?? "",
                ])
            }
        }
    }
}
