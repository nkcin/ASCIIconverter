import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { BottomBar } from './BottomBar';
import { Canvas } from './Canvas';
import { LeftSidebar } from './LeftSidebar';
import { RightSidebar } from './RightSidebar';
import { TopBar } from './TopBar';
import {
    DEFAULT_SETTINGS,
    EffectSettings,
    EffectType,
    getCharacterSet,
    Preset,
    SourceType,
} from '../types/effects';

export type PreviewMode = 'processed' | 'split' | 'original';

type CanvasGetter = () => HTMLCanvasElement | null;

const ModelViewer = lazy(() => import('./ModelViewer').then((module) => ({ default: module.ModelViewer })));

export function Editor() {
    const [sourceImage, setSourceImage] = useState<string | null>(null);
    const [sourceType, setSourceType] = useState<SourceType>(null);
    const [activeEffect, setActiveEffect] = useState<EffectType>('ascii');
    const [settings, setSettings] = useState<EffectSettings>({ ...DEFAULT_SETTINGS });
    const [isProcessing, setIsProcessing] = useState(false);
    const [fps, setFps] = useState(0);
    const [zoom, setZoom] = useState(100);
    const [previewMode, setPreviewMode] = useState<PreviewMode>('processed');
    const [inputError, setInputError] = useState<string | null>(null);
    const sourceUrlRef = useRef<string | null>(null);
    const exportCanvasRef = useRef<CanvasGetter | null>(null);

    const revokeSourceUrl = useCallback(() => {
        if (sourceUrlRef.current) {
            URL.revokeObjectURL(sourceUrlRef.current);
            sourceUrlRef.current = null;
        }
    }, []);

    useEffect(() => revokeSourceUrl, [revokeSourceUrl]);

    const handleFileSelect = useCallback((file: File) => {
        const extension = file.name.toLowerCase().split('.').pop() ?? '';
        let nextSourceType: Exclude<SourceType, null> | null = null;

        if (extension === 'glb' || extension === 'gltf') {
            nextSourceType = 'model';
        } else if (file.type.startsWith('video/')) {
            nextSourceType = 'video';
        } else if (file.type.startsWith('image/')) {
            nextSourceType = 'image';
        }

        if (!nextSourceType) {
            setInputError('Unsupported file. Choose an image, video, GLB, or embedded glTF file.');
            return;
        }

        revokeSourceUrl();
        const url = URL.createObjectURL(file);
        sourceUrlRef.current = url;
        setInputError(null);
        setSourceType(nextSourceType);
        setSourceImage(url);
        setFps(0);
    }, [revokeSourceUrl]);

    const handleWebcam = useCallback(() => {
        revokeSourceUrl();
        setInputError(null);
        setSourceType('webcam');
        setSourceImage('webcam');
        setFps(0);
    }, [revokeSourceUrl]);

    const handleReset = useCallback(() => {
        revokeSourceUrl();
        setSourceImage(null);
        setSourceType(null);
        setActiveEffect('ascii');
        setSettings({ ...DEFAULT_SETTINGS });
        setPreviewMode('processed');
        setZoom(100);
        setFps(0);
        setIsProcessing(false);
        setInputError(null);
        exportCanvasRef.current = null;
    }, [revokeSourceUrl]);

    const handlePresetSelect = useCallback((preset: Preset) => {
        setActiveEffect(preset.effect);
        setSettings((current) => ({ ...current, ...preset.settings }));
    }, []);

    const handleExportReady = useCallback((getCanvas: CanvasGetter) => {
        exportCanvasRef.current = getCanvas;
    }, []);

    const handleExport = useCallback(async (format: EffectSettings['format']) => {
        const canvas = exportCanvasRef.current?.();
        if (!canvas || !canvas.width || !canvas.height) return;

        const filename = `grainrad-${activeEffect}`;

        if (format === 'text') {
            const asciiText = generateAsciiTextFromCanvas(canvas, settings);
            downloadBlob(new Blob([asciiText], { type: 'text/plain;charset=utf-8' }), `${filename}.txt`);
            return;
        }

        if (format === 'svg') {
            const pngData = canvas.toDataURL('image/png');
            const svg = `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${canvas.width}" height="${canvas.height}" viewBox="0 0 ${canvas.width} ${canvas.height}"><image href="${pngData}" width="${canvas.width}" height="${canvas.height}" /></svg>`;
            downloadBlob(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }), `${filename}.svg`);
            return;
        }

        const mimeType = format === 'jpg' ? 'image/jpeg' : 'image/png';
        const quality = format === 'jpg' ? settings.quality / 100 : undefined;
        const blob = await canvasToBlob(canvas, mimeType, quality);
        downloadBlob(blob, `${filename}.${format}`);
    }, [activeEffect, settings]);

    return (
        <div className="h-full min-h-0 flex flex-col bg-term-bg text-[13px] leading-tight">
            <TopBar
                activeEffect={activeEffect}
                fps={fps}
                isProcessing={isProcessing}
                rendererName={sourceType === 'model' ? 'WebGL' : 'Canvas 2D'}
                onReset={handleReset}
            />

            <div className="flex-1 min-h-0 flex overflow-hidden">
                <LeftSidebar
                    activeEffect={activeEffect}
                    setActiveEffect={setActiveEffect}
                    onFileSelect={handleFileSelect}
                    onWebcam={handleWebcam}
                    onPresetSelect={handlePresetSelect}
                    hasSource={Boolean(sourceImage)}
                    inputError={inputError}
                />

                {sourceType === 'model' ? (
                    <Suspense fallback={<div className="flex-1 bg-term-bg flex items-center justify-center text-term-text-dim">Loading 3D renderer…</div>}>
                        <ModelViewer
                            modelUrl={sourceImage}
                            activeEffect={activeEffect}
                            settings={settings}
                            zoom={zoom}
                            previewMode={previewMode}
                            onCanvasReady={handleExportReady}
                            onFpsUpdate={setFps}
                            setIsProcessing={setIsProcessing}
                        />
                    </Suspense>
                ) : (
                    <Canvas
                        sourceImage={sourceImage}
                        sourceType={sourceType}
                        activeEffect={activeEffect}
                        settings={settings}
                        zoom={zoom}
                        previewMode={previewMode}
                        onFpsUpdate={setFps}
                        setIsProcessing={setIsProcessing}
                        onExportReady={handleExportReady}
                    />
                )}

                <RightSidebar
                    activeEffect={activeEffect}
                    settings={settings}
                    setSettings={setSettings}
                    sourceImage={sourceImage}
                    previewMode={previewMode}
                    setPreviewMode={setPreviewMode}
                    onResetSettings={() => setSettings({ ...DEFAULT_SETTINGS })}
                    onExport={handleExport}
                />
            </div>

            <BottomBar zoom={zoom} setZoom={setZoom} rendererName={sourceType === 'model' ? 'WebGL' : 'Canvas 2D'} />
        </div>
    );
}

function generateAsciiTextFromCanvas(canvas: HTMLCanvasElement, settings: EffectSettings): string {
    const context = canvas.getContext('2d');
    if (!context || !canvas.width || !canvas.height) return '';

    const charset = getCharacterSet(settings.characterSet, settings.customCharacters);
    const step = Math.max(1, Math.floor(settings.cellSize));
    const data = context.getImageData(0, 0, canvas.width, canvas.height).data;
    const lines: string[] = [];

    for (let y = Math.floor(step / 2); y < canvas.height; y += step) {
        let line = '';
        for (let x = Math.floor(step / 2); x < canvas.width; x += step) {
            const index = (y * canvas.width + x) * 4;
            const brightness = (data[index] * 0.2126 + data[index + 1] * 0.7152 + data[index + 2] * 0.0722) / 255;
            const characterIndex = Math.min(charset.length - 1, Math.floor(brightness * charset.length));
            line += charset[characterIndex] ?? ' ';
        }
        lines.push(line.trimEnd());
    }

    return lines.join('\n');
}

function canvasToBlob(canvas: HTMLCanvasElement, mimeType: string, quality?: number): Promise<Blob> {
    return new Promise((resolve, reject) => {
        canvas.toBlob((blob) => {
            if (blob) resolve(blob);
            else reject(new Error(`The browser could not create a ${mimeType} export.`));
        }, mimeType, quality);
    });
}

function downloadBlob(blob: Blob, filename: string): void {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
}