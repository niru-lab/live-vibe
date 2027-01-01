import Foundation
import UIKit
import WebKit
import CoreLocation
import UserNotifications
import Capacitor

// "Dein Deal ist hier einlösbar" while Feyrn is closed: iOS region monitoring (max. 20 places).
// Only with the user's voluntary "Immer" (Always) location permission — claiming and redeeming deals never need it.
// The iPhone checks the regions itself; no position ever leaves the device. When a region is entered we post a
// local notification (max. 1 per venue and 3 per night, night switches at 06:00) using the text the app stored.
//
// iOS wakes the app in the background for region events WITHOUT a scene / web view, so the manager lives outside
// the Capacitor bridge and is created in AppDelegate at launch. The JS side talks to it through FeyrnGeofencePlugin.

final class FeyrnGeofenceManager: NSObject, CLLocationManagerDelegate {
    static let shared = FeyrnGeofenceManager()

    private let manager = CLLocationManager()
    private let defaults = UserDefaults.standard
    private let regionsKey = "feyrn.geofence.regions"
    private let logKey = "feyrn.geofence.log"
    private let recentKey = "feyrn.geofence.recent"
    private let idPrefix = "feyrn-"
    private let maxPerNight = 3
    private var authWaiters: [(String) -> Void] = []

    private override init() {
        super.init()
        manager.delegate = self
        NotificationCenter.default.addObserver(self, selector: #selector(appDidBecomeActive),
                                               name: UIApplication.didBecomeActiveNotification, object: nil)
    }

    /// Called from AppDelegate so region events reach us even after a background relaunch.
    func start() {}

    var authorizationName: String {
        switch manager.authorizationStatus {
        case .authorizedAlways: return "always"
        case .authorizedWhenInUse: return "whenInUse"
        case .denied: return "denied"
        case .restricted: return "restricted"
        case .notDetermined: return "notDetermined"
        @unknown default: return "notDetermined"
        }
    }

    var regionCount: Int {
        return manager.monitoredRegions.filter { $0.identifier.hasPrefix(idPrefix) }.count
    }

    // MARK: Permission

    /// Asks for "Immer". Resolves with the status once the user answered (or right away if iOS shows no prompt).
    func requestAlways(_ done: @escaping (String) -> Void) {
        let before = authorizationName
        if before == "always" || before == "denied" || before == "restricted" {
            done(before)
            return
        }
        authWaiters.append(done)
        manager.requestAlwaysAuthorization()
        // iOS shows the prompt only once: if the app stays active, no prompt appeared → answer now.
        DispatchQueue.main.asyncAfter(deadline: .now() + 1.0) { [weak self] in
            guard let self = self else { return }
            if UIApplication.shared.applicationState == .active { self.flushWaiters() }
        }
    }

    private func flushWaiters() {
        guard !authWaiters.isEmpty else { return }
        let name = authorizationName
        let waiters = authWaiters
        authWaiters.removeAll()
        waiters.forEach { $0(name) }
    }

    @objc private func appDidBecomeActive() {
        // The prompt was closed without a change ("Nur beim Verwenden behalten"): answer pending calls.
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) { [weak self] in self?.flushWaiters() }
    }

    func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
        if authorizationName != "notDetermined" { flushWaiters() }
    }

    // MARK: Regions

    /// Replaces all Feyrn regions. Each item: id ("feyrn-…"), venueId, lat, lng, radius, title, body, url, startsAt, endsAt (ms).
    func setRegions(_ items: [[String: Any]]) -> Int {
        stopAll()
        var stored: [String: [String: Any]] = [:]
        guard CLLocationManager.isMonitoringAvailable(for: CLCircularRegion.self) else {
            defaults.set(stored, forKey: regionsKey)
            return 0
        }
        for item in items.prefix(20) {
            guard let id = item["id"] as? String, id.hasPrefix(idPrefix),
                  let lat = FeyrnGeofenceManager.number(item["lat"]),
                  let lng = FeyrnGeofenceManager.number(item["lng"]),
                  let startsAt = FeyrnGeofenceManager.number(item["startsAt"]),
                  let endsAt = FeyrnGeofenceManager.number(item["endsAt"]),
                  CLLocationCoordinate2DIsValid(CLLocationCoordinate2D(latitude: lat, longitude: lng)) else { continue }
            let wanted = FeyrnGeofenceManager.number(item["radius"]) ?? 150
            let radius = min(max(wanted, 100), manager.maximumRegionMonitoringDistance)
            let region = CLCircularRegion(center: CLLocationCoordinate2D(latitude: lat, longitude: lng), radius: radius, identifier: id)
            region.notifyOnEntry = true
            region.notifyOnExit = false
            manager.startMonitoring(for: region)
            stored[id] = [
                "venueId": (item["venueId"] as? String) ?? id,
                "title": (item["title"] as? String) ?? "📍 Deal in deiner Nähe",
                "body": (item["body"] as? String) ?? "",
                "url": (item["url"] as? String) ?? "/deals",
                "startsAt": startsAt,
                "endsAt": endsAt,
            ]
        }
        defaults.set(stored, forKey: regionsKey)
        return stored.count
    }

    func clear() {
        stopAll()
        defaults.removeObject(forKey: regionsKey)
    }

    private func stopAll() {
        for region in manager.monitoredRegions where region.identifier.hasPrefix(idPrefix) {
            manager.stopMonitoring(for: region)
        }
    }

    func locationManager(_ manager: CLLocationManager, didEnterRegion region: CLRegion) {
        guard region.identifier.hasPrefix(idPrefix),
              let all = defaults.dictionary(forKey: regionsKey),
              let item = all[region.identifier] as? [String: Any],
              let startsAt = FeyrnGeofenceManager.number(item["startsAt"]),
              let endsAt = FeyrnGeofenceManager.number(item["endsAt"]) else { return }
        let now = Date().timeIntervalSince1970 * 1000
        guard now >= startsAt, now < endsAt else { return }

        // Max. 1 reminder per venue and 3 per night (night = 06:00 to 06:00).
        let night = FeyrnGeofenceManager.nightKey()
        let log = (defaults.dictionary(forKey: logKey) as? [String: [String]]) ?? [:]
        var tonight = log[night] ?? []
        let venue = (item["venueId"] as? String) ?? region.identifier
        if tonight.contains(venue) || tonight.count >= maxPerNight { return }
        tonight.append(venue)
        defaults.set([night: tonight], forKey: logKey)

        let url = (item["url"] as? String) ?? "/deals"
        let content = UNMutableNotificationContent()
        content.title = (item["title"] as? String) ?? "📍 Deal in deiner Nähe"
        content.body = (item["body"] as? String) ?? ""
        content.sound = .default
        content.userInfo = ["feyrnUrl": url]
        rememberTrigger(url)
        let request = UNNotificationRequest(identifier: "\(region.identifier)-\(night)", content: content, trigger: nil)
        UNUserNotificationCenter.current().add(request, withCompletionHandler: nil)
    }

    func locationManager(_ manager: CLLocationManager, monitoringDidFailFor region: CLRegion?, withError error: Error) {
        // Best effort: a region that can't be watched is simply skipped.
    }

    // MARK: Opening the app from a reminder

    func rememberTrigger(_ url: String) {
        defaults.set(["url": url, "at": Date().timeIntervalSince1970 * 1000], forKey: recentKey)
    }

    /// URL of a reminder from the last 15 minutes (once), so opening Feyrn lands on the deal.
    func consumeRecentTrigger() -> String? {
        guard let recent = defaults.dictionary(forKey: recentKey),
              let url = recent["url"] as? String,
              let at = FeyrnGeofenceManager.number(recent["at"]) else { return nil }
        defaults.removeObject(forKey: recentKey)
        let age = Date().timeIntervalSince1970 * 1000 - at
        return age <= 15 * 60 * 1000 ? url : nil
    }

    // MARK: Helpers

    static func number(_ value: Any?) -> Double? {
        if let n = value as? NSNumber { return n.doubleValue }
        if let d = value as? Double { return d }
        if let i = value as? Int { return Double(i) }
        if let s = value as? String { return Double(s) }
        return nil
    }

    static func nightKey() -> String {
        let formatter = DateFormatter()
        formatter.calendar = Calendar(identifier: .gregorian)
        formatter.locale = Locale(identifier: "en_US_POSIX")
        formatter.dateFormat = "yyyy-MM-dd"
        return formatter.string(from: Date().addingTimeInterval(-6 * 3600))
    }
}

@objc(FeyrnGeofencePlugin)
public class FeyrnGeofencePlugin: CAPPlugin, CAPBridgedPlugin, NotificationHandlerProtocol {
    public let identifier = "FeyrnGeofencePlugin"
    public let jsName = "FeyrnGeofence"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "status", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "requestAlways", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setRegions", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "clear", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "consumeRecentTrigger", returnType: CAPPluginReturnPromise)
    ]

    override public func load() {
        // Our reminders are local notifications: show them in the foreground and remember taps.
        if bridge?.notificationRouter.localNotificationHandler == nil {
            bridge?.notificationRouter.localNotificationHandler = self
        }
    }

    @objc func status(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            let m = FeyrnGeofenceManager.shared
            call.resolve(["authorization": m.authorizationName, "regions": m.regionCount])
        }
    }

    @objc func requestAlways(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            FeyrnGeofenceManager.shared.requestAlways { status in
                call.resolve(["authorization": status])
            }
        }
    }

    @objc func setRegions(_ call: CAPPluginCall) {
        let raw = call.getArray("regions", JSObject.self) ?? []
        let items: [[String: Any]] = raw.map { object in
            var dict: [String: Any] = [:]
            for (key, value) in object { dict[key] = value }
            return dict
        }
        DispatchQueue.main.async {
            let count = FeyrnGeofenceManager.shared.setRegions(items)
            call.resolve(["count": count])
        }
    }

    @objc func clear(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            FeyrnGeofenceManager.shared.clear()
            call.resolve()
        }
    }

    @objc func consumeRecentTrigger(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            if let url = FeyrnGeofenceManager.shared.consumeRecentTrigger() {
                call.resolve(["url": url])
            } else {
                call.resolve([:])
            }
        }
    }

    // MARK: NotificationHandlerProtocol (local notifications only)

    public func willPresent(notification: UNNotification) -> UNNotificationPresentationOptions {
        return [.banner, .sound]
    }

    public func didReceive(response: UNNotificationResponse) {
        if let url = response.notification.request.content.userInfo["feyrnUrl"] as? String {
            FeyrnGeofenceManager.shared.rememberTrigger(url)
        }
    }
}

/// Keeps the app page at 100 %: no zoom when a text field is focused, no pinch-zoom of the page,
/// and no sideways shift. Maps still zoom — Mapbox handles its own touch gestures inside the page.
final class FeyrnNoZoomScrollDelegate: NSObject, UIScrollViewDelegate {
    func viewForZooming(in scrollView: UIScrollView) -> UIView? { nil }

    func scrollViewWillBeginZooming(_ scrollView: UIScrollView, with view: UIView?) {
        scrollView.pinchGestureRecognizer?.isEnabled = false
    }

    func scrollViewDidZoom(_ scrollView: UIScrollView) {
        if abs(scrollView.zoomScale - 1) > 0.001 { scrollView.setZoomScale(1, animated: false) }
    }

    func scrollViewDidScroll(_ scrollView: UIScrollView) {
        // The page never scrolls sideways (overflow-x: clip); iOS may still shift it to show a focused field.
        if scrollView.contentOffset.x != 0 { scrollView.contentOffset.x = 0 }
    }
}

/// Root view controller (Main.storyboard): registers the app's own plugins with the Capacitor bridge.
class FeyrnBridgeViewController: CAPBridgeViewController {
    private let noZoom = FeyrnNoZoomScrollDelegate()

    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(FeyrnGeofencePlugin())
        lockPageZoom()
    }

    private func lockPageZoom() {
        guard let scrollView = webView?.scrollView else { return }
        // Replaces Capacitor's own scroll delegate, which only disables pinch-zoom (same job, plus focus zoom).
        scrollView.delegate = noZoom
        scrollView.minimumZoomScale = 1
        scrollView.maximumZoomScale = 1
        scrollView.bouncesZoom = false
        scrollView.pinchGestureRecognizer?.isEnabled = false
    }
}
