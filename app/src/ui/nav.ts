import { router } from 'expo-router';

export function openPairing(ip: string, serviceName?: string) {
  router.push({ pathname: '/pair', params: serviceName ? { ip, serviceName } : { ip } });
}

/** Opens the pairing sheet at the app-access PIN only, for a TV that's already paired. */
export function openAppAccessPairing(ip: string) {
  router.push({ pathname: '/pair', params: { ip, titan: '1' } });
}

export function openAllApps() {
  router.push('/apps');
}
