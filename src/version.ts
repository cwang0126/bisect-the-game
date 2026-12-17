declare const __APP_VERSION__: string | undefined

export const APP_VERSION = `v${typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '0.1.0'}`
