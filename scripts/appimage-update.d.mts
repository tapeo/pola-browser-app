export declare const APPIMAGE_RELEASE_NAME: string
export declare const APPIMAGE_ZSZNC_NAME: string
export declare const APPIMAGE_UPDATE_INFORMATION: string
export declare function readAppImageUpdateInfo(filePath: string): string
export declare function writeAppImageUpdateInfo(filePath: string, information?: string): void
export declare function ensureZsyncSha1(zsyncPath: string, appImagePath: string): void
export declare function assertAppImageUpdateFiles(appImagePath: string, zsyncPath: string): void
