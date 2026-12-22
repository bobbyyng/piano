import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { playPianoMidi, preloadPianoSamples } from '../../lib/music/audio';
import { formatNote, midiToStaffNote } from '../../lib/music/theory';

const KEY_NAME = /^(White|Black)[ _]key[ _]MIDI[ _](\d+)$/;
const OPEN_DURATION = 2.2;
const FALLBOARD_OPEN_END = 0.42;
const LID_OPEN_START = 0.38;
const FALLBOARD_CLOSED_ROTATION = Math.PI / 2;
const FALLBOARD_HINGE = new THREE.Vector3(0, 0.85, 0.94);
const FALLBOARD_PARTS = ['Fallboard upright', 'Fallboard brass inlay', 'Small brass lyre emblem'];
const ZOOM_DURATION = 1.15;
const OVERVIEW_CAMERA = new THREE.Vector3(3.15, 1.85, 3.35);
const OVERVIEW_TARGET = new THREE.Vector3(0.18, 0.38, 0.05);
const KEYBOARD_CAMERA = new THREE.Vector3(0.0, 1.38, 1.72);
const KEYBOARD_TARGET = new THREE.Vector3(0, 0.84, 0.96);

const COMPUTER_KEYS: Record<string, number> = {
	a: 60,
	w: 61,
	s: 62,
	e: 63,
	d: 64,
	f: 65,
	t: 66,
	g: 67,
	y: 68,
	h: 69,
	u: 70,
	j: 71,
	k: 72,
	o: 73,
	l: 74,
	p: 75,
	';': 76,
};

type Pose = {
	position: THREE.Vector3;
	quaternion: THREE.Quaternion;
};

type LidPart = {
	object: THREE.Object3D;
	closed: Pose;
	open: Pose;
};

function findPianoNode(root: THREE.Object3D, name: string) {
	return root.getObjectByName(name) ?? root.getObjectByName(name.replace(/\s/g, '_'));
}

function midiFromObject(object: THREE.Object3D | null): number | null {
	let current: THREE.Object3D | null = object;
	while (current) {
		const match = current.name.match(KEY_NAME);
		if (match) return Number(match[2]);
		current = current.parent;
	}
	return null;
}

function readPose(object: THREE.Object3D): Pose {
	return {
		position: object.position.clone(),
		quaternion: object.quaternion.clone(),
	};
}

function applyPose(object: THREE.Object3D, pose: Pose) {
	object.position.copy(pose.position);
	object.quaternion.copy(pose.quaternion);
}

function mixPose(part: LidPart, amount: number) {
	part.object.position.lerpVectors(part.closed.position, part.open.position, amount);
	part.object.quaternion.slerpQuaternions(part.closed.quaternion, part.open.quaternion, amount);
}

function easeOutCubic(value: number) {
	return 1 - (1 - value) ** 3;
}

function closedPose(
	object: THREE.Object3D,
	quaternion: [number, number, number, number],
	position?: [number, number, number],
): Pose {
	return {
		position: position ? new THREE.Vector3(...position) : object.position.clone(),
		quaternion: new THREE.Quaternion(...quaternion),
	};
}

export default function PianoModel() {
	const mountRef = useRef<HTMLDivElement>(null);
	const zoomRequestedRef = useRef(false);
	const [status, setStatus] = useState('載入三角鋼琴…');
	const [lastNote, setLastNote] = useState<string | null>(null);
	const [showTutorial, setShowTutorial] = useState(false);
	const [zoomedToKeys, setZoomedToKeys] = useState(false);

	function startKeyboardZoom() {
		zoomRequestedRef.current = true;
		setShowTutorial(false);
		setZoomedToKeys(true);
		setStatus('鏡頭靠近鍵盤，可以開始彈');
	}

	useEffect(() => {
		const mount = mountRef.current;
		if (!mount) return;

		void preloadPianoSamples();

		const scene = new THREE.Scene();
		const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 40);
		camera.position.copy(OVERVIEW_CAMERA);
		camera.lookAt(OVERVIEW_TARGET);

		const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
		renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
		renderer.setClearColor(0x000000, 0);
		renderer.outputColorSpace = THREE.SRGBColorSpace;
		renderer.toneMapping = THREE.ACESFilmicToneMapping;
		mount.appendChild(renderer.domElement);

		const controls = new OrbitControls(camera, renderer.domElement);
		controls.enableDamping = true;
		controls.target.copy(OVERVIEW_TARGET);
		controls.minDistance = 1.15;
		controls.maxDistance = 7;
		controls.maxPolarAngle = Math.PI / 2.05;

		scene.add(new THREE.HemisphereLight('#fff7ea', '#8d8498', 1.15));
		const keyLight = new THREE.DirectionalLight('#ffffff', 1.6);
		keyLight.position.set(3.2, 5.4, 2.4);
		scene.add(keyLight);
		const fillLight = new THREE.DirectionalLight('#d9d2ea', 0.55);
		fillLight.position.set(-3, 2.2, -2);
		scene.add(fillLight);

		const raycaster = new THREE.Raycaster();
		const pointer = new THREE.Vector2();
		const keyMeshes: THREE.Object3D[] = [];
		const heldKeys = new Set<string>();
		let mixer: THREE.AnimationMixer | null = null;
		let clips = new Map<string, THREE.AnimationClip>();
		let lidParts: LidPart[] = [];
		let fallboardHinge: THREE.Group | null = null;
		let openStartedAt = 0;
		let zoomStartedAt = 0;
		const zoomFromCamera = OVERVIEW_CAMERA.clone();
		const zoomFromTarget = OVERVIEW_TARGET.clone();
		let frame = 0;
		let disposed = false;
		const clock = new THREE.Clock();

		function resize() {
			if (!mount) return;
			const width = mount.clientWidth;
			const height = mount.clientHeight;
			camera.aspect = width / Math.max(height, 1);
			camera.updateProjectionMatrix();
			renderer.setSize(width, height, false);
		}

		function playKey(midi: number) {
			const clip = clips.get(`Key_${midi}`);
			if (mixer && clip) {
				const action = mixer.clipAction(clip);
				action.reset();
				action.setLoop(THREE.LoopOnce, 1);
				action.clampWhenFinished = true;
				action.play();
			}
			const label = formatNote(midiToStaffNote(midi));
			setLastNote(label);
			void playPianoMidi(midi);
		}

		let pointerDownAt: { x: number; y: number } | null = null;

		function onPointerDown(event: PointerEvent) {
			pointerDownAt = { x: event.clientX, y: event.clientY };
		}

		function onPointerUp(event: PointerEvent) {
			if (!pointerDownAt) return;
			const moved = Math.hypot(event.clientX - pointerDownAt.x, event.clientY - pointerDownAt.y);
			pointerDownAt = null;
			if (moved > 6) return;

			const rect = renderer.domElement.getBoundingClientRect();
			pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
			pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
			raycaster.setFromCamera(pointer, camera);
			const hit = raycaster.intersectObjects(keyMeshes, true)[0];
			const midi = midiFromObject(hit?.object ?? null);
			if (midi !== null) playKey(midi);
		}

		function onKeyDown(event: KeyboardEvent) {
			if (event.repeat || event.metaKey || event.ctrlKey || event.altKey) return;
			const midi = COMPUTER_KEYS[event.key.toLowerCase()];
			if (midi === undefined) return;
			event.preventDefault();
			if (heldKeys.has(event.key.toLowerCase())) return;
			heldKeys.add(event.key.toLowerCase());
			playKey(midi);
		}

		function onKeyUp(event: KeyboardEvent) {
			heldKeys.delete(event.key.toLowerCase());
		}

		function setupFallboard(root: THREE.Object3D) {
			const hinge = new THREE.Group();
			hinge.position.copy(FALLBOARD_HINGE);
			root.add(hinge);

			for (const name of FALLBOARD_PARTS) {
				const part = findPianoNode(root, name);
				if (part) hinge.attach(part);
			}

			hinge.rotation.x = FALLBOARD_CLOSED_ROTATION;
			fallboardHinge = hinge;
		}

		function setupLid(root: THREE.Object3D) {
			const lid = findPianoNode(root, 'Raised grand lid');
			const lidEdge = findPianoNode(root, 'Lid fine brass edge');
			const leaf = findPianoNode(root, 'Folding front lid leaf');
			const prop = findPianoNode(root, 'Tapered hardwood lid prop');
			const desk = findPianoNode(root, 'Solid hinged music desk');
			if (!lid || !lidEdge || !leaf || !prop || !desk) {
				setStatus('琴蓋零件未找到，開啟動畫未能播放');
				return;
			}

			lidParts = [
				{ object: lid, open: readPose(lid), closed: closedPose(lid, [0, 0, 0, 1]) },
				{ object: lidEdge, open: readPose(lidEdge), closed: closedPose(lidEdge, [0, 0, 0, 1]) },
				{
					object: leaf,
					open: readPose(leaf),
					closed: closedPose(leaf, [0, 0, 0, 1], [0, 0.038, 0.75]),
				},
				{
					object: prop,
					open: readPose(prop),
					closed: closedPose(prop, [-0.6050464510917664, 0, 0.3659491240978241, 0.7071067690849304]),
				},
				{
					object: desk,
					open: readPose(desk),
					closed: closedPose(desk, [-0.7071067690849304, 0, 0, 0.7071067690849304], [0, 1.03, 0.89]),
				},
			];

			for (const part of lidParts) applyPose(part.object, part.closed);
		}

		const loader = new GLTFLoader();
		loader.load(
			'/models/black-grand-piano.glb',
			(gltf) => {
				if (disposed) return;
				gltf.scene.traverse((child) => {
					if (child instanceof THREE.Mesh && KEY_NAME.test(child.name)) {
						keyMeshes.push(child);
					}
				});
				scene.add(gltf.scene);
				mixer = new THREE.AnimationMixer(gltf.scene);
				clips = new Map(gltf.animations.map((clip) => [clip.name, clip]));
				setupFallboard(gltf.scene);
				setupLid(gltf.scene);
				openStartedAt = performance.now();
				setStatus('正在打開鍵盤與琴蓋');
			},
			undefined,
			() => {
				if (!disposed) setStatus('三角鋼琴載入失敗');
			},
		);

		function tick() {
			frame = requestAnimationFrame(tick);
			const delta = clock.getDelta();
			mixer?.update(delta);

			if (openStartedAt > 0) {
				const progress = Math.min(1, (performance.now() - openStartedAt) / (OPEN_DURATION * 1000));
				const fallboardProgress = easeOutCubic(Math.min(1, progress / FALLBOARD_OPEN_END));
				const lidProgress = easeOutCubic(
					Math.min(1, Math.max(0, (progress - LID_OPEN_START) / (1 - LID_OPEN_START))),
				);

				if (fallboardHinge) {
					fallboardHinge.rotation.x = FALLBOARD_CLOSED_ROTATION * (1 - fallboardProgress);
				}
				for (const part of lidParts) mixPose(part, lidProgress);

				if (progress >= 1) {
					openStartedAt = 0;
					setShowTutorial(true);
					setStatus('先看教學，再靠近鍵盤');
				}
			}

			if (zoomRequestedRef.current && zoomStartedAt === 0) {
				zoomStartedAt = performance.now();
				zoomFromCamera.copy(camera.position);
				zoomFromTarget.copy(controls.target);
				controls.enabled = false;
			}

			if (zoomStartedAt > 0) {
				const progress = Math.min(1, (performance.now() - zoomStartedAt) / (ZOOM_DURATION * 1000));
				const eased = easeOutCubic(progress);
				camera.position.lerpVectors(zoomFromCamera, KEYBOARD_CAMERA, eased);
				controls.target.lerpVectors(zoomFromTarget, KEYBOARD_TARGET, eased);
				camera.lookAt(controls.target);
				if (progress >= 1) {
					zoomStartedAt = 0;
					zoomRequestedRef.current = false;
					controls.enabled = true;
				}
			}

			controls.update();
			renderer.render(scene, camera);
		}

		resize();
		tick();
		renderer.domElement.addEventListener('pointerdown', onPointerDown);
		renderer.domElement.addEventListener('pointerup', onPointerUp);
		window.addEventListener('resize', resize);
		window.addEventListener('keydown', onKeyDown);
		window.addEventListener('keyup', onKeyUp);

		return () => {
			disposed = true;
			cancelAnimationFrame(frame);
			window.removeEventListener('resize', resize);
			window.removeEventListener('keydown', onKeyDown);
			window.removeEventListener('keyup', onKeyUp);
			renderer.domElement.removeEventListener('pointerdown', onPointerDown);
			renderer.domElement.removeEventListener('pointerup', onPointerUp);
			controls.dispose();
			renderer.dispose();
			mount.removeChild(renderer.domElement);
		};
	}, []);

	return (
		<section className="piano-model" aria-label="黑色三角鋼琴模型">
			<div className="piano-model-head">
				<p className="piano-model-kicker">/ 三角鋼琴</p>
				<p className="piano-model-status">{lastNote ? `正在彈 ${lastNote}` : status}</p>
			</div>
			<div className="piano-model-stage-wrap">
				<div ref={mountRef} className="piano-model-stage" />
				{showTutorial ? (
					<aside className="piano-model-tutorial" aria-labelledby="piano-tutorial-title">
						<p className="piano-model-kicker">/ 點樣彈</p>
						<h2 id="piano-tutorial-title">先看這三步</h2>
						<ol>
							<li>用滑鼠點畫面上的琴鍵。</li>
							<li>
								用電腦鍵盤彈：
								<span>A W S E D F T G Y H U J K</span>
								，由中央 C 開始。
							</li>
							<li>拖曳畫面可以旋轉鋼琴。</li>
						</ol>
						<button type="button" onClick={startKeyboardZoom}>
							靠近鍵盤
						</button>
					</aside>
				) : null}
				{zoomedToKeys && !showTutorial ? (
					<p className="piano-model-hint">A W S E D F T G Y H U J K · 點琴鍵也可以彈</p>
				) : null}
			</div>
			<style>{`
				.piano-model {
					margin-top: 2.5rem;
				}
				.piano-model-head {
					display: flex;
					justify-content: space-between;
					gap: 1rem;
					align-items: baseline;
					flex-wrap: wrap;
				}
				.piano-model-kicker,
				.piano-model-status {
					margin: 0;
					font-family: var(--font-mono);
					font-size: 0.6875rem;
					letter-spacing: 0.08em;
					color: var(--text-muted);
				}
				.piano-model-stage-wrap {
					position: relative;
					margin-top: 0.9rem;
				}
				.piano-model-stage {
					height: min(58vh, 28rem);
					background: transparent;
					overflow: hidden;
				}
				.piano-model-tutorial {
					position: absolute;
					left: 0;
					bottom: 0;
					width: min(22rem, 100%);
					padding: 1rem 1.05rem 1.1rem;
					border: 1px solid var(--line);
					background: color-mix(in srgb, var(--bg) 92%, white);
				}
				.piano-model-tutorial h2 {
					margin: 0.45rem 0 0;
					font-size: 1.25rem;
					font-weight: 500;
					letter-spacing: -0.03em;
				}
				.piano-model-tutorial ol {
					margin: 0.75rem 0 0;
					padding-left: 1.15rem;
					color: var(--text-secondary);
					font-size: 0.9rem;
				}
				.piano-model-tutorial li + li {
					margin-top: 0.4rem;
				}
				.piano-model-tutorial span {
					font-family: var(--font-mono);
					font-size: 0.78rem;
					letter-spacing: 0.04em;
					color: var(--text);
				}
				.piano-model-tutorial button {
					appearance: none;
					margin-top: 0.9rem;
					border: 1px solid var(--text);
					border-radius: 999px;
					background: transparent;
					color: var(--text);
					font: inherit;
					font-size: 0.8125rem;
					letter-spacing: 0.04em;
					padding: 0.35rem 0.95rem;
					cursor: pointer;
				}
				.piano-model-hint {
					position: absolute;
					left: 0;
					bottom: 0;
					margin: 0;
					font-family: var(--font-mono);
					font-size: 0.6875rem;
					letter-spacing: 0.08em;
					color: var(--text-muted);
				}
				.piano-model-stage canvas {
					display: block;
					width: 100%;
					height: 100%;
					cursor: grab;
				}
				.piano-model-stage canvas:active {
					cursor: grabbing;
				}
			`}</style>
		</section>
	);
}
