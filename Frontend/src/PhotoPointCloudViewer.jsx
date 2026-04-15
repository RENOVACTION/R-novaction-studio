import { useEffect, useRef } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

function loadImage(source) {
    return new Promise((resolve, reject) => {
        const image = new Image();
        image.crossOrigin = String(source || "").startsWith("data:") ? null : "anonymous";
        image.onload = () => resolve(image);
        image.onerror = () => reject(new Error("Image introuvable"));
        image.src = source;
    });
}

function samplePointCloudImages(colorImage, depthImage, options = {}) {
    const sampleColumns = Math.max(48, Math.min(Number(options.sampleColumns) || 132, 220));
    const depthScale = Number(options.depthScale) || 34;
    const pointSize = Number(options.pointSize) || 0.16;
    const width = colorImage.naturalWidth || colorImage.width;
    const height = colorImage.naturalHeight || colorImage.height;
    const sampleRows = Math.max(36, Math.round((height / Math.max(width, 1)) * sampleColumns));
    const colorCanvas = document.createElement("canvas");
    const depthCanvas = document.createElement("canvas");
    colorCanvas.width = sampleColumns;
    colorCanvas.height = sampleRows;
    depthCanvas.width = sampleColumns;
    depthCanvas.height = sampleRows;

    const colorContext = colorCanvas.getContext("2d", { willReadFrequently: true });
    const depthContext = depthCanvas.getContext("2d", { willReadFrequently: true });

    colorContext.drawImage(colorImage, 0, 0, sampleColumns, sampleRows);
    depthContext.drawImage(depthImage, 0, 0, sampleColumns, sampleRows);

    const colorData = colorContext.getImageData(0, 0, sampleColumns, sampleRows).data;
    const depthData = depthContext.getImageData(0, 0, sampleColumns, sampleRows).data;
    const positions = [];
    const colors = [];
    const aspectRatio = sampleColumns / Math.max(sampleRows, 1);

    for (let rowIndex = 0; rowIndex < sampleRows; rowIndex += 1) {
        for (let columnIndex = 0; columnIndex < sampleColumns; columnIndex += 1) {
            const pixelIndex = ((rowIndex * sampleColumns) + columnIndex) * 4;
            const alpha = colorData[pixelIndex + 3] / 255;

            if (alpha < 0.02) {
                continue;
            }

            const red = colorData[pixelIndex] / 255;
            const green = colorData[pixelIndex + 1] / 255;
            const blue = colorData[pixelIndex + 2] / 255;
            const depthLuma = (depthData[pixelIndex] + depthData[pixelIndex + 1] + depthData[pixelIndex + 2]) / (255 * 3);
            const x = ((columnIndex / Math.max(sampleColumns - 1, 1)) - 0.5) * aspectRatio * 22;
            const y = (0.5 - (rowIndex / Math.max(sampleRows - 1, 1))) * 22;
            const z = (depthLuma - 0.5) * depthScale;

            positions.push(x, y, z);
            colors.push(red, green, blue);
        }
    }

    return {
        positions: new Float32Array(positions),
        colors: new Float32Array(colors),
        pointSize
    };
}

function PhotoPointCloudViewer({ colorImageUrl, depthImageUrl, className = "", depthScale = 34, pointSize = 0.16, sampleColumns = 132 }) {
    const mountRef = useRef(null);

    useEffect(() => {
        let disposed = false;
        const mountNode = mountRef.current;

        if (!mountNode || !colorImageUrl || !depthImageUrl) {
            return undefined;
        }

        const scene = new THREE.Scene();
        scene.background = new THREE.Color(0x0f1714);
        scene.fog = new THREE.Fog(0x0f1714, 24, 78);

        const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 1000);
        camera.position.set(0, 0, 26);

        const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.8));
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        mountNode.innerHTML = "";
        mountNode.appendChild(renderer.domElement);

        const controls = new OrbitControls(camera, renderer.domElement);
        controls.enableDamping = true;
        controls.dampingFactor = 0.08;
        controls.rotateSpeed = 0.78;
        controls.zoomSpeed = 0.92;
        controls.minDistance = 12;
        controls.maxDistance = 80;

        const ambientLight = new THREE.AmbientLight(0xffffff, 1.4);
        scene.add(ambientLight);

        const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8);
        directionalLight.position.set(8, 11, 15);
        scene.add(directionalLight);

        const pointGroup = new THREE.Group();
        scene.add(pointGroup);

        const handleResize = () => {
            if (!mountNode) {
                return;
            }

            const width = Math.max(mountNode.clientWidth, 100);
            const height = Math.max(mountNode.clientHeight, 100);
            renderer.setSize(width, height, false);
            camera.aspect = width / height;
            camera.updateProjectionMatrix();
        };

        let animationFrameId = 0;

        const animate = () => {
            if (disposed) {
                return;
            }

            controls.update();
            renderer.render(scene, camera);
            animationFrameId = window.requestAnimationFrame(animate);
        };

        Promise.all([loadImage(colorImageUrl), loadImage(depthImageUrl)]).then(([colorImage, depthImage]) => {
            if (disposed) {
                return;
            }

            const sampledCloud = samplePointCloudImages(colorImage, depthImage, {
                sampleColumns,
                depthScale,
                pointSize
            });
            const geometry = new THREE.BufferGeometry();
            geometry.setAttribute("position", new THREE.BufferAttribute(sampledCloud.positions, 3));
            geometry.setAttribute("color", new THREE.BufferAttribute(sampledCloud.colors, 3));
            geometry.computeBoundingSphere();

            const material = new THREE.PointsMaterial({
                size: sampledCloud.pointSize,
                vertexColors: true,
                transparent: true,
                opacity: 0.98,
                sizeAttenuation: true
            });
            const points = new THREE.Points(geometry, material);
            pointGroup.add(points);

            const bounds = geometry.boundingSphere;

            if (bounds) {
                controls.target.set(bounds.center.x, bounds.center.y, bounds.center.z);
                camera.position.set(bounds.center.x, bounds.center.y, bounds.center.z + Math.max(bounds.radius * 1.9, 18));
                camera.lookAt(bounds.center);
            }

            handleResize();
            animate();
        }).catch(() => {
            if (!disposed) {
                mountNode.dataset.error = "true";
            }
        });

        handleResize();
        window.addEventListener("resize", handleResize);

        return () => {
            disposed = true;
            window.removeEventListener("resize", handleResize);
            window.cancelAnimationFrame(animationFrameId);
            controls.dispose();
            renderer.dispose();
            scene.traverse((object) => {
                if (object.geometry) {
                    object.geometry.dispose();
                }

                if (object.material) {
                    if (Array.isArray(object.material)) {
                        object.material.forEach((material) => material.dispose());
                    } else {
                        object.material.dispose();
                    }
                }
            });
            mountNode.innerHTML = "";
        };
    }, [colorImageUrl, depthImageUrl, depthScale, pointSize, sampleColumns]);

    return <div className={className} ref={mountRef}></div>;
}

export default PhotoPointCloudViewer;