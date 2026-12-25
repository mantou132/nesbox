declare module 'qoijs' {
  const qoi: any;
  export default qoi;
}

interface FontMetadata {
  family: string;
  fullName: string;
  postscriptName: string;
}

interface Window {
  queryLocalFonts: () => Promise<FontMetadata[]>;
}

// Gemkit and gem-ssr use DOM APIs missing from TypeScript 5.8.
interface ShadowRootInit {
  clonable?: boolean;
}

declare var cookieStore: {
  set(options: { name: string; value: string; path?: string; expires?: number; sameSite?: string }): Promise<void>;
};
