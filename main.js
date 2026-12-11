import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

// ============================================================
// 0. Setup, Scroll Restoration, Custom Eases & Capabilities
// ============================================================
if ('scrollRestoration' in history) {
  history.scrollRestoration = 'manual';
}
window.scrollTo(0, 0);

gsap.registerPlugin(ScrollTrigger, CustomEase);
CustomEase.create('camInOut', 'M0,0 C0.1,0 0.1,0.1 0.5,0.5 0.9,0.9 0.9,1 1,1');
CustomEase.create('customInOut', 'M0,0 C0.32,0.02 0,1 1,1');

const params = new URLSearchParams(window.location.search);
const isAutostart = params.get('autostart') === '1';
const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
const isPhone = window.innerWidth < 744;

const isSoftwareGl = (() => {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const gpu = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
})();

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const mapRange = (v, a, b, c, d) => c + ((v - a) / (b - a)) * (d - c);
const fract = (v) => v - Math.floor(v);
const smoothstep = (e0, e1, x) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};
const sineInOut = (t) => -(Math.cos(Math.PI * clamp(t, 0, 1)) - 1) * 0.5;
const computeBlockProgress = (cam, s, fadeIn, fadeOut, visible = 0) =>
  clamp(mapRange(cam, s - fadeIn, s, 0, 0.5), 0, 0.5) +
  clamp(mapRange(cam, s + visible, s + fadeOut + visible, 0, 0.5), 0, 0.5);

// Seeded deterministic PRNG for balanced visual layout
let _seed = 133791;
const rand = () => {
  _seed = (_seed * 1664525 + 1013904223) >>> 0;
  return _seed / 4294967296;
};
const randRange = (a, b) => a + rand() * (b - a);

// ============================================================
// 1. Assets (exact URLs)
// ============================================================
const ASSETS = {
  sky: 'https://images.higgs.ai/?default=1&output=webp&url=https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20261204_095523_42e38021-e282-4bb1-9303-f7ee82c85b4a.png&w=1536&q=85',
  moon: 'https://images.higgs.ai/?default=1&output=webp&url=https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20261204_095521_f376c2d9-751b-4b1a-a09d-8c84ee677b5f.png&w=2048&q=85',
  dawn: 'https://images.higgs.ai/?default=1&output=webp&url=https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20261204_095524_28275d06-1b89-4b33-b2a0-6b9ffaf2b33b.png&w=1080&q=85',
  crystals: 'https://images.higgs.ai/?default=1&output=webp&url=https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20261204_095527_80891eb5-dcaa-4e09-8837-1085b8aca7af.png&w=1024&q=85',
  gooseVortex: 'https://cdn.jsdelivr.net/gh/MahumSamar/sky-creatures-models@v1/goose-vortex.glb',
  gooseLow: 'https://cdn.jsdelivr.net/gh/MahumSamar/sky-creatures-models@v1/goose-low.glb',
  bunting: 'https://cdn.jsdelivr.net/gh/MahumSamar/sky-creatures-models@v1/bunting.glb',
  owl: 'https://cdn.jsdelivr.net/gh/MahumSamar/sky-creatures-models@v1/owl.glb',
};

// ============================================================
// 2. Exported Camera & Instance Data
// ============================================================
const DATA = {
  sec1: {
    focalLength: [[80, 0], [80, 0.0693]],
    camMarker: [[0, 0], [1, 1]],
    tgtMarker: [[0, 0], [1, 1]],
    uiMarker: [[0, 0], [0.3686, 0.3686]],
    camPath: [[0, -16.1408, 0], [0, -7.9607, 0]],
    tgtPath: [[0, -9.3537, 0], [0, -0.5669, 0]],
    shoalCenter: [-0.1145, -6.0547, 0],
  },
  sec2: {
    focalLength: [[65, -0.0017], [80, 1]],
    camMarker: [[0, 0], [0, 0.596], [1, 1]],
    tgtMarker: [[0, 0], [0, 0.596], [1, 1]],
    uiMarker: [[0, 0.0818], [0, 0.207], [0, 0.3322], [0, 0.4574], [0, 0.5826], [0.3044, 0.7162]],
    camPath: [
      [0, -4.7923, -23.277],
      [0.285, -3.8584, -22.0058],
      [0.8017, -3.729, -20.9838],
      [0.9678, -4.6098, -20.7366],
      [0.9688, -7.3717, -20.7359],
    ],
    tgtPath: [
      [0, -4.7923, -17.8219],
      [0.5203, -4.4738, -17.8219],
      [1.2697, -4.4301, -17.8219],
      [1.6758, -4.8978, -17.8219],
      [1.7095, -5.8607, -17.8219],
      [1.7095, -8.4414, -17.8219],
    ],
    shoals: [
      [[3.9386, -4.3706, -20.5378], [0.2552, -6.0128, -20.299], [-4.2074, -6.1072, -19.7174]],
      [[-4.0513, -3.9438, -18.7252], [-2.2827, -3.2139, -17.2501], [0.4138, -4.7276, -13.6991]],
      [[0.8226, -3.8194, -13.3795], [3.2274, -3.8977, -15.9616], [4.6625, -5.4632, -18.9568]],
    ],
  },
  sec3: {
    focalLength: [[80, 0], [80, 0.0763]],
    camMarker: [[0, 0], [1, 1]],
    tgtMarker: [[0, 0], [1, 1]],
    uiMarker: [[0.2902, 0.2892], [0.8276, 0.8273]],
    camPath: [[0, 41.3504, -25], [0, -12.7566, -25]],
    tgtPath: [[0, 50.0032, 0], [0, -20.2228, 0]],
    flocks: [
      [
        [-62.4246, 34.883, 36.2124],
        [-41.4013, 41.6774, 6.9572],
        [-6.7597, 39.4798, 35.2546],
        [-34.7444, 34.8221, 64.1752],
      ],
      [
        [-2.5218, 45.2605, 90.0159],
        [27.4012, 49.1621, 48.127],
        [76.134, 47.9214, 88.2157],
        [36.516, 47.6197, 129.3197],
      ],
    ],
  },
  sec4: {
    focalLength: [[80, 0], [80, 0.0238]],
    camMarker: [[0, 0], [1, 1]],
    tgtMarker: [[0, -0.0013], [1, 0.8048], [1, 1]],
    uiMarker: [[0.2003, 0.2003], [0.4982, 0.4981], [0.6809, 0.6809], [0.8311, 0.831], [0.9287, 0.9287]],
    camPath: [
      [0, -6, 55.1432],
      [0, -6, -0.0855],
      [0, -6, -1.8722],
      [-1.2914, -5.9606, -2.3088],
      [-1.7217, -5.921, -1.4372],
      [-1.5363, -5.8354, -0.1971],
      [-0.7147, -5.675, 0.7562],
      [0.1514, -5.5373, 1.1893],
      [2.1304, -5.4238, 1.3347],
      [2.9056, -7.2787, 1.0157],
      [2.9056, -10.0813, 1.0157],
    ],
    tgtPath: [
      [0, -6, 61.9111],
      [0, -6, 56.8927],
      [0, -6, 16.9843],
      [0, -6, 5.7415],
      [0, -6, 0.0024],
    ],
    owls: [
      [0.2293, -5.782, 0.121, 0, -0.866, 0, 0.5, 0.1302],
      [-2.4474, -4.9895, -1.0082, 0, -0.866, 0, 0.5, 0.1053],
      [-4.0729, -7.0073, -0.5384, 0, -0.866, 0, 0.5, 0.1165],
      [0.0943, -7.2004, -1.3249, 0, -0.866, 0, 0.5, 0.1216],
      [-2.7921, -6.1997, -2.9492, 0, -0.866, 0, 0.5, 0.1165],
      [-5.4375, -5.3861, -0.6226, 0, -0.866, 0, 0.5, 0.1053],
      [-0.2489, -5.3505, -2.7199, 0, -0.866, 0, 0.5, 0.07],
      [0.9414, -4.1919, -1.9893, 0, -0.866, 0, 0.5, 0.07],
      [-2.8148, -7.8463, -2.4112, 0, -0.866, 0, 0.5, 0.1165],
      [1.0631, -6.0137, -1.8668, 0, -0.866, 0, 0.5, 0.1216],
      [-2.2466, -5.405, 0.8027, 0, -0.866, 0, 0.5, 0.0577],
    ],
    buntings: [
      [0, -5.7859, 24.6423, 0, -0.866, 0, 0.5, 0.2312],
      [-2.2518, -4.9732, 24.6505, 0, -0.866, 0, 0.5, 0.2312],
      [0.8212, -6.878, 22.9805, 0, -0.866, 0, 0.5, 0.2312],
      [-2.2213, -6.8306, 23.4943, 0, -0.866, 0, 0.5, 0.2069],
      [3.6298, -5.9894, 28.446, 0, -0.866, 0, 0.5, 0.2106],
      [1.1569, -4.2863, 28.9657, 0, -0.866, 0, 0.5, 0.316],
      [3.8022, -6.7705, 27.2957, 0, -0.866, 0, 0.5, 0.1524],
      [6.5491, -4.5357, 30.8806, 0, -0.866, 0, 0.5, 0.2067],
      [1.5946, -6.4361, 27.7526, 0, -0.866, 0, 0.5, 0.2312],
      [2.4595, -4.2909, 25.8272, 0, -0.866, 0, 0.5, 0.2312],
      [-2.5749, -6.195, 27.4209, 0, -0.866, 0, 0.5, 0.2312],
      [-4.9109, -5.4137, 28.3336, 0, -0.866, 0, 0.5, 0.1828],
      [-1.3317, -3.9771, 27.0224, 0, -0.866, 0, 0.5, 0.1971],
      [-1.4299, -7.7107, 29.5103, 0, -0.866, 0, 0.5, 0.2016],
      [-4.9688, -6.5413, 27.1204, 0, -0.866, 0, 0.5, 0.2696],
      [-5.171, -4.834, 24.7626, 0, -0.866, 0, 0.5, 0.2312],
      [-1.774, -8.2432, 25.9394, 0, -0.866, 0, 0.5, 0.2312],
      [-4.663, -6.7618, 23.5495, 0, -0.866, 0, 0.5, 0.2312],
      [1.3503, -5.3962, 22.9211, 0, -0.866, 0, 0.5, 0.1732],
      [-2.7071, -7.0425, 20.9801, 0, -0.866, 0, 0.5, 0.1381],
      [-0.0917, -4.2971, 21.3226, 0, -0.866, 0, 0.5, 0.2312],
      [-2.261, -4.2971, 22.2908, 0, -0.866, 0, 0.5, 0.2312],
      [4.0247, -6.1294, 25.0441, 0, -0.866, 0, 0.5, 0.2312],
      [2.059, -7.1834, 21.8016, 0, -0.866, 0, 0.5, 0.1624],
      [1.1007, -3.5457, 25.981, 0, -0.866, 0, 0.5, 0.2312],
      [-4.3559, -5.926, 21.8712, 0, -0.866, 0, 0.5, 0.2312],
      [-2.4112, -5.2812, 30.1083, 0, -0.866, 0, 0.5, 0.1832],
      [2.0823, -5.2812, 31.4068, 0, -0.866, 0, 0.5, 0.2312],
      [4.218, -5.2812, 31.3556, 0, -0.866, 0, 0.5, 0.1867],
      [4.6426, -5.0472, 23.7933, 0, -0.866, 0, 0.5, 0.2312],
      [-0.44, -8.5672, 22.3821, 0, -0.866, 0, 0.5, 0.2312],
      [3.1051, -6.5197, 21.4927, 0, -0.866, 0, 0.5, 0.2312],
      [4.0544, -3.6935, 22.8033, 0, -0.866, 0, 0.5, 0.2312],
      [2.6659, -4.5139, 22.3837, 0, -0.866, 0, 0.5, 0.2312],
      [-3.4825, -8.5197, 22.8959, 0, -0.866, 0, 0.5, 0.2312],
      [2.541, -8.4596, 26.6973, 0, -0.866, 0, 0.5, 0.2312],
      [-2.6912, -9.3999, 28.9119, 0, -0.866, 0, 0.5, 0.2312],
      [-3.0352, -9.9323, 25.341, 0, -0.866, 0, 0.5, 0.2312],
      [-5.9242, -8.4509, 22.9511, 0, -0.866, 0, 0.5, 0.2312],
      [-3.9683, -8.7316, 20.3817, 0, -0.866, 0, 0.5, 0.2312],
      [2.5278, -8.4619, 23.711, 0, -0.866, 0, 0.5, 0.2312],
      [3.9361, -7.9837, 23.4021, 0, -0.866, 0, 0.5, 0.2312],
      [5.6959, -6.9469, 29.3327, 0, -0.866, 0, 0.5, 0.3211],
      [6.2892, -8.1672, 27.7917, 0, -0.866, 0, 0.5, 0.2312],
      [5.486, -5.2337, 26.9607, 0, -0.866, 0, 0.5, 0.2312],
      [6.1611, -7.1331, 25.9465, 0, -0.866, 0, 0.5, 0.2312],
      [-1.9691, -3.5924, 19.966, 0, -0.866, 0, 0.5, 0.2312],
      [-5.1783, -4.2725, 20.0227, 0, -0.866, 0, 0.5, 0.2312],
    ],
    geese: [
      [0.1138, -5.7676, 12.7738, 0, 0.5, 0, 0.866, 1.9212],
      [1.4285, -4.6984, 12.6585, 0, 0.5, 0, 0.866, 1.9212],
      [-1.0139, -4.7221, 13.216, 0, 0.5, 0, 0.866, 1.9212],
      [-0.6342, -7.1794, 11.3642, 0, 0.5, 0, 0.866, 1.6552],
      [3.4916, -5.6152, 15.1383, 0, 0.5, 0, 0.866, 1.7686],
      [1.7018, -5.2768, 15.1899, 0, 0.5, 0, 0.866, 1.6598],
      [1.6132, -6.4381, 13.9864, 0, 0.5, 0, 0.866, 1.8559],
      [-0.7057, -6.598, 14.9674, 0, 0.5, 0, 0.866, 1.9212],
      [-2.8856, -5.6877, 14.9336, 0, 0.5, 0, 0.866, 1.3729],
      [-3.43, -6.4319, 13.5592, 0, 0.5, 0, 0.866, 1.9212],
      [0.0739, -3.7788, 16.3381, 0, 0.5, 0, 0.866, 1.7491],
      [1.6777, -4.7223, 9.3552, 0, 0.5, 0, 0.866, 1.6867],
      [-4.1761, -4.2918, 11.9982, 0, 0.5, 0, 0.866, 1.9212],
      [-2.3848, -5.2006, 10.2251, 0, 0.5, 0, 0.866, 1.9212],
      [2.9686, -5.0278, 11.6784, 0, 0.5, 0, 0.866, 2.2222],
      [3.0857, -6.671, 12.7267, 0, 0.5, 0, 0.866, 1.8673],
      [0.5983, -7.6241, 10.5265, 0, 0.5, 0, 0.866, 1.8043],
      [-3.5056, -7.1185, 12.4202, 0, 0.5, 0, 0.866, 1.9212],
      [-0.9026, -4.0141, 9.7944, 0, 0.5, 0, 0.866, 1.2101],
      [-1.5319, -7.6983, 8.4687, 0, 0.5, 0, 0.866, 1.9212],
      [1.4491, -7.0915, 11.5896, 0, 0.5, 0, 0.866, 1.0193],
      [4.4543, -4.4849, 13.3211, 0, 0.5, 0, 0.866, 1.236],
      [6.0889, -5.6562, 15.8013, 0, 0.5, 0, 0.866, 1.9212],
      [4.5452, -5.0559, 15.8529, 0, 0.5, 0, 0.866, 1.4639],
      [4.4719, -6.1775, 14.6494, 0, 0.5, 0, 0.866, 2.1843],
      [5.5659, -5.0687, 12.3415, 0, 0.5, 0, 0.866, 1.9212],
      [5.8308, -6.2035, 13.3897, 0, 0.5, 0, 0.866, 1.9212],
      [3.1702, -7.6922, 11.1896, 0, 0.5, 0, 0.866, 2.3304],
      [4.1145, -7.1099, 12.2527, 0, 0.5, 0, 0.866, 1.4928],
      [-0.1559, -2.8256, 12.0241, 0, 0.5, 0, 0.866, 1.9778],
      [-2.771, -3.6005, 12.4697, 0, 0.5, 0, 0.866, 1.9212],
      [-0.3495, -2.7697, 8.6877, 0, 0.5, 0, 0.866, 1.9212],
      [-4.1671, -2.9474, 11.3307, 0, 0.5, 0, 0.866, 1.9212],
      [-4.2725, -4.0501, 9.5577, 0, 0.5, 0, 0.866, 1.4424],
      [2.029, -3.4754, 11.061, 0, 0.5, 0, 0.866, 1.9212],
      [-1.9834, -3.3317, 9.1262, 0, 0.5, 0, 0.866, 1.9212],
      [1.0502, -3.0854, 14.2267, 0, 0.5, 0, 0.866, 1.9212],
      [6.4394, -3.3154, 15.6416, 0, 0.5, 0, 0.866, 1.9212],
      [4.1768, -2.9055, 16.1204, 0, 0.5, 0, 0.866, 1.9212],
      [5.8729, -3.4915, 12.3384, 0, 0.5, 0, 0.866, 1.9212],
      [1.9681, -1.4229, 14.9813, 0, 0.5, 0, 0.866, 1.9212],
      [-0.9095, -3.543, 13.6395, 0, 0.5, 0, 0.866, 2.1978],
      [7.6325, -3.7812, 14.6616, 0, 0.5, 0, 0.866, 1.9212],
      [4.3715, -3.019, 12.8502, 0, 0.5, 0, 0.866, 1.4155],
      [9.0366, -3.3564, 16.3047, 0, 0.5, 0, 0.866, 1.9212],
      [-5.8058, -5.7817, 14.9336, 0, 0.5, 0, 0.866, 1.9212],
      [-5.9095, -6.9551, 13.559, 0, 0.5, 0, 0.866, 1.5371],
      [-3.8026, -5.448, 8.2707, 0, 0.5, 0, 0.866, 1.9212],
      [-3.7761, -7.9437, 11.44, 0, 0.5, 0, 0.866, 1.6547],
      [-4.8839, -7.1854, 8.9016, 0, 0.5, 0, 0.866, 1.443],
      [0.4452, -8.0283, 8.9016, 0, 0.5, 0, 0.866, 1.9212],
      [3.1838, -7.8373, 8.9016, 0, 0.5, 0, 0.866, 1.9212],
      [3.8984, -2.813, 11.061, 0, 0.5, 0, 0.866, 1.9212],
      [6.0081, -7.4162, 12.2527, 0, 0.5, 0, 0.866, 1.9212],
      [-4.1876, -8.1582, 8.4687, 0, 0.5, 0, 0.866, 1.9212],
      [-6.6309, -6.2076, 10.9143, 0, 0.5, 0, 0.866, 1.9212],
    ],
  },
};

// ============================================================
// 3. Web Audio: Looping Brown-Noise Wind
// ============================================================
const soundBtn = document.getElementById('sound-btn');
let audioCtx = null;
let masterGain = null;
let soundOn = false;

function ensureAudio() {
  if (audioCtx) return;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  audioCtx = new AC();
  const sampleRate = audioCtx.sampleRate;
  const length = sampleRate * 4;
  const buffer = audioCtx.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  let peak = 0;
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    last = (last + 0.02 * white) / 1.02;
    data[i] = last;
    const a = Math.abs(last);
    if (a > peak) peak = a;
  }
  const norm = peak > 0 ? 0.9 / peak : 1;
  for (let i = 0; i < length; i++) data[i] *= norm;
  // Seamless loop crossfade over last 0.1s
  const fade = Math.floor(sampleRate * 0.1);
  for (let i = 0; i < fade; i++) {
    const t = i / fade;
    data[length - fade + i] = data[length - fade + i] * (1 - t) + data[i] * t;
  }

  const src = audioCtx.createBufferSource();
  src.buffer = buffer;
  src.loop = true;

  const filter = audioCtx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 600;
  filter.Q.value = 0.7;

  const lfo = audioCtx.createOscillator();
  lfo.type = 'sine';
  lfo.frequency.value = 0.07;

  const lfoGain = audioCtx.createGain();
  lfoGain.gain.value = 260;
  lfo.connect(lfoGain);
  lfoGain.connect(filter.frequency);

  masterGain = audioCtx.createGain();
  masterGain.gain.value = 0;

  src.connect(filter);
  filter.connect(masterGain);
  masterGain.connect(audioCtx.destination);

  src.start();
  lfo.start();
}

function setSound(enable) {
  ensureAudio();
  if (!audioCtx || !masterGain) return;
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  soundOn = enable;
  const now = audioCtx.currentTime;
  masterGain.gain.cancelScheduledValues(now);
  masterGain.gain.setValueAtTime(masterGain.gain.value, now);
  masterGain.gain.linearRampToValueAtTime(enable ? 0.5 : 0, now + 0.8);
  soundBtn.classList.toggle('is-playing', enable);
  soundBtn.setAttribute('aria-pressed', String(enable));
}

document.getElementById('loader').addEventListener('click', () => {
  if (!soundOn) setSound(true);
});
soundBtn.addEventListener('click', () => setSound(!soundOn));

// ============================================================
// 4. Renderer & Fullscreen Quad Utility
// ============================================================
const canvas = document.getElementById('gl-canvas');
const getDpr = () =>
  isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, window.innerWidth < 744 ? 1.75 : 1.5);

let width = window.innerWidth;
let height = window.innerHeight;
let aspect = width / height;
let dpr = getDpr();

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: false,
  powerPreference: 'high-performance',
  alpha: false,
});
renderer.setPixelRatio(dpr);
renderer.setSize(width, height, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping;
renderer.autoClear = true;

const rtOpts = {
  type: THREE.HalfFloatType,
  format: THREE.RGBAFormat,
  minFilter: THREE.LinearFilter,
  magFilter: THREE.LinearFilter,
  depthBuffer: true,
  stencilBuffer: false,
};
const rtA = new THREE.WebGLRenderTarget(Math.max(1, Math.floor(width * dpr)), Math.max(1, Math.floor(height * dpr)), rtOpts);
const rtB = new THREE.WebGLRenderTarget(Math.max(1, Math.floor(width * dpr)), Math.max(1, Math.floor(height * dpr)), rtOpts);
const rtComp = new THREE.WebGLRenderTarget(Math.max(1, Math.floor(width * dpr)), Math.max(1, Math.floor(height * dpr)), {
  ...rtOpts,
  depthBuffer: false,
});

const fsScene = new THREE.Scene();
const fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const fsGeo = new THREE.PlaneGeometry(2, 2);
const fsQuad = new THREE.Mesh(fsGeo, new THREE.MeshBasicMaterial());
fsScene.add(fsQuad);

const FS_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

// ============================================================
// 5. Cursor Stable-Fluids Velocity Field
// ============================================================
function createFluid() {
  const shortSide = 256;
  const fw = width >= height ? Math.round(shortSide * aspect) : shortSide;
  const fh = width >= height ? shortSide : Math.round(shortSide / aspect);
  const fOpts = {
    type: THREE.HalfFloatType,
    format: THREE.RGBAFormat,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    depthBuffer: false,
    stencilBuffer: false,
  };
  const makeDouble = () => ({
    read: new THREE.WebGLRenderTarget(fw, fh, fOpts),
    write: new THREE.WebGLRenderTarget(fw, fh, fOpts),
    swap() {
      const t = this.read;
      this.read = this.write;
      this.write = t;
    },
    setSize(nw, nh) {
      this.read.setSize(nw, nh);
      this.write.setSize(nw, nh);
    },
  });

  const vel = makeDouble();
  const pressure = makeDouble();
  const div = new THREE.WebGLRenderTarget(fw, fh, fOpts);
  const texel = new THREE.Vector2(1 / fw, 1 / fh);

  const splatMat = new THREE.ShaderMaterial({
    vertexShader: FS_VERT,
    fragmentShader: /* glsl */ `
      uniform sampler2D uTarget;
      uniform float uAspect;
      uniform vec2 uPoint;
      uniform vec2 uForce;
      uniform float uRadius;
      varying vec2 vUv;
      void main() {
        vec2 base = texture2D(uTarget, vUv).xy;
        vec2 d = vUv - uPoint;
        d.x *= uAspect;
        float g = exp(-dot(d, d) / max(uRadius * uRadius, 1e-6));
        gl_FragColor = vec4(base + uForce * g, 0.0, 1.0);
      }
    `,
    uniforms: {
      uTarget: { value: null },
      uAspect: { value: aspect },
      uPoint: { value: new THREE.Vector2(0.5, 0.5) },
      uForce: { value: new THREE.Vector2() },
      uRadius: { value: 0.049 },
    },
  });

  const divMat = new THREE.ShaderMaterial({
    vertexShader: FS_VERT,
    fragmentShader: /* glsl */ `
      uniform sampler2D uVel;
      uniform vec2 uTexel;
      varying vec2 vUv;
      void main() {
        float L = texture2D(uVel, vUv - vec2(uTexel.x, 0.0)).x;
        float R = texture2D(uVel, vUv + vec2(uTexel.x, 0.0)).x;
        float B = texture2D(uVel, vUv - vec2(0.0, uTexel.y)).y;
        float T = texture2D(uVel, vUv + vec2(0.0, uTexel.y)).y;
        gl_FragColor = vec4(0.5 * (R - L + T - B), 0.0, 0.0, 1.0);
      }
    `,
    uniforms: { uVel: { value: null }, uTexel: { value: texel } },
  });

  const decayMat = new THREE.ShaderMaterial({
    vertexShader: FS_VERT,
    fragmentShader: /* glsl */ `
      uniform sampler2D uTex;
      uniform float uValue;
      varying vec2 vUv;
      void main() {
        gl_FragColor = texture2D(uTex, vUv) * uValue;
      }
    `,
    uniforms: { uTex: { value: null }, uValue: { value: 0.991 } },
  });

  const jacobiMat = new THREE.ShaderMaterial({
    vertexShader: FS_VERT,
    fragmentShader: /* glsl */ `
      uniform sampler2D uPressure;
      uniform sampler2D uDiv;
      uniform vec2 uTexel;
      varying vec2 vUv;
      void main() {
        float L = texture2D(uPressure, vUv - vec2(uTexel.x, 0.0)).x;
        float R = texture2D(uPressure, vUv + vec2(uTexel.x, 0.0)).x;
        float B = texture2D(uPressure, vUv - vec2(0.0, uTexel.y)).x;
        float T = texture2D(uPressure, vUv + vec2(0.0, uTexel.y)).x;
        float d = texture2D(uDiv, vUv).x;
        gl_FragColor = vec4((L + R + B + T - d) * 0.25, 0.0, 0.0, 1.0);
      }
    `,
    uniforms: { uPressure: { value: null }, uDiv: { value: null }, uTexel: { value: texel } },
  });

  const gradMat = new THREE.ShaderMaterial({
    vertexShader: FS_VERT,
    fragmentShader: /* glsl */ `
      uniform sampler2D uPressure;
      uniform sampler2D uVel;
      uniform vec2 uTexel;
      varying vec2 vUv;
      void main() {
        float L = texture2D(uPressure, vUv - vec2(uTexel.x, 0.0)).x;
        float R = texture2D(uPressure, vUv + vec2(uTexel.x, 0.0)).x;
        float B = texture2D(uPressure, vUv - vec2(0.0, uTexel.y)).x;
        float T = texture2D(uPressure, vUv + vec2(0.0, uTexel.y)).x;
        vec2 v = texture2D(uVel, vUv).xy - vec2(R - L, T - B) * 0.5;
        gl_FragColor = vec4(v, 0.0, 1.0);
      }
    `,
    uniforms: { uPressure: { value: null }, uVel: { value: null }, uTexel: { value: texel } },
  });

  const advectMat = new THREE.ShaderMaterial({
    vertexShader: FS_VERT,
    fragmentShader: /* glsl */ `
      uniform sampler2D uVel;
      uniform vec2 uTexel;
      uniform float uDt;
      uniform float uDissipation;
      varying vec2 vUv;
      void main() {
        vec2 coord = vUv - uDt * texture2D(uVel, vUv).xy * uTexel * 60.0;
        vec2 v = texture2D(uVel, clamp(coord, 0.0, 1.0)).xy * uDissipation;
        gl_FragColor = vec4(v, 0.0, 1.0);
      }
    `,
    uniforms: {
      uVel: { value: null },
      uTexel: { value: texel },
      uDt: { value: 0.016 },
      uDissipation: { value: 0.969 },
    },
  });

  const queue = [];
  let energy = 0;
  let cleared = true;

  function blit(mat, target) {
    fsQuad.material = mat;
    renderer.setRenderTarget(target);
    renderer.render(fsScene, fsCam);
  }

  return {
    splat(ux, uy, fx, fy) {
      queue.push(ux, uy, fx, fy);
      energy = 1;
      cleared = false;
    },
    step(dtSec) {
      if (energy < 0.002 && queue.length === 0) {
        if (!cleared) {
          renderer.setClearColor(0x000000, 0);
          renderer.setRenderTarget(vel.read);
          renderer.clear();
          renderer.setRenderTarget(pressure.read);
          renderer.clear();
          cleared = true;
        }
        return;
      }
      const dt = clamp(dtSec, 0.001, 0.05);
      splatMat.uniforms.uAspect.value = aspect;
      for (let i = 0; i < queue.length; i += 4) {
        splatMat.uniforms.uTarget.value = vel.read.texture;
        splatMat.uniforms.uPoint.value.set(queue[i], queue[i + 1]);
        splatMat.uniforms.uForce.value.set(queue[i + 2], queue[i + 3]);
        blit(splatMat, vel.write);
        vel.swap();
      }
      queue.length = 0;

      divMat.uniforms.uVel.value = vel.read.texture;
      blit(divMat, div);

      decayMat.uniforms.uTex.value = pressure.read.texture;
      blit(decayMat, pressure.write);
      pressure.swap();

      jacobiMat.uniforms.uDiv.value = div.texture;
      for (let i = 0; i < 12; i++) {
        jacobiMat.uniforms.uPressure.value = pressure.read.texture;
        blit(jacobiMat, pressure.write);
        pressure.swap();
      }

      gradMat.uniforms.uPressure.value = pressure.read.texture;
      gradMat.uniforms.uVel.value = vel.read.texture;
      blit(gradMat, vel.write);
      vel.swap();

      advectMat.uniforms.uVel.value = vel.read.texture;
      advectMat.uniforms.uDt.value = dt;
      blit(advectMat, vel.write);
      vel.swap();

      energy *= Math.pow(0.969, dt / 0.016);
    },
    resize() {
      const nw = width >= height ? Math.round(shortSide * aspect) : shortSide;
      const nh = width >= height ? shortSide : Math.round(shortSide / aspect);
      vel.setSize(nw, nh);
      pressure.setSize(nw, nh);
      div.setSize(nw, nh);
      texel.set(1 / nw, 1 / nh);
      cleared = false;
      energy = 0;
    },
    get texture() {
      return vel.read.texture;
    },
  };
}

const fluid = createFluid();

// ============================================================
// 6. Transition & Final Pass Shaders
// ============================================================
const trans12Mat = new THREE.ShaderMaterial({
  vertexShader: FS_VERT,
  fragmentShader: /* glsl */ `
    uniform sampler2D uFrom;
    uniform sampler2D uTo;
    uniform float uProgress;
    uniform float uAspect;
    uniform float uRevealSmoothness;
    varying vec2 vUv;
    void main() {
      vec4 fromCol = texture2D(uFrom, vUv);
      vec4 toCol = texture2D(uTo, vUv);
      vec2 diff = vUv - vec2(0.5, 0.5);
      diff.x *= uAspect;
      float dist = length(diff);
      float maxR = length(vec2(0.5, 0.5)) * max(uAspect, 1.0) + 0.4;
      float radius = mix(-0.4, maxR, uProgress);
      float lum = dot(fromCol.rgb, vec3(0.2126, 0.7152, 0.0722));
      float softness = max(0.001, uRevealSmoothness - (1.0 - clamp(lum, 0.0, 1.0)) * 0.3);
      float m = 1.0 - smoothstep(radius - softness, radius + softness, dist);
      gl_FragColor = mix(fromCol, toCol, m);
    }
  `,
  uniforms: {
    uFrom: { value: null },
    uTo: { value: null },
    uProgress: { value: 0 },
    uAspect: { value: aspect },
    uRevealSmoothness: { value: 0.4 },
  },
});

const trans23Mat = new THREE.ShaderMaterial({
  vertexShader: FS_VERT,
  fragmentShader: /* glsl */ `
    uniform sampler2D uFrom;
    uniform sampler2D uTo;
    uniform float uProgress;
    uniform float uAngle;
    uniform float uLineAnimationDuration;
    varying vec2 vUv;
    void main() {
      vec4 fromCol = texture2D(uFrom, vUv);
      vec4 toCol = texture2D(uTo, vUv);
      vec2 mirrorUV = vec2(-(1.0 - vUv.x), vUv.y);
      float t = clamp(uProgress, 0.0, uLineAnimationDuration) / uLineAnimationDuration;
      float angle = mix(uAngle, 0.0, t);
      mat2 rot = mat2(cos(angle), -sin(angle), sin(angle), cos(angle));
      vec2 coords = rot * mirrorUV;
      float m = 1.0 - smoothstep(-0.001, 0.001, coords.y - uProgress);
      gl_FragColor = mix(fromCol, toCol, m);
    }
  `,
  uniforms: {
    uFrom: { value: null },
    uTo: { value: null },
    uProgress: { value: 0 },
    uAngle: { value: 0.23 },
    uLineAnimationDuration: { value: 0.98 },
  },
});

const trans34Mat = new THREE.ShaderMaterial({
  vertexShader: FS_VERT,
  fragmentShader: /* glsl */ `
    uniform sampler2D uFrom;
    uniform sampler2D uTo;
    uniform float uProgress;
    uniform float uTime;
    uniform float uAspect;
    uniform vec2 uOrigin;
    uniform float uRevealSmoothness;
    uniform float uDistortionToAmount;
    uniform float uDistortionExponent;
    uniform float uBeginUndistort;
    uniform float uNoiseScale;
    uniform float uNoiseStrength;
    uniform float uNoiseSpeed;
    uniform float uZoomMaxScale;
    uniform float uZoomMinScale;
    uniform float uZoomRadiusEndPoint;
    uniform float uRippleAmplitude;
    uniform float uRippleSpeed;
    uniform float uRippleFrequency;
    uniform float uRipplePadding;
    uniform float uRippleSmoothness;
    uniform float uStartUnripple;
    uniform float uRippleStart;
    uniform float uRippleShakeEnd;
    uniform float uRippleShakeAmount;
    varying vec2 vUv;
    void main() {
      float p = uProgress;
      vec2 delta = vUv - uOrigin;
      vec2 deltaA = vec2(delta.x * uAspect, delta.y);
      float dist = length(deltaA);

      float cx = max(uOrigin.x, 1.0 - uOrigin.x) * uAspect;
      float cy = max(uOrigin.y, 1.0 - uOrigin.y);
      float maxR = length(vec2(cx, cy)) + 0.08;
      float r = mix(0.0, maxR, p);
      float mask = smoothstep(r - uRevealSmoothness * 2.0, r - uRevealSmoothness, dist);

      // From-scene zoomed toward origin 1 -> 1/2
      float fromScale = mix(1.0, 1.0 / uZoomMaxScale, p);
      vec2 uvFrom = clamp(uOrigin + delta * fromScale, 0.0, 1.0);
      vec4 fromCol = texture2D(uFrom, uvFrom);

      // To-scene pinch-distorted, zoomed, and rippled
      float ud = clamp((p - uBeginUndistort) / (1.0 - uBeginUndistort), 0.0, 1.0);
      float basePinch = mix(uDistortionToAmount, 0.0, ud);
      float n = sin(deltaA.x * uNoiseScale + uTime * uNoiseSpeed) *
                cos(deltaA.y * uNoiseScale - uTime * uNoiseSpeed * 0.85);
      float pinch = basePinch + n * uNoiseStrength * basePinch;

      float zoomEnd = max(r * uZoomRadiusEndPoint, 0.0005);
      float zoomAmt = mix(mix(uZoomMinScale, 1.0, p), 1.0, clamp(dist / zoomEnd, 0.0, 1.0));
      float normR = r > 0.0005 ? clamp(dist / r, 0.0, 1.0) : 0.0;
      float pinchScale = 1.0 - pinch * pow(normR, uDistortionExponent);

      float ripIn = smoothstep(0.0, uRippleStart, p);
      float ripOut = 1.0 - smoothstep(uStartUnripple, 1.0, p);
      float ripBand = smoothstep(r + uRipplePadding, r - uRippleSmoothness, dist);
      float shake = mix(uRippleShakeAmount, 0.0, clamp(p / uRippleShakeEnd, 0.0, 1.0));
      float rip = cos(dist * uRippleFrequency - uTime * uRippleSpeed + shake) *
                  uRippleAmplitude * ripIn * ripOut * ripBand;
      vec2 radDir = dist > 1e-5 ? delta / dist : vec2(0.0);

      vec2 uvTo = clamp(uOrigin + delta * zoomAmt * pinchScale + radDir * rip, 0.0, 1.0);
      vec4 toCol = texture2D(uTo, uvTo);

      gl_FragColor = mix(fromCol, toCol, 1.0 - mask);
    }
  `,
  uniforms: {
    uFrom: { value: null },
    uTo: { value: null },
    uProgress: { value: 0 },
    uTime: { value: 0 },
    uAspect: { value: aspect },
    uOrigin: { value: new THREE.Vector2(0.25, 0.18) },
    uRevealSmoothness: { value: 0.03 },
    uDistortionToAmount: { value: 0.6 },
    uDistortionExponent: { value: 2.0 },
    uBeginUndistort: { value: 0.35 },
    uNoiseScale: { value: 10.0 },
    uNoiseStrength: { value: 0.217 },
    uNoiseSpeed: { value: 1.793 },
    uZoomMaxScale: { value: 2.0 },
    uZoomMinScale: { value: 0.62 },
    uZoomRadiusEndPoint: { value: 0.457 },
    uRippleAmplitude: { value: 0.01 },
    uRippleSpeed: { value: 6.0 },
    uRippleFrequency: { value: 20.0 },
    uRipplePadding: { value: 0.02 },
    uRippleSmoothness: { value: 0.1 },
    uStartUnripple: { value: 0.7 },
    uRippleStart: { value: 0.2 },
    uRippleShakeEnd: { value: 0.5 },
    uRippleShakeAmount: { value: 10.0 },
  },
});

const finalMat = new THREE.ShaderMaterial({
  vertexShader: FS_VERT,
  fragmentShader: /* glsl */ `
    uniform sampler2D uTex;
    uniform sampler2D uVel;
    uniform float uVignette;
    uniform float uSeed;
    varying vec2 vUv;

    void main() {
      // 1. Cursor fluid UV offset & subtle highlight
      vec2 vel = texture2D(uVel, vUv).xy;
      float speed = length(vel);
      float clamped = min(speed, 1.0);
      vec2 dirV = speed > 1e-5 ? vel / speed : vec2(0.0);
      vec2 uvF = vUv - dirV * clamped * 0.02;

      // 2. 5-tap radial chromatic aberration
      vec2 d = uvF - 0.5;
      float r2 = dot(d, d);
      vec3 acc = vec3(0.0);
      vec3 wSum = vec3(0.0);
      for (int k = 0; k < 5; k++) {
        float t = float(k) * 0.25;
        vec2 suv = clamp(0.5 + d * (1.0 + (-0.032 * 1.46) * r2 * t), 0.0, 1.0);
        vec3 w = vec3(1.0 - t, 1.0 - abs(t - 0.5) * 2.0, t);
        acc += texture2D(uTex, suv).rgb * w;
        wSum += w;
      }
      vec3 col = acc / wSum + vec3(clamped * 0.035);

      // 3. Gamma 1/2.2
      col = pow(max(col, 0.0), vec3(1.0 / 2.2));

      // 4. Vignette toward #0e0d0f
      float vig = smoothstep(0.85, 0.2, length(vUv - 0.5) * 1.15);
      vec3 vigCol = vec3(14.0, 13.0, 15.0) / 255.0;
      col = mix(vigCol, col, mix(1.0, vig, uVignette));

      // 5. Film grain (soft-light, strength 0.152)
      float n = fract(sin(dot(gl_FragCoord.xy + vec2(uSeed * 17.31, uSeed * 43.17), vec2(12.9898, 78.233))) * 43758.5453);
      vec3 base = clamp(col, 0.0, 1.0);
      vec3 blend = vec3(n);
      vec3 soft = mix(
        2.0 * base * blend + base * base * (1.0 - 2.0 * blend),
        sqrt(base) * (2.0 * blend - 1.0) + 2.0 * base * (1.0 - blend),
        step(0.5, blend)
      );
      col = mix(base, soft, 0.152);

      gl_FragColor = vec4(col, 1.0);
    }
  `,
  uniforms: {
    uTex: { value: null },
    uVel: { value: fluid.texture },
    uVignette: { value: 0.2 },
    uSeed: { value: 0 },
  },
});

// ============================================================
// 7. Geometry, Bird Material & Soft Particle Helpers
// ============================================================
function prepareBird(gltf, isOwl = false) {
  gltf.scene.updateMatrixWorld(true);
  let mesh = null;
  gltf.scene.traverse((child) => {
    if (!mesh && child.isMesh) mesh = child;
  });
  const src = mesh.geometry;
  const geo = new THREE.BufferGeometry();

  for (const name of Object.keys(src.attributes)) {
    const attr = src.attributes[name];
    const itemSize = attr.itemSize;
    const count = attr.count;
    const out = new Float32Array(count * itemSize);
    for (let i = 0; i < count; i++) {
      const base = i * itemSize;
      if (itemSize >= 1) out[base] = attr.getX(i);
      if (itemSize >= 2) out[base + 1] = attr.getY(i);
      if (itemSize >= 3) out[base + 2] = attr.getZ(i);
      if (itemSize >= 4) out[base + 3] = attr.getW(i);
      for (let c = 4; c < itemSize; c++) {
        out[base + c] = attr.getComponent(i, c);
      }
    }
    geo.setAttribute(name, new THREE.BufferAttribute(out, itemSize));
  }

  if (src.index) {
    const idx = src.index;
    const outIdx = new Uint32Array(idx.count);
    for (let i = 0; i < idx.count; i++) outIdx[i] = idx.getX(i);
    geo.setIndex(new THREE.BufferAttribute(outIdx, 1));
  }

  geo.applyMatrix4(mesh.matrixWorld);

  if (isOwl) {
    geo.rotateX(Math.PI / 2);
    geo.rotateY(Math.PI / 2);
  }

  geo.computeBoundingBox();
  const box = geo.boundingBox;
  const center = new THREE.Vector3();
  const size = new THREE.Vector3();
  box.getCenter(center);
  box.getSize(size);
  geo.translate(-center.x, -center.y, -center.z);
  const scale = size.z > 1e-6 ? 1 / size.z : 1;
  geo.scale(scale, scale, scale);
  geo.computeVertexNormals();

  const srcMat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
  const map = srcMat && srcMat.map ? srcMat.map : null;
  if (map) {
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
    map.needsUpdate = true;
  }
  return { geometry: geo, map };
}

const birdTimeUniforms = [];
function createBirdMaterial(map, { emissive = null, flapAmp = 0.14, flapFreq = 11, transparent = false, cacheKey = 'bird' } = {}) {
  const uniforms = {
    uTime: { value: 0 },
    uFlapAmp: { value: flapAmp },
    uFlapFreq: { value: flapFreq },
  };
  birdTimeUniforms.push(uniforms.uTime);

  const mat = new THREE.MeshLambertMaterial({
    color: 0xffffff,
    map,
    emissive: emissive ? new THREE.Color(emissive) : new THREE.Color(0x000000),
    side: THREE.DoubleSide,
    fog: true,
    transparent,
    opacity: transparent ? 0 : 1,
    depthWrite: !transparent,
  });
  mat.customProgramCacheKey = () => `northline-${cacheKey}`;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.uniforms.uFlapAmp = uniforms.uFlapAmp;
    shader.uniforms.uFlapFreq = uniforms.uFlapFreq;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        uniform float uTime;
        uniform float uFlapAmp;
        uniform float uFlapFreq;
        attribute float aPhase;
        `
      )
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `
        #include <begin_vertex>
        float wTip = pow(clamp(abs(transformed.z) / 0.5, 0.0, 1.0), 1.5);
        float fl = sin(uTime * uFlapFreq * (0.85 + 0.3 * fract(aPhase * 0.37)) + aPhase);
        transformed.y += uFlapAmp * wTip * fl;
        transformed.z *= 1.0 - 0.08 * wTip * max(fl, 0.0);
        `
      );
  };
  return mat;
}

const particleResUniforms = [];
function createSoftParticles({
  count,
  bounds,
  sizeMin,
  sizeMax,
  opacity,
  soft = 0.6,
  fall = 0,
  wrap = 0,
  fogType = 'none',
  fogColor = '#1f1d1f',
  fogNear = 10,
  fogFar = 60,
  fogDensity = 0.02,
}) {
  const positions = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const rands = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    positions[i * 3] = randRange(bounds.x[0], bounds.x[1]);
    positions[i * 3 + 1] = randRange(bounds.y[0], bounds.y[1]);
    positions[i * 3 + 2] = randRange(bounds.z[0], bounds.z[1]);
    sizes[i] = randRange(sizeMin, sizeMax);
    rands[i] = rand();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  geo.setAttribute('aRand', new THREE.BufferAttribute(rands, 1));

  const spanY = wrap > 0 ? wrap : bounds.y[1] - bounds.y[0];
  const useLocalWrap = wrap > 0 && wrap < bounds.y[1] - bounds.y[0];
  const uResH = { value: height * dpr };
  particleResUniforms.push(uResH);

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uSize: { value: 1.0 },
      uResH,
      uOpacity: { value: opacity },
      uSoft: { value: soft },
      uFall: { value: fall },
      uWrap: { value: spanY },
      uMinY: { value: bounds.y[0] },
      uLocalWrap: { value: useLocalWrap ? 1.0 : 0.0 },
      uFogMode: { value: fogType === 'linear' ? 1 : fogType === 'exp2' ? 2 : 0 },
      uFogColor: { value: new THREE.Color(fogColor) },
      uFogNear: { value: fogNear },
      uFogFar: { value: fogFar },
      uFogDensity: { value: fogDensity },
    },
    vertexShader: /* glsl */ `
      attribute float aSize;
      attribute float aRand;
      uniform float uTime;
      uniform float uSize;
      uniform float uResH;
      uniform float uFall;
      uniform float uWrap;
      uniform float uMinY;
      uniform float uLocalWrap;
      varying float vFogDepth;
      void main() {
        vec3 p = position;
        if (uFall > 0.0) {
          float dy = uFall * uTime * (0.4 + 0.6 * aRand);
          if (uLocalWrap > 0.5) {
            p.y = position.y + uWrap * 0.5 - mod(dy + aRand * uWrap, uWrap);
          } else {
            p.y = uMinY + mod(p.y - uMinY - dy, uWrap);
          }
          p.x += sin(uTime * 0.3 + aRand * 6.2831853) * 0.25 * uFall;
        }
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        vFogDepth = -mv.z;
        gl_PointSize = clamp(uSize * aSize * (uResH * 0.5) / max(-mv.z, 0.1), 1.0, 128.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uOpacity;
      uniform float uSoft;
      uniform int uFogMode;
      uniform vec3 uFogColor;
      uniform float uFogNear;
      uniform float uFogFar;
      uniform float uFogDensity;
      varying float vFogDepth;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        float a = 1.0 - smoothstep(1.0 - uSoft, 1.0, d);
        if (a <= 0.001) discard;
        float fogFactor = 0.0;
        if (uFogMode == 1) {
          fogFactor = smoothstep(uFogNear, uFogFar, vFogDepth);
        } else if (uFogMode == 2) {
          fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
        }
        vec3 col = mix(vec3(0.93, 0.94, 0.96), uFogColor, fogFactor);
        gl_FragColor = vec4(col, a * uOpacity * (1.0 - fogFactor * 0.85));
      }
    `,
  });

  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  return pts;
}

// Reusable math helpers (zero allocation in render loop)
const _up = new THREE.Vector3(0, 1, 0);
const _axX = new THREE.Vector3();
const _axY = new THREE.Vector3();
const _axZ = new THREE.Vector3();
const _pos = new THREE.Vector3();
const _tan = new THREE.Vector3();
const _pos2 = new THREE.Vector3();
const _tan2 = new THREE.Vector3();
const _scl = new THREE.Vector3();
const _mat = new THREE.Matrix4();
const _brownMat = new THREE.Matrix4();
const _brownPos = new THREE.Vector3();
const _brownQuat = new THREE.Quaternion();
const _brownEuler = new THREE.Euler();
const _e1 = new THREE.Euler();
const _e2 = new THREE.Euler();
const _q1 = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _one = new THREE.Vector3(1, 1, 1);

function setFlightMatrix(mat, pos, dir, scale) {
  _axX.copy(dir).normalize();
  _axZ.crossVectors(_axX, _up);
  if (_axZ.lengthSq() < 1e-6) _axZ.set(0, 0, 1);
  else _axZ.normalize();
  _axY.crossVectors(_axZ, _axX);
  mat.makeBasis(_axX, _axY, _axZ);
  mat.scale(_scl.set(scale, scale, scale));
  mat.setPosition(pos);
}

function computeBrownianMatrix(t, out) {
  const s = t * 0.8;
  const f1 = 0.29;
  const f2 = 0.1;
  const pa = 0.082;
  const ra = 0.046;
  const px = (Math.sin(s * f1 * 2.1 + 0.3) * 0.6 + Math.sin(s * f2 * 3.7 + 1.9) * 0.4) * pa;
  const py = (Math.sin(s * f1 * 1.7 + 2.1) * 0.6 + Math.cos(s * f2 * 2.9 + 0.7) * 0.4) * pa;
  const pz = (Math.cos(s * f1 * 1.3 + 4.2) * 0.6 + Math.sin(s * f2 * 2.3 + 3.1) * 0.4) * pa;
  const rx = (Math.sin(s * f1 * 1.5 + 1.1) * 0.6 + Math.sin(s * f2 * 3.1 + 2.7) * 0.4) * ra;
  const ry = (Math.cos(s * f1 * 1.9 + 3.4) * 0.6 + Math.sin(s * f2 * 2.5 + 0.4) * 0.4) * ra;
  const rz = (Math.sin(s * f1 * 1.1 + 5.0) * 0.6 + Math.cos(s * f2 * 2.1 + 1.5) * 0.4) * ra;
  _brownPos.set(px, py, pz);
  _brownEuler.set(rx, ry, rz, 'XYZ');
  _brownQuat.setFromEuler(_brownEuler);
  out.compose(_brownPos, _brownQuat, _one);
}

function buildCameraRig(secData, near, far) {
  const camera = new THREE.PerspectiveCamera(45, aspect, near, far);
  camera.filmGauge = 100;
  const camCurve = new THREE.CatmullRomCurve3(
    secData.camPath.map((p) => new THREE.Vector3(p[0], p[1], p[2])),
    false,
    'centripetal'
  );
  const tgtCurve = new THREE.CatmullRomCurve3(
    secData.tgtPath.map((p) => new THREE.Vector3(p[0], p[1], p[2])),
    false,
    'centripetal'
  );

  const state = {
    scrollPosition: 0,
    camPath: 0,
    cameraPathProgress: secData.camMarker[0][0],
    cameraTargetPathProgress: secData.tgtMarker[0][0],
    cameraFocalLength: secData.focalLength[0][0],
    cameraXTranslate: 0,
    cameraYTranslate: 0,
    cameraZTranslate: 0,
  };

  const camEase = secData.camMarker.length > 2 ? 'camInOut' : 'none';
  const camTl = gsap.timeline({ paused: true });
  for (let n = 0; n < secData.camMarker.length - 1; n++) {
    const dur = Math.max(0.0001, secData.camMarker[n + 1][1] - secData.camMarker[n][1]);
    const nextFocal = secData.focalLength[n + 1]
      ? secData.focalLength[n + 1][0]
      : secData.focalLength[0][0];
    camTl.to(state, {
      cameraPathProgress: secData.camMarker[n + 1][0],
      cameraFocalLength: nextFocal,
      duration: dur,
      ease: camEase,
    });
  }

  const tgtEase = secData.tgtMarker.length > 2 ? 'camInOut' : 'none';
  const tgtTl = gsap.timeline({ paused: true });
  for (let n = 0; n < secData.tgtMarker.length - 1; n++) {
    const dur = Math.max(0.0001, secData.tgtMarker[n + 1][1] - secData.tgtMarker[n][1]);
    tgtTl.to(state, {
      cameraTargetPathProgress: secData.tgtMarker[n + 1][0],
      duration: dur,
      ease: tgtEase,
    });
  }

  return { camera, camCurve, tgtCurve, state, camTl, tgtTl };
}

// Pointer smoothing & moon drag state
const pointer = new THREE.Vector2(0, 0);
const smooth0 = new THREE.Vector2(0, 0);
const smooth1 = new THREE.Vector2(0, 0);
let lastClientX = null;
let lastClientY = null;
let dragging = false;
let dragVelocity = 0;

window.addEventListener('pointerdown', (e) => {
  dragging = true;
  lastClientX = e.clientX;
  lastClientY = e.clientY;
});
window.addEventListener('pointerup', () => {
  dragging = false;
});
window.addEventListener('pointercancel', () => {
  dragging = false;
});
window.addEventListener(
  'pointermove',
  (e) => {
    pointer.x = (e.clientX / width) * 2 - 1;
    pointer.y = -((e.clientY / height) * 2 - 1);
    if (lastClientX !== null) {
      const dx = e.clientX - lastClientX;
      const dy = e.clientY - lastClientY;
      if (dragging) {
        dragVelocity += dx * 0.0004;
      }
      const ux = e.clientX / width;
      const uy = 1 - e.clientY / height;
      fluid.splat(ux, uy, (dx / width) * 500, (-dy / height) * 500);
    }
    lastClientX = e.clientX;
    lastClientY = e.clientY;
  },
  { passive: true }
);

// ============================================================
// 8. Build the Four Scenes (after asset load)
// ============================================================
function createSection1(tex, models) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#1d1b1d');
  scene.fog = new THREE.Fog('#55525a', 12, 42);

  const rig = buildCameraRig(DATA.sec1, 0.1, 200);
  rig.state.cameraZTranslate = 3;

  scene.add(new THREE.HemisphereLight('#f4f4f8', '#c9c8cf', 2.4));
  const dir = new THREE.DirectionalLight(0xffffff, 1.4);
  dir.position.set(0.3, 1, 0.2);
  scene.add(dir);

  // Sky disc facing downward at y = 0
  const skyMat = new THREE.ShaderMaterial({
    fog: false,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uSky: { value: tex.sky },
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uSky;
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        vec2 c = (vUv - 0.5) / 0.13;
        float r = length(c);
        float a = uTime * 0.01;
        mat2 rot = mat2(cos(a), -sin(a), sin(a), cos(a));
        vec2 suv = rot * c * 0.42 + 0.5;
        vec3 sky = texture2D(uSky, suv).rgb;
        vec3 col = pow(max(sky, 0.0), vec3(1.3)) * 0.8;
        col = mix(col, vec3(0.13, 0.125, 0.135), smoothstep(0.35, 1.25, r) * 0.85);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const skyDisc = new THREE.Mesh(new THREE.PlaneGeometry(90, 90), skyMat);
  skyDisc.rotation.x = Math.PI / 2;
  skyDisc.position.y = 0;
  skyDisc.renderOrder = -10;
  scene.add(skyDisc);

  // Vortex closed loop (8 points, radius 4.5, tension 0.85)
  const [cx, cy, cz] = DATA.sec1.shoalCenter;
  const loopPts = [];
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2;
    loopPts.push(new THREE.Vector3(cx + Math.cos(ang) * 4.5, cy, cz + Math.sin(ang) * 4.5));
  }
  const curve = new THREE.CatmullRomCurve3(loopPts, true, 'catmullrom', 0.85);
  const SAMPLES = 512;
  const sPos = new Array(SAMPLES);
  const sTan = new Array(SAMPLES);
  for (let i = 0; i < SAMPLES; i++) {
    const u = i / SAMPLES;
    sPos[i] = curve.getPointAt(u);
    sTan[i] = curve.getTangentAt(u).normalize();
  }

  const count = isPhone ? 1000 : 2000;
  const geo = models.gooseVortex.geometry.clone();
  const phases = new Float32Array(count);
  const starts = new Float32Array(count);
  const speeds = new Float32Array(count);
  const offN = new Float32Array(count);
  const offY = new Float32Array(count);
  const offT = new Float32Array(count);
  const scales = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    phases[i] = rand() * 100;
    starts[i] = rand();
    speeds[i] = clamp(rand(), 0.5, 1.0);
    offN[i] = randRange(-1, 1);
    offY[i] = randRange(-3, 3);
    offT[i] = randRange(-1, 1);
    scales[i] = randRange(0.3, 1.0) * 0.78;
  }
  geo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phases, 1));

  const mat = createBirdMaterial(models.gooseVortex.map, {
    emissive: '#2a2a2e',
    flapAmp: 0.16,
    flapFreq: 13,
    cacheKey: 'sec1-goose',
  });
  const flock = new THREE.InstancedMesh(geo, mat, count);
  flock.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  flock.frustumCulled = false;
  scene.add(flock);

  // Snow particles
  const snow = createSoftParticles({
    count: isPhone ? 1500 : 3000,
    bounds: { x: [-10, 10], y: [-16, 0], z: [-10, 10] },
    sizeMin: 0.022,
    sizeMax: 0.066,
    opacity: 0.352,
    soft: 0.6,
    fogType: 'linear',
    fogColor: '#55525a',
    fogNear: 12,
    fogFar: 42,
  });
  scene.add(snow);

  return {
    scene,
    rig,
    pathRangeEnd: 0.6,
    cameraZOffset: 16,
    brownian: false,
    vignette: 0.2,
    update(time) {
      skyMat.uniforms.uTime.value = time;
      snow.material.uniforms.uTime.value = time;
      for (let i = 0; i < count; i++) {
        const u = fract(starts[i] + time * 0.1 * speeds[i]);
        const fi = u * SAMPLES;
        const i0 = Math.floor(fi) % SAMPLES;
        const i1 = (i0 + 1) % SAMPLES;
        const frac = fi - Math.floor(fi);
        _pos.copy(sPos[i0]).lerp(sPos[i1], frac);
        _tan.copy(sTan[i0]).lerp(sTan[i1], frac).normalize();
        _axZ.crossVectors(_tan, _up).normalize();
        _pos.addScaledVector(_axZ, offN[i]);
        _pos.y += offY[i];
        _pos.addScaledVector(_tan, offT[i]);
        setFlightMatrix(_mat, _pos, _tan, scales[i]);
        flock.setMatrixAt(i, _mat);
      }
      flock.instanceMatrix.needsUpdate = true;
    },
  };
}

function createSection2(tex, models) {
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2('#1f1d20', 0.022);
  const rig = buildCameraRig(DATA.sec2, 0.1, 2000);

  // Sky dome following camera
  const domeMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTop: { value: new THREE.Color('#3a373d') },
      uMid: { value: new THREE.Color('#201e22') },
      uBot: { value: new THREE.Color('#0f0e10') },
      uGlow: { value: new THREE.Color('#1c1b1f') },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uTop;
      uniform vec3 uMid;
      uniform vec3 uBot;
      uniform vec3 uGlow;
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        vec3 col = mix(uMid, uTop, smoothstep(0.0, 0.8, d.y));
        col = mix(col, uBot, smoothstep(0.0, 0.6, -d.y));
        vec3 gDir = normalize(vec3(0.0, 0.55, 1.0));
        col += uGlow * pow(max(dot(d, gDir), 0.0), 3.0);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 24), domeMat);
  dome.renderOrder = -10;
  scene.add(dome);

  scene.add(new THREE.AmbientLight(0xffffff, 0.25));
  const dir = new THREE.DirectionalLight(0xffffff, 2.6);
  dir.position.set(-2, 3, -6);
  scene.add(dir);

  // Light shafts plane
  const shaftsMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    fog: false,
    uniforms: { uTime: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        vec2 p = vUv - vec2(0.5, 1.05);
        float a = atan(p.x, -p.y);
        float rays = pow(0.5 + 0.5 * sin(a * 23.0 + uTime * 0.15) * sin(a * 37.0 - uTime * 0.11 + 1.3), 3.0);
        float mask = smoothstep(1.05, 0.1, length(p)) * smoothstep(0.7, 0.0, abs(a));
        vec3 col = vec3(0.85, 0.86, 0.9) * rays * mask * 0.06;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const shafts = new THREE.Mesh(new THREE.PlaneGeometry(70, 50), shaftsMat);
  shafts.position.set(0, 4, 4);
  scene.add(shafts);

  // Moon group
  const moonGroup = new THREE.Group();
  moonGroup.position.set(0, -4.7923, -17.8219);
  moonGroup.quaternion.set(-0.159, 0, 0, 0.9873);
  moonGroup.scale.setScalar(2.834);
  const moonMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: tex.moon,
    roughness: 1,
    metalness: 0,
    emissive: new THREE.Color(0xffffff),
    emissiveMap: tex.moon,
    emissiveIntensity: 0.38,
  });
  const moonMesh = new THREE.Mesh(new THREE.SphereGeometry(0.355, 96, 64), moonMat);
  moonGroup.add(moonMesh);
  scene.add(moonGroup);

  // Moon glow sprite plane
  const glowMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        float r = length(vUv - 0.5) * 2.0;
        float g = smoothstep(1.0, 0.33, r) * 0.45 + smoothstep(0.5, 0.33, r) * 0.25;
        gl_FragColor = vec4(vec3(0.92, 0.93, 0.96) * g * 0.34, 1.0);
      }
    `,
  });
  const glowPlane = new THREE.Mesh(new THREE.PlaneGeometry(2.3 * 2.834, 2.3 * 2.834), glowMat);
  glowPlane.position.set(0, -4.7923, -17.8219);
  scene.add(glowPlane);

  // Bokeh & dust particles
  const bokeh = createSoftParticles({
    count: 100,
    bounds: { x: [-7, 7], y: [-11, 1], z: [-26, -12] },
    sizeMin: 0.2,
    sizeMax: 0.6,
    opacity: 0.42,
    soft: 0.85,
    fall: 0.35,
    wrap: 7,
    fogType: 'exp2',
    fogColor: '#1f1d20',
    fogDensity: 0.022,
  });
  scene.add(bokeh);

  const dust = createSoftParticles({
    count: 1200,
    bounds: { x: [-10, 10], y: [-12, 3], z: [-30, -8] },
    sizeMin: 0.015,
    sizeMax: 0.04,
    opacity: 0.35,
    soft: 0.5,
    fall: 0.5,
    fogType: 'exp2',
    fogColor: '#1f1d20',
    fogDensity: 0.022,
  });
  scene.add(dust);

  // Three goose shoals of 50
  const shoalMat = createBirdMaterial(models.gooseLow.map, {
    flapAmp: 0.14,
    flapFreq: 11,
    cacheKey: 'sec2-goose',
  });
  const shoals = DATA.sec2.shoals.map((pts, sIdx) => {
    const curve = new THREE.CatmullRomCurve3(
      pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])),
      false,
      'centripetal'
    );
    const count = 50;
    const geo = models.gooseLow.geometry.clone();
    const phases = new Float32Array(count);
    const offN = new Float32Array(count);
    const offB = new Float32Array(count);
    const offT = new Float32Array(count);
    const jitter = new Float32Array(count);
    const scales = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      phases[i] = rand() * 100;
      offN[i] = randRange(-0.5, 0.5);
      offB[i] = randRange(-0.35, 0.35);
      offT[i] = randRange(-0.6, 0.6);
      jitter[i] = randRange(-0.06, 0.06);
      scales[i] = randRange(0.22, 0.34);
    }
    geo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phases, 1));
    const mesh = new THREE.InstancedMesh(geo, shoalMat, count);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    scene.add(mesh);

    // Pre-sample curve
    const S = 128;
    const sp = [];
    const st = [];
    for (let i = 0; i <= S; i++) {
      const u = i / S;
      sp.push(curve.getPointAt(u));
      st.push(curve.getTangentAt(u).normalize());
    }
    return { mesh, count, sp, st, S, offN, offB, offT, jitter, scales, dur: randRange(16, 22), sIdx };
  });

  let spin = 0;
  let prevCamPath = 0;

  return {
    scene,
    rig,
    pathRangeEnd: 0.82,
    cameraZOffset: 9.5,
    brownian: false,
    vignette: 0.2,
    beforeCamera() {
      rig.state.cameraZTranslate = 2.5 * (1 - clamp(rig.state.scrollPosition / 0.3, 0, 1));
    },
    update(time, dtMs) {
      const deltaCam = Math.abs(rig.state.camPath - prevCamPath);
      prevCamPath = rig.state.camPath;
      spin += 1e-4 * Math.PI * 2 * Math.min(1 + deltaCam * 3000, 13.043) * (dtMs / 16) + dragVelocity;
      dragVelocity *= Math.pow(0.92, dtMs / 16);
      moonMesh.rotation.y = spin;

      dome.position.copy(rig.camera.position);
      glowPlane.quaternion.copy(rig.camera.quaternion);
      shaftsMat.uniforms.uTime.value = time;
      bokeh.material.uniforms.uTime.value = time;
      dust.material.uniforms.uTime.value = time;

      for (const sh of shoals) {
        const baseP = fract(time / sh.dur + sh.sIdx * 0.33);
        for (let i = 0; i < sh.count; i++) {
          const p = fract(baseP + sh.jitter[i]);
          const fi = p * sh.S;
          const i0 = Math.min(sh.S - 1, Math.floor(fi));
          const frac = fi - i0;
          _pos.copy(sh.sp[i0]).lerp(sh.sp[i0 + 1], frac);
          _tan.copy(sh.st[i0]).lerp(sh.st[i0 + 1], frac).normalize();
          _axZ.crossVectors(_tan, _up).normalize();
          _axY.crossVectors(_axZ, _tan);
          _pos.addScaledVector(_axZ, sh.offN[i]);
          _pos.addScaledVector(_axY, sh.offB[i]);
          _pos.addScaledVector(_tan, sh.offT[i]);
          const edge = smoothstep(0, 0.08, p) * smoothstep(1, 0.92, p);
          setFlightMatrix(_mat, _pos, _tan, sh.scales[i] * edge);
          sh.mesh.setMatrixAt(i, _mat);
        }
        sh.mesh.instanceMatrix.needsUpdate = true;
      }
    },
  };
}

function createSection3(tex, models) {
  const scene = new THREE.Scene();
  const rig = buildCameraRig(DATA.sec3, 0.2, 4500);
  const uSun = { value: 0 };

  const DOME_FN = /* glsl */ `
    uniform sampler2D uDawn;
    uniform float uSun;
    vec3 domeCol(vec3 dir, float sunK) {
      float el = asin(clamp(dir.y, -1.0, 1.0));
      float az = atan(dir.x, dir.z);
      float v = clamp((el - radians(-6.0)) / (radians(28.0) - radians(-6.0)), 0.0, 1.0);
      float u = 0.5 + az / 2.3;
      u = abs(fract(u * 0.5) * 2.0 - 1.0);
      u = 0.15 + u * 0.7;
      vec3 img = texture2D(uDawn, vec2(u, mix(0.6, 0.95, v))).rgb;
      img = mix(img, vec3(0.3, 0.29, 0.31), smoothstep(radians(24.0), radians(55.0), el));
      vec3 sunDir = normalize(vec3(0.0, mix(-0.02, 0.06, uSun), 1.0));
      float s = max(dot(dir, sunDir), 0.0);
      vec3 sunGlow = vec3(1.0, 0.97, 0.92) * (pow(s, 900.0) * 1.6 * sunK + pow(s, 60.0) * 0.25 + pow(s, 8.0) * 0.1) * mix(0.55, 1.0, uSun);
      return (img + sunGlow) * mix(0.78, 1.0, uSun);
    }
  `;

  // Dawn sky dome following camera
  const domeMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: { uDawn: { value: tex.dawn }, uSun },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      ${DOME_FN}
      varying vec3 vDir;
      void main() {
        gl_FragColor = vec4(domeCol(normalize(vDir), 1.0), 1.0);
      }
    `,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1500, 48, 32), domeMat);
  dome.renderOrder = -10;
  scene.add(dome);

  // Frozen lake (4000x4000 at y = 0)
  const lakeMat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    fog: false,
    uniforms: {
      uDawn: { value: tex.dawn },
      uNoise: { value: tex.sky },
      uSun,
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      ${DOME_FN}
      uniform sampler2D uNoise;
      varying vec3 vWorldPos;
      void main() {
        vec2 xz = vWorldPos.xz;
        float n1 = texture2D(uNoise, xz * 0.004).r;
        float n2 = texture2D(uNoise, xz * 0.021 + 0.3).r;
        float n3 = texture2D(uNoise, xz * 0.09).r;
        vec3 base = mix(vec3(0.43, 0.43, 0.46), vec3(0.78, 0.78, 0.8), n1 * 0.6 + n2 * 0.4);
        float cracks = smoothstep(0.02, 0.0, abs(n2 - 0.52)) * 0.5 +
                       smoothstep(0.015, 0.0, abs(n3 - 0.5)) * 0.25;
        base = mix(base, vec3(0.93, 0.94, 0.96), clamp(cracks, 0.0, 1.0));

        vec3 diff = vWorldPos - cameraPosition;
        float dist = length(diff);
        vec3 V = diff / max(dist, 1e-5);
        vec3 col;
        if (cameraPosition.y >= 0.0) {
          vec3 reflDir = normalize(reflect(V, vec3(0.0, 1.0, 0.0)) + vec3((n2 - 0.5) * 0.045, 0.0, (n3 - 0.5) * 0.045));
          reflDir.y = max(reflDir.y, 0.001);
          vec3 reflection = domeCol(reflDir, 0.0);
          float fresnel = 0.25 + 0.75 * pow(1.0 - max(-V.y, 0.0), 5.0);
          col = mix(base, reflection, fresnel * 0.8);
          vec3 horDir = normalize(vec3(V.x, -0.02, V.z));
          col = mix(col, domeCol(horDir, 0.0), smoothstep(250.0, 1400.0, dist));
        } else {
          float up = max(V.y, 0.0);
          vec3 under = mix(vec3(0.16, 0.155, 0.165), vec3(0.72, 0.72, 0.75) * (0.7 + 0.5 * n2), pow(up, 1.2));
          under = mix(under, vec3(0.93, 0.94, 0.96), clamp(cracks * 1.25, 0.0, 1.0));
          col = mix(under, vec3(0.12, 0.115, 0.125), smoothstep(10.0, 120.0, dist));
        }
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const lake = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), lakeMat);
  lake.rotation.x = -Math.PI / 2;
  lake.position.y = 0;
  scene.add(lake);

  // Under-ice dark volume (seamlessly matches underside linear fade color with subtle #121113 floor)
  const underBoxMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    fog: false,
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vWorldPos;
      void main() {
        float d = clamp(-vWorldPos.y / 140.0, 0.0, 1.0);
        vec3 topCol = vec3(0.12, 0.115, 0.125);
        vec3 botCol = vec3(0.014, 0.013, 0.015);
        gl_FragColor = vec4(mix(topCol, botCol, smoothstep(0.0, 0.65, d)), 1.0);
      }
    `,
  });
  const underBox = new THREE.Mesh(new THREE.BoxGeometry(600, 300, 600), underBoxMat);
  underBox.position.set(0, -150.5, 0);
  scene.add(underBox);

  scene.add(new THREE.HemisphereLight('#f2efe9', '#6a6770', 2.2));
  const dir = new THREE.DirectionalLight('#fff5e6', 1.5);
  dir.position.set(0, 0.4, 1);
  scene.add(dir);

  // Under-ice crystal points
  const underCrystals = createSoftParticles({
    count: isPhone ? 2500 : 5000,
    bounds: { x: [-40, 40], y: [-30, -0.5], z: [-40, 60] },
    sizeMin: 0.02,
    sizeMax: 0.07,
    opacity: 0.5,
    soft: 0.6,
  });
  scene.add(underCrystals);

  // Falling snow above ice
  const snow = createSoftParticles({
    count: isPhone ? 1250 : 2500,
    bounds: { x: [-60, 60], y: [-2, 70], z: [-40, 80] },
    sizeMin: 0.05,
    sizeMax: 0.14,
    opacity: 0.45,
    soft: 0.6,
    fall: 1.2,
    wrap: 40,
  });
  scene.add(snow);

  // Two V-formation geese flocks (11 birds each)
  const vMat = createBirdMaterial(models.gooseLow.map, {
    flapAmp: 0.14,
    flapFreq: 10,
    cacheKey: 'sec3-goose',
  });
  const lapTimes = [58, 66];
  const vFlocks = DATA.sec3.flocks.map((pts, idx) => {
    const curve = new THREE.CatmullRomCurve3(
      pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])),
      true,
      'catmullrom',
      0.5
    );
    const count = 11;
    const geo = models.gooseLow.geometry.clone();
    const phases = new Float32Array(count);
    for (let i = 0; i < count; i++) phases[i] = rand() * 100;
    geo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phases, 1));
    const mesh = new THREE.InstancedMesh(geo, vMat, count);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    scene.add(mesh);
    return { mesh, curve, count, lapTime: lapTimes[idx], offset: idx * 0.5 };
  });

  // Sun billboard
  const sunMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
    uniforms: { uTime: { value: 0 }, uSun },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uSun;
      varying vec2 vUv;
      void main() {
        vec2 p = vUv - 0.5;
        float r = length(p) * 2.0;
        float a = atan(p.y, p.x);
        float rays = pow(0.5 + 0.5 * sin(a * 18.0 + uTime * 0.05) * sin(a * 29.0 - uTime * 0.04 + 2.0), 4.0);
        float g = (smoothstep(1.0, 0.0, r) * rays * 0.35 + smoothstep(0.5, 0.0, r) * 0.15) * mix(0.4, 1.0, uSun);
        gl_FragColor = vec4(vec3(1.0, 0.97, 0.92) * g * 0.8, 1.0);
      }
    `,
  });
  const sunPlane = new THREE.Mesh(new THREE.PlaneGeometry(430, 430), sunMat);
  scene.add(sunPlane);

  const sunDirVec = new THREE.Vector3();

  return {
    scene,
    rig,
    pathRangeEnd: 1.0,
    cameraZOffset: 50,
    brownian: true,
    vignette: 0.45,
    update(time) {
      const s = smoothstep(0, 0.7, rig.state.camPath);
      uSun.value = s;
      dome.position.copy(rig.camera.position);

      const aboveIce = rig.camera.position.y > 0;
      sunPlane.visible = aboveIce;
      snow.visible = rig.camera.position.y >= -2;

      if (aboveIce) {
        sunDirVec.set(0, mapRange(s, 0, 1, -0.02, 0.06), 1).normalize();
        sunPlane.position.copy(rig.camera.position).addScaledVector(sunDirVec, 1400);
        sunPlane.quaternion.copy(rig.camera.quaternion);
        sunMat.uniforms.uTime.value = time;
      }
      snow.material.uniforms.uTime.value = time;
      underCrystals.material.uniforms.uTime.value = time;

      for (const fl of vFlocks) {
        const u = fract(time / fl.lapTime + fl.offset);
        fl.curve.getPointAt(u, _pos2);
        fl.curve.getTangentAt(u, _tan2).normalize();
        _axZ.crossVectors(_tan2, _up).normalize();
        for (let i = 0; i < fl.count; i++) {
          const rank = Math.ceil(i / 2);
          const side = i === 0 ? 0 : i % 2 === 1 ? 1 : -1;
          _pos.copy(_pos2);
          _pos.addScaledVector(_tan2, -1.5 * rank);
          _pos.addScaledVector(_axZ, 1.6 * rank * side);
          setFlightMatrix(_mat, _pos, _tan2, 1.55);
          fl.mesh.setMatrixAt(i, _mat);
        }
        fl.mesh.instanceMatrix.needsUpdate = true;
      }
    },
  };
}

function createSection4(tex, models) {
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog('#2b292c', 6, 60);
  const rig = buildCameraRig(DATA.sec4, 0.1, 2000);

  // Sky dome
  const domeMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTop: { value: new THREE.Color('#5f5b60') },
      uMid: { value: new THREE.Color('#3a373b') },
      uBot: { value: new THREE.Color('#1c1a1c') },
      uGlow: { value: new THREE.Color('#3a383c') },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uTop;
      uniform vec3 uMid;
      uniform vec3 uBot;
      uniform vec3 uGlow;
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        vec3 col = mix(uMid, uTop, smoothstep(0.0, 0.85, d.y));
        col = mix(col, uBot, smoothstep(0.0, 0.65, -d.y));
        vec3 gDir = normalize(vec3(0.2, 0.35, 1.0));
        col += uGlow * pow(max(dot(d, gDir), 0.0), 4.0);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 24), domeMat);
  dome.renderOrder = -12;
  scene.add(dome);

  // Cloud layer sphere
  const cloudMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
    fog: false,
    uniforms: { uSky: { value: tex.sky }, uTime: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uSky;
      uniform float uTime;
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        vec2 uv = d.xz / (abs(d.y) + 0.35) * 0.35 + 0.5 + vec2(uTime * 0.002, 0.0);
        vec3 col = texture2D(uSky, uv).rgb * 0.62;
        float alpha = smoothstep(-0.05, 0.25, d.y) * 0.55 + smoothstep(0.05, -0.35, d.y) * 0.25;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  const cloudDome = new THREE.Mesh(new THREE.SphereGeometry(800, 32, 24), cloudMat);
  cloudDome.renderOrder = -11;
  scene.add(cloudDome);

  scene.add(new THREE.HemisphereLight('#f1f2f6', '#9d9ba3', 2.5));
  const dir = new THREE.DirectionalLight(0xffffff, 1.6);
  dir.position.set(-0.4, 1, -0.6);
  scene.add(dir);

  // Bird instanced groups from exported transforms
  const rotY180 = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
  function makeCreatureGroup(model, list, scaleMul, flapAmp, flapFreq, glide, flipY180, revealStart, cacheKey) {
    const count = list.length;
    const geo = model.geometry.clone();
    const phases = new Float32Array(count);
    const items = list.map((row, i) => {
      phases[i] = rand() * 100;
      const pos = new THREE.Vector3(row[0], row[1], row[2]);
      const quat = new THREE.Quaternion(row[3], row[4], row[5], row[6]).normalize();
      if (flipY180) quat.multiply(rotY180);
      const heading = new THREE.Vector3(1, 0, 0).applyQuaternion(quat).normalize();
      return { pos, quat, heading, scale: row[7] * scaleMul, phase: phases[i] };
    });
    geo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phases, 1));
    const mat = createBirdMaterial(model.map, {
      flapAmp,
      flapFreq,
      transparent: true,
      cacheKey,
    });
    const mesh = new THREE.InstancedMesh(geo, mat, count);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.visible = false;
    scene.add(mesh);
    return { mesh, mat, items, glide, revealStart };
  }

  const groups = [
    makeCreatureGroup(models.bunting, DATA.sec4.buntings, 1.7, 0.2, 24, 0.12, true, 0.42, 'sec4-bunting'),
    makeCreatureGroup(models.gooseLow, DATA.sec4.geese, 0.33, 0.13, 10, 0.2, false, 0.62, 'sec4-goose'),
    makeCreatureGroup(models.owl, DATA.sec4.owls, 14, 0.035, 2.2, 0.25, true, 0.78, 'sec4-owl'),
  ];

  // 2x2 snow crystal sprite quadrant textures
  const offsets = [
    [0, 0.5],
    [0.5, 0.5],
    [0, 0],
    [0.5, 0],
  ];
  const quadMats = offsets.map(([ox, oy]) => {
    const t = tex.crystals.clone();
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    t.repeat.set(0.5, 0.5);
    t.offset.set(ox, oy);
    t.needsUpdate = true;
    return () =>
      new THREE.SpriteMaterial({
        map: t,
        color: 0xffffff,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: true,
        opacity: 0.92,
      });
  });

  const crystals = [];
  // Hero crystal at phyto1
  const heroSprite = new THREE.Sprite(quadMats[0]());
  heroSprite.position.set(0, -6, 39.6839);
  heroSprite.scale.setScalar(2.6);
  scene.add(heroSprite);
  crystals.push({ sprite: heroSprite, baseY: -6, spin: 0.06, phase: 0.4, bob: 0.08 });

  // 46 surrounding crystal sprites
  for (let i = 0; i < 46; i++) {
    const z = randRange(30, 80);
    const angle = rand() * Math.PI * 2;
    const radius = (randRange(0.9, 4.5) * (z - 22)) / 25;
    const x = Math.cos(angle) * radius;
    const y = -6 + Math.sin(angle) * radius * 0.7;
    const sc = randRange(0.2, 0.75);
    const sp = new THREE.Sprite(quadMats[i % 4]());
    sp.position.set(x, y, z);
    sp.scale.setScalar(sc);
    sp.material.rotation = rand() * Math.PI * 2;
    scene.add(sp);
    crystals.push({
      sprite: sp,
      baseY: y,
      spin: randRange(-0.15, 0.15),
      phase: rand() * Math.PI * 2,
      bob: randRange(0.03, 0.1),
    });
  }

  // Lens crystal placed under the magnifier (9 units ahead of camera along uOrigin ray)
  const lensMat = quadMats[0]();
  lensMat.fog = false;
  const lensSprite = new THREE.Sprite(lensMat);
  lensSprite.scale.setScalar(2.1);
  scene.add(lensSprite);
  const lensEntry = { sprite: lensSprite, baseY: -6, spin: 0.1, phase: 1.7, bob: 0.015, isLens: true };
  crystals.push(lensEntry);

  const _lensFwd = new THREE.Vector3();
  const _lensRight = new THREE.Vector3();
  const _lensUp = new THREE.Vector3();
  function positionLensCrystal(ox, oy, useActiveCamera = false) {
    const hh = (9 * 50) / Math.max(aspect, 1) / 80;
    const hw = hh * aspect;
    if (useActiveCamera) {
      rig.camera.updateMatrixWorld(true);
      rig.camera.matrixWorld.extractBasis(_lensRight, _lensUp, _lensFwd);
      _lensFwd.negate();
      lensSprite.position
        .copy(rig.camera.position)
        .addScaledVector(_lensFwd, 9)
        .addScaledVector(_lensRight, (ox * 2 - 1) * hw)
        .addScaledVector(_lensUp, (oy * 2 - 1) * hh);
      lensEntry.baseY = lensSprite.position.y;
    } else {
      const lx = -(ox * 2 - 1) * hw;
      const ly = -6 + (oy * 2 - 1) * hh;
      lensSprite.position.set(lx, ly, 55.14 + 9);
      lensEntry.baseY = ly;
    }
  }

  // Motes (3,000 points)
  const motes = createSoftParticles({
    count: 3000,
    bounds: { x: [-8, 8], y: [-12, 0], z: [-6, 62] },
    sizeMin: 0.01,
    sizeMax: 0.035,
    opacity: 0,
    soft: 0.6,
    fogType: 'linear',
    fogColor: '#2b292c',
    fogNear: 6,
    fogFar: 60,
  });
  scene.add(motes);

  // Wind lines (130 LineSegments in #d3d5db along +Z)
  const lineCount = 130;
  const linePos = new Float32Array(lineCount * 6);
  for (let i = 0; i < lineCount; i++) {
    const x = randRange(-9, 9);
    const y = randRange(-12, 0);
    const z = randRange(-6, 70);
    const len = randRange(1.5, 5.0);
    const b = i * 6;
    linePos[b] = x;
    linePos[b + 1] = y;
    linePos[b + 2] = z;
    linePos[b + 3] = x;
    linePos[b + 4] = y;
    linePos[b + 5] = z + len;
  }
  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute('position', new THREE.BufferAttribute(linePos, 3));
  const lineMat = new THREE.LineBasicMaterial({
    color: '#d3d5db',
    transparent: true,
    opacity: 0,
    depthWrite: false,
    fog: true,
  });
  const windLines = new THREE.LineSegments(lineGeo, lineMat);
  scene.add(windLines);

  return {
    scene,
    rig,
    pathRangeEnd: 0.99,
    cameraZOffset: 5,
    brownian: true,
    vignette: 0.55,
    positionLensCrystal,
    update(time, dtMs) {
      const cam = rig.state.camPath;
      const dt = dtMs * 0.001;
      dome.position.copy(rig.camera.position);
      cloudDome.position.copy(rig.camera.position);
      cloudMat.uniforms.uTime.value = time;

      // Reveals: sine.inOut over 0.08 of camPath
      const pRev = sineInOut((cam - 0.37) / 0.08);
      motes.material.uniforms.uOpacity.value = 0.32 * pRev;
      motes.material.uniforms.uTime.value = time;
      motes.visible = pRev > 0.001;

      lineMat.opacity = 0.12 * pRev;
      windLines.visible = pRev > 0.001;
      windLines.position.z = -((time * 0.8) % 8);

      for (const c of crystals) {
        c.sprite.material.rotation += c.spin * dt;
        c.sprite.position.y = c.baseY + Math.sin(time * 0.7 + c.phase) * c.bob;
      }

      for (const g of groups) {
        const rev = sineInOut((cam - g.revealStart) / 0.08);
        g.mat.opacity = rev;
        g.mat.depthWrite = rev > 0.98;
        g.mesh.visible = rev > 0.001;
        if (!g.mesh.visible) continue;
        for (let i = 0; i < g.items.length; i++) {
          const it = g.items[i];
          _pos.copy(it.pos);
          _pos.addScaledVector(it.heading, Math.sin(time * 0.35 + it.phase) * g.glide);
          _pos.y += Math.sin(time * 0.6 + it.phase * 2) * g.glide * 0.4;
          _mat.compose(_pos, it.quat, _scl.setScalar(it.scale));
          g.mesh.setMatrixAt(i, _mat);
        }
        g.mesh.instanceMatrix.needsUpdate = true;
      }
    },
  };
}

// ============================================================
// 9. Text Block Timelines & Navigation / Menu
// ============================================================
function fadeUp(tl, selector, root, atTime) {
  const spans = root.querySelectorAll(`${selector} .l span`);
  if (!spans.length) return;
  tl.fromTo(
    spans,
    { y: 30, autoAlpha: 0 },
    { y: 0, autoAlpha: 1, duration: 1, ease: 'customInOut', stagger: 0.1 },
    atTime
  );
}

function buildTextBlocks() {
  const scrollPrompt = document.getElementById('scroll-prompt');

  // Landing (section 1, marker 0)
  const blkLanding = document.getElementById('blk-landing');
  const landingTl = gsap.timeline({ paused: true });
  landingTl.set(blkLanding, { autoAlpha: 0 }, 0);
  landingTl.fromTo(
    blkLanding.querySelector('.ui-inner'),
    { scale: 0.8 },
    { scale: 1.1, duration: 1, ease: 'none' },
    0
  );
  landingTl.to(blkLanding, { autoAlpha: 1, duration: 0.333, ease: 'none' }, 0);
  landingTl.to(blkLanding, { autoAlpha: 0, duration: 0.333, ease: 'none' }, 0.666);

  // Intro (section 1, marker 0.3686)
  const blkIntro = document.getElementById('blk-intro');
  const introTl = gsap.timeline({ paused: true });
  introTl.set(blkIntro, { autoAlpha: 0 }, 0);
  introTl.fromTo(
    blkIntro.querySelector('.ui-inner'),
    { scale: 0.8 },
    { scale: 1.1, duration: 1, ease: 'none' },
    0
  );
  introTl.to(blkIntro, { autoAlpha: 1, duration: 0.333, ease: 'none' }, 0);
  introTl.to(blkIntro, { autoAlpha: 0, duration: 0.333, ease: 'none' }, 0.666);

  // Helper for symmetric enter/exit block with midpoint exactly at 0.5
  function makeStandardBlock(id) {
    const el = document.getElementById(id);
    const tl = gsap.timeline({ paused: true });
    tl.set(el, { autoAlpha: 1 }, 0.0001);
    tl.set(el, { autoAlpha: 0 }, 0);
    fadeUp(tl, '.js-title', el, 0);
    fadeUp(tl, '.js-text', el, 0.2);
    const half = tl.duration();
    tl.addLabel('half', half);
    tl.to(
      el.querySelectorAll('.js-title, .js-text'),
      { autoAlpha: 0, duration: half, ease: 'none' },
      half
    );
    tl.set(el, { autoAlpha: 0 }, half * 2);
    return { el, tl };
  }

  // Project (section 2, marker 0.0818)
  const blkProject = document.getElementById('blk-project');
  const projectTl = gsap.timeline({ paused: true });
  projectTl.set(blkProject, { autoAlpha: 0 }, 0);
  projectTl.set(blkProject, { autoAlpha: 1 }, 0.0001);
  fadeUp(projectTl, '.js-title', blkProject, 0);
  fadeUp(projectTl, '.js-subtitle', blkProject, 0.6);
  fadeUp(projectTl, '.js-text', blkProject, 0.7);
  projectTl.fromTo(
    blkProject.querySelector('.js-btns'),
    { autoAlpha: 0, y: 16 },
    { autoAlpha: 1, y: 0, duration: 0.8, ease: 'customInOut' },
    0.8
  );
  const pHalf = projectTl.duration();
  projectTl.addLabel('half', pHalf);
  projectTl.to(
    blkProject.querySelectorAll('.js-title, .js-subtitle, .js-text, .js-btns'),
    { autoAlpha: 0, duration: pHalf, ease: 'none' },
    pHalf
  );
  projectTl.set(blkProject, { autoAlpha: 0 }, pHalf * 2);

  // Flyways (section 2, marker 0.7162)
  const flyways = makeStandardBlock('blk-flyways');

  // Capture (section 3, marker 0.2892)
  const blkCapture = document.getElementById('blk-ice-remembers');
  const captureTl = gsap.timeline({ paused: true });
  captureTl.set(blkCapture, { autoAlpha: 0 }, 0);
  captureTl.set(blkCapture, { autoAlpha: 1 }, 0.0001);
  fadeUp(captureTl, '.js-title', blkCapture, 0);
  const cHalf = captureTl.duration();
  captureTl.addLabel('half', cHalf);
  captureTl.fromTo(
    blkCapture.querySelector('.ui-inner'),
    { yPercent: 0 },
    { yPercent: -165, duration: cHalf, ease: 'sine.in' },
    cHalf
  );
  captureTl.to(blkCapture, { autoAlpha: 0, duration: cHalf * 0.52, ease: 'power1.in' }, cHalf);

  // Ice crystals (section 3, marker 0.8273)
  const iceCrystals = makeStandardBlock('blk-ice-crystals');

  // Formation (section 4, marker 0.6809)
  const formation = makeStandardBlock('blk-formation');

  // Close (section 4, marker 0.9287)
  const blkClose = document.getElementById('blk-close');
  const closeTl = gsap.timeline({ paused: true });
  closeTl.set(blkClose, { autoAlpha: 0 }, 0);
  closeTl.set(blkClose, { autoAlpha: 1 }, 0.0001);
  fadeUp(closeTl, '.js-title', blkClose, 0);
  closeTl.fromTo(
    blkClose.querySelector('.js-btns'),
    { autoAlpha: 0 },
    { autoAlpha: 1, duration: 0.2, ease: 'customInOut' },
    0.4
  );
  const clHalf = closeTl.duration();
  closeTl.addLabel('half', clHalf);
  closeTl.to(blkClose, { autoAlpha: 0, duration: clHalf, ease: 'none' }, clHalf);

  return {
    scrollPrompt,
    landing: { el: blkLanding, tl: landingTl, s: 0, inT: 0.18, outT: 0.18, vis: 0 },
    intro: { el: blkIntro, tl: introTl, s: 0.3686, inT: 0.18, outT: 0.18, vis: 0.02 },
    sec2: [
      { el: blkProject, tl: projectTl, s: 0.0818, inT: 0.05, outT: 0.03, vis: 0.03, interactive: true },
      { el: flyways.el, tl: flyways.tl, s: 0.7162, inT: 0.1, outT: 0.02, vis: 0.03 },
    ],
    sec3: [
      { el: blkCapture, tl: captureTl, s: 0.2892, inT: 0.2, outT: 0.6, vis: 0 },
      { el: iceCrystals.el, tl: iceCrystals.tl, s: 0.8273, inT: 0.1, outT: 0.03, vis: 0.05 },
    ],
    sec4: [
      { el: formation.el, tl: formation.tl, s: 0.6809, inT: 0.05, outT: 0.05, vis: 0.03 },
      { el: blkClose, tl: closeTl, s: 0.9287, inT: 0.05, outT: 0.01, vis: 1, interactive: true },
    ],
  };
}

// Lenis smooth scroll
const lenis = new Lenis({
  duration: 2,
  easing: (t) => 1 - Math.pow(1 - t, 3),
  smoothWheel: true,
});
lenis.on('scroll', ScrollTrigger.update);
lenis.stop();
gsap.ticker.lagSmoothing(0);

// Menu overlay
const menuBtn = document.getElementById('menu-btn');
const menuClose = document.getElementById('menu-close');
const menuPanel = document.getElementById('menu-panel');
let menuOpen = false;
function toggleMenu(open) {
  menuOpen = open;
  menuPanel.classList.toggle('is-open', open);
  menuPanel.setAttribute('aria-hidden', String(!open));
  menuBtn.setAttribute('aria-expanded', String(open));
  gsap.to(menuPanel, {
    autoAlpha: open ? 1 : 0,
    duration: 0.5,
    ease: 'customInOut',
    overwrite: true,
  });
}
menuBtn.addEventListener('click', () => toggleMenu(true));
menuClose.addEventListener('click', () => toggleMenu(false));
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && menuOpen) toggleMenu(false);
});

// Nav & pill scroll links
const secEls = [
  document.querySelector('.sec-1'),
  document.querySelector('.sec-2'),
  document.querySelector('.sec-3'),
  document.querySelector('.sec-4'),
];
document.querySelectorAll('[data-scroll-target]').forEach((el) => {
  el.addEventListener('click', (e) => {
    e.preventDefault();
    if (menuOpen) toggleMenu(false);
    if (document.documentElement.classList.contains('is-locked')) return;
    const target = el.getAttribute('data-scroll-target');
    let y = 0;
    if (target === 'birds') {
      y = secEls[1].offsetTop;
    } else if (target === 'journey') {
      y = secEls[3].offsetTop + window.innerHeight;
    }
    lenis.scrollTo(y, { duration: 2.5 });
  });
});

// ============================================================
// 10. Load Assets & Initialize Experience
// ============================================================
const loaderEl = document.getElementById('loader');
const loaderRing = document.getElementById('loader-ring');
const loaderArc = document.getElementById('loader-arc');
const loaderPct = document.getElementById('loader-pct');
const loadState = { p: 0 };
const TOTAL_ASSETS = 8;
let loadedCount = 0;

function bumpLoader() {
  loadedCount++;
  const target = (loadedCount / TOTAL_ASSETS) * 100;
  gsap.to(loadState, {
    p: target,
    duration: isAutostart ? 0.05 : 0.6,
    ease: 'power2.out',
    overwrite: true,
    onUpdate: () => {
      const v = loadState.p;
      loaderArc.style.strokeDashoffset = (301.6 * (1 - v / 100)).toFixed(2);
      loaderPct.textContent = String(Math.round(v));
    },
  });
}

const texLoader = new THREE.TextureLoader();
texLoader.setCrossOrigin('anonymous');
const gltfLoader = new GLTFLoader();
gltfLoader.setMeshoptDecoder(MeshoptDecoder);

const loadTex = (url, wrapS, wrapT) =>
  new Promise((resolve, reject) => {
    texLoader.load(
      url,
      (t) => {
        t.colorSpace = THREE.SRGBColorSpace;
        t.anisotropy = 4;
        if (wrapS !== undefined) t.wrapS = wrapS;
        if (wrapT !== undefined) t.wrapT = wrapT;
        t.needsUpdate = true;
        bumpLoader();
        resolve(t);
      },
      undefined,
      (err) => reject(new Error(`Texture failed: ${url} (${err?.message || err})`))
    );
  });

const loadModel = (url, isOwl = false) =>
  new Promise((resolve, reject) => {
    gltfLoader.load(
      url,
      (gltf) => {
        const prepared = prepareBird(gltf, isOwl);
        bumpLoader();
        resolve(prepared);
      },
      undefined,
      (err) => reject(new Error(`Model failed: ${url} (${err?.message || err})`))
    );
  });

async function boot() {
  const [sky, moon, dawn, crystals, gooseVortex, gooseLow, bunting, owl] = await Promise.all([
    loadTex(ASSETS.sky, THREE.MirroredRepeatWrapping, THREE.MirroredRepeatWrapping),
    loadTex(ASSETS.moon),
    loadTex(ASSETS.dawn, THREE.MirroredRepeatWrapping, THREE.ClampToEdgeWrapping),
    loadTex(ASSETS.crystals),
    loadModel(ASSETS.gooseVortex, false),
    loadModel(ASSETS.gooseLow, false),
    loadModel(ASSETS.bunting, false),
    loadModel(ASSETS.owl, true),
  ]);

  const textures = { sky, moon, dawn, crystals };
  const models = { gooseVortex, gooseLow, bunting, owl };

  const sections = [
    createSection1(textures, models),
    createSection2(textures, models),
    createSection3(textures, models),
    createSection4(textures, models),
  ];

  const uiLayers = [
    document.getElementById('ui-layer-1'),
    document.getElementById('ui-layer-2'),
    document.getElementById('ui-layer-3'),
    document.getElementById('ui-layer-4'),
  ];

  const blocks = buildTextBlocks();

  // Section ScrollTriggers
  const stConfigs = [
    { start: 'top top', end: 'bottom top-=35%' },
    { start: 'top top+=35%', end: 'bottom top-=35%' },
    { start: 'top top+=35%', end: 'bottom top-=120%' },
    { start: 'top top+=100%', end: 'bottom bottom' },
  ];

  sections.forEach((sec, idx) => {
    const tl = gsap.timeline({
      paused: true,
      scrollTrigger: {
        trigger: secEls[idx],
        start: stConfigs[idx].start,
        end: stConfigs[idx].end,
        scrub: 1.5,
      },
    });
    tl.to(sec.rig.state, { scrollPosition: 1, ease: 'none', duration: 1 }, 0);
    if (idx > 0) {
      tl.set(uiLayers[idx], { autoAlpha: 1 }, 0.001);
    } else {
      tl.set(uiLayers[0], { autoAlpha: 1 }, 0);
    }
    if (idx < 3) {
      tl.set(uiLayers[idx], { autoAlpha: 0 }, 0.999);
    }
  });

  // Transition timelines
  const t12 = { progress: 0 };
  const t12Tl = gsap.timeline({
    paused: true,
    scrollTrigger: {
      trigger: secEls[0],
      endTrigger: secEls[1],
      start: 'bottom top+=75%',
      end: 'top top-=75%',
      scrub: 1.5,
    },
  });
  t12Tl.to(t12, { progress: 1, ease: 'none', duration: 1 }, 0);

  const t23 = { progress: 0 };
  const t23Tl = gsap.timeline({
    paused: true,
    scrollTrigger: {
      trigger: secEls[1],
      endTrigger: secEls[2],
      start: 'bottom top+=75%',
      end: 'top top-=75%',
      scrub: 1.5,
    },
  });
  t23Tl.to(t23, { progress: 1, ease: 'none', duration: 1 }, 0);

  // Transition 3 -> 4 magnifier
  const magAnchor = document.getElementById('mag-anchor');
  const magBox = document.getElementById('mag-box');
  const magCross = document.getElementById('mag-crosshair');
  const magRing1 = document.getElementById('mag-ring-1');
  const magRing2 = document.getElementById('mag-ring-2');
  const magLabel = document.getElementById('mag-label');

  const t34 = { progress: 0 };
  let t34Tl = null;

  function computeMagnifierGeometry() {
    const rect = magAnchor.getBoundingClientRect();
    const ox = rect.left / width;
    const oy = (height - rect.top) / height;
    trans34Mat.uniforms.uOrigin.value.set(ox, oy);
    sections[3].positionLensCrystal(ox, oy);

    const cx = Math.max(ox, 1 - ox) * aspect;
    const cy = Math.max(oy, 1 - oy);
    const maxR = Math.hypot(cx, cy) + 0.08;
    const ringPx = magBox.offsetWidth || 300;
    const ringRadNorm = (ringPx * 0.5) / height;
    return clamp((ringRadNorm * 0.94 + 0.03) / maxR, 0.06, 0.45);
  }

  function buildMagnifierTimeline() {
    if (t34Tl) {
      t34Tl.scrollTrigger?.kill();
      t34Tl.kill();
    }
    const revealStop = computeMagnifierGeometry();
    gsap.set([magCross, magRing1, magRing2], { svgOrigin: '150 150' });
    gsap.set(magAnchor, { autoAlpha: 0, scale: 1 });
    gsap.set(magCross, { scale: 0 });
    gsap.set(magRing1, { rotation: 33, scale: 0 });
    gsap.set(magRing2, { rotation: -33, scale: 0 });
    gsap.set(magLabel, { autoAlpha: 0 });
    t34.progress = 0;

    t34Tl = gsap.timeline({
      paused: true,
      scrollTrigger: {
        trigger: secEls[2],
        endTrigger: secEls[3],
        start: 'bottom top+=120%',
        end: 'top top-=100%',
        scrub: 1.5,
      },
    });
    t34Tl.to(t34, { progress: revealStop, duration: 0.33, ease: 'sine.out' }, 0);
    t34Tl.to(magAnchor, { autoAlpha: 1, duration: 0.1, ease: 'none' }, 0);
    t34Tl.to(magCross, { scale: 1, duration: 0.3, ease: 'power2.out' }, 0);
    t34Tl.to(magRing1, { rotation: 0, scale: 1, duration: 0.35, ease: 'power2.out' }, 0);
    t34Tl.to(magRing2, { rotation: 0, scale: 1, duration: 0.35, ease: 'power2.out' }, 0.05);
    t34Tl.to(magLabel, { autoAlpha: 1, duration: 0.1, ease: 'none' }, 0.2);
    t34Tl.to(magLabel, { autoAlpha: 0, duration: 0.05, ease: 'none' }, 0.5);
    t34Tl.to(magAnchor, { autoAlpha: 0, duration: 0.1, ease: 'none' }, 0.5);
    t34Tl.to(magAnchor, { scale: 2, duration: 0.15, ease: 'sine.in' }, 0.5);
    t34Tl.to(t34, { progress: 1, duration: 0.5, ease: 'sine.in' }, 0.5);
  }

  buildMagnifierTimeline();

  let sec1FollowsScroll = false;
  let promptTween = null;
  let promptCancelled = false;

  function placeCamera(sec, time) {
    const rig = sec.rig;
    rig.state.camPath = rig.state.scrollPosition * sec.pathRangeEnd;
    rig.camTl.progress(rig.state.camPath);
    rig.tgtTl.progress(rig.state.camPath);
    if (sec.beforeCamera) sec.beforeCamera();

    const cam = rig.camera;
    cam.aspect = aspect;
    cam.fov = (2 * Math.atan(50 / Math.max(aspect, 1) / rig.state.cameraFocalLength) * 180) / Math.PI;
    cam.updateProjectionMatrix();

    cam.position.copy(rig.camCurve.getPointAt(clamp(rig.state.cameraPathProgress, 0, 1)));
    cam.up.set(0, 1, 0);
    rig.tgtCurve.getPointAt(clamp(rig.state.cameraTargetPathProgress, 0, 1), _pos2);
    if (sec === sections[3] && rig.state.camPath < 0.785) {
      const blend = 1 - smoothstep(0.74, 0.785, rig.state.camPath);
      _pos2.z = Math.max(_pos2.z, cam.position.z + 4 * blend);
    }
    cam.lookAt(_pos2);

    cam.translateX(rig.state.cameraXTranslate);
    cam.translateY(rig.state.cameraYTranslate);
    cam.translateZ(rig.state.cameraZTranslate);

    if (!isTouch) {
      if (sec.brownian) {
        computeBrownianMatrix(time, _brownMat);
        cam.updateMatrix();
        cam.matrix.multiply(_brownMat);
        cam.matrix.decompose(cam.position, cam.quaternion, cam.scale);
      }
      cam.translateZ(-sec.cameraZOffset);
      cam.quaternion.multiply(_q1.setFromEuler(_e1.set(smooth0.y * 0.024, -smooth0.x * 0.024, 0, 'XYZ')));
      cam.quaternion.multiply(_q2.setFromEuler(_e2.set(0, 0, (smooth0.x - smooth1.x) * -0.05, 'XYZ')));
      cam.translateZ(sec.cameraZOffset);
    }
    cam.updateMatrixWorld(true);
  }

  function updateUI() {
    for (let i = 0; i < sections.length; i++) {
      sections[i].rig.state.camPath = sections[i].rig.state.scrollPosition * sections[i].pathRangeEnd;
    }

    if (sec1FollowsScroll) {
      const c1 = sections[0].rig.state.camPath;
      const lf = computeBlockProgress(c1, blocks.landing.s, blocks.landing.inT, blocks.landing.outT, blocks.landing.vis);
      blocks.landing.tl.progress(lf);
      if (lf > 0.666) {
        if (!promptCancelled && promptTween) {
          promptTween.kill();
          promptCancelled = true;
        }
        const spAlpha = 1 - clamp((lf - 0.666) / 0.3, 0, 1);
        gsap.set(blocks.scrollPrompt, { autoAlpha: spAlpha });
      } else if (promptCancelled || blocks.scrollPrompt.style.visibility === 'hidden') {
        const spAlpha = 1 - clamp((lf - 0.666) / 0.3, 0, 1);
        gsap.set(blocks.scrollPrompt, { autoAlpha: spAlpha, y: 0 });
      }
      const inf = computeBlockProgress(c1, blocks.intro.s, blocks.intro.inT, blocks.intro.outT, blocks.intro.vis);
      blocks.intro.tl.progress(inf);
    }

    const lists = [
      [sections[1].rig.state.camPath, blocks.sec2],
      [sections[2].rig.state.camPath, blocks.sec3],
      [sections[3].rig.state.camPath, blocks.sec4],
    ];
    for (const [cam, arr] of lists) {
      for (const b of arr) {
        const f = computeBlockProgress(cam, b.s, b.inT, b.outT, b.vis);
        b.tl.progress(f);
        if (b.interactive) {
          b.el.classList.toggle('is-interactive', f > 0.25 && f < 0.8);
        }
      }
    }
  }

  // Render loop state
  let startPerf = performance.now();
  let lastPerf = startPerf;
  let frameSeed = 0;
  let currentSectionIdx = 0;

  function renderSceneTo(sec, target, time, dtMs) {
    placeCamera(sec, time);
    sec.update(time, dtMs);
    renderer.setRenderTarget(target);
    renderer.render(sec.scene, sec.rig.camera);
  }

  function renderFrame(now) {
    if (document.hidden) return;
    const dtMs = clamp(now - lastPerf, 1, 50);
    lastPerf = now;
    const time = (now - startPerf) * 0.001;

    const f0 = Math.min(1, 0.032 * (dtMs / 16));
    const f1 = Math.min(1, 0.025 * (dtMs / 16));
    smooth0.lerp(pointer, f0);
    smooth1.lerp(pointer, f1);

    for (let i = 0; i < birdTimeUniforms.length; i++) {
      birdTimeUniforms[i].value = time;
    }

    updateUI();
    fluid.step(dtMs * 0.001);

    const p12 = t12.progress;
    const p23 = t23.progress;
    const p34 = t34.progress;

    let sourceTex = rtA.texture;
    let vignette = sections[0].vignette;
    let activeIdx = 0;

    if (p12 > 0 && p12 < 1) {
      renderSceneTo(sections[0], rtA, time, dtMs);
      renderSceneTo(sections[1], rtB, time, dtMs);
      trans12Mat.uniforms.uFrom.value = rtA.texture;
      trans12Mat.uniforms.uTo.value = rtB.texture;
      trans12Mat.uniforms.uProgress.value = p12;
      trans12Mat.uniforms.uAspect.value = aspect;
      fsQuad.material = trans12Mat;
      renderer.setRenderTarget(rtComp);
      renderer.render(fsScene, fsCam);
      sourceTex = rtComp.texture;
      vignette = mapRange(p12, 0, 1, sections[0].vignette, sections[1].vignette);
      activeIdx = p12 < 0.5 ? 0 : 1;
    } else if (p23 > 0 && p23 < 1) {
      renderSceneTo(sections[1], rtA, time, dtMs);
      renderSceneTo(sections[2], rtB, time, dtMs);
      trans23Mat.uniforms.uFrom.value = rtA.texture;
      trans23Mat.uniforms.uTo.value = rtB.texture;
      trans23Mat.uniforms.uProgress.value = p23;
      fsQuad.material = trans23Mat;
      renderer.setRenderTarget(rtComp);
      renderer.render(fsScene, fsCam);
      sourceTex = rtComp.texture;
      vignette = mapRange(p23, 0, 1, sections[1].vignette, sections[2].vignette);
      activeIdx = p23 < 0.5 ? 1 : 2;
    } else if (p34 > 0 && p34 < 1) {
      renderSceneTo(sections[2], rtA, time, dtMs);
      placeCamera(sections[3], time);
      if (t34Tl && t34Tl.progress() < 0.55) {
        const o = trans34Mat.uniforms.uOrigin.value;
        sections[3].positionLensCrystal(o.x, o.y, true);
      }
      sections[3].update(time, dtMs);
      renderer.setRenderTarget(rtB);
      renderer.render(sections[3].scene, sections[3].rig.camera);
      trans34Mat.uniforms.uFrom.value = rtA.texture;
      trans34Mat.uniforms.uTo.value = rtB.texture;
      trans34Mat.uniforms.uProgress.value = p34;
      trans34Mat.uniforms.uTime.value = time;
      trans34Mat.uniforms.uAspect.value = aspect;
      fsQuad.material = trans34Mat;
      renderer.setRenderTarget(rtComp);
      renderer.render(fsScene, fsCam);
      sourceTex = rtComp.texture;
      vignette = mapRange(p34, 0, 1, sections[2].vignette, sections[3].vignette);
      activeIdx = p34 < 0.5 ? 2 : 3;
    } else {
      if (p34 >= 1) activeIdx = 3;
      else if (p23 >= 1) activeIdx = 2;
      else if (p12 >= 1) activeIdx = 1;
      else activeIdx = 0;
      renderSceneTo(sections[activeIdx], rtA, time, dtMs);
      sourceTex = rtA.texture;
      vignette = sections[activeIdx].vignette;
    }

    if (activeIdx !== currentSectionIdx) {
      currentSectionIdx = activeIdx;
      document.body.dataset.section = String(activeIdx + 1);
    }

    frameSeed = (frameSeed + 1) % 10000;
    finalMat.uniforms.uTex.value = sourceTex;
    finalMat.uniforms.uVel.value = fluid.texture;
    finalMat.uniforms.uVignette.value = vignette;
    finalMat.uniforms.uSeed.value = frameSeed;
    fsQuad.material = finalMat;
    renderer.setRenderTarget(null);
    renderer.render(fsScene, fsCam);
  }

  // Software-WebGL fenceSync pacing vs GPU locked ticker
  function afterDraw(cb) {
    const gl = renderer.getContext();
    if (typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (st === gl.UNSIGNALED) {
          window.setTimeout(poll, 8);
        } else {
          if (sync) gl.deleteSync(sync);
          window.setTimeout(cb, 80);
        }
      };
      window.setTimeout(poll, 8);
    } else {
      window.setTimeout(cb, 100);
    }
  }

  if (isSoftwareGl) {
    gsap.ticker.add((time) => {
      lenis.raf(time * 1000);
    });
    const swTick = () => {
      renderFrame(performance.now());
      afterDraw(swTick);
    };
    swTick();
  } else {
    gsap.ticker.add((time) => {
      lenis.raf(time * 1000);
      renderFrame(performance.now());
    });
  }

  // Resize handler
  let resizeTimer = null;
  window.addEventListener('resize', () => {
    width = window.innerWidth;
    height = window.innerHeight;
    aspect = width / height;
    dpr = getDpr();
    renderer.setPixelRatio(dpr);
    renderer.setSize(width, height, false);
    const rw = Math.max(1, Math.floor(width * dpr));
    const rh = Math.max(1, Math.floor(height * dpr));
    rtA.setSize(rw, rh);
    rtB.setSize(rw, rh);
    rtComp.setSize(rw, rh);
    for (const u of particleResUniforms) u.value = rh;
    fluid.resize();
    computeMagnifierGeometry();
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      buildMagnifierTimeline();
      ScrollTrigger.refresh();
    }, 120);
  });

  // Intro choreography
  function playIntro() {
    document.body.dataset.state = 'intro';
    const introProxy = { p: 0 };
    gsap.to(sections[0].rig.state, {
      cameraZTranslate: 0,
      duration: 3,
      ease: 'expo.out',
    });
    gsap.to(introProxy, {
      p: 0.5,
      duration: 2.5,
      delay: 0.5,
      ease: 'expo.out',
      onUpdate: () => {
        if (!sec1FollowsScroll) blocks.landing.tl.progress(introProxy.p);
      },
    });
    gsap.delayedCall(2, () => {
      document.documentElement.classList.remove('is-locked');
      lenis.start();
      sec1FollowsScroll = true;
      ScrollTrigger.refresh();
      document.body.dataset.state = 'ready';
    });
    gsap.delayedCall(3, () => {
      if (promptCancelled) return;
      const c1 = sections[0].rig.state.camPath;
      const lf = computeBlockProgress(c1, blocks.landing.s, blocks.landing.inT, blocks.landing.outT, blocks.landing.vis);
      if (lf > 0.666) {
        promptCancelled = true;
        return;
      }
      promptTween = gsap.fromTo(
        blocks.scrollPrompt,
        { y: '4rem', autoAlpha: 0 },
        { y: 0, autoAlpha: 1, duration: 1.5, ease: 'expo.out' }
      );
    });
  }

  if (isAutostart) {
    gsap.set(loaderEl, { autoAlpha: 0, pointerEvents: 'none' });
    sections[0].rig.state.cameraZTranslate = 0;
    blocks.landing.tl.progress(0.5);
    gsap.set(blocks.scrollPrompt, { y: 0, autoAlpha: 1 });
    document.documentElement.classList.remove('is-locked');
    lenis.start();
    sec1FollowsScroll = true;
    ScrollTrigger.refresh();
    document.body.dataset.state = 'ready';
    renderFrame(performance.now());
  } else {
    const outTl = gsap.timeline({
      delay: 0.9,
      defaults: { duration: 0.3, ease: 'power3.inOut' },
    });
    outTl.to(loaderRing, { autoAlpha: 0, duration: 0.8 }, 0.8);
    outTl.to(loaderRing, { scale: 0.98, duration: 0.9 }, 0.8);
    outTl.to(loaderEl, { autoAlpha: 0, duration: 0.75 }, 1.0);
    outTl.set(loaderEl, { pointerEvents: 'none' }, 1.5);
    outTl.call(playIntro, null, 1.0);
  }

  // Read-only state & instant scrub helper for verification
  window.__northline = {
    getState: () => ({
      state: document.body.dataset.state,
      section: currentSectionIdx + 1,
      scrollY: window.scrollY,
      maxScroll: document.documentElement.scrollHeight - window.innerHeight,
      camPaths: sections.map((s) => Number(s.rig.state.camPath.toFixed(4))),
      transitions: [
        Number(t12.progress.toFixed(4)),
        Number(t23.progress.toFixed(4)),
        Number(t34.progress.toFixed(4)),
      ],
      soundOn,
      menuOpen,
      isSoftwareGl,
    }),
    jumpToRatio: (ratio) => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const y = Math.round(clamp(ratio, 0, 1) * max);
      window.scrollTo(0, y);
      lenis.scrollTo(y, { immediate: true, force: true });
      ScrollTrigger.update();
      // Flush scrubbed ScrollTrigger tweens immediately for deterministic inspection
      ScrollTrigger.getAll().forEach((st) => {
        const tween = st.getTween();
        if (tween) tween.progress(1);
        else if (st.animation) st.animation.progress(st.progress);
      });
      renderFrame(performance.now());
    },
  };
}

boot().catch((err) => {
  console.error('Northline Migration init failed:', err);
  document.body.dataset.state = 'error';
  loaderPct.textContent = '!';
});
