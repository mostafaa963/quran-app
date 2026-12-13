declare const __APP_VERSION__: string | undefined;
declare const __APP_CODE__: string | undefined;

/** the build stamp, shown in Settings so the installed copy can be identified */
export const APP_VERSION = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : 'dev';
export const APP_CODE = typeof __APP_CODE__ === 'string' ? __APP_CODE__ : '0';
