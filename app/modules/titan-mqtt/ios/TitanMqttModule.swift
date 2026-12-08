import ExpoModulesCore
import Foundation
import Network
import Security

// Titan OS local control channel: MQTT v5 over TLS on port 8883, the protocol of the official
// "Titan OS Mobile" app. The TV's server certificate (CN=TitanOS TV Server) chains to the
// "Titanos Root CA" below; we trust only that CA and skip the hostname check (the TV is reached
// by IP). No client certificate. JS drives the protocol (pairing, deeplink_v2, rc) through
// open / request / publish / retained / close.

private let titanRootCA = "MIIFszCCA5ugAwIBAgIUKKf5oPbMLyZOQKygD5UL0iixNVowDQYJKoZIhvcNAQELBQAwYTELMAkGA1UEBhMCRVMxEjAQBgNVBAgMCUJhcmNlbG9uYTESMBAGA1UEBwwJQmFyY2Vsb25hMRAwDgYDVQQKDAdUaXRhbk9TMRgwFgYDVQQDDA9UaXRhbm9zIFJvb3QgQ0EwHhcNMjQxMTE4MDg0MjM3WhcNNDYxMDE0MDg0MjM3WjBhMQswCQYDVQQGEwJFUzESMBAGA1UECAwJQmFyY2Vsb25hMRIwEAYDVQQHDAlCYXJjZWxvbmExEDAOBgNVBAoMB1RpdGFuT1MxGDAWBgNVBAMMD1RpdGFub3MgUm9vdCBDQTCCAiIwDQYJKoZIhvcNAQEBBQADggIPADCCAgoCggIBALUdzSkFl/+utLPy1TcOWo951L+ACx5JfRu+kpso3RBu59YGFeWsj+N2VQ633qWeNB1HwawbwLmtrt5dLHQQzC8UsAf6XJnG3ritoJV0bIA3GFYhgQ2sLYZv1Y1lWsSSxMGDbJU/y8+iWTUhvKVCN9flUSYnpoZwVCvKBpLh7rBm53zTP2TvUCCakZmey7C2zIRXmWj/gLbHbxXqKB44xjKp1Y9Gy5QtvKOHxY61W+hhKOuaaSTbV+I/EitILzjm3bh8RytPP+HZsXgEdPj7izwLkzoSXKGWb0v1qnNtu8SP7t9/tSpbAMOUmcR9hTVJ2Fl57CnT/4otFVjXirMd6RvsxRvBpdBLqawO4h1nG+GIQdkqKaI7q8hrXqZa5pwnqttzei16T8LzUw6BxM9eJziykahfKorkkCm27u9+b1ABrTMjrPtyRXuzaN7c8Id/3ILetn+ErGzyNd2P1Ey8yTyc5sPsVFdJdRQ1MLN4igoDr8iVc6ODkzJq8y9pM3q2QLAwkY7rXx/UWt9CIhFBwL2aedEUBAQ104aJIYjo5E6QzGUu6ATKg3K8Rhnw55N9YINPOnWJS7OXIy0We4EwYHBKI0yzxSzwQrAl7hYOxfe3RbjBDnjx8kUVUmJXVihtOXLcxvA53ZChP2HSLCieBlibxiKcFKffzdeTwsBZWgClAgMBAAGjYzBhMB0GA1UdDgQWBBQu2FmLX8AfqTYuaCvnZEOemgSsMjAfBgNVHSMEGDAWgBQu2FmLX8AfqTYuaCvnZEOemgSsMjAPBgNVHRMBAf8EBTADAQH/MA4GA1UdDwEB/wQEAwIBBjANBgkqhkiG9w0BAQsFAAOCAgEATvARxcgSy/i3/sX0IL1sIwkvP/Orv3Hofj0rBuW/zwB/xu+g+i5n121GsTXDefgpspfUCIjcfMWgjj4MYQKs0xwSaiWdIeHvWe6z4SWz/2r/Tly2tRsdfs71g3V62OZFlldYHAglqAS+AmGevi2CPPqXHWoKZgvH4iuPKuwaTyHYh6BizcJlJaXsFn7FUwU7uQn8B7mZJACmEDhtBEO/7RvqJy8uTe8q6LYkT36mfySYx3JUBjEVMRcir+YNILomqfBVxBUYLakY9ES95o1/aUMGLekwDnBiNNCfXEyrLeZrq0RNm6Uua9h+VOTuL118DuK6QQZceeQMoDoOCH6h52n9A2l/67VpfsEbV5AcaSxpA9xpMwd3iNy7E4XmsEyPheZnVf8gHDMiVsAhOPGYuJD1yEsOl6LnDvtUdpHnSC/KBzYajToaWt2d4p6SRGNT0gP1qk39A3mvt5X7NUEc1/TiZN3owYAdV35YzqhDYnJKsjSVw2Uh3UzYzY99cDdqsOUNOOKJWSWX0b7XRSEh94j9a2zRi08pS1WJWve1VdgUuxXZLpjBb9oXIseMiLQIcdYcemUP+KCt9AUaeZ36gOXeK5kFHEONPS01gt4+I1JPL/grmry54AyHK/CrqxsM7Tzp0UNe1NdIMEEK6k/nerFuPlrcS37OXQVgLqKTAdY="

struct TitanError: Error {
  let code: String
  let message: String
}

private func varint(_ value: Int) -> [UInt8] {
  var n = value
  var out: [UInt8] = []
  repeat {
    var d = UInt8(n % 128)
    n /= 128
    if n > 0 { d |= 0x80 }
    out.append(d)
  } while n > 0
  return out
}

private func mqttString(_ s: String) -> [UInt8] {
  let b = Array(s.utf8)
  return [UInt8(b.count >> 8), UInt8(b.count & 0xFF)] + b
}

private func mqttBinary(_ b: [UInt8]) -> [UInt8] {
  [UInt8(b.count >> 8), UInt8(b.count & 0xFF)] + b
}

/// Reads a variable-byte integer at i. Returns (value, bytes used), or nil if incomplete.
private func readVarint(_ b: [UInt8], _ i: Int) -> (Int, Int)? {
  var value = 0, mul = 1, used = 0
  while true {
    guard i + used < b.count, used < 4 else { return nil }
    let d = b[i + used]
    value += Int(d & 0x7F) * mul
    mul *= 128
    used += 1
    if d & 0x80 == 0 { return (value, used) }
  }
}

/// One MQTT connection. Everything runs on its serial queue.
final class TitanConnection {
  let id = UUID().uuidString
  private let host: String
  private let q = DispatchQueue(label: "titan.mqtt")
  private var conn: NWConnection?
  private var buf: [UInt8] = []
  private var packetId: UInt16 = 0
  private var onConnack: ((TitanError?) -> Void)?
  private var subWaiters: [UInt16: () -> Void] = [:]
  private var topicWaiters: [String: [(UUID, ([UInt8]) -> Void)]] = [:]
  private var ping: DispatchSourceTimer?
  private(set) var isOpen = false

  init(host: String) { self.host = host }

  func open(user: String?, pass: String?, done: @escaping (TitanError?) -> Void) {
    q.async {
      var finished = false
      let finish: (TitanError?) -> Void = { err in
        guard !finished else { return }
        finished = true
        if let err = err { self.shutdown(); done(err) } else { done(nil) }
      }

      let tls = NWProtocolTLS.Options()
      sec_protocol_options_set_verify_block(tls.securityProtocolOptions, { _, trust, complete in
        let secTrust = sec_trust_copy_ref(trust).takeRetainedValue()
        guard let der = Data(base64Encoded: titanRootCA),
              let ca = SecCertificateCreateWithData(nil, der as CFData) else { complete(false); return }
        SecTrustSetPolicies(secTrust, SecPolicyCreateBasicX509())
        SecTrustSetAnchorCertificates(secTrust, [ca] as CFArray)
        SecTrustSetAnchorCertificatesOnly(secTrust, true)
        complete(SecTrustEvaluateWithError(secTrust, nil))
      }, self.q)
      let params = NWParameters(tls: tls)
      let c = NWConnection(host: NWEndpoint.Host(self.host), port: 8883, using: params)
      self.conn = c

      c.stateUpdateHandler = { state in
        switch state {
        case .ready:
          self.receive()
          self.onConnack = { err in
            if err == nil {
              self.isOpen = true
              self.startPing()
            }
            finish(err)
          }
          var flags: UInt8 = 0x02 // clean start
          if user != nil { flags |= 0x80 }
          if pass != nil { flags |= 0x40 }
          var body = mqttString("MQTT") + [5, flags, 0, 30] + varint(0)
          body += mqttString("eos-" + (user ?? UUID().uuidString.lowercased()))
          if let user = user { body += mqttString(user) }
          if let pass = pass { body += mqttBinary(Array(pass.utf8)) }
          self.send(0x10, body)
        case .failed(let e), .waiting(let e):
          if case .tls = e {
            finish(TitanError(code: "ERR_TLS", message: "This TV doesn’t offer the Titan OS connection"))
          } else {
            finish(TitanError(code: "ERR_NETWORK", message: "Couldn’t reach the TV (\(e.localizedDescription))"))
          }
          self.shutdown()
        case .cancelled:
          finish(TitanError(code: "ERR_CLOSED", message: "Connection closed"))
        default:
          break
        }
      }
      c.start(queue: self.q)
      self.q.asyncAfter(deadline: .now() + 8) {
        finish(TitanError(code: "ERR_TIMEOUT", message: "The TV didn’t answer"))
      }
    }
  }

  /// Subscribe to <topic>/<uuid>, publish with ResponseTopic + CorrelationData, wait for the reply.
  func request(topic: String, payload: String, timeout: Double, done: @escaping (Result<String, TitanError>) -> Void) {
    q.async {
      guard self.isOpen else { done(.failure(TitanError(code: "ERR_CLOSED", message: "Not connected to the TV"))); return }
      let rt = "\(topic)/\(UUID().uuidString.lowercased())"
      var finished = false
      let token = self.addWaiter(rt) { data in
        guard !finished else { return }
        finished = true
        done(.success(String(decoding: data, as: UTF8.self)))
      }
      self.subscribe(rt) {
        let props: [UInt8] = [0x08] + mqttString(rt) + [0x09] + mqttBinary(Array(rt.utf8))
        self.send(0x30, mqttString(topic) + varint(props.count) + props + Array(payload.utf8))
      }
      self.q.asyncAfter(deadline: .now() + timeout) {
        guard !finished else { return }
        finished = true
        self.removeWaiter(rt, token)
        done(.failure(TitanError(code: "ERR_TIMEOUT", message: "The TV didn’t answer")))
      }
    }
  }

  /// Fire-and-forget QoS 0 publish (rc keys, keyboard).
  func publish(topic: String, payload: String, done: @escaping (TitanError?) -> Void) {
    q.async {
      guard self.isOpen, let c = self.conn else { done(TitanError(code: "ERR_CLOSED", message: "Not connected to the TV")); return }
      let body = mqttString(topic) + varint(0) + Array(payload.utf8)
      c.send(content: Data([0x30] + varint(body.count) + body), completion: .contentProcessed { err in
        done(err.map { TitanError(code: "ERR_NETWORK", message: /usr/bin/bash.localizedDescription) })
      })
    }
  }

  /// The retained message on a topic, or nil if none arrives in time.
  func retained(topic: String, timeout: Double, done: @escaping (String?) -> Void) {
    q.async {
      guard self.isOpen else { done(nil); return }
      var finished = false
      let token = self.addWaiter(topic) { data in
        guard !finished else { return }
        finished = true
        done(String(decoding: data, as: UTF8.self))
      }
      self.subscribe(topic) {}
      self.q.asyncAfter(deadline: .now() + timeout) {
        guard !finished else { return }
        finished = true
        self.removeWaiter(topic, token)
        done(nil)
      }
    }
  }

  func close() {
    q.async {
      if self.isOpen { self.conn?.send(content: Data([0xE0, 0x00]), completion: .idempotent) }
      self.shutdown()
    }
  }

  // MARK: - internals (on q)

  private func shutdown() {
    isOpen = false
    ping?.cancel()
    ping = nil
    conn?.stateUpdateHandler = nil
    conn?.cancel()
    conn = nil
    subWaiters.removeAll()
    topicWaiters.removeAll()
  }

  private func startPing() {
    let t = DispatchSource.makeTimerSource(queue: q)
    t.schedule(deadline: .now() + 20, repeating: 20)
    t.setEventHandler { [weak self] in self?.send(0xC0, []) }
    t.resume()
    ping = t
  }

  private func send(_ header: UInt8, _ body: [UInt8]) {
    conn?.send(content: Data([header] + varint(body.count) + body), completion: .contentProcessed { _ in })
  }

  private func subscribe(_ topic: String, then: @escaping () -> Void) {
    packetId = packetId == UInt16.max ? 1 : packetId + 1
    let pid = packetId
    subWaiters[pid] = then
    send(0x82, [UInt8(pid >> 8), UInt8(pid & 0xFF)] + varint(0) + mqttString(topic) + [0x00])
  }

  private func addWaiter(_ topic: String, _ fn: @escaping ([UInt8]) -> Void) -> UUID {
    let token = UUID()
    topicWaiters[topic, default: []].append((token, fn))
    return token
  }

  private func removeWaiter(_ topic: String, _ token: UUID) {
    topicWaiters[topic]?.removeAll { $0.0 == token }
    if topicWaiters[topic]?.isEmpty == true { topicWaiters[topic] = nil }
  }

  private func receive() {
    conn?.receive(minimumIncompleteLength: 1, maximumLength: 65536) { [weak self] data, _, isComplete, error in
      guard let self = self else { return }
      if let data = data, !data.isEmpty {
        self.buf.append(contentsOf: data)
        self.parse()
      }
      if isComplete || error != nil {
        self.shutdown()
        return
      }
      self.receive()
    }
  }

  private func parse() {
    while buf.count >= 2 {
      guard let header = readVarint(buf, 1) else { return }
      let (len, used) = header
      let total = 1 + used + len
      guard buf.count >= total else { return }
      let first = buf[0]
      let body = Array(buf[(1 + used)..<total])
      buf.removeFirst(total)
      handle(first, body)
    }
  }

  private func handle(_ header: UInt8, _ body: [UInt8]) {
    switch header >> 4 {
    case 2: // CONNACK: [flags, reason]
      let reason = body.count > 1 ? body[1] : 0xFF
      let cb = onConnack
      onConnack = nil
      cb?(reason == 0 ? nil : TitanError(code: "ERR_AUTH", message: "The TV refused the connection (code \(reason)). Pair again."))
    case 9: // SUBACK
      guard body.count >= 2 else { return }
      let pid = UInt16(body[0]) << 8 | UInt16(body[1])
      subWaiters.removeValue(forKey: pid)?()
    case 3: // PUBLISH
      guard body.count >= 2 else { return }
      let qos = (header >> 1) & 0x03
      let tl = Int(body[0]) << 8 | Int(body[1])
      guard body.count >= 2 + tl else { return }
      let topic = String(decoding: body[2..<(2 + tl)], as: UTF8.self)
      var i = 2 + tl + (qos > 0 ? 2 : 0)
      guard let props = readVarint(body, i) else { return }
      let (plen, pused) = props
      i += pused + plen
      let payload = i <= body.count ? Array(body[i...]) : []
      if let waiters = topicWaiters.removeValue(forKey: topic) {
        waiters.forEach { $0.1(payload) }
      }
    case 14: // DISCONNECT from the TV
      shutdown()
    default:
      break
    }
  }
}

public class TitanMqttModule: Module {
  private var conns: [String: TitanConnection] = [:]
  private let lock = NSLock()

  private func get(_ id: String) -> TitanConnection? {
    lock.lock(); defer { lock.unlock() }
    return conns[id]
  }

  private func put(_ c: TitanConnection?, _ id: String) {
    lock.lock(); defer { lock.unlock() }
    conns[id] = c
  }

  public func definition() -> ModuleDefinition {
    Name("TitanMqtt")

    // open(host, username?, password?) -> session id. Anonymous (nil, nil) is only for pairing.
    AsyncFunction("open") { (host: String, user: String?, pass: String?, promise: Promise) in
      let c = TitanConnection(host: host)
      c.open(user: user, pass: pass) { err in
        if let err = err {
          promise.reject(err.code, err.message)
        } else {
          self.put(c, c.id)
          promise.resolve(c.id)
        }
      }
    }

    // request(session, topic, jsonPayload, timeoutSec) -> raw reply text
    AsyncFunction("request") { (id: String, topic: String, payload: String, timeout: Double, promise: Promise) in
      guard let c = self.get(id), c.isOpen else { promise.reject("ERR_CLOSED", "Not connected to the TV"); return }
      c.request(topic: topic, payload: payload, timeout: timeout) { result in
        switch result {
        case .success(let text): promise.resolve(text)
        case .failure(let err): promise.reject(err.code, err.message)
        }
      }
    }

    AsyncFunction("publish") { (id: String, topic: String, payload: String, promise: Promise) in
      guard let c = self.get(id), c.isOpen else { promise.reject("ERR_CLOSED", "Not connected to the TV"); return }
      c.publish(topic: topic, payload: payload) { err in
        if let err = err { promise.reject(err.code, err.message) } else { promise.resolve(nil) }
      }
    }

    AsyncFunction("retained") { (id: String, topic: String, timeout: Double, promise: Promise) in
      guard let c = self.get(id), c.isOpen else { promise.reject("ERR_CLOSED", "Not connected to the TV"); return }
      c.retained(topic: topic, timeout: timeout) { text in promise.resolve(text) }
    }

    Function("isOpen") { (id: String) -> Bool in
      self.get(id)?.isOpen ?? false
    }

    Function("close") { (id: String) in
      self.get(id)?.close()
      self.put(nil, id)
    }
  }
}
