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
    Preset,
    SourceType,
} from '../types/effects';
import {
    canvasToSvgDocument,
    generateAsciiSvgFromSource,
    generateAsciiTextFromSource,
    type ExportSource,
} from '../utils/exportArt';
import { detectSourceType } from '../utils/sourceType';

export type PreviewMode = 'processed' | 'split' | 'original';

export interface ExportHandles {
    getCanvas: () => HTMLCanvasElement | null;
    getSource: () => ExportSource | null;
}

const ModelViewer = lazy(() => import('./ModelViewer').then((module) => ({ default: module.ModelViewer })));

const NOISE_EFFECT_DEFAULT = 0.3;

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
    const [exportError, setExportError] = useState<string | null>(null);
    const [leftOpen, setLeftOpen] = useState(false);
    const [rightOpen, setRightOpen] = useState(false);
    const sourceUrlRef = useRef<string | null>(null);
    const exportHandlesRef = useRef<ExportHandles | null>(null);

    const revokeSourceUrl = useCallback(() => {
        if (sourceUrlRef.current) {
            URL.revokeObjectURL(sourceUrlRef.current);
            sourceUrlRef.current = null;
        }
    }, []);

    useEffect(() => revokeSourceUrl, [revokeSourceUrl]);

    // Close mobile drawers when viewport expands past the overlay breakpoint.
    useEffect(() => {
        const media = window.matchMedia('(min-width: 1024px)');
        const onChange = () => {
            if (media.matches) {
                setLeftOpen(false);
                setRightOpen(false);
            }
        };
        onChange();
        media.addEventListener('change', onChange);
        return () => media.removeEventListener('change', onChange);
    }, []);

    const handleFileSelect = useCallback((file: File) => {
        const nextSourceType = detectSourceType(file);

        if (!nextSourceType) {
            setInputError('Unsupported file. Choose an image, video, GLB, or embedded glTF file.');
            return;
        }

        revokeSourceUrl();
        const url = URL.createObjectURL(file);
        sourceUrlRef.current = url;
        setInputError(null);
        setExportError(null);
        setSourceType(nextSourceType);
        setSourceImage(url);
        setFps(0);
        setLeftOpen(false);
    }, [revokeSourceUrl]);

    const handleWebcam = useCallback(() => {
        revokeSourceUrl();
        setInputError(null);
        setExportError(null);
        setSourceType('webcam');
        setSourceImage('webcam');
        setFps(0);
        setLeftOpen(false);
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
        setExportError(null);
        exportHandlesRef.current = null;
    }, [revokeSourceUrl]);

    const handleEffectChange = useCallback((effect: EffectType) => {
        setActiveEffect(effect);
        // Give noise a visible default when first selected; grain uses DEFAULT_SETTINGS.grainIntensity.
        if (effect === 'noise') {
            setSettings((current) => (
                current.noiseIntensity > 0
                    ? current
                    : { ...current, noiseIntensity: NOISE_EFFECT_DEFAULT }
            ));
        }
    }, []);

    const handlePresetSelect = useCallback((preset: Preset) => {
        setActiveEffect(preset.effect);
        setSettings((current) => ({ ...current, ...preset.settings }));
        setLeftOpen(false);
    }, []);

    const handleExportReady = useCallback((handles: ExportHandles) => {
        exportHandlesRef.current = handles;
    }, []);

    const handleExport = useCallback(async (format: EffectSettings['format']) => {
        const handles = exportHandlesRef.current;
        const canvas = handles?.getCanvas();
        if (!canvas || !canvas.width || !canvas.height) {
            setExportError('Nothing to export yet. Load a source and wait for the preview to render.');
            return;
        }

        const filename = `grainrad-${activeEffect}`;
        setExportError(null);

        try {
            if (format === 'text') {
                const source = handles?.getSource();
                const asciiText = source
                    ? generateAsciiTextFromSource(source, settings)
                    : '';
                if (!asciiText) {
                    throw new Error('Could not sample the source for a text export.');
                }
                downloadBlob(new Blob([asciiText], { type: 'text/plain;charset=utf-8' }), `${filename}.txt`);
                return;
            }

            if (format === 'svg') {
                const source = handles?.getSource();
                // Character-style SVG from the source grid; falls back to raster wrap.
                const svg = source
                    ? generateAsciiSvgFromSource(source, settings)
                    : canvasToSvgDocument(canvas);
                if (!svg) {
                    throw new Error('Could not create an SVG export.');
                }
                downloadBlob(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }), `${filename}.svg`);
                return;
            }

            const mimeType = format === 'jpg' ? 'image/jpeg' : 'image/png';
            const quality = format === 'jpg' ? settings.quality / 100 : undefined;
            const blob = await canvasToBlob(canvas, mimeType, quality);
            downloadBlob(blob, `${filename}.${format}`);
        } catch (reason) {
            const message = reason instanceof Error ? reason.message : 'Export failed.';
            setExportError(message);
        }
    }, [activeEffect, settings]);

    const overlayOpen = leftOpen || rightOpen;

    return (
        <div className="h-full min-h-0 flex flex-col bg-term-bg text-[13px] leading-tight">
            <TopBar
                activeEffect={activeEffect}
                fps={fps}
                isProcessing={isProcessing}
                rendererName={sourceType === 'model' ? 'WebGL' : 'Canvas 2D'}
                onReset={handleReset}
                onToggleLeft={() => {
                    setLeftOpen((open) => !open);
                    setRightOpen(false);
                }}
                onToggleRight={() => {
                    setRightOpen((open) => !open);
                    setLeftOpen(false);
                }}
                leftOpen={leftOpen}
                rightOpen={rightOpen}
            />

            <div className="flex-1 min-h-0 flex overflow-hidden relative">
                {/* Desktop sidebars */}
                <div className="hidden lg:flex h-full shrink-0">
                    <LeftSidebar
                        activeEffect={activeEffect}
                        setActiveEffect={handleEffectChange}
                        onFileSelect={handleFileSelect}
                        onWebcam={handleWebcam}
                        onPresetSelect={handlePresetSelect}
                        hasSource={Boolean(sourceImage)}
                        inputError={inputError}
                    />
                </div>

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

                <div className="hidden lg:flex h-full shrink-0">
                    <RightSidebar
                        activeEffect={activeEffect}
                        settings={settings}
                        setSettings={setSettings}
                        sourceImage={sourceImage}
                        previewMode={previewMode}
                        setPreviewMode={setPreviewMode}
                        onResetSettings={() => setSettings({ ...DEFAULT_SETTINGS })}
                        onExport={handleExport}
                        exportError={exportError}
                    />
                </div>

                {/* Mobile overlay drawers */}
                {overlayOpen && (
                    <button
                        type="button"
                        className="lg:hidden absolute inset-0 z-30 bg-black/60"
                        aria-label="Close panel"
                        onClick={() => {
                            setLeftOpen(false);
                            setRightOpen(false);
                        }}
                    />
                )}

                <div
                    className={`lg:hidden absolute inset-y-0 left-0 z-40 transition-transform duration-200 ${
                        leftOpen ? 'translate-x-0' : '-translate-x-full'
                    }`}
                >
                    <LeftSidebar
                        activeEffect={activeEffect}
                        setActiveEffect={(effect) => {
                            handleEffectChange(effect);
                        }}
                        onFileSelect={handleFileSelect}
                        onWebcam={handleWebcam}
                        onPresetSelect={handlePresetSelect}
                        hasSource={Boolean(sourceImage)}
                        inputError={inputError}
                    />
                </div>

                <div
                    className={`lg:hidden absolute inset-y-0 right-0 z-40 transition-transform duration-200 ${
                        rightOpen ? 'translate-x-0' : 'translate-x-full'
                    }`}
                >
                    <RightSidebar
                        activeEffect={activeEffect}
                        settings={settings}
                        setSettings={setSettings}
                        sourceImage={sourceImage}
                        previewMode={previewMode}
                        setPreviewMode={setPreviewMode}
                        onResetSettings={() => setSettings({ ...DEFAULT_SETTINGS })}
                        onExport={async (format) => {
                            await handleExport(format);
                            setRightOpen(false);
                        }}
                        exportError={exportError}
                    />
                </div>
            </div>

            <BottomBar zoom={zoom} setZoom={setZoom} rendererName={sourceType === 'model' ? 'WebGL' : 'Canvas 2D'} />
        </div>
    );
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
