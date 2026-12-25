import { Inspector } from "three/examples/jsm/inspector/Inspector.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { uniform, positionLocal } from "three/tsl";
import { MeshSurfaceSampler } from "three/addons/math/MeshSurfaceSampler.js";

// for pixelation
import { pixelationPass } from "three/examples/jsm/tsl/display/PixelationPassNode.js";

import * as THREE from "three/webgpu";

// loading external model
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

// outline
import { outline } from "three/addons/tsl/display/OutlineNode.js";

// asset imports
import musicUrl from "./assets/background_music.mp3";
import gramophoneModel from "./assets/gramophone_low_poly.glb?url";
import musicNoteModel from "./assets/music_note.glb?url";
import giftsModel from "./assets/gifts.glb?url";

let camera, scene, renderer;
let controls;
let renderPipeline;

// snow settings
let snowflakes = [];
const SNOW_COUNT = 1000;
const SNOW_AREA = 6;
const SNOW_HEIGHT = 4;

// gramophone outline
let gramophone, outlinePass;

// ornament
const ornamentGeometry = new THREE.SphereGeometry(0.35, 8, 8);
const ornamentMaterial = new THREE.MeshPhongMaterial({ shininess: 80 });
const ornamentColors = [0xd7263d, 0xf4c430, 0x3a86ff, 0xffffff];

//
let music;
const notes = [];
const noteOrigin = new THREE.Vector3();
const timer = new THREE.Timer();
let spawnDelay = 0;

const NOTE_LIFE = 2.5;
const NOTE_INTERVAL = 0.5;

class PickHelper {
  constructor() {
    this.raycaster = new THREE.Raycaster();
  }

  pick(position, scene, camera, target) {
    if (!target) return false;

    this.raycaster.setFromCamera(position, camera);
    const hit = this.raycaster
      .intersectObjects(scene.children)
      .find(({ object }) => !snowflakes.includes(object));

    let object = hit?.object;
    while (object && object !== target) object = object.parent;
    return object === target;
  }
}

const pickHelper = new PickHelper();
const pickPosition = new THREE.Vector2(-100000, -100000);

function setPickPosition(event) {
  const rect = renderer.domElement.getBoundingClientRect();
  pickPosition.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  pickPosition.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
}

function clearPickPosition() {
  pickPosition.set(-100000, -100000);
}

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
  scene.fog = new THREE.Fog(0x151729, 2.2, 5);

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

  const directionalLight = new THREE.DirectionalLight(0xf9ff9b, 9);
  directionalLight.position.set(10, 10, 0);
  directionalLight.castShadow = true;
  directionalLight.shadow.mapSize.set(2048, 2048);
  scene.add(directionalLight);

  scene.add(new THREE.HemisphereLight(0x0f3c37, 0x080d10, 100));

  // old lighting
  // scene.add(new THREE.AmbientLight(0x757f8e, 5));

  // const directionalLight = new THREE.DirectionalLight(0xfffecd, 1.5);
  // directionalLight.position.set(100, 100, 100);
  // directionalLight.castShadow = true;
  // directionalLight.shadow.mapSize.set(2048, 2048);
  // scene.add(directionalLight);

  // const spotLight = new THREE.SpotLight(
  //   0xffc100,
  //   10,
  //   10,
  //   Math.PI / 16,
  //   0.02,
  //   2,
  // );
  // spotLight.position.set(2, 2, 0);
  // const target = spotLight.target;
  // scene.add(target);
  // target.position.set(0, 0, 0);
  // spotLight.castShadow = true;
  // scene.add(spotLight);

  // models setup
  // floor

  const planeGeometry = new THREE.CircleGeometry(5, 16);
  const planeMaterial = new THREE.MeshStandardNodeMaterial({
    color: 0x0c1e1e,
    roughness: 0.5,
    transparent: true,
  });
  planeMaterial.opacityNode = positionLocal.xy
    .mul(0.2)
    .length()
    .saturate()
    .oneMinus();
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
      decorate(cone, Math.round(radius * radius * 0.8));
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

  // gramophone
  const loader = new GLTFLoader();

  loader.load(
    gramophoneModel,
    function (gltf) {
      gramophone = gltf.scene;

      gramophone.traverse((child) => {
        if (child.isMesh) {
          child.castShadow = true;
        }
      });

      gramophone.scale.setScalar(0.35);
      gramophone.position.set(1, 0, 0.4);
      gramophone.rotation.y = -Math.PI / 4;

      scene.add(gramophone);

      const box = new THREE.Box3().setFromObject(gramophone);
      box.getCenter(noteOrigin);
      noteOrigin.y = box.max.y;
    },
    undefined,
    function (error) {
      console.error();
    },
  );

  // music note model
  loader.load(
    musicNoteModel,
    function (gltf) {
      const model = gltf.scene;

      const size = new THREE.Box3()
        .setFromObject(model)
        .getSize(new THREE.Vector3());
      model.scale.multiplyScalar(0.15 / Math.max(size.x, size.y, size.z));

      const center = new THREE.Box3()
        .setFromObject(model)
        .getCenter(new THREE.Vector3());
      model.position.sub(center);

      const material = new THREE.MeshBasicMaterial({ color: 0xffe08a });
      model.traverse((child) => {
        if (child.isMesh) child.material = material;
        child.raycast = () => {};
      });

      for (let i = 0; i < 6; i++) {
        const note = new THREE.Group();
        note.add(model.clone());
        note.visible = false;
        scene.add(note);
        notes.push(note);
      }
    },
    undefined,
    function (error) {
      console.error(error);
    },
  );

  // gift model
  loader.load(
    giftsModel,
    function (gltf) {
      addGifts(gltf.scene);
    },
    undefined,
    function (error) {
      console.error(error);
    },
  );

  //

  // background music setup
  music = new Audio(musicUrl);
  music.loop = true;
  music.volume = 0.1;
  window.addEventListener("click", () => music.play(), { once: true });

  // render setup

  renderer = new THREE.WebGPURenderer();
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.setSize(window.innerWidth, window.innerHeight);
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
  const scenePass = pixelationPass(
    scene,
    camera,
    6,
    uniform(0.3),
    uniform(0.4),
  );

  outlinePass = outline(scene, camera, {
    selectedObjects: [],
    edgeThickness: uniform(1),
    edgeGlow: uniform(0),
  });

  const { visibleEdge, hiddenEdge } = outlinePass;
  const outlineColor = visibleEdge
    .add(hiddenEdge)
    .mul(uniform(new THREE.Color(0xffffff)))
    .mul(uniform(3)); // strength

  renderPipeline = new THREE.RenderPipeline(renderer);
  renderPipeline.outputNode = scenePass.add(outlineColor);

  const canvas = renderer.domElement;
  let downX = 0;
  let downY = 0;

  canvas.addEventListener("pointermove", setPickPosition);
  canvas.addEventListener("pointerleave", clearPickPosition);
  canvas.addEventListener("pointerdown", (event) => {
    downX = event.clientX;
    downY = event.clientY;
  });

  canvas.addEventListener("click", (event) => {
    // ignore camera drags
    if (Math.hypot(event.clientX - downX, event.clientY - downY) > 5) return;

    setPickPosition(event);
    if (!pickHelper.pick(pickPosition, scene, camera, gramophone)) return;

    if (music.paused) music.play();
    else music.pause();
  });

  window.addEventListener("resize", onWindowResize);
  renderer.setAnimationLoop(animate);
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
  snowflakes.forEach((snowflake) => {
    snowflake.position.y -= snowflake.userData.speed;

    // reset position when snowflake goes out of bounds
    if (snowflake.position.y < 0) {
      snowflake.position.y = 4;
      snowflake.position.x = (Math.random() - 0.5) * 6;
      snowflake.position.z = (Math.random() - 0.5) * 6;
    }
  });

  controls.update();

  const isHovered = pickHelper.pick(pickPosition, scene, camera, gramophone);
  outlinePass.selectedObjects = isHovered ? [gramophone] : [];
  renderer.domElement.style.cursor = isHovered ? "pointer" : "default";

  timer.update();
  updateNotes(timer.getDelta());

  renderPipeline.render();
}

// helper functions
function createSnow() {
  const geometry = new THREE.SphereGeometry(0.5, 6, 6);

  for (let i = 0; i < 200; i++) {
    const material = new THREE.MeshBasicMaterial({
      // color: Math.random() * 0xffffff,
      color: 0xffffff,
    });
    const snowflake = new THREE.Mesh(geometry, material);

    snowflake.position.set(
      (Math.random() - 0.5) * 6,
      Math.random() * 4,
      (Math.random() - 0.5) * 6,
    );
    snowflake.scale.setScalar(Math.random() * 0.05 + 0.02);
    snowflake.userData.speed = Math.random() * 0.007 + 0.003;

    scene.add(snowflake);
    snowflakes.push(snowflake);
  }

  // old snow
  // const rand = (n) => hash(instanceIndex.add(n * SNOW_COUNT));

  // const x = rand(1).sub(0.5).mul(SNOW_AREA);
  // const z = rand(2).sub(0.5).mul(SNOW_AREA);
  // const speed = rand(3).mul(0.42).add(0.18); // units per second
  // // mod() wraps the flake back to the top
  // const y = mod(rand(4).mul(SNOW_HEIGHT).sub(time.mul(speed)), SNOW_HEIGHT);

  // const material = new THREE.MeshBasicNodeMaterial();
  // // material.colorNode = vec3(rand(5), rand(6), rand(7));
  // material.colorNode = 0xffffff;
  // material.positionNode = positionLocal
  //   .mul(rand(8).add(0.5))
  //   .add(vec3(x, y, z));

  // const snow = new THREE.Mesh(new THREE.SphereGeometry(0.025, 5, 5), material);
  // snow.count = SNOW_COUNT;
  // snow.frustumCulled = false;
  // scene.add(snow);
}

function updateNotes(delta) {
  spawnDelay -= delta;

  if (music && !music.paused && spawnDelay <= 0) {
    const note = notes.find((n) => !n.visible);
    if (note) {
      note.visible = true;
      note.userData.age = 0;
      note.scale.setScalar(0);
      spawnDelay = NOTE_INTERVAL;
    }
  }

  for (const note of notes) {
    if (!note.visible) continue;

    note.userData.age += delta;
    const age = note.userData.age;
    const t = age / NOTE_LIFE;

    if (t >= 1) {
      note.visible = false;
      continue;
    }

    note.position.copy(noteOrigin);
    note.position.x += Math.sin(age * 3) * 0.1; // sway
    note.position.y += t * 0.7; // rise
    note.rotation.y = age * 2; // spin
    note.scale.setScalar(Math.sin(t * Math.PI)); // grow, then shrink
  }
}

function decorate(cone, count) {
  const sampler = new MeshSurfaceSampler(cone).build();
  const ornaments = new THREE.InstancedMesh(
    ornamentGeometry,
    ornamentMaterial,
    count,
  );

  const position = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const matrix = new THREE.Matrix4();
  const color = new THREE.Color();

  for (let i = 0; i < count; i++) {
    do {
      sampler.sample(position, normal);
    } while (normal.y < -0.9);

    position.addScaledVector(normal, 0.2);
    matrix.makeTranslation(position.x, position.y, position.z);
    ornaments.setMatrixAt(i, matrix);
    ornaments.setColorAt(
      i,
      color.set(ornamentColors[i % ornamentColors.length]),
    );
  }

  cone.add(ornaments);
}

function addGifts(model, count = 10) {
  const size = new THREE.Box3()
    .setFromObject(model)
    .getSize(new THREE.Vector3());
  model.scale.multiplyScalar(1 / Math.max(size.x, size.y, size.z));
  const box = new THREE.Box3().setFromObject(model);
  const center = box.getCenter(new THREE.Vector3());
  model.position.sub(new THREE.Vector3(center.x, box.min.y, center.z));

  for (let i = 0; i < count; i++) {
    const copy = model.clone();

    copy.traverse((child) => {
      if (!child.isMesh) return;
      child.material = child.material.clone();
      child.material.color.setHSL(Math.random(), 0.7, 0.5);
      child.castShadow = true;
      // child.receiveShadow = true;
    });

    const gift = new THREE.Group();
    gift.add(copy);

    const angle = ((i + Math.random() * 0.5) / count) * Math.PI * 2;
    const distance = THREE.MathUtils.randFloat(0.8, 1);
    gift.position.set(
      Math.cos(angle) * distance,
      0,
      Math.sin(angle) * distance,
    );

    gift.scale.setScalar(THREE.MathUtils.randFloat(0.15, 0.35));
    gift.rotation.set(
      THREE.MathUtils.randFloatSpread(0), // tilt
      Math.random() * Math.PI * 2, // turn
      THREE.MathUtils.randFloatSpread(0), // tilt
    );

    scene.add(gift);
  }
}
