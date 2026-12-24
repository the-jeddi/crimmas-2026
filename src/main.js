import { Inspector } from "three/examples/jsm/inspector/Inspector.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import {
  uniform,
  hash,
  instanceIndex,
  mod,
  positionLocal,
  time,
  vec3,
} from "three/tsl";

// for pixelation
import { pixelationPass } from "three/examples/jsm/tsl/display/PixelationPassNode.js";

import * as THREE from "three/webgpu";

let camera, scene, renderer;
let controls;
let renderPipeline;

let snowflakes = [];

// snow settings
const SNOW_COUNT = 1000;
const SNOW_AREA = 6;
const SNOW_HEIGHT = 4;

init();

async function init() {
  const aspectRatio = window.innerWidth / window.innerHeight;

  // camera setup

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

  //  for snow particles

  createSnow();

  // const textureLoader = new THREE.TextureLoader();
  // const snowflakeTexture = textureLoader.load(
  //   "https://raw.githubusercontent.com/mickaellherminez/img/main/codepen/snowflake.png",
  // );

  // const snowflakeMaterial = new THREE.SpriteMaterial({
  //   map: snowflakeTexture,
  //   opacity: 0.9,
  //   transparent: true,
  //   depthWrite: false,
  // });

  // for (let i = 0; i < 200; i++) {
  //   const snowflake = new THREE.Sprite(snowflakeMaterial.clone());

  //   // randomize color
  //   const randomColor = Math.random() * 0xffffff;
  //   snowflake.material.color.setHex(randomColor);

  //   // randomize position
  //   snowflake.position.set(
  //     (Math.random() - 0.5) * 6, // x
  //     Math.random() * 4, // y
  //     (Math.random() - 0.5) * 6, // z
  //   );

  //   // randomize scale
  //   snowflake.scale.setScalar(Math.random() * 0.1 + 0.05);

  //   // store random speed
  //   snowflake.userData.speed = Math.random() * 0.007 + 0.003;

  //   scene.add(snowflake);
  //   snowflakes.push(snowflake);
  // }

  // lights setup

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

  // models setup
  // floor

  const planeGeometry = new THREE.CircleGeometry(5, 16);
  const planeMaterial = new THREE.MeshPhongMaterial({ color: 0xfffafa });
  const planeMesh = new THREE.Mesh(planeGeometry, planeMaterial);
  planeMesh.receiveShadow = true;
  planeMesh.rotation.x = -Math.PI / 2;
  scene.add(planeMesh);

  // tree function and objects

  function tree(count = 8) {
    const coneMaterial = new THREE.MeshPhongMaterial({
      //   map: texChecker2,
      color: 0x0d492c,
      //   wireframe: true,
    });
    const logMaterial = new THREE.MeshPhongMaterial({
      color: 0xa67648,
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
    new THREE.MeshPhongMaterial({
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

  //

  // render setup

  renderer = new THREE.WebGPURenderer();
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setAnimationLoop(animate);
  renderer.inspector = new Inspector();
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.BasicShadowMap;
  document.body.appendChild(renderer.domElement);

  await renderer.init();

  // controls setup

  controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 1, 0);

  controls.minPolarAngle = 1; // min vertical orbit
  controls.maxPolarAngle = 1.4; // max vertical orbit
  controls.minZoom = 0.8;
  controls.maxZoom = 3;
  controls.enablePan = false;

  // TODO: put into settings
  controls.autoRotate = true;
  controls.autoRotateSpeed = -2;
  controls.enableDamping = true;
  controls.update();

  // post processing setup
  const scenePass = pixelationPass(scene, camera, 6, uniform(0.3), uniform(1));

  renderPipeline = new THREE.RenderPipeline(renderer);
  renderPipeline.outputNode = scenePass;

  window.addEventListener("resize", onWindowResize);
}

// event handlers and update loops

function onWindowResize() {
  const aspectRatio = window.innerWidth / window.innerHeight;
  camera.left = -aspectRatio;
  camera.right = aspectRatio;
  camera.updateProjectionMatrix();

  renderer.setSize(window.innerWidth, window.innerHeight);
  controls.update();
}

function animate() {
  // snowflakes.forEach((snowflake) => {
  //   snowflake.position.y -= snowflake.userData.speed;

  //   // reset position when snowflake goes out of bounds
  //   if (snowflake.position.y < 0) {
  //     snowflake.position.y = 4;
  //     snowflake.position.x = (Math.random() - 0.5) * 6;
  //     snowflake.position.z = (Math.random() - 0.5) * 6;
  //   }
  // });

  controls.update();
  renderPipeline.render();
}

// helper functions
function createSnow() {
  const rand = (n) => hash(instanceIndex.add(n * SNOW_COUNT));

  const x = rand(1).sub(0.5).mul(SNOW_AREA);
  const z = rand(2).sub(0.5).mul(SNOW_AREA);
  const speed = rand(3).mul(0.42).add(0.18); // units per second
  // mod() wraps the flake back to the top
  const y = mod(rand(4).mul(SNOW_HEIGHT).sub(time.mul(speed)), SNOW_HEIGHT);

  const material = new THREE.MeshBasicNodeMaterial();
  // material.colorNode = vec3(rand(5), rand(6), rand(7));
  material.colorNode = 0xffffff;
  material.positionNode = positionLocal
    .mul(rand(8).add(0.5))
    .add(vec3(x, y, z));

  const snow = new THREE.Mesh(new THREE.SphereGeometry(0.025, 5, 5), material);
  snow.count = SNOW_COUNT;
  snow.frustumCulled = false;
  scene.add(snow);
}
