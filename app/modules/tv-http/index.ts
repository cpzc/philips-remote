import { requireNativeModule } from 'expo';

export type TvHttpResponse = {
  status: number;
  headers: Record<string, string>; // keys lower-cased
  body: string;
};

type TvHttpNative = {
  request(
    url: string,
    method: string,
    headers: Record<string, string>,
    body: string | null,
    timeout: number | null
  ): Promise<TvHttpResponse>;
};

/** Native HTTPS runner that accepts the TV's self-signed cert on LAN hosts. iOS dev build only. */
export const TvHttp = requireNativeModule<TvHttpNative>('TvHttp');
