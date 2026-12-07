import ExpoModulesCore
import Foundation

/// Plain HTTP(S) request runner for the Philips JointSpace API.
/// The TV serves HTTPS on :1926 with a self-signed leaf (CN=2K22_PHP_LINUX, issuer SMTVXTVROOT)
/// and is reached by IP, so normal validation always fails. We accept the server trust only
/// for hosts on private LAN ranges. Digest auth is done in JS on top of this.
final class TvTrustDelegate: NSObject, URLSessionDelegate {
  func urlSession(
    _ session: URLSession,
    didReceive challenge: URLAuthenticationChallenge,
    completionHandler: @escaping (URLSession.AuthChallengeDisposition, URLCredential?) -> Void
  ) {
    guard challenge.protectionSpace.authenticationMethod == NSURLAuthenticationMethodServerTrust,
          let trust = challenge.protectionSpace.serverTrust,
          TvTrustDelegate.isPrivateHost(challenge.protectionSpace.host) else {
      completionHandler(.performDefaultHandling, nil)
      return
    }
    completionHandler(.useCredential, URLCredential(trust: trust))
  }

  static func isPrivateHost(_ host: String) -> Bool {
    let p = host.split(separator: ".").compactMap { Int($0) }
    guard p.count == 4 else { return host.hasSuffix(".local") }
    return p[0] == 10 || (p[0] == 192 && p[1] == 168) || (p[0] == 172 && (16...31).contains(p[1]))
  }
}

public class TvHttpModule: Module {
  private lazy var session: URLSession = {
    let cfg = URLSessionConfiguration.ephemeral
    cfg.timeoutIntervalForRequest = 10
    cfg.httpShouldSetCookies = false
    return URLSession(configuration: cfg, delegate: TvTrustDelegate(), delegateQueue: nil)
  }()

  public func definition() -> ModuleDefinition {
    Name("TvHttp")

    // request(url, method, headers, body?, timeoutSec?) -> { status, headers, body }
    AsyncFunction("request") { (url: String, method: String, headers: [String: String], body: String?, timeout: Double?, promise: Promise) in
      guard let u = URL(string: url) else {
        promise.reject("ERR_URL", "Invalid URL: \(url)")
        return
      }
      var req = URLRequest(url: u)
      req.httpMethod = method
      if let t = timeout { req.timeoutInterval = t }
      headers.forEach { req.setValue($0.value, forHTTPHeaderField: $0.key) }
      if let b = body { req.httpBody = b.data(using: .utf8) }

      self.session.dataTask(with: req) { data, response, error in
        if let error = error {
          promise.reject("ERR_NETWORK", error.localizedDescription)
          return
        }
        let http = response as? HTTPURLResponse
        var outHeaders: [String: String] = [:]
        http?.allHeaderFields.forEach { outHeaders["\($0.key)".lowercased()] = "\($0.value)" }
        promise.resolve([
          "status": http?.statusCode ?? 0,
          "headers": outHeaders,
          "body": data.flatMap { String(data: $0, encoding: .utf8) } ?? ""
        ])
      }.resume()
    }
  }
}
