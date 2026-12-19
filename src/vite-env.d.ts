/// <reference types="vite/client" />

declare namespace NodeJS {
  interface ProcessEnv {
    GEMINI_API_KEY?: string;
  }
}

interface ImportMetaEnv {
  readonly VITE_API_ENABLED?: string;
}
