import { Inspector } from "three/examples/jsm/inspector/Inspector.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { uniform } from "three/tsl";

// for pixelation
import { pixelationPass } from "three/examples/jsm/tsl/display/PixelationPassNode.js";

import * as THREE from "three/webgpu";

let camera, scene, renderer;
let controls;
let renderPipeline;

init();

async function init() {
  const aspectRatio = window.innerWidth / window.innerHeight;

  // camera

  camera = new THREE.OrthographicCamera(
    -aspectRatio,
    aspectRatio,
    1,
    -1,
    0.1,
    10,
  );
  camera.position.y = 2 * Math.tan(Math.PI / 6);
  camera.position.z = 2;
  camera.zoom = 0.75;
  camera.updateProjectionMatrix();

  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x151729);

  // textures

  // const loader = new THREE.TextureLoader();
  // const texChecker = pixelTexture(
  //   loader.load("src/assets/crimmas-tree-texture.jpg"),
  // );
  // const texChecker2 = pixelTexture(
  //   loader.load("src/assets/crimmas-tree-texture.jpg"),
  // );
  // texChecker.repeat.set(3, 3);
  // texChecker2.repeat.set(1.5, 1.5);

  // lights

  scene.add(new THREE.AmbientLight(0x757f8e, 5));

  const directionalLight = new THREE.DirectionalLight(0xfffecd, 1.5);
  directionalLight.position.set(100, 100, 100);
  directionalLight.castShadow = true;
  directionalLight.shadow.mapSize.set(2048, 2048);
  scene.add(directionalLight);

  const spotLight = new THREE.SpotLight(
    0xffc100,
    10,
    10,
    Math.PI / 16,
    0.02,
    2,
  );
  spotLight.position.set(2, 2, 0);
  const target = spotLight.target;
  scene.add(target);
  target.position.set(0, 0, 0);
  spotLight.castShadow = true;
  scene.add(spotLight);

  // models

  // tree

  function tree(count = 8) {
    const coneMaterial = new THREE.MeshPhongMaterial({
      //   map: texChecker2,
      color: 0x0d492c,
      roughness: 0.6,
      metalness: 0,
      //   wireframe: true,
    });
    const logMaterial = new THREE.MeshPhongMaterial({
      color: 0xa67648,
      roughness: 0.6,
      metalness: 0,
      //   wireframe: true,
    });

    const object = new THREE.Group();

    for (let i = 0; i < count; i++) {
      const radius = 1 + i;

      const coneGeometry = new THREE.ConeGeometry(
        radius * 0.95,
        radius * 1.25,
        6,
      );

      const cone = new THREE.Mesh(coneGeometry, coneMaterial);
      cone.castShadow = true;
      cone.receiveShadow = true;
      cone.position.y = (count - i) * 1.5 + count * 0.6;
      object.add(cone);
    }

    const geometry = new THREE.CylinderGeometry(1, 1, count, 32);
    const cone = new THREE.Mesh(geometry, logMaterial);
    cone.position.y = count / 2;
    object.add(cone);

    return object;
  }

  const starTree = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.5),
    new THREE.MeshBasicMaterial({
      color: 0xfcfb9e,
      emissive: 0x4f7e8b,
      shininess: 10,
      specular: 0xffffff,
    }),
  );

  starTree.name = "Star Pass";

  const christmasTree = tree();
  christmasTree.scale.setScalar(0.1);
  scene.add(christmasTree);
  starTree.scale.setScalar(0.1);
  starTree.position.y = 1.8;
  scene.add(starTree);

  // floor

  const planeSideLength = 2;
  const planeMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(planeSideLength, planeSideLength),
    new THREE.MeshPhongMaterial(),
  );
  planeMesh.receiveShadow = true;
  planeMesh.rotation.x = -Math.PI / 2;
  scene.add(planeMesh);

  //

  // render

  renderer = new THREE.WebGPURenderer();
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setAnimationLoop(animate);
  renderer.inspector = new Inspector();
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.BasicShadowMap;
  document.body.appendChild(renderer.domElement);

  await renderer.init();

  // controls

  controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 0.7, 0);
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

  renderPipeline = new THREE.RenderPipeline(renderer);
  renderPipeline.outputNode = scenePass;

  window.addEventListener("resize", onWindowResize);
}

function onWindowResize() {
  const aspectRatio = window.innerWidth / window.innerHeight;
  camera.left = -aspectRatio;
  camera.right = aspectRatio;
  camera.updateProjectionMatrix();

  renderer.setSize(window.innerWidth, window.innerHeight);
}

function animate() {
  controls.update();
  renderPipeline.render();
}

// helper functions

// function pixelTexture(texture) {
//   texture.minFilter = THREE.NearestFilter;
//   texture.magFilter = THREE.NearestFilter;
//   texture.generateMipmaps = false;
//   texture.wrapS = THREE.RepeatWrapping;
//   texture.wrapT = THREE.RepeatWrapping;
//   texture.colorSpace = THREE.SRGBColorSpace;
//   return texture;
// }
