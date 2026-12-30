import {
  BoxGeometry, BufferGeometry, CircleGeometry, Color, CylinderGeometry, DynamicDrawUsage, ExtrudeGeometry, Float32BufferAttribute, InstancedMesh,
  type Material, Mesh, MeshPhysicalMaterial, PlaneGeometry, ShaderMaterial, Shape, Vector2, Vector4,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { RINGS } from "./layout";

const painted = (g: BufferGeometry, shade: number) => {
  const flat = g.index ? g.toNonIndexed() : g;
  flat.setAttribute("color", new Float32BufferAttribute(new Float32Array(flat.attributes.position.count * 3).fill(shade), 3));
  flat.deleteAttribute("uv");
  flat.clearGroups();
  return flat;
};

/** A speech bubble, a little fat, with two lines of writing. Its tail is at the left, or at the right for mine. */
export function bubble(mine: boolean, lines = true) {
  const s = new Shape();
  const [w, h, r] = [0.8, 0.52, 0.36];
  s.moveTo(-w + r, h);
  s.lineTo(w - r, h);
  s.quadraticCurveTo(w, h, w, h - r);
  s.lineTo(w, -h + r);
  s.quadraticCurveTo(w, -h, w - r, -h);
  s.lineTo(-w + 0.52, -h);
  s.quadraticCurveTo(-w + 0.3, -h - 0.3, -w - 0.06, -h - 0.36);
  s.quadraticCurveTo(-w + 0.08, -h - 0.08, -w, -h + r);
  s.lineTo(-w, h - r);
  s.quadraticCurveTo(-w, h, -w + r, h);
  const body = new ExtrudeGeometry(s, { depth: 0.22, bevelSize: 0.1, bevelThickness: 0.1, bevelSegments: 5, curveSegments: 12 });
  body.translate(0, 0, -0.11);
  const parts = [painted(body, 1)];
  if (lines) for (const [x, y, long] of [[-0.02, 0.17, 0.96], [-0.18, -0.15, 0.64]]) {
    const bar = new BoxGeometry(long, 0.13, 0.05);
    bar.translate(x, y, 0.22);
    parts.push(painted(bar, 0.42));
  }
  const all = mergeGeometries(parts);
  if (mine) {
    all.scale(-1, 1, 1);
    // Mirrored triangles face the wrong way until two corners change places.
    for (const name of ["position", "normal", "color"]) {
      const { array } = all.attributes[name];
      for (let i = 0; i < array.length; i += 9) for (let k = 0; k < 3; k++) [array[i + 3 + k], array[i + 6 + k]] = [array[i + 6 + k], array[i + 3 + k]];
    }
  }
  return all;
}

/** Glossy, and glowing in its own color by night. */
export function glossy() {
  const glow = { value: 0 };
  const material = new MeshPhysicalMaterial({ vertexColors: true, roughness: 0.32, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.18, envMapIntensity: 0.75 });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.glow = glow;
    shader.fragmentShader = shader.fragmentShader.replace("void main() {", "uniform float glow;\nvoid main() {")
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor.rgb * glow;");
  };
  return { material, glow };
}

export function many(geometry: BufferGeometry, material: Material, count: number) {
  const mesh = new InstancedMesh(geometry, material, count);
  mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  for (let i = 0; i < count; i++) mesh.setColorAt(i, new Color(1, 1, 1));
  mesh.frustumCulled = false;
  mesh.count = 0;
  return mesh;
}

const flat = (g: BufferGeometry) => g.rotateX(-Math.PI / 2);
export const stem = () => new CylinderGeometry(0.014, 0.014, 1, 5).translate(0, 0.5, 0);
export const disc = () => flat(new CircleGeometry(1, 28));

/** The light or shadow under each bubble. */
export const poolMaterial = () => new ShaderMaterial({
  transparent: true, depthWrite: false, uniforms: { strength: { value: 1 } },
  vertexShader: "varying vec2 at; varying vec3 tint; void main(){ at = position.xz; tint = instanceColor; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.); }",
  fragmentShader: "varying vec2 at; varying vec3 tint; uniform float strength; void main(){ float d = 1. - min(1., length(at)); gl_FragColor = vec4(tint, d * d * strength); }",
});

/** The dial: a ring for each distance in time, the sweep, and pings that run outwards. Colors are those of the screen. */
export function dial() {
  const uniforms = {
    paper: { value: new Color() }, ink: { value: new Color() }, signal: { value: new Color() }, night: { value: 1 },
    sweep: { value: 0 }, sweeping: { value: 0 }, seen: { value: 60 },
    pings: { value: [0, 1, 2, 3].map(() => new Vector4(0, 0, 0, 0)) }, pointer: { value: new Vector2(99, 99) },
  };
  const material = new ShaderMaterial({
    uniforms, depthWrite: false,
    vertexShader: "varying vec2 at; varying vec3 eye; void main(){ at = position.xz; vec4 p = modelViewMatrix * vec4(position, 1.); eye = p.xyz; gl_Position = projectionMatrix * p; }",
    fragmentShader: `
varying vec2 at; varying vec3 eye;
uniform vec3 paper, ink, signal; uniform float night, sweep, sweeping, seen; uniform vec4 pings[4]; uniform vec2 pointer;
float line(float d, float wide){ float w = fwidth(d); return 1. - smoothstep(wide * .5, wide * .5 + w * 1.4, abs(d)); }
void main(){
  float far = length(eye), r = length(at), a = atan(at.y, at.x);
  float ink_ = 0., glow = 0.;
  ${RINGS.map(({ radius }) => `ink_ += line(r - ${radius.toFixed(1)}, .05) * .95;`).join(" ")}
  ink_ += line(mod(r + .75, 1.5) - .75, .012) * .16 * step(r, 21.);
  float ticks = abs(fract(a / 6.28318 * 72.) - .5) * 6.28318 * r / 72.;
  ${RINGS.map(({ radius }) => `ink_ += (1. - smoothstep(.015, .015 + fwidth(at.x) * 1.5, r * 3.14159 / 72. - ticks)) * step(abs(r - ${(radius - 0.16).toFixed(2)}), .13) * .4;`).join(" ")}
  float inside = 1. - smoothstep(13.4, 14., r);
  glow += inside * mix(.012, .035, night) + exp(-r * r * .09) * mix(.05, .16, night);
  float behind = mod(sweep - a, 6.28318);
  glow += sweeping * step(r, 21.) * (exp(-behind * 2.6) * mix(.16, .3, night) + exp(-behind * r * 9.) * .5);
  for (int i = 0; i < 4; i++) { if (pings[i].w <= 0.) continue; float d = length(at - pings[i].xy) - pings[i].z; glow += pings[i].w * (exp(-d * d * 9.) * .55 + step(d, 0.) * exp(d * .8) * .12); }
  vec2 dots = abs(fract(at * 1.) - .5); float near = exp(-dot(at - pointer, at - pointer) * .22);
  glow += near * (1. - smoothstep(.03, .03 + fwidth(at.x) * 1.5, length(dots))) * .7;
  vec3 c = mix(paper, ink, clamp(ink_, 0., 1.) * mix(.62, .6, night));
  c = mix(c, signal, clamp(glow, 0., .9));
  gl_FragColor = vec4(mix(c, paper, smoothstep(seen * .45, seen, far)), 1.);
}`,
  });
  const mesh = new Mesh(flat(new PlaneGeometry(160, 160)), material);
  mesh.renderOrder = -2;
  return { mesh, uniforms };
}
