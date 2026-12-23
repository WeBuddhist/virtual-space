import * as THREE from 'three';
import { picture } from './stone';

// Everything farther than 100 m (the town, the hills, the outer trees) is one painted strip all
// the way round, rendered from the Blender model by day and at dusk; the site's sky shows above.

const EYE = new THREE.Vector3(8, 9, 0), R = 420, LOW = -6, HIGH = 12;

export async function backdrop(root: THREE.Object3D, _small: boolean) {
  const night = { value: 0 };
  for (const half of [0, 1]) {
    const [day, dusk] = await Promise.all([picture(`day-${half}`, true, false, true), picture(`dusk-${half}`, true, false, true)]);
    const n = 48, pos: number[] = [], uv: number[] = [], ix: number[] = [];
    for (let i = 0; i <= n; i++) {
      // the strip's middle looks east; to the right of it is south (+z)
      const a = ((half + i / n) / 2 - 0.5) * Math.PI * 2;
      for (const [e, v] of [[LOW, 1], [HIGH, 0]]) {
        pos.push(EYE.x + Math.cos(a) * R, EYE.y + Math.tan((e * Math.PI) / 180) * R, EYE.z + Math.sin(a) * R);
        uv.push(i / n, v);
      }
      if (i < n) ix.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(ix);
    const m = new THREE.ShaderMaterial({
      uniforms: { day: { value: day.tex }, dusk: { value: dusk.tex }, night },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform sampler2D day, dusk; uniform float night; varying vec2 vUv;
        void main() {
          vec4 a = texture2D(day, vUv), b = texture2D(dusk, vUv);
          vec4 c = mix(a, vec4(b.rgb * 0.8, b.a), night);
          gl_FragColor = vec4(c.rgb * 1.25, c.a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(g, m);
    mesh.renderOrder = -5;
    mesh.frustumCulled = true;
    mesh.name = 'backdrop';
    root.add(mesh);
  }
  return night;
}
