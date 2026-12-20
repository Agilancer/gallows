// Entry for lib/vendor.js, the one bundled file in the repo. Rebuild it with `npm run vendor` after updating three or cannon-es.
export * from 'three';
export { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
export { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
export * as CANNON from 'cannon-es';
export { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
