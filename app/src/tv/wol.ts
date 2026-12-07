// Wake-on-LAN: magic packet (6×0xFF + 16×MAC) to UDP 9. iOS only lets apps send broadcast
// packets with Apple's multicast entitlement, which the signing profile lacks, so the packet is
// also sent unicast to the TV's last IP; the subnet broadcast is attempted but may be refused.
import dgram from 'react-native-udp';

export function magicPacket(mac: string): Uint8Array {
  const hex = mac.replace(/[^0-9a-f]/gi, '');
  if (hex.length !== 12) throw new Error('Invalid MAC address');
  const macBytes = hex.match(/../g)!.map((b) => parseInt(b, 16));
  const out = new Uint8Array(6 + 16 * 6).fill(0xff);
  for (let i = 0; i < 16; i++) out.set(macBytes, 6 + i * 6);
  return out;
}

export async function wakeOnLan(mac: string, ip: string): Promise<void> {
  const packet = magicPacket(mac);
  const broadcast = ip.replace(/\.\d+$/, '.255');
  const socket = dgram.createSocket({ type: 'udp4' });
  // The socket is a Node-style EventEmitter at runtime ('events'); its .d.ts omits the listener API.
  const events = socket as unknown as { once(event: 'error', fn: (err: Error) => void): void };
  await new Promise<void>((resolve, reject) => {
    events.once('error', reject);
    socket.bind(0, () => {
      try {
        socket.setBroadcast(true);
      } catch {
        // No broadcast permission: unicast still goes out.
      }
      resolve();
    });
  });
  const send = (host: string) =>
    new Promise<void>((resolve) => socket.send(packet, 0, packet.length, 9, host, () => resolve()));
  try {
    for (let i = 0; i < 3; i++) {
      await send(ip);
      await send(broadcast);
    }
  } finally {
    socket.close();
  }
}
