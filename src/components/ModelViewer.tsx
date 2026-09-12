import { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { EffectSettings, EffectType } from '../types/effects';
import { CanvasEffectRenderer } from '../utils/canvasRenderer';
import type { ExportHandles, PreviewMode } from './Editor';

interface ModelViewerProps {
    modelUrl: string | null;
    activeEffect: EffectType;
    settings: EffectSettings;
    zoom: number;
    previewMode: PreviewMode;
    onCanvasReady: (handles: ExportHandles | null) => void;
    onSourceError: (message: string) => void;
    onFpsUpdate: (fps: number) => void;
    setIsProcessing: (processing: boolean) => void;
}

export function ModelViewer({
    modelUrl,
    activeEffect,
    settings,
    zoom,
    previewMode,
    onCanvasReady,
    onSourceError,
    onFpsUpdate,
    setIsProcessing,
}: ModelViewerProps) {
    const containerRef = useRef<HTMLDivElement>(null);
    const outputCanvasRef = useRef<HTMLCanvasElement>(null);
    const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
    const sceneRef = useRef<THREE.Scene | null>(null);
    const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
    const modelRef = useRef<THREE.Group | null>(null);
    const controlsRef = useRef<OrbitControls | null>(null);
    const mixerRef = useRef<THREE.AnimationMixer | null>(null);
    const effectRendererRef = useRef<CanvasEffectRenderer | null>(null);
    const animationRef = useRef(0);
    const previousFrameRef = useRef(0);
    const fpsStartRef = useRef(0);
    const frameCountRef = useRef(0);

    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [sceneReady, setSceneReady] = useState(false);
    const [loadedModelUrl, setLoadedModelUrl] = useState<string | null>(null);
    // Derive readiness from the URL identity so replacing a loaded model makes
    // exports/animation invalid immediately, before the loader effect runs.
    const modelLoaded = Boolean(modelUrl && loadedModelUrl === modelUrl);

    useEffect(() => {
        if (!modelLoaded) {
            onCanvasReady(null);
            return;
        }

        onCanvasReady({
            getCanvas: () => {
                if (!modelLoaded) return null;
                const outputCanvas = outputCanvasRef.current;
                if (!outputCanvas?.width || !outputCanvas.height) return null;
                if (previewMode === 'processed') return outputCanvas;

                const renderer = rendererRef.current;
                const scene = sceneRef.current;
                const camera = cameraRef.current;
                const effectRenderer = effectRendererRef.current;
                if (!renderer || !scene || !camera || !effectRenderer) return null;
                renderer.render(scene, camera);
                const exportCanvas = document.createElement('canvas');
                effectRenderer.render(exportCanvas, renderer.domElement, activeEffect, settings, 'processed');
                return exportCanvas.width && exportCanvas.height ? exportCanvas : null;
            },
            getSource: () => modelLoaded ? rendererRef.current?.domElement ?? null : null,
        });
    }, [activeEffect, modelLoaded, onCanvasReady, previewMode, settings]);

    useEffect(() => {
        const container = containerRef.current;
        if (!container) return;

        const scene = new THREE.Scene();
        scene.background = new THREE.Color(settings.bgColor);
        sceneRef.current = scene;

        const width = Math.max(1, container.clientWidth);
        const height = Math.max(1, container.clientHeight);
        const camera = new THREE.PerspectiveCamera(60, width / height, 0.01, 1000);
        camera.position.set(0, 0, 4);
        cameraRef.current = camera;

        let renderer: THREE.WebGLRenderer;
        try {
            renderer = new THREE.WebGLRenderer({
                antialias: true,
                alpha: false,
                preserveDrawingBuffer: true,
                powerPreference: 'high-performance',
            });
        } catch {
            const message = 'WebGL is unavailable, so the 3D model cannot be displayed.';
            setError(message);
            onSourceError(message);
            return;
        }

        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.setSize(width, height, false);
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderer.domElement.className = 'absolute inset-0 w-full h-full opacity-0 cursor-grab active:cursor-grabbing';
        renderer.domElement.setAttribute('aria-label', 'Interactive 3D model controls');
        container.appendChild(renderer.domElement);
        rendererRef.current = renderer;

        const controls = new OrbitControls(camera, renderer.domElement);
        controls.enableDamping = true;
        controls.dampingFactor = 0.06;
        controlsRef.current = controls;

        scene.add(new THREE.HemisphereLight(0xffffff, 0x333333, 1.4));
        const keyLight = new THREE.DirectionalLight(0xffffff, 2);
        keyLight.position.set(4, 6, 5);
        scene.add(keyLight);
        const fillLight = new THREE.DirectionalLight(0x88aaff, 0.8);
        fillLight.position.set(-5, 1, -4);
        scene.add(fillLight);

        effectRendererRef.current = new CanvasEffectRenderer();

        const resizeObserver = new ResizeObserver(() => {
            const nextWidth = Math.max(1, container.clientWidth);
            const nextHeight = Math.max(1, container.clientHeight);
            camera.aspect = nextWidth / nextHeight;
            camera.updateProjectionMatrix();
            renderer.setSize(nextWidth, nextHeight, false);
        });
        resizeObserver.observe(container);
        setSceneReady(true);

        return () => {
            resizeObserver.disconnect();
            setSceneReady(false);
            if (animationRef.current) cancelAnimationFrame(animationRef.current);
            controls.dispose();
            disposeModel(modelRef.current);
            modelRef.current = null;
            mixerRef.current?.stopAllAction();
            mixerRef.current = null;
            renderer.dispose();
            renderer.forceContextLoss();
            renderer.domElement.remove();
            rendererRef.current = null;
            sceneRef.current = null;
            cameraRef.current = null;
            controlsRef.current = null;
            effectRendererRef.current = null;
        };
        // Scene setup must run exactly once. Background updates are handled separately.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    useEffect(() => {
        if (sceneRef.current) sceneRef.current.background = new THREE.Color(settings.bgColor);
    }, [settings.bgColor]);

    useEffect(() => {
        const camera = cameraRef.current;
        if (!camera) return;
        camera.zoom = Math.max(0.1, zoom / 100);
        camera.updateProjectionMatrix();
    }, [zoom]);

    useEffect(() => {
        const scene = sceneRef.current;
        if (!modelUrl || !scene || !sceneReady) return;

        let cancelled = false;
        setIsLoading(true);
        setError(null);
        setLoadedModelUrl(null);
        setIsProcessing(true);
        if (outputCanvasRef.current) {
            outputCanvasRef.current.width = 0;
            outputCanvasRef.current.height = 0;
        }
        if (modelRef.current) {
            scene.remove(modelRef.current);
            disposeModel(modelRef.current);
            modelRef.current = null;
        }
        mixerRef.current?.stopAllAction();
        mixerRef.current = null;

        const loader = new GLTFLoader();
        loader.load(
            modelUrl,
            (gltf) => {
                if (cancelled) {
                    disposeModel(gltf.scene);
                    return;
                }

                const model = gltf.scene;
                const box = new THREE.Box3().setFromObject(model);
                const center = box.getCenter(new THREE.Vector3());
                const size = box.getSize(new THREE.Vector3());
                const maxDimension = Math.max(size.x, size.y, size.z, 0.0001);
                model.position.sub(center);
                model.scale.multiplyScalar(2.4 / maxDimension);
                scene.add(model);
                modelRef.current = model;

                if (gltf.animations.length > 0) {
                    const mixer = new THREE.AnimationMixer(model);
                    gltf.animations.forEach((clip) => mixer.clipAction(clip).play());
                    mixerRef.current = mixer;
                } else {
                    mixerRef.current = null;
                }

                controlsRef.current?.reset();
                setIsLoading(false);
                setLoadedModelUrl(modelUrl);
                setIsProcessing(false);
            },
            undefined,
            () => {
                if (cancelled) return;
                const message = 'The 3D model could not be loaded. Embedded GLB files work best. Use a self-contained .glb when textures live in external files.';
                setError(message);
                setIsLoading(false);
                setLoadedModelUrl(null);
                setIsProcessing(false);
                onSourceError(message);
            }
        );

        return () => {
            cancelled = true;
        };
    }, [modelUrl, onSourceError, sceneReady, setIsProcessing]);

    const animate = useCallback((timestamp: number) => {
        const renderer = rendererRef.current;
        const scene = sceneRef.current;
        const camera = cameraRef.current;
        const controls = controlsRef.current;
        const outputCanvas = outputCanvasRef.current;
        const effectRenderer = effectRendererRef.current;
        if (!renderer || !scene || !camera || !controls || !outputCanvas || !effectRenderer) return;

        try {
            const delta = previousFrameRef.current ? Math.min((timestamp - previousFrameRef.current) / 1000, 0.1) : 0;
            previousFrameRef.current = timestamp;
            mixerRef.current?.update(delta);
            controls.update();
            renderer.render(scene, camera);
            effectRenderer.render(outputCanvas, renderer.domElement, activeEffect, settings, previewMode);
        } catch (reason) {
            outputCanvas.width = 0;
            outputCanvas.height = 0;
            setError(reason instanceof Error ? reason.message : 'The 3D frame could not be rendered.');
            setIsProcessing(false);
            return;
        }

        frameCountRef.current += 1;
        if (timestamp - fpsStartRef.current >= 1000) {
            onFpsUpdate(Math.round(frameCountRef.current * 1000 / (timestamp - fpsStartRef.current)));
            frameCountRef.current = 0;
            fpsStartRef.current = timestamp;
        }

        animationRef.current = requestAnimationFrame(animate);
    }, [activeEffect, onFpsUpdate, previewMode, setIsProcessing, settings]);

    useEffect(() => {
        if (!modelUrl || !sceneReady || !modelLoaded || error) {
            onFpsUpdate(0);
            return;
        }

        previousFrameRef.current = 0;
        fpsStartRef.current = performance.now();
        frameCountRef.current = 0;
        setIsProcessing(true);
        animationRef.current = requestAnimationFrame(animate);

        return () => {
            if (animationRef.current) cancelAnimationFrame(animationRef.current);
            animationRef.current = 0;
            setIsProcessing(false);
        };
    }, [animate, error, modelLoaded, modelUrl, onFpsUpdate, sceneReady, setIsProcessing]);

    useEffect(() => () => setIsProcessing(false), [setIsProcessing]);

    return (
        <main ref={containerRef} className="flex-1 min-w-0 min-h-0 relative overflow-hidden bg-term-bg">
            <canvas
                ref={outputCanvasRef}
                width={0}
                height={0}
                className="absolute inset-0 w-full h-full object-contain pointer-events-none"
                style={{ imageRendering: 'pixelated' }}
                aria-label={`${activeEffect} effect preview of the 3D model`}
            />
            {isLoading && (
                <div className="absolute inset-0 flex items-center justify-center bg-term-bg/80 z-20" role="status">
                    <div className="text-term-text-dim text-sm">Loading 3D model…</div>
                </div>
            )}
            {error && (
                <div className="absolute inset-0 flex items-center justify-center bg-term-bg/90 z-20 p-4" role="alert">
                    <div className="text-red-400 text-sm text-center">{error}</div>
                </div>
            )}
        </main>
    );
}

function disposeModel(model: THREE.Object3D | null): void {
    if (!model) return;
    model.traverse((child) => {
        if (!(child instanceof THREE.Mesh)) return;
        child.geometry?.dispose();
        const materials = Array.isArray(child.material) ? child.material : [child.material];
        materials.forEach((material) => {
            for (const value of Object.values(material)) {
                if (value instanceof THREE.Texture) value.dispose();
            }
            material.dispose();
        });
    });
}
