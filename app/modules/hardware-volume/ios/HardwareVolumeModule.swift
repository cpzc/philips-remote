import AVFoundation
import ExpoModulesCore
import MediaPlayer
import UIKit

/// Reports presses of the iPhone's volume buttons while the app is in front, without changing the
/// phone's volume for good: it watches AVAudioSession.outputVolume, and after each press puts the
/// system volume back to the middle so the next press in either direction registers too. A hidden
/// MPVolumeView in the window keeps iOS from showing its volume HUD and lets us set the volume.
/// stop() restores the volume the phone had before start().
public class HardwareVolumeModule: Module {
  private var observation: NSKeyValueObservation?
  private var volumeView: MPVolumeView?
  private var originalVolume: Float?
  private let neutral: Float = 0.5

  public func definition() -> ModuleDefinition {
    Name("HardwareVolume")
    Events("onPress")

    AsyncFunction("start") { () -> Bool in
      return self.start()
    }.runOnQueue(.main)

    AsyncFunction("stop") {
      self.stop()
    }.runOnQueue(.main)

    OnDestroy {
      DispatchQueue.main.async { self.stop() }
    }
  }

  private func start() -> Bool {
    if observation != nil { return true }
    let session = AVAudioSession.sharedInstance()
    do {
      // Ambient + mix: never interrupts other audio, and is silenced by the mute switch.
      try session.setCategory(.ambient, options: [.mixWithOthers])
      try session.setActive(true)
    } catch {
      return false
    }
    let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
    let windows = scenes.flatMap { $0.windows }
    guard let window = windows.first(where: { $0.isKeyWindow }) ?? windows.first else { return false }

    let view = MPVolumeView(frame: CGRect(x: -2000, y: -2000, width: 10, height: 10))
    view.alpha = 0.01
    view.isUserInteractionEnabled = false
    window.addSubview(view)
    volumeView = view
    originalVolume = session.outputVolume

    observation = session.observe(\.outputVolume, options: [.old, .new]) { [weak self] _, change in
      guard let old = change.oldValue, let new = change.newValue else { return }
      DispatchQueue.main.async { self?.handle(old: old, new: new) }
    }
    // The slider inside MPVolumeView needs a moment before it accepts values.
    DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) { [weak self] in
      guard let self, self.observation != nil else { return }
      self.setSystemVolume(self.neutral)
    }
    return true
  }

  private func handle(old: Float, new: Float) {
    // Our own reset lands exactly on the middle; a real press from the middle never does.
    if abs(new - neutral) < 0.001 { return }
    if new > old {
      sendEvent("onPress", ["direction": "up"])
    } else if new < old {
      sendEvent("onPress", ["direction": "down"])
    } else {
      return
    }
    setSystemVolume(neutral)
  }

  private func setSystemVolume(_ value: Float) {
    guard let slider = volumeView?.subviews.compactMap({ $0 as? UISlider }).first else { return }
    slider.setValue(value, animated: false)
    slider.sendActions(for: .valueChanged)
  }

  private func stop() {
    guard observation != nil else { return }
    observation?.invalidate()
    observation = nil
    if let original = originalVolume { setSystemVolume(original) }
    originalVolume = nil
    let view = volumeView
    volumeView = nil
    // Keep the view until the restore has been applied, so no HUD shows for it.
    DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) { [weak self] in
      view?.removeFromSuperview()
      // Leave the session alone if start() ran again in the meantime.
      if self?.observation == nil {
        try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
      }
    }
  }
}
