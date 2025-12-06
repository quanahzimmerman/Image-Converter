import React, { useState, useCallback } from 'react';
import { AppState, OutputFormat, ImageFile } from './types';
import { Image, FileImage, Loader2, CheckCircle, AlertCircle, X, Trash2 } from 'lucide-react';
import clsx from 'clsx';

declare global {
  interface Window {
    electronAPI: {
      convertImages: (files: { path: string; name: string }[], format: string, quality: number) => Promise<{ success: boolean; count: number; error?: string }>;
      selectImages: () => Promise<{ files: { name: string; path: string; size: number }[] }>;
      convertDroppedImages: (files: { name: string; dataUrl: string }[], format: string, quality: number) => Promise<{ success: boolean; count: number; error?: string }>;
    };
  }
}

const formatOptions: { format: OutputFormat; label: string; color: string }[] = [
  { format: 'jpeg', label: 'JPEG', color: 'bg-orange-500 hover:bg-orange-600' },
  { format: 'png', label: 'PNG', color: 'bg-blue-500 hover:bg-blue-600' },
  { format: 'tiff', label: 'TIFF', color: 'bg-purple-500 hover:bg-purple-600' },
  { format: 'gif', label: 'GIF', color: 'bg-green-500 hover:bg-green-600' },
  { format: 'bmp', label: 'BMP', color: 'bg-gray-500 hover:bg-gray-600' },
  { format: 'webp', label: 'WebP', color: 'bg-pink-500 hover:bg-pink-600' },
];

const qualityOptions = [
  { value: 100, label: '100%' },
  { value: 90, label: '90%' },
  { value: 80, label: '80%' },
  { value: 70, label: '70%' },
  { value: 50, label: '50%' },
];

function getFormatFromName(name: string): string {
  const ext = name.split('.').pop()?.toLowerCase() || '';
  const formatMap: Record<string, string> = {
    jpg: 'JPEG',
    jpeg: 'JPEG',
    png: 'PNG',
    tiff: 'TIFF',
    tif: 'TIFF',
    gif: 'GIF',
    bmp: 'BMP',
    webp: 'WebP',
    heic: 'HEIC',
    heif: 'HEIC',
  };
  return formatMap[ext] || ext.toUpperCase();
}

export default function App() {
  const [state, setState] = useState<AppState>(AppState.IDLE);
  const [files, setFiles] = useState<ImageFile[]>([]);
  const [error, setError] = useState<string>('');
  const [isDragging, setIsDragging] = useState(false);
  const [quality, setQuality] = useState(90);
  const [convertedCount, setConvertedCount] = useState(0);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  }, []);

  // Prevent default drag behavior on the whole document
  React.useEffect(() => {
    const preventDefault = (e: DragEvent) => {
      e.preventDefault();
    };
    document.addEventListener('dragover', preventDefault);
    document.addEventListener('drop', preventDefault);
    return () => {
      document.removeEventListener('dragover', preventDefault);
      document.removeEventListener('drop', preventDefault);
    };
  }, []);

  const processFiles = async (fileList: FileList) => {
    const imageExtensions = ['jpg', 'jpeg', 'png', 'tiff', 'tif', 'gif', 'bmp', 'webp', 'heic', 'heif'];
    const newFiles: ImageFile[] = [];

    for (let i = 0; i < fileList.length; i++) {
      const file = fileList[i];
      const ext = file.name.split('.').pop()?.toLowerCase() || '';

      if (imageExtensions.includes(ext)) {
        const dataUrl = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result as string);
          reader.readAsDataURL(file);
        });

        newFiles.push({
          name: file.name,
          path: (file as any).path || file.name,
          size: file.size,
          format: getFormatFromName(file.name),
          dataUrl,
        });
      }
    }

    if (newFiles.length > 0) {
      setFiles((prev) => {
        const existingPaths = new Set(prev.map((f) => f.path));
        const uniqueNew = newFiles.filter((f) => !existingPaths.has(f.path));
        return [...prev, ...uniqueNew];
      });
      setState(AppState.FILES_LOADED);
      setError('');
    } else {
      setError('No valid image files found');
      setState(AppState.ERROR);
    }
  };

  const handleDrop = useCallback(async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);

    const droppedFiles = e.dataTransfer.files;
    if (!droppedFiles || droppedFiles.length === 0) {
      return;
    }

    const imageExtensions = ['jpg', 'jpeg', 'png', 'tiff', 'tif', 'gif', 'bmp', 'webp', 'heic', 'heif'];
    const newFiles: ImageFile[] = [];

    for (let i = 0; i < droppedFiles.length; i++) {
      const file = droppedFiles[i];
      const ext = file.name.split('.').pop()?.toLowerCase() || '';

      if (imageExtensions.includes(ext)) {
        // Read file as dataUrl
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result as string);
          reader.onerror = () => reject(reader.error);
          reader.readAsDataURL(file);
        });

        newFiles.push({
          name: file.name,
          path: '', // No path for dropped files
          size: file.size,
          format: getFormatFromName(file.name),
          dataUrl,
        });
      }
    }

    if (newFiles.length > 0) {
      setFiles((prev) => {
        const existingNames = new Set(prev.map((f) => f.name));
        const uniqueNew = newFiles.filter((f) => !existingNames.has(f.name));
        return [...prev, ...uniqueNew];
      });
      setState(AppState.FILES_LOADED);
      setError('');
    }
  }, []);

  const handleFileSelect = useCallback(async () => {
    // Use Electron's native file dialog to get real file paths
    const result = await window.electronAPI.selectImages();
    if (result.files && result.files.length > 0) {
      const newFiles: ImageFile[] = result.files.map(f => ({
        name: f.name,
        path: f.path,
        size: f.size,
        format: getFormatFromName(f.name),
        dataUrl: '', // We won't show thumbnails for now
      }));

      setFiles((prev) => {
        const existingPaths = new Set(prev.map((f) => f.path));
        const uniqueNew = newFiles.filter((f) => !existingPaths.has(f.path));
        return [...prev, ...uniqueNew];
      });
      setState(AppState.FILES_LOADED);
      setError('');
    }
  }, []);

  const handleConvert = async (format: OutputFormat) => {
    if (files.length === 0) return;

    setState(AppState.PROCESSING);
    try {
      // Separate files by type: dropped (have dataUrl) vs selected (have path)
      const droppedFiles = files.filter(f => f.dataUrl);
      const selectedFiles = files.filter(f => f.path);

      let totalSuccess = 0;

      // Convert dropped files (using base64 data)
      if (droppedFiles.length > 0) {
        const result = await window.electronAPI.convertDroppedImages(
          droppedFiles.map((f) => ({ name: f.name, dataUrl: f.dataUrl })),
          format,
          quality
        );
        if (result.success) {
          totalSuccess += result.count;
        }
      }

      // Convert selected files (using file paths)
      if (selectedFiles.length > 0) {
        const result = await window.electronAPI.convertImages(
          selectedFiles.map((f) => ({ path: f.path, name: f.name })),
          format,
          quality
        );
        if (result.success) {
          totalSuccess += result.count;
        }
      }

      if (totalSuccess > 0) {
        setConvertedCount(totalSuccess);
        setState(AppState.SUCCESS);
        setTimeout(() => setState(AppState.FILES_LOADED), 2500);
      } else {
        setError('Conversion failed');
        setState(AppState.ERROR);
      }
    } catch (err: any) {
      setError(err.message || 'Conversion failed');
      setState(AppState.ERROR);
    }
  };

  const handleRemoveFile = (index: number) => {
    setFiles((prev) => prev.filter((_, i) => i !== index));
    if (files.length === 1) {
      setState(AppState.IDLE);
    }
  };

  const handleReset = () => {
    setFiles([]);
    setState(AppState.IDLE);
    setError('');
  };

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-indigo-900 to-slate-900 flex flex-col">
      {/* Header */}
      <header className="p-6 flex items-center justify-between drag-region">
        <div className="flex items-center gap-3">
          <div className="bg-white/10 p-2 rounded-xl backdrop-blur">
            <Image className="w-6 h-6 text-white" />
          </div>
          <h1 className="text-xl font-bold text-white">Image Converter</h1>
        </div>
        {files.length > 0 && state !== AppState.PROCESSING && (
          <button
            onClick={handleReset}
            className="flex items-center gap-2 px-3 py-1.5 text-white/60 hover:text-white hover:bg-white/10 rounded-lg transition-colors text-sm"
          >
            <Trash2 className="w-4 h-4" />
            Clear all
          </button>
        )}
      </header>

      {/* Main Content */}
      <main className="flex-1 flex items-center justify-center p-8 pt-0">
        <div className="w-full max-w-xl">
          {/* Drop Zone - Show when IDLE or ERROR without files */}
          {(state === AppState.IDLE || (state === AppState.ERROR && files.length === 0)) && (
            <div
              onClick={handleFileSelect}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              className={clsx(
                'relative border-2 border-dashed rounded-2xl p-12 text-center transition-all duration-300 cursor-pointer',
                isDragging
                  ? 'border-indigo-400 bg-indigo-500/20 scale-105'
                  : 'border-white/20 bg-white/5 hover:border-white/40 hover:bg-white/10'
              )}
            >
              <div className="flex flex-col items-center gap-4">
                <div className={clsx(
                  'p-4 rounded-full transition-colors',
                  isDragging ? 'bg-indigo-500/30' : 'bg-white/10'
                )}>
                  <FileImage className={clsx(
                    'w-12 h-12 transition-colors',
                    isDragging ? 'text-indigo-300' : 'text-white/60'
                  )} />
                </div>
                <div>
                  <p className="text-white text-lg font-medium mb-1">
                    {isDragging ? 'Drop images here' : 'Drop images or click to browse'}
                  </p>
                  <p className="text-white/50 text-sm">Choose one or multiple files</p>
                  <p className="text-white/30 text-xs mt-2">
                    Supports JPEG, PNG, TIFF, GIF, BMP, WebP, HEIC
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Files Loaded - Format Selection */}
          {(state === AppState.FILES_LOADED || (state === AppState.ERROR && files.length > 0)) && (
            <div className="bg-white/10 backdrop-blur rounded-2xl p-6">
              {/* File List */}
              <div className="mb-6">
                <div className="flex items-center justify-between mb-3">
                  <p className="text-white/70 text-sm">{files.length} image(s) selected</p>
                </div>
                <div className="max-h-40 overflow-y-auto space-y-2 pr-2">
                  {files.map((file, index) => (
                    <div
                      key={file.path}
                      className="flex items-center gap-3 bg-white/5 rounded-lg p-2"
                    >
                      <div className="w-10 h-10 bg-white/10 rounded flex items-center justify-center">
                        <FileImage className="w-5 h-5 text-white/40" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-white text-sm truncate">{file.name}</p>
                        <p className="text-white/40 text-xs">
                          {file.format} • {formatFileSize(file.size)}
                        </p>
                      </div>
                      <button
                        onClick={() => handleRemoveFile(index)}
                        className="p-1.5 hover:bg-white/10 rounded transition-colors"
                      >
                        <X className="w-4 h-4 text-white/40 hover:text-white" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Add more files */}
              <div
                onClick={handleFileSelect}
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                className={clsx(
                  'border border-dashed rounded-xl p-4 mb-6 text-center transition-all cursor-pointer',
                  isDragging
                    ? 'border-indigo-400 bg-indigo-500/10'
                    : 'border-white/10 hover:border-white/30'
                )}
              >
                <p className="text-white/40 text-sm">
                  {isDragging ? 'Drop here' : 'Drop more images or click to add'}
                </p>
              </div>

              {/* Quality Selection (for JPEG/WebP) */}
              <div className="mb-6">
                <p className="text-white/70 text-sm mb-2">Quality (for JPEG/WebP):</p>
                <div className="flex gap-2">
                  {qualityOptions.map((opt) => (
                    <button
                      key={opt.value}
                      onClick={() => setQuality(opt.value)}
                      className={clsx(
                        'px-3 py-1.5 rounded-lg text-sm transition-all',
                        quality === opt.value
                          ? 'bg-indigo-500 text-white'
                          : 'bg-white/5 text-white/60 hover:bg-white/10'
                      )}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Format Selection */}
              <p className="text-white/70 text-sm mb-3">Convert to:</p>
              <div className="grid grid-cols-3 gap-3">
                {formatOptions.map(({ format, label, color }) => (
                  <button
                    key={format}
                    onClick={() => handleConvert(format)}
                    className={clsx(
                      'flex flex-col items-center gap-1 p-4 rounded-xl text-white transition-all',
                      color,
                      'hover:scale-105 active:scale-95'
                    )}
                  >
                    <FileImage className="w-6 h-6" />
                    <span className="text-sm font-medium">{label}</span>
                  </button>
                ))}
              </div>

              {state === AppState.ERROR && (
                <div className="mt-4 p-3 bg-red-500/20 rounded-lg flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-red-400" />
                  <span className="text-red-300 text-sm">{error}</span>
                </div>
              )}
            </div>
          )}

          {/* Processing */}
          {state === AppState.PROCESSING && (
            <div className="bg-white/10 backdrop-blur rounded-2xl p-12 text-center">
              <Loader2 className="w-12 h-12 text-indigo-400 animate-spin mx-auto mb-4" />
              <p className="text-white font-medium">Converting {files.length} image(s)...</p>
            </div>
          )}

          {/* Success */}
          {state === AppState.SUCCESS && (
            <div className="bg-white/10 backdrop-blur rounded-2xl p-12 text-center">
              <div className="bg-green-500/20 p-4 rounded-full inline-block mb-4">
                <CheckCircle className="w-12 h-12 text-green-400" />
              </div>
              <p className="text-white font-medium">Conversion complete!</p>
              <p className="text-white/50 text-sm mt-1">
                {convertedCount} image(s) saved successfully
              </p>
            </div>
          )}
        </div>
      </main>

      {/* Footer */}
      <footer className="p-4 text-center text-white/30 text-sm">
        Drop images • Choose format • Convert
      </footer>
    </div>
  );
}
