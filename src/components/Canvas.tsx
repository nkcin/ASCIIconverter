import { useCallback, useEffect, useRef, useState } from 'react';
import { EffectSettings, EffectType, SourceType } from '../types/effects';
import { CanvasEffectRenderer, isAnimatedEffect, type RenderSource } from '../utils/canvasRenderer';
import type { ExportHandles, PreviewMode } from './Editor';

interface CanvasProps {
    sourceImage: string | null;
    sourceType: SourceType;
    activeEffect: EffectType;
    settings: EffectSettings;
    zoom: number;
    previewMode: PreviewMode;
    onFpsUpdate: (fps: number) => void;
    setIsProcessing: (processing: boolean) => void;
    onExportReady: (handles: ExportHandles | null) => void;
    onSourceError: (message: string) => void;
}

export function Canvas({
    sourceImage,
    sourceType,
    activeEffect,
    settings,
    zoom,
    previewMode,
    onFpsUpdate,
    setIsProcessing,
    onExportReady,
    onSourceError,
}: CanvasProps) {
    const outputCanvasRef = useRef<HTMLCanvasElement>(null);
    const imageRef = useRef<HTMLImageElement | null>(null);
    const videoRef = useRef<HTMLVideoElement | null>(null);
    const rendererRef = useRef<CanvasEffectRenderer | null>(null);
    const animationRef = useRef<number>(0);
    const lastTimeRef = useRef(0);
    const frameCountRef = useRef(0);

    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [dimensions, setDimensions] = useState({ width: 0, height: 0 });
    const [renderSize, setRenderSize] = useState({ width: 0, height: 0 });

    useEffect(() => {
        const source = sourceType === 'image' ? imageRef.current : videoRef.current;
        const sourceMatchesSelection = sourceType === 'image'
            ? imageRef.current?.src === sourceImage
            : sourceType === 'video'
                ? videoRef.current?.src === sourceImage
                : sourceType === 'webcam' && Boolean(videoRef.current);

        if (!sourceImage || isLoading || error || !dimensions.width || !dimensions.height || !source || !sourceMatchesSelection) {
            onExportReady(null);
            return;
        }

        onExportReady({
            getCanvas: () => {
                const outputCanvas = outputCanvasRef.current;
                if (!outputCanvas?.width || !outputCanvas.height) return null;
                if (previewMode === 'processed') return outputCanvas;

                const source = sourceType === 'image' ? imageRef.current : videoRef.current;
                if (!source) return null;
                if (!rendererRef.current) rendererRef.current = new CanvasEffectRenderer();
                const exportCanvas = document.createElement('canvas');
                rendererRef.current.render(exportCanvas, source, activeEffect, settings, 'processed');
                return exportCanvas.width && exportCanvas.height ? exportCanvas : null;
            },
            getSource: (): RenderSource | null => {
                if (sourceType === 'image') return imageRef.current;
                return videoRef.current;
            },
        });
    }, [activeEffect, dimensions.height, dimensions.width, error, isLoading, onExportReady, previewMode, settings, sourceImage, sourceType]);

    useEffect(() => {
        let cancelled = false;
        imageRef.current = null;
        videoRef.current = null;
        if (outputCanvasRef.current) {
            outputCanvasRef.current.width = 0;
            outputCanvasRef.current.height = 0;
        }
        setDimensions({ width: 0, height: 0 });
        setRenderSize({ width: 0, height: 0 });
        setError(null);

        if (!sourceImage || sourceType === 'webcam' || sourceType === 'model') {
            setIsLoading(false);
            return;
        }

        setIsLoading(true);

        if (sourceType === 'image') {
            const image = new Image();
            image.onload = () => {
                if (cancelled) return;
                imageRef.current = image;
                setDimensions({
                    width: image.naturalWidth || image.width,
                    height: image.naturalHeight || image.height,
                });
                setIsLoading(false);
            };
            image.onerror = () => {
                if (cancelled) return;
                const message = 'The selected image could not be loaded.';
                setError(message);
                setIsLoading(false);
                onSourceError(message);
            };
            image.src = sourceImage;

            return () => {
                cancelled = true;
                image.onload = null;
                image.onerror = null;
            };
        }

        if (sourceType === 'video') {
            const video = document.createElement('video');
            video.loop = true;
            video.muted = true;
            video.playsInline = true;
            video.preload = 'auto';
            video.onloadeddata = () => {
                if (cancelled) return;
                videoRef.current = video;
                setDimensions({ width: video.videoWidth, height: video.videoHeight });
                setIsLoading(false);
                void video.play().catch(() => {
                    if (cancelled) return;
                    const message = 'The video could not start playing.';
                    setError(message);
                    onSourceError(message);
                });
            };
            video.onerror = () => {
                if (cancelled) return;
                const message = 'The selected video could not be loaded.';
                setError(message);
                setIsLoading(false);
                onSourceError(message);
            };
            video.src = sourceImage;
            video.load();

            return () => {
                cancelled = true;
                video.pause();
                video.removeAttribute('src');
                video.load();
                if (videoRef.current === video) videoRef.current = null;
            };
        }
    }, [onSourceError, sourceImage, sourceType]);

    useEffect(() => {
        if (sourceType !== 'webcam') return;

        let cancelled = false;
        let stream: MediaStream | null = null;
        const video = document.createElement('video');
        video.muted = true;
        video.playsInline = true;
        video.autoplay = true;

        const startWebcam = async () => {
            if (!navigator.mediaDevices?.getUserMedia) {
                const message = 'Webcam capture is not supported by this browser.';
                setError(message);
                onSourceError(message);
                return;
            }

            try {
                setIsLoading(true);
                setError(null);
                stream = await navigator.mediaDevices.getUserMedia({
                    video: { width: { ideal: 1280 }, height: { ideal: 720 } },
                    audio: false,
                });
                if (cancelled) {
                    stream.getTracks().forEach((track) => track.stop());
                    return;
                }
                video.srcObject = stream;
                video.onloadedmetadata = () => {
                    if (cancelled) return;
                    videoRef.current = video;
                    setDimensions({ width: video.videoWidth, height: video.videoHeight });
                    setIsLoading(false);
                    void video.play().catch(() => {
                        if (cancelled) return;
                        const message = 'The webcam stream could not start playing.';
                        setError(message);
                        onSourceError(message);
                    });
                };
            } catch (reason) {
                if (cancelled) return;
                const denied = reason instanceof DOMException && reason.name === 'NotAllowedError';
                const message = denied ? 'Webcam permission was denied.' : 'The webcam could not be opened.';
                setError(message);
                setIsLoading(false);
                onSourceError(message);
            }
        };

        void startWebcam();

        return () => {
            cancelled = true;
            video.pause();
            video.srcObject = null;
            stream?.getTracks().forEach((track) => track.stop());
            if (videoRef.current === video) videoRef.current = null;
        };
    }, [onSourceError, sourceType]);

    const render = useCallback(() => {
        const canvas = outputCanvasRef.current;
        const source = sourceType === 'image' ? imageRef.current : videoRef.current;
        if (!canvas || !source || !dimensions.width || !dimensions.height) return;

        try {
            if (!rendererRef.current) rendererRef.current = new CanvasEffectRenderer();
            rendererRef.current.render(canvas, source, activeEffect, settings, previewMode);
            setRenderSize((current) => (
                current.width === canvas.width && current.height === canvas.height
                    ? current
                    : { width: canvas.width, height: canvas.height }
            ));
            setError(null);
        } catch (reason) {
            canvas.width = 0;
            canvas.height = 0;
            setRenderSize({ width: 0, height: 0 });
            setError(reason instanceof Error ? reason.message : 'The frame could not be rendered.');
            setIsProcessing(false);
            return;
        }

        const now = performance.now();
        frameCountRef.current += 1;
        if (now - lastTimeRef.current >= 1000) {
            onFpsUpdate(Math.round(frameCountRef.current * 1000 / (now - lastTimeRef.current)));
            frameCountRef.current = 0;
            lastTimeRef.current = now;
        }

        if (sourceType === 'video' || sourceType === 'webcam' || isAnimatedEffect(activeEffect)) {
            animationRef.current = requestAnimationFrame(render);
        }
    }, [activeEffect, dimensions.height, dimensions.width, onFpsUpdate, previewMode, setIsProcessing, settings, sourceType]);

    useEffect(() => {
        if (animationRef.current) cancelAnimationFrame(animationRef.current);

        if (!sourceImage || isLoading || error || !dimensions.width || !dimensions.height) {
            onFpsUpdate(0);
            setIsProcessing(false);
            return;
        }

        const continuous = sourceType === 'video' || sourceType === 'webcam' || isAnimatedEffect(activeEffect);
        frameCountRef.current = 0;
        lastTimeRef.current = performance.now();
        setIsProcessing(true);

        if (continuous) {
            animationRef.current = requestAnimationFrame(render);
        } else {
            render();
            onFpsUpdate(0);
            setIsProcessing(false);
        }

        return () => {
            if (animationRef.current) cancelAnimationFrame(animationRef.current);
            animationRef.current = 0;
            setIsProcessing(false);
        };
    }, [activeEffect, dimensions.height, dimensions.width, error, isLoading, onFpsUpdate, render, setIsProcessing, sourceImage, sourceType]);

    const scaledWidth = renderSize.width * zoom / 100;
    const scaledHeight = renderSize.height * zoom / 100;

    return (
        <main className="flex-1 min-w-0 min-h-0 bg-term-bg overflow-auto p-3 sm:p-4 relative">
            {isLoading && (
                <div className="absolute inset-0 flex items-center justify-center bg-term-bg/80 z-10" role="status">
                    <div className="text-term-text-dim text-sm">Loading…</div>
                </div>
            )}
            {error && (
                <div className="absolute inset-0 flex items-center justify-center bg-term-bg/90 z-10 p-4" role="alert">
                    <div className="text-red-400 text-sm text-center">{error}</div>
                </div>
            )}
            {!sourceImage && !isLoading && (
                <div className="min-h-full flex items-center justify-center text-center px-6">
                    <div className="max-w-sm">
                        <p className="text-term-text text-[17px] font-medium mb-1.5">Waiting for input</p>
                        <p className="text-term-text-dim text-[12px] leading-relaxed">Drop a file or choose a capture source from the effects panel.</p>
                    </div>
                </div>
            )}

            {sourceImage && (
                <div
                    className="relative shrink-0 m-auto"
                    style={{ width: scaledWidth || 1, height: scaledHeight || 1 }}
                >
                    <canvas
                        ref={outputCanvasRef}
                        width={0}
                        height={0}
                        className="block w-full h-full"
                        style={{ imageRendering: 'pixelated' }}
                        aria-label={`${activeEffect} effect preview`}
                    />
                </div>
            )}
        </main>
    );
}
