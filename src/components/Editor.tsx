import {
    lazy,
    Suspense,
    useCallback,
    useEffect,
    useId,
    useRef,
    useState,
    type KeyboardEvent as ReactKeyboardEvent,
    type ReactNode,
} from 'react';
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
import { replaceObjectUrl } from '../utils/objectUrl';
import { detectSourceType } from '../utils/sourceType';

export type PreviewMode = 'processed' | 'split' | 'original';

export interface ExportHandles {
    getCanvas: () => HTMLCanvasElement | null;
    getSource: () => ExportSource | null;
}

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
    const [exportError, setExportError] = useState<string | null>(null);
    const [canExport, setCanExport] = useState(false);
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

    const closeDrawers = useCallback(() => {
        setLeftOpen(false);
        setRightOpen(false);
    }, []);

    const handleFileSelect = useCallback((file: File) => {
        const nextSourceType = detectSourceType(file);

        if (!nextSourceType) {
            setInputError('Unsupported file. Choose an image, video, GLB, or embedded glTF file.');
            return;
        }

        let url: string;
        try {
            // Create the replacement URL before releasing the current one. If the
            // browser refuses the new Blob/File, keep the existing source usable.
            url = replaceObjectUrl(file, sourceUrlRef.current);
        } catch {
            setInputError('The selected file could not be opened.');
            return;
        }

        // Invalidate export access synchronously so a click during the next
        // renderer load cannot read the previous image/video/model frame.
        exportHandlesRef.current = null;
        setCanExport(false);
        sourceUrlRef.current = url;
        setInputError(null);
        setExportError(null);
        setSourceType(nextSourceType);
        setSourceImage(url);
        setFps(0);
        setLeftOpen(false);
    }, []);

    const handleWebcam = useCallback(() => {
        // Re-selecting an already-active webcam is a no-op. Clearing the handles in
        // that case would disable exports without causing Canvas to remount/rebind.
        if (sourceType === 'webcam' && sourceImage === 'webcam') {
            setLeftOpen(false);
            return;
        }

        exportHandlesRef.current = null;
        setCanExport(false);
        revokeSourceUrl();
        setInputError(null);
        setExportError(null);
        setSourceType('webcam');
        setSourceImage('webcam');
        setFps(0);
        setLeftOpen(false);
    }, [revokeSourceUrl, sourceImage, sourceType]);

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
        setCanExport(false);
    }, [revokeSourceUrl]);

    const handleSourceError = useCallback((message: string) => {
        exportHandlesRef.current = null;
        setCanExport(false);
        revokeSourceUrl();
        setSourceImage(null);
        setSourceType(null);
        setFps(0);
        setIsProcessing(false);
        setInputError(message);
        setExportError(null);
    }, [revokeSourceUrl]);

    const handleEffectChange = useCallback((effect: EffectType) => {
        setActiveEffect(effect);
    }, []);

    const handlePresetSelect = useCallback((preset: Preset) => {
        setActiveEffect(preset.effect);
        setSettings((current) => ({
            ...DEFAULT_SETTINGS,
            format: current.format,
            quality: current.quality,
            ...preset.settings,
        }));
        setLeftOpen(false);
    }, []);

    const handleResetSettings = useCallback(() => {
        setSettings({ ...DEFAULT_SETTINGS });
        setExportError(null);
    }, []);

    const handleExportReady = useCallback((handles: ExportHandles | null) => {
        exportHandlesRef.current = handles;
        setCanExport(Boolean(handles));
    }, []);

    /** Returns true when a download was triggered successfully. */
    const handleExport = useCallback(async (format: EffectSettings['format']): Promise<boolean> => {
        const handles = exportHandlesRef.current;
        if (!handles) {
            setExportError('Nothing to export yet. Load a source and wait for the preview to render.');
            return false;
        }

        const filename = `grainrad-${activeEffect}`;
        setExportError(null);

        try {
            if (format === 'text') {
                const source = handles?.getSource();
                if (!source) {
                    throw new Error('Could not sample the source for a text export.');
                }
                const asciiText = generateAsciiTextFromSource(source, settings);
                // null = sampling failed; empty string is a valid all-space export
                if (asciiText === null) {
                    throw new Error('Could not sample the source for a text export.');
                }
                downloadBlob(new Blob([asciiText], { type: 'text/plain;charset=utf-8' }), `${filename}.txt`);
                return true;
            }

            if (format === 'svg') {
                const source = handles?.getSource();
                // Prefer vector character grid from the source; fall back to raster wrap.
                let svg: string | null = null;
                if (source) {
                    try {
                        svg = generateAsciiSvgFromSource(source, settings);
                    } catch {
                        svg = null;
                    }
                }
                if (svg === null) {
                    const canvas = handles.getCanvas();
                    if (!canvas || !canvas.width || !canvas.height) {
                        throw new Error('Nothing to export yet. Load a source and wait for the preview to render.');
                    }
                    svg = canvasToSvgDocument(canvas);
                }
                downloadBlob(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }), `${filename}.svg`);
                return true;
            }

            const canvas = handles.getCanvas();
            if (!canvas || !canvas.width || !canvas.height) {
                throw new Error('Nothing to export yet. Load a source and wait for the preview to render.');
            }
            const mimeType = format === 'jpg' ? 'image/jpeg' : 'image/png';
            const quality = format === 'jpg' ? settings.quality / 100 : undefined;
            const blob = await canvasToBlob(canvas, mimeType, quality);
            downloadBlob(blob, `${filename}.${format}`);
            return true;
        } catch (reason) {
            const message = reason instanceof Error ? reason.message : 'Export failed.';
            setExportError(message);
            return false;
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
                            onSourceError={handleSourceError}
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
                        onSourceError={handleSourceError}
                    />
                )}

                <div className="hidden lg:flex h-full shrink-0">
                    <RightSidebar
                        activeEffect={activeEffect}
                        settings={settings}
                        setSettings={setSettings}
                        canExport={canExport}
                        previewMode={previewMode}
                        setPreviewMode={setPreviewMode}
                        onResetSettings={handleResetSettings}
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
                        tabIndex={-1}
                        onClick={closeDrawers}
                    />
                )}

                <MobileDrawer
                    open={leftOpen}
                    side="left"
                    label="Effects and input"
                    onClose={closeDrawers}
                >
                    <LeftSidebar
                        activeEffect={activeEffect}
                        setActiveEffect={handleEffectChange}
                        onFileSelect={handleFileSelect}
                        onWebcam={handleWebcam}
                        onPresetSelect={handlePresetSelect}
                        hasSource={Boolean(sourceImage)}
                        inputError={inputError}
                    />
                </MobileDrawer>

                <MobileDrawer
                    open={rightOpen}
                    side="right"
                    label="Settings and export"
                    onClose={closeDrawers}
                >
                    <RightSidebar
                        activeEffect={activeEffect}
                        settings={settings}
                        setSettings={setSettings}
                        canExport={canExport}
                        previewMode={previewMode}
                        setPreviewMode={setPreviewMode}
                        onResetSettings={handleResetSettings}
                        onExport={async (format) => {
                            const ok = await handleExport(format);
                            if (ok) setRightOpen(false);
                        }}
                        exportError={exportError}
                    />
                </MobileDrawer>
            </div>

            <BottomBar zoom={zoom} setZoom={setZoom} rendererName={sourceType === 'model' ? 'WebGL' : 'Canvas 2D'} />
        </div>
    );
}

interface MobileDrawerProps {
    open: boolean;
    side: 'left' | 'right';
    label: string;
    onClose: () => void;
    children: ReactNode;
}

function MobileDrawer({ open, side, label, onClose, children }: MobileDrawerProps) {
    const panelRef = useRef<HTMLDivElement>(null);
    const previouslyFocusedRef = useRef<HTMLElement | null>(null);
    const titleId = useId();

    useEffect(() => {
        if (!open) return;

        previouslyFocusedRef.current = document.activeElement instanceof HTMLElement
            ? document.activeElement
            : null;

        const panel = panelRef.current;
        if (panel) {
            // Prefer the first focusable control; fall back to the dialog itself.
            const focusable = getFocusableElements(panel);
            (focusable[0] ?? panel).focus();
        }

        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                event.preventDefault();
                onClose();
                return;
            }

            if (event.key !== 'Tab' || !panelRef.current) return;

            const focusable = getFocusableElements(panelRef.current);
            if (focusable.length === 0) {
                event.preventDefault();
                panelRef.current.focus();
                return;
            }

            const first = focusable[0];
            const last = focusable[focusable.length - 1];
            const active = document.activeElement;

            if (event.shiftKey && active === first) {
                event.preventDefault();
                last.focus();
            } else if (!event.shiftKey && active === last) {
                event.preventDefault();
                first.focus();
            }
        };

        document.addEventListener('keydown', onKeyDown);
        return () => {
            document.removeEventListener('keydown', onKeyDown);
            previouslyFocusedRef.current?.focus();
        };
    }, [open, onClose]);

    const positionClass = side === 'left'
        ? (open ? 'translate-x-0' : '-translate-x-full')
        : (open ? 'translate-x-0' : 'translate-x-full');

    return (
        <div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            aria-hidden={!open}
            tabIndex={-1}
            className={`lg:hidden absolute inset-y-0 ${side === 'left' ? 'left-0' : 'right-0'} z-40 outline-none transition-transform duration-200 ${positionClass} ${open ? 'visible pointer-events-auto' : 'invisible pointer-events-none'}`}
            onKeyDown={(event: ReactKeyboardEvent) => {
                if (event.key === 'Escape') {
                    event.stopPropagation();
                    onClose();
                }
            }}
        >
            <span id={titleId} className="sr-only">{label}</span>
            {children}
        </div>
    );
}

function getFocusableElements(root: HTMLElement): HTMLElement[] {
    const selector = [
        'a[href]',
        'button:not([disabled])',
        'input:not([disabled])',
        'select:not([disabled])',
        'textarea:not([disabled])',
        '[tabindex]:not([tabindex="-1"])',
    ].join(',');

    return Array.from(root.querySelectorAll<HTMLElement>(selector))
        .filter((element) => !element.hasAttribute('disabled') && element.offsetParent !== null);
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
