/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** 应用版本号，构建时从 package.json 读进来，写进每条训练记录 */
  readonly APP_VERSION: string;
}
