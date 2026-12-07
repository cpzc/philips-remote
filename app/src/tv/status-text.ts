import type { TvStatus } from './store';

export function statusText(status: TvStatus, activity: string | null): string {
  switch (status) {
    case 'online':
      return activity ? `Connected · ${activity} open on TV` : 'Connected';
    case 'checking':
      return 'Connecting…';
    case 'offline':
      return 'TV is off or not on this Wi-Fi';
    case 'unpaired':
      return 'Pairing expired';
    default:
      return 'No TV selected';
  }
}
