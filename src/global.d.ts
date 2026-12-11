declare const c: HTMLCanvasElement;

interface OwaSdk {
  score?: (value: number, opts?: { unit?: string; checkpoint?: string }) => void;
}

interface Window {
  OWA?: OwaSdk;
}

interface ImportMetaEnv {
  readonly VITE_HOME_SCREEN?: string;
  readonly PACKAGE_VERSION?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
