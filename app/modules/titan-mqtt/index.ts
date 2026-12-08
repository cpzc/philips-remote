import { requireOptionalNativeModule } from 'expo';

type TitanMqttNative = {
  /** Opens a TLS + MQTT v5 session on the TV's port 8883. Anonymous (null, null) is only for pairing. */
  open(host: string, username: string | null, password: string | null): Promise<string>;
  /** Request/response: publishes with a ResponseTopic and resolves with the raw reply text. */
  request(session: string, topic: string, payload: string, timeoutSec: number): Promise<string>;
  /** Fire-and-forget publish (remote keys). */
  publish(session: string, topic: string, payload: string): Promise<void>;
  /** The retained message on a topic, or null if none arrives in time. */
  retained(session: string, topic: string, timeoutSec: number): Promise<string | null>;
  isOpen(session: string): boolean;
  close(session: string): void;
};

/** Titan OS MQTT channel (apps, keys, HDMI). Null in builds made before this module was added. */
export const TitanMqtt = requireOptionalNativeModule<TitanMqttNative>('TitanMqtt');
