import { Inspector } from "three/examples/jsm/inspector/Inspector.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { gaussianBlur } from "three/addons/tsl/display/GaussianBlurNode.js";
import {
  Fn,
  texture,
  vec3,
  pass,
  color,
  uint,
  screenUV,
  instancedArray,
  positionWorld,
  positionLocal,
  time,
  uniform,
  vec2,
  hash,
  instanceIndex,
  If,
} from "three/tsl";

// for pixelation
import { pixelationPass } from "three/examples/jsm/tsl/display/PixelationPassNode.js";

import * as THREE from "three/webgpu";

let camera, scene, renderer;
let controls;
let computeParticles;
let renderPipeline;

let collisionCamera, collisionPosRT, collisionPosMaterial;

let scenePassPixel;

init();

async function init() {
  const { innerWidth, innerHeight } = window;

  camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.1, 100);
  camera.position.set(20, 2, 20);
  camera.layers.enable(2);
  camera.lookAt(0, 40, 0);

  scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x0f3c37, 5, 40);

  const dirLight = new THREE.DirectionalLight(0xf9ff9b, 9);
  dirLight.position.set(10, 10, 0);
  scene.add(dirLight);

  scene.add(new THREE.HemisphereLight(0x0f3c37, 0x080d10, 100));

  //

  collisionCamera = new THREE.OrthographicCamera(-50, 50, 50, -50, 0.1, 50);
  collisionCamera.position.y = 50;
  collisionCamera.lookAt(0, 0, 0);
  collisionCamera.layers.enable(1);

  collisionPosRT = new THREE.RenderTarget(1024, 1024);
  collisionPosRT.texture.format = THREE.RedFormat;
  collisionPosRT.texture.type = THREE.HalfFloatType;
  collisionPosRT.texture.magFilter = THREE.NearestFilter;
  collisionPosRT.texture.minFilter = THREE.NearestFilter;
  collisionPosRT.texture.generateMipmaps = false;

  collisionPosMaterial = new THREE.MeshBasicNodeMaterial();
  collisionPosMaterial.blending = THREE.NoBlending;
  collisionPosMaterial.fog = false;
  collisionPosMaterial.toneMapped = false;
  collisionPosMaterial.colorNode = positionWorld.y;

  //

  // tree
  function tree(count = 8) {
    const coneMaterial = new THREE.MeshStandardNodeMaterial({
      color: 0x0d492c,
      roughness: 0.6,
      metalness: 0,
    });

    const object = new THREE.Group();

    for (let i = 0; i < count; i++) {
      const radius = 1 + i;

      const coneGeometry = new THREE.ConeGeometry(
        radius * 0.95,
        radius * 1.25,
        32,
      );

      const cone = new THREE.Mesh(coneGeometry, coneMaterial);
      cone.position.y = (count - i) * 1.5 + count * 0.6;
      object.add(cone);
    }

    const geometry = new THREE.CylinderGeometry(1, 1, count, 32);
    const cone = new THREE.Mesh(geometry, coneMaterial);
    cone.position.y = count / 2;
    object.add(cone);

    return object;
  }

  const starTree = new THREE.Mesh(
    new THREE.IcosahedronGeometry(1, 0),
    new THREE.MeshBasicMaterial({
      color: 0xfcfb9e,
    }),
  );

  starTree.name = "Star Pass";
  starTree.position.y = 18;
  scene.add(tree());
  scene.add(starTree);

  //   const teapotTree = new THREE.Mesh(
  //     new TeapotGeometry(0.5, 18),
  //     new THREE.MeshBasicNodeMaterial({
  //       color: 0xfcfb9e,
  //     }),
  //   );

  //   teapotTree.name = "Teapot Pass";
  //   teapotTree.position.y = 18;

  //   scene.add(tree());
  //   scene.add(teapotTree);

  //

  scene.backgroundNode = screenUV
    .distance(0.5)
    .mul(2)
    .mix(color(0x0f4140), color(0x060a0d));

  //

  renderer = new THREE.WebGPURenderer();
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.setPixelRatio(window.devicePixelRatio);
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setClearColor(0x000000);
  renderer.setAnimationLoop(animate);
  renderer.inspector = new Inspector();
  document.body.appendChild(renderer.domElement);

  await renderer.init();

  //

  controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 10, 0);
  controls.minDistance = 10;
  controls.maxDistance = 35;
  controls.maxPolarAngle = Math.PI / 1.7;
  controls.autoRotate = true;
  controls.autoRotateSpeed = -5;
  controls.update();

  // post processing

  const scenePass = pixelationPass(
    scene,
    camera,
    6,
    uniform(0.3),
    uniform(0.4),
  );
  const scenePassColor = scenePass.getTextureNode();
  const vignette = screenUV.distance(0.5).mul(1.35).clamp().oneMinus();

  const starTreePass = pass(starTree, camera).getTextureNode();
  const starTreePassBlurred = gaussianBlur(starTreePass, vec2(1), 6);
  starTreePassBlurred.resolutionScale = 0.2;

  const scenePassColorBlurred = gaussianBlur(scenePassColor);
  scenePassColorBlurred.resolutionScale = 0.5;
  scenePassColorBlurred.directionNode = vec2(1);

  // compose

  let totalPass = scenePass.toInspector("Scene");
  totalPass = totalPass.add(scenePassColorBlurred.mul(0.1));
  totalPass = totalPass.mul(vignette);
  totalPass = totalPass.add(
    starTreePass.mul(10).add(starTreePassBlurred).toInspector("Star Blur"),
  );

  renderPipeline = new THREE.RenderPipeline(renderer);
  renderPipeline.outputNode = totalPass;

  //

  //   renderer.compute(computeInit)

  //

  window.addEventListener("resize", onWindowResize);
}

function onWindowResize() {
  const { innerWidth, innerHeight } = window;

  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();

  renderer.setSize(innerWidth, innerHeight);
}

function animate() {
  controls.update();

  // position

  scene.name = "Collider Position";
  scene.overrideMaterial = collisionPosMaterial;
  renderer.setRenderTarget(collisionPosRT);
  renderer.render(scene, collisionCamera);

  // compute

  //   renderer.compute(computeParticles);

  // result

  scene.name = "Scene";
  scene.overrideMaterial = null;
  renderer.setRenderTarget(null);

  renderPipeline.render();
}
