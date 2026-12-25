/// <reference types="vite/client" />

interface ImportMetaEnv {
    readonly VITE_APP_VERSION: string
    readonly VITE_SOURCE_URL?: string
    readonly VITE_LICENSE_URL?: string
    readonly VITE_SITE_URL?: string
}

interface ImportMeta {
    readonly env: ImportMetaEnv
}
