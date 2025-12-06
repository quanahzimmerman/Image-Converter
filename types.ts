export enum AppState {
  IDLE = 'idle',
  FILES_LOADED = 'files_loaded',
  PROCESSING = 'processing',
  SUCCESS = 'success',
  ERROR = 'error',
}

export type OutputFormat = 'jpeg' | 'png' | 'tiff' | 'gif' | 'bmp' | 'webp';

export interface ImageFile {
  name: string;
  path: string;
  size: number;
  format: string;
  dataUrl: string;
}
