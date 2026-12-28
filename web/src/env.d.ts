/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_ONLINE_SERVER: string;
  /** "dev" on the dev deploy, so the page can label itself. */
  readonly VITE_STAGE?: string;
  /** "1" in the Mac and Windows app. */
  readonly VITE_DESKTOP?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

declare module "*.vue" {
  import type { DefineComponent } from "vue";
  const component: DefineComponent<object, object, unknown>;
  export default component;
}
