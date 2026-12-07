import { NativeModule, requireOptionalNativeModule } from 'expo';

export type VolumeButtonEvent = { direction: 'up' | 'down' };

declare class HardwareVolumeNative extends NativeModule<{ onPress: (e: VolumeButtonEvent) => void }> {
  /** Starts listening (call while the app is in front). Resolves false if iOS refused. */
  start(): Promise<boolean>;
  /** Stops listening and puts the phone's volume back. */
  stop(): Promise<void>;
}

/** iPhone volume buttons → events. Null in builds made before this module was added. */
export const HardwareVolume = requireOptionalNativeModule<HardwareVolumeNative>('HardwareVolume');
