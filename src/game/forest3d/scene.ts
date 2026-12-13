// The 3D forest. three.js is imported only here, and this module is loaded lazily (see Forest3D.tsx), so people who never
// open the Forest tab never download it. Trees and plants are drawn with GPU instancing: a few draw calls in total,
// however many trees there are.
import {
  AmbientLight, BufferGeometry, CircleGeometry, Color, ConeGeometry, CylinderGeometry, DirectionalLight, Float32BufferAttribute, Fog,
  HemisphereLight, IcosahedronGeometry, InstancedMesh, Material, Mesh, MeshBasicMaterial, MeshLambertMaterial, Object3D, PerspectiveCamera,
  Points, PointsMaterial, Raycaster, Scene, SphereGeometry, Vector2, WebGLRenderer,
} from 'three'
import { daylightAt, type Daylight } from './daylight'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Plant } from './flora'
import { forestRadius, hash01, type Placed } from './layout'

export interface SceneState { trees: Placed[]; plants: Plant[]; light: Daylight; setKey: string }
export interface ForestScene {
  update(s: SceneState): void
  grow(treeId: string): void // play the "growing" animation for one tree
  resetView(): void
  setAutoRotate(on: boolean): void
  onHover(cb: (tree: Placed | null, clientX: number, clientY: number) => void): void
  stats(): { trees: number; plants: number; drawCalls: number; triangles: number; azimuth: number }
  dispose(): void
}

type Species = 'sprout' | 'withered' | 'pine' | 'spruce' | 'cypress' | 'oak' | 'birch' | 'acacia' | 'cherry' | 'maple' | 'willow' | 'bamboo' | 'cactus' | 'palm' | 'coconut' | 'baobab' | 'redwood'

// ---------- geometry: little low-poly models, built once and merged into one geometry per part ----------
function prep(g: BufferGeometry): BufferGeometry {
  const out = g.index ? g.toNonIndexed() : g // merging needs every part to be non-indexed with the same attributes
  out.deleteAttribute('uv')
  return out
}
const cyl = (rt: number, rb: number, h: number, y: number, seg = 6) => prep(new CylinderGeometry(rt, rb, h, seg).translate(0, y, 0))
const cone = (r: number, h: number, y: number, seg = 7) => prep(new ConeGeometry(r, h, seg).translate(0, y, 0))
const blob = (r: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, detail = 1) => prep(new IcosahedronGeometry(r, detail).scale(sx, sy, sz).translate(x, y, z))
const merge = (parts: BufferGeometry[]) => mergeGeometries(parts, false)!

function palmFronds() {
  const fronds: BufferGeometry[] = []
  for (let i = 0; i < 7; i++) {
    const g = prep(new ConeGeometry(0.2, 1.5, 4).translate(0, 0.75, 0)) // a leaf pointing up from the origin
    g.rotateZ(1.25); g.rotateY((i / 7) * Math.PI * 2); g.translate(0, 2.35, 0) // lean it out and droop, then ring them around the crown
    fronds.push(g)
  }
  return merge(fronds)
}

// A ring of drooping leaves around (x, y); `lean` droops them, `len` is their length.
function ring(x: number, y: number, n: number, len: number, lean: number, w = 0.2) {
  const out: BufferGeometry[] = []
  for (let i = 0; i < n; i++) { const g = prep(new ConeGeometry(w, len, 4).translate(0, len / 2, 0)); g.rotateZ(lean); g.rotateY((i / n) * Math.PI * 2); g.translate(x, y, 0); out.push(g) }
  return merge(out)
}
// Willow: a dome with long strands hanging from its rim.
function willowCanopy() {
  const parts: BufferGeometry[] = [blob(0.8, 0, 2.0, 0, 1.1, 0.6, 1.1)]
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2, r = 0.85 + (i % 2) * 0.2; parts.push(prep(new ConeGeometry(0.11, 1.25 - (i % 3) * 0.12, 4).rotateX(Math.PI).translate(Math.cos(a) * r, 1.45 - (i % 3) * 0.06, Math.sin(a) * r))) }
  return merge(parts)
}
// Bamboo: a clump of thin canes of different heights, each with a tuft of leaves.
const CANES: [number, number, number][] = [[0, 0, 2.7], [0.22, 0.1, 2.2], [-0.2, 0.12, 2.5], [0.05, -0.22, 1.9], [-0.12, -0.15, 2.3]]
function bambooCanes() { return merge(CANES.map(([x, z, h]) => cyl(0.045, 0.055, h, h / 2, 5).translate(x, 0, z))) }
function bambooLeaves() { return merge(CANES.map(([x, z, h]) => blob(0.2, x, h - 0.05, z, 1.3, 0.45, 1.3, 0))) }
// Cactus: a ribbed column with two arms.
function cactusArms() {
  return merge([
    prep(new CylinderGeometry(0.11, 0.11, 0.6, 6).rotateZ(Math.PI / 2).translate(0.42, 1.1, 0)), cyl(0.11, 0.11, 0.7, 1.45, 6).translate(0.72, 0, 0),
    prep(new CylinderGeometry(0.11, 0.11, 0.5, 6).rotateZ(Math.PI / 2).translate(-0.36, 1.5, 0.05)), cyl(0.11, 0.11, 0.55, 1.78, 6).translate(-0.6, 0, 0.05),
    blob(0.13, 0.72, 1.85, 0, 1, 1, 1, 0), blob(0.13, -0.6, 2.07, 0.05, 1, 1, 1, 0), blob(0.24, 0, 2.3, 0, 1, 1, 1, 0),
  ])
}
// A coconut palm: a tall leaning trunk (its top is at x = -h sin(lean)), long drooping fronds and a cluster of coconuts.
const CO_LEAN = 0.22, CO_H = 2.75, CO_TOP_X = -CO_H * Math.sin(CO_LEAN), CO_TOP_Y = CO_H * Math.cos(CO_LEAN)

function buildGeometries() {
  const g = {
    pineTrunk: merge([cyl(0.12, 0.17, 1.1, 0.55)]),
    pineCanopy: merge([cone(0.95, 1.3, 1.35), cone(0.74, 1.2, 2.05), cone(0.5, 1.1, 2.75)]),
    oakTrunk: merge([cyl(0.15, 0.22, 1.2, 0.6)]),
    oakCanopy: merge([blob(0.95, 0, 1.95, 0, 1, 0.85, 1), blob(0.6, 0.55, 1.65, 0.3), blob(0.55, -0.5, 1.75, -0.3), blob(0.5, 0.05, 2.5, 0.1)]),
    palmTrunk: merge([prep(new CylinderGeometry(0.1, 0.17, 2.5, 6).translate(0, 1.25, 0).rotateZ(0.1))]),
    palmCanopy: palmFronds(),
    spruceTrunk: merge([cyl(0.1, 0.15, 0.9, 0.45)]),
    spruceCanopy: merge([cone(0.8, 1.0, 1.1), cone(0.66, 0.95, 1.7), cone(0.5, 0.9, 2.3), cone(0.36, 0.85, 2.85), cone(0.2, 0.7, 3.3)]),
    cypressTrunk: merge([cyl(0.09, 0.13, 0.7, 0.35)]),
    cypressCanopy: merge([blob(0.55, 0, 1.7, 0, 0.7, 2.3, 0.7), blob(0.3, 0, 3.0, 0, 0.6, 1.4, 0.6)]),
    birchTrunk: merge([cyl(0.08, 0.12, 1.7, 0.85)]),
    birchCanopy: merge([blob(0.6, 0, 2.0, 0, 0.9, 1.2, 0.9), blob(0.42, 0.35, 2.4, 0.2), blob(0.4, -0.3, 1.7, 0.2), blob(0.35, 0.05, 2.8, -0.1)]),
    acaciaTrunk: merge([cyl(0.12, 0.18, 1.6, 0.8)]),
    acaciaCanopy: merge([blob(1.2, 0, 1.85, 0, 1.25, 0.32, 1.25), blob(0.8, 0.7, 1.95, 0.3, 1.1, 0.3, 1.1), blob(0.75, -0.7, 1.8, -0.3, 1.1, 0.3, 1.1)]),
    baobabTrunk: merge([prep(new CylinderGeometry(0.4, 0.55, 1.7, 8).translate(0, 0.85, 0))]),
    baobabCanopy: merge([blob(0.75, 0, 2.15, 0, 1.3, 0.55, 1.3), blob(0.5, 0.6, 2.4, 0.2, 1, 0.6, 1), blob(0.45, -0.6, 2.3, -0.3, 1, 0.6, 1)]),
    redwoodTrunk: merge([cyl(0.16, 0.3, 3.2, 1.6, 7)]),
    redwoodCanopy: merge([cone(0.75, 1.4, 2.6), cone(0.55, 1.3, 3.4), cone(0.35, 1.1, 4.1)]),
    cherryTrunk: merge([cyl(0.13, 0.2, 1.3, 0.65)]),
    cherryCanopy: merge([blob(1.0, 0, 2.0, 0, 1.1, 0.8, 1.1), blob(0.65, 0.7, 1.7, 0.3), blob(0.6, -0.65, 1.8, -0.3), blob(0.55, 0.1, 2.55, 0.2), blob(0.5, 0.3, 1.5, -0.7)]),
    mapleTrunk: merge([cyl(0.14, 0.21, 1.2, 0.6)]),
    mapleCanopy: merge([blob(0.9, 0, 2.0, 0, 1, 1.05, 1), blob(0.65, 0.5, 1.6, 0.3), blob(0.6, -0.5, 1.7, -0.2), blob(0.5, 0, 2.65, 0)]),
    willowTrunk: merge([cyl(0.15, 0.22, 1.3, 0.65)]), willowCanopy: willowCanopy(),
    bambooCanes: bambooCanes(), bambooLeaves: bambooLeaves(),
    cactusBody: merge([cyl(0.22, 0.26, 2.2, 1.1, 8)]), cactusArms: cactusArms(),
    coconutTrunk: merge([prep(new CylinderGeometry(0.1, 0.18, CO_H, 6).translate(0, CO_H / 2, 0).rotateZ(CO_LEAN))]),
    coconutFronds: ring(CO_TOP_X, CO_TOP_Y - 0.1, 8, 1.7, 1.2, 0.22),
    coconutNuts: merge([blob(0.12, CO_TOP_X + 0.12, CO_TOP_Y - 0.2, 0.08, 1, 1, 1, 0), blob(0.12, CO_TOP_X - 0.1, CO_TOP_Y - 0.22, 0.1, 1, 1, 1, 0), blob(0.12, CO_TOP_X, CO_TOP_Y - 0.25, -0.12, 1, 1, 1, 0)]),
    sproutTrunk: merge([cyl(0.035, 0.05, 0.55, 0.27, 5)]),
    sproutCanopy: merge([blob(0.22, 0.17, 0.55, 0, 1, 0.3, 0.6, 0), blob(0.22, -0.17, 0.55, 0, 1, 0.3, 0.6, 0), blob(0.16, 0, 0.62, 0.1, 0.7, 0.3, 1, 0)]),
    // a withered tree is just a bare grey trunk with two dead branches (no canopy)
    witheredTrunk: merge([prep(new CylinderGeometry(0.09, 0.16, 1.4, 5).translate(0, 0.7, 0).rotateZ(0.1)), prep(new CylinderGeometry(0.03, 0.06, 0.7, 4).translate(0, 0.35, 0).rotateZ(-0.9).translate(0.05, 1.05, 0)), prep(new CylinderGeometry(0.025, 0.05, 0.55, 4).translate(0, 0.27, 0).rotateZ(0.8).rotateY(2).translate(0, 0.8, 0))]),
    // plants
    grass: merge([cone(0.045, 0.5, 0.25, 4).translate(0, 0, 0), cone(0.04, 0.38, 0.19, 4).translate(0.07, 0, 0.03), cone(0.04, 0.42, 0.21, 4).translate(-0.06, 0, 0.05), cone(0.035, 0.34, 0.17, 4).translate(0.02, 0, -0.07)]),
    flowerStem: merge([cyl(0.014, 0.018, 0.42, 0.21, 4)]),
    flowerHead: merge([prep(new SphereGeometry(0.085, 6, 4).translate(0, 0.44, 0))]),
    bush: merge([blob(0.34, 0, 0.26, 0, 1, 0.85, 1), blob(0.26, 0.28, 0.2, 0.1), blob(0.24, -0.26, 0.19, -0.08)]),
    rock: merge([blob(0.3, 0, 0.1, 0, 1.2, 0.65, 0.95, 0)]),
    mushroomStem: merge([cyl(0.03, 0.04, 0.16, 0.08, 5)]),
    mushroomCap: merge([prep(new SphereGeometry(0.1, 7, 4, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 0.16, 0))]),
    fruit: prep(new SphereGeometry(0.125, 6, 4)),
    shadow: new CircleGeometry(0.75, 14).rotateX(-Math.PI / 2),
  }
  return g
}

// ---------- colours ----------
const SETS: Record<string, Record<'pine' | 'oak' | 'palm' | 'sprout', string[]>> = {
  default: { pine: ['#1f6b3a', '#26793f', '#2e8a47'], oak: ['#3a9d4f', '#4aae5a', '#58b968'], palm: ['#4fb45a', '#63c06a', '#79cc72'], sprout: ['#7bd06b', '#93dc7c'] },
  blossom: { pine: ['#f48fb1', '#f6a0bd', '#f27ba6'], oak: ['#ffc1d6', '#ffb3cd', '#ffd3e2'], palm: ['#ff6f9f', '#ff8ab0', '#ff5c93'], sprout: ['#7bd06b', '#93dc7c'] },
  autumn: { pine: ['#c9772b', '#d98a35', '#b9651f'], oak: ['#e0521f', '#c43d1b', '#f0a030', '#d9731f'], palm: ['#f08a1c', '#ffa733', '#e87b10'], sprout: ['#9fc95a', '#b6d96c'] },
  orchard: { pine: ['#3f9a47', '#4aa752'], oak: ['#4ba956', '#58b863'], palm: ['#52b05d', '#63be6a'], sprout: ['#7bd06b', '#93dc7c'] },
}
// Each species leans a little lighter or darker than its size class's colours.
const SHADE: Partial<Record<string, number>> = { spruce: -0.05, cypress: -0.04, birch: 0.08, acacia: 0.04, baobab: 0.02, redwood: -0.06 }
const OWN_COLOURS: Partial<Record<string, string[]>> = {
  cherry: ['#ffb7d0', '#f9a3c0', '#ffc9dc'], maple: ['#d9381e', '#e8631a', '#f0a030'], bamboo: ['#8fd14f', '#6fbf3a', '#a3dc62'],
  cactus: ['#4fae68', '#3f9a5a'], willow: ['#9bc96b', '#86b85a', '#a9d479'],
}
const FRUIT: Record<string, string> = { pine: '#d93a3a', oak: '#f08a1c', palm: '#8e44c9' } // orchard: apples, oranges, grapes
const palette = (setKey: string) => SETS[setKey] ?? SETS.default
const FRUIT_OFFSETS: [number, number, number][] = [[0.6, 1.5, 0.3], [-0.5, 1.7, 0.4], [0.2, 2.1, -0.6], [-0.3, 1.3, -0.5], [0.7, 1.9, -0.2]]


export function createForestScene(canvas: HTMLCanvasElement, opts: { reducedMotion: boolean }): ForestScene | null {
  let renderer: WebGLRenderer
  try { renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }) } catch { return null }
  if (!renderer.getContext()) return null
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))

  const scene = new Scene()
  const camera = new PerspectiveCamera(50, 1, 0.1, 1500)
  const hemi = new HemisphereLight(0xffffff, 0x4a6b3a, 1.0), sun = new DirectionalLight(0xffffff, 1.5), amb = new AmbientLight(0xffffff, 0.15)
  sun.position.set(30, 50, 20); scene.add(hemi, sun, amb)

  const ground = new Mesh(new CircleGeometry(1, 72).rotateX(-Math.PI / 2), new MeshLambertMaterial({ color: '#63ae5c' }))
  scene.add(ground)

  // Stars sit low in the sky (the camera looks down at the forest, so only the band just above the horizon is ever in view).
  const starPos = new Float32Array(900 * 3)
  for (let i = 0; i < 900; i++) { const a = hash01(`sa${i}`) * Math.PI * 2, e = 0.02 + hash01(`se${i}`) * 0.6; starPos.set([Math.cos(a) * Math.cos(e) * 600, Math.sin(e) * 600, Math.sin(a) * Math.cos(e) * 600], i * 3) }
  const starGeo = new BufferGeometry(); starGeo.setAttribute('position', new Float32BufferAttribute(starPos, 3))
  const starMat = new PointsMaterial({ color: 0xffffff, size: 3, sizeAttenuation: false, fog: false, transparent: true, opacity: 0 }), stars = new Points(starGeo, starMat); stars.visible = false
  scene.add(stars)
  // the sun by day, the moon by night: one disc that rises on the left of the starting view, arcs over and sets on the right
  const orbMat = new MeshBasicMaterial({ color: '#fff0a8', fog: false })
  const orb = new Mesh(new SphereGeometry(1, 20, 14), orbMat)
  // placed where the starting camera looks (it faces the centre from +x,+z), a little to the right
  orb.position.set(Math.cos(-1.9) * 540, 70, Math.sin(-1.9) * 540); scene.add(orb)

  const geo = buildGeometries()
  const flat = (color: number | string = 0xffffff) => new MeshLambertMaterial({ color, flatShading: true })
  const trunkBrown = flat('#7a5230'), birchWhite = flat('#e8e5de'), cherryBark = flat('#5b3a2c'), cactusGreen = flat('#3f8f5a'), coconutBrown = flat('#5a3a1e'), willowBark = flat('#6b5a3c'), mapleBark = flat('#5e3f2a'), bambooStem = flat('#9ad35a'), redwoodBark = flat('#8a4a2d'), baobabGrey = flat('#9a8268'), acaciaBrown = flat('#6e4a2a'), trunkGrey = flat('#8b8279'), white = flat(), stemGreen = flat('#4c9a4a'), rockGrey = flat('#8d8f93'), cream = flat('#efe6d2')
  const shadowMat = new MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.22, depthWrite: false })

  const controls = new OrbitControls(camera, canvas)
  controls.enableDamping = true; controls.dampingFactor = 0.08; controls.enablePan = false
  controls.maxPolarAngle = Math.PI / 2 - 0.06; controls.minDistance = 5
  controls.autoRotate = !opts.reducedMotion; controls.autoRotateSpeed = 0.45
  const frame = (r: number) => {
    camera.position.set(r * 0.9, r * 0.5, r * 1.15); controls.target.set(0, 1, 0) // a lower angle than a bird's-eye view shows more sky
    controls.maxDistance = r * 3; controls.update()
  }

  // ---- state ----
  let mounted: Object3D[] = [], disposables: { dispose(): void }[] = []
  let current: SceneState = { trees: [], plants: [], light: daylightAt(12), setKey: 'default' }
  let radius = 14, dirty = true, running = true, visible = true
  const meshTrees = new Map<InstancedMesh, Placed[]>() // instance id -> tree, per mesh, for hover picking
  const treeIndex = new Map<string, { mesh: InstancedMesh; i: number; base: Object3D }[]>() // for the grow animation
  let growing: { id: string; start: number } | null = null
  let hoverCb: (t: Placed | null, x: number, y: number) => void = () => {}
  let lastStats = { drawCalls: 0, triangles: 0 }
  const dummy = new Object3D(), tint = new Color()

  const clear = () => {
    for (const o of mounted) scene.remove(o)
    for (const d of disposables) d.dispose()
    mounted = []; disposables = []; meshTrees.clear(); treeIndex.clear()
  }
  const addMesh = (g: BufferGeometry, m: Material, count: number) => {
    const mesh = new InstancedMesh(g, m, Math.max(count, 1)); mesh.count = count; mesh.frustumCulled = false
    scene.add(mesh); mounted.push(mesh); disposables.push(mesh); return mesh
  }
  const place = (mesh: InstancedMesh, i: number, x: number, y: number, z: number, rot: number, s: number, sy = s) => {
    dummy.position.set(x, y, z); dummy.rotation.set(0, rot, 0); dummy.scale.set(s, sy, s); dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix)
  }

  function rebuild(s: SceneState) {
    clear()
    const bySpecies = new Map<Species, Placed[]>()
    for (const t of s.trees) { const sp = ((t.kind === 'sprout' || t.kind === 'withered' ? t.kind : t.species) as Species); (bySpecies.get(sp) ?? bySpecies.set(sp, []).get(sp)!).push(t) }

    const parts: Record<Species, [BufferGeometry, Material][]> = {
      pine: [[geo.pineTrunk, trunkBrown], [geo.pineCanopy, white]], oak: [[geo.oakTrunk, trunkBrown], [geo.oakCanopy, white]],
      spruce: [[geo.spruceTrunk, trunkBrown], [geo.spruceCanopy, white]], cypress: [[geo.cypressTrunk, trunkBrown], [geo.cypressCanopy, white]],
      birch: [[geo.birchTrunk, birchWhite], [geo.birchCanopy, white]], acacia: [[geo.acaciaTrunk, acaciaBrown], [geo.acaciaCanopy, white]],
      baobab: [[geo.baobabTrunk, baobabGrey], [geo.baobabCanopy, white]], redwood: [[geo.redwoodTrunk, redwoodBark], [geo.redwoodCanopy, white]],
      cherry: [[geo.cherryTrunk, cherryBark], [geo.cherryCanopy, white]], maple: [[geo.mapleTrunk, mapleBark], [geo.mapleCanopy, white]], willow: [[geo.willowTrunk, willowBark], [geo.willowCanopy, white]],
      bamboo: [[geo.bambooCanes, bambooStem], [geo.bambooLeaves, white]], cactus: [[geo.cactusBody, cactusGreen], [geo.cactusArms, white]],
      coconut: [[geo.coconutTrunk, trunkBrown], [geo.coconutFronds, white], [geo.coconutNuts, coconutBrown]],
      palm: [[geo.palmTrunk, trunkBrown], [geo.palmCanopy, white]], sprout: [[geo.sproutTrunk, stemGreen], [geo.sproutCanopy, white]],
      withered: [[geo.witheredTrunk, trunkGrey]],
    }
    for (const [species, list] of bySpecies) {
      parts[species].forEach(([g, m], part) => {
        const mesh = addMesh(g, m, list.length)
        const isCanopy = m === white
        list.forEach((t, i) => {
          place(mesh, i, t.x, 0, t.z, t.rot, t.scale)
          if (isCanopy) { // each canopy gets its own shade of the set's colours, chosen from its id so it never flickers
            // The set colours the size class; the species nudges the shade. In the default set a few species have their own colours (cherry pink, maple red...).
            const tset = t.set ?? s.setKey // each tree keeps the set it was planted under
            const colours = OWN_COLOURS[species] || palette(tset)[t.kind as 'pine' | 'oak' | 'palm' | 'sprout']
            tint.set(colours[Math.floor(hash01(t.id + 'c') * colours.length)]).offsetHSL(0, 0, (hash01(t.id + 'l') - 0.5) * 0.06 + (SHADE[species] ?? 0))
            mesh.setColorAt(i, tint)
          }
          ;(treeIndex.get(t.id) ?? treeIndex.set(t.id, []).get(t.id)!).push({ mesh, i, base: new Object3D().copy(dummy) })
        })
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
        mesh.instanceMatrix.needsUpdate = true; meshTrees.set(mesh, list); void part
      })
    }

    // soft contact shadows: one flat dark disc under every tree (cheap, and it grounds the trees in the scene)
    const sh = addMesh(geo.shadow, shadowMat, s.trees.length)
    s.trees.forEach((t, i) => place(sh, i, t.x, 0.03, t.z, 0, t.scale * (t.kind === 'sprout' ? 0.35 : t.kind === 'withered' ? 0.6 : 1)))
    sh.instanceMatrix.needsUpdate = true

    // orchard: little fruit on every canopy
    if (s.setKey === 'orchard' || s.trees.some((t) => t.set === 'orchard')) {
      const fruited = s.trees.filter((t) => (t.set ?? s.setKey) === 'orchard' && (t.kind === 'pine' || t.kind === 'oak' || t.kind === 'palm'))
      const fruit = addMesh(geo.fruit, white, fruited.length * FRUIT_OFFSETS.length)
      let n = 0
      for (const t of fruited) for (const [ox, oy, oz] of FRUIT_OFFSETS) {
        const c = Math.cos(t.rot), sn = Math.sin(t.rot)
        place(fruit, n, t.x + (ox * c - oz * sn) * t.scale, oy * t.scale, t.z + (ox * sn + oz * c) * t.scale, 0, t.scale * 0.9)
        fruit.setColorAt(n++, tint.set(FRUIT[t.kind]))
      }
      if (fruit.instanceColor) fruit.instanceColor.needsUpdate = true; fruit.instanceMatrix.needsUpdate = true
    }

    // plants
    const by = (k: Plant['kind']) => s.plants.filter((p) => p.kind === k)
    // plants are small models, so they are scaled up to read as plants next to the trees
    const BOOST: Record<Plant['kind'], number> = { grass: 1.8, flower: 1.7, bush: 1.5, rock: 1.3, mushroom: 1.8 }
    const flora = (list: Plant[], g: BufferGeometry, m: Material, color?: (p: Plant) => string, y = 0) => {
      if (!list.length) return null
      const mesh = addMesh(g, m, list.length), boost = BOOST[list[0].kind]
      list.forEach((p, i) => { place(mesh, i, p.x, y, p.z, p.rot, p.scale * boost); if (color) mesh.setColorAt(i, tint.set(color(p))) })
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true; mesh.instanceMatrix.needsUpdate = true
      return mesh
    }
    const greens = (p: Plant) => tint.setHSL(0.3 + p.hue * 0.06, 0.55, 0.3 + p.hue * 0.12).getStyle()
    flora(by('grass'), geo.grass, white, greens)
    const flowers = by('flower')
    flora(flowers, geo.flowerStem, stemGreen); flora(flowers, geo.flowerHead, white, (p) => tint.setHSL(p.hue, 0.75, 0.62).getStyle())
    flora(by('bush'), geo.bush, white, (p) => tint.setHSL(0.31 + p.hue * 0.05, 0.5, 0.26 + p.hue * 0.06).getStyle())
    flora(by('rock'), geo.rock, rockGrey)
    const shrooms = by('mushroom')
    flora(shrooms, geo.mushroomStem, cream); flora(shrooms, geo.mushroomCap, white, (p) => (p.hue < 0.5 ? '#d94b3f' : '#e8b23c'))

    radius = forestRadius(s.trees.length)
    // the ground is much wider than the forest and fades into the sky with fog, so there is a believable horizon
    ground.scale.setScalar(radius * 4.2)
    scene.fog = new Fog(s.light.sky, radius * 1.6, radius * 5.2)
    dirty = true
  }

  function restyle(s: SceneState) {
    const L = s.light, sky = new Color(L.sky)
    scene.background = sky; if (scene.fog) (scene.fog as Fog).color.copy(sky)
    ;(ground.material as MeshLambertMaterial).color.set(L.ground)
    hemi.color.set(L.hemiSky); hemi.groundColor.set(L.hemiGround); hemi.intensity = L.hemi
    sun.color.set(L.sunColor); sun.intensity = L.sun
    starMat.opacity = L.stars; stars.visible = L.stars > 0.02
    orbMat.color.set(L.orbColor); orb.scale.setScalar(L.orbSize)
    // the starting camera sits at +x,+z looking at the centre, so the sky it sees is towards -x,-z (angle about -2.23)
    const ang = -2.23 + (L.orbArc - 0.5) * 0.75 // rises on the left of that view, sets on the right
    orb.position.set(Math.cos(ang) * 540, 10 + Math.sin(Math.PI * L.orbArc) * 30, Math.sin(ang) * 540)
    // the direct light comes from the disc's side of the sky; kept fairly high so low sun or moon light still reaches the trees
    sun.position.set(Math.cos(ang) * 40, 38 + Math.sin(Math.PI * L.orbArc) * 18, Math.sin(ang) * 40)
    dirty = true
  }

  // ---- hover picking ----
  const ray = new Raycaster(), ndc = new Vector2()
  let pointer: { x: number; y: number } | null = null, dragging = false, hoverId: string | null = null
  const pick = () => {
    if (!pointer || dragging) return
    const rect = canvas.getBoundingClientRect()
    ndc.set(((pointer.x - rect.left) / rect.width) * 2 - 1, -((pointer.y - rect.top) / rect.height) * 2 + 1)
    ray.setFromCamera(ndc, camera)
    const hits = ray.intersectObjects([...meshTrees.keys()], false)
    const h = hits[0], t = h && h.instanceId !== undefined ? meshTrees.get(h.object as InstancedMesh)?.[h.instanceId] : undefined
    if ((t?.id ?? null) !== hoverId) { hoverId = t?.id ?? null; canvas.style.cursor = t ? 'pointer' : 'grab'; hoverCb(t ?? null, pointer.x, pointer.y) }
    else if (t) hoverCb(t, pointer.x, pointer.y)
  }
  const onMove = (e: PointerEvent) => { pointer = { x: e.clientX, y: e.clientY }; pick() }
  const onLeave = () => { pointer = null; if (hoverId) { hoverId = null; hoverCb(null, 0, 0) } }
  const onDown = () => { dragging = true; canvas.style.cursor = 'grabbing'; if (hoverId) { hoverId = null; hoverCb(null, 0, 0) } }
  const onUp = () => { dragging = false; canvas.style.cursor = 'grab' }
  canvas.addEventListener('pointermove', onMove); canvas.addEventListener('pointerleave', onLeave)
  canvas.addEventListener('pointerdown', onDown); window.addEventListener('pointerup', onUp)
  controls.addEventListener('change', () => { dirty = true })

  // ---- size ----
  const resize = () => {
    const w = Math.max(1, canvas.clientWidth), h = Math.max(1, canvas.clientHeight)
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); dirty = true
  }
  const ro = new ResizeObserver(resize); ro.observe(canvas); resize()
  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; dirty = true }); io.observe(canvas) // no drawing while scrolled out of view
  const onVis = () => { dirty = true }
  document.addEventListener('visibilitychange', onVis)

  // ---- animation / render loop (draws only when something changed, so an idle tab costs almost nothing) ----
  const easeOutBack = (t: number) => { const c = 1.70158; return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2 }
  const GROW_MS = 1100
  const loop = () => {
    if (!running) return
    if (!visible || document.hidden) return
    let animating = false
    if (growing) {
      const t = Math.min(1, (performance.now() - growing.start) / GROW_MS), k = Math.max(0.02, easeOutBack(t))
      for (const part of treeIndex.get(growing.id) ?? []) {
        part.mesh.getMatrixAt(part.i, dummy.matrix); dummy.matrix.decompose(dummy.position, dummy.quaternion, dummy.scale)
        dummy.scale.set(part.base.scale.x * k, part.base.scale.y * k, part.base.scale.z * k); dummy.updateMatrix()
        part.mesh.setMatrixAt(part.i, dummy.matrix); part.mesh.instanceMatrix.needsUpdate = true
      }
      animating = t < 1; if (!animating) growing = null
    }
    const moved = controls.update()
    if (dirty || animating || moved || controls.autoRotate) {
      renderer.render(scene, camera); lastStats = { drawCalls: renderer.info.render.calls, triangles: renderer.info.render.triangles }; dirty = false
    }
  }
  renderer.setAnimationLoop(loop)

  restyle(current); rebuild(current); frame(radius)

  return {
    update(s) {
      const treesChanged = s.trees !== current.trees || s.plants !== current.plants || s.setKey !== current.setKey
      const wasEmpty = current.trees.length === 0
      current = s
      if (treesChanged) { rebuild(s); if (wasEmpty) frame(radius) }
      restyle(s)
    },
    grow(id) { if (treeIndex.has(id)) growing = { id, start: performance.now() }; dirty = true },
    resetView() { frame(radius); dirty = true },
    setAutoRotate(on) { controls.autoRotate = on && !opts.reducedMotion; dirty = true },
    onHover(cb) { hoverCb = cb },
    stats() { return { trees: current.trees.length, plants: current.plants.length, ...lastStats, azimuth: Math.round(controls.getAzimuthalAngle() * 100) / 100 } },
    dispose() {
      running = false; renderer.setAnimationLoop(null)
      canvas.removeEventListener('pointermove', onMove); canvas.removeEventListener('pointerleave', onLeave); canvas.removeEventListener('pointerdown', onDown)
      window.removeEventListener('pointerup', onUp); document.removeEventListener('visibilitychange', onVis); ro.disconnect(); io.disconnect()
      clear(); controls.dispose()
      for (const g of Object.values(geo)) g.dispose()
      for (const m of [trunkBrown, trunkGrey, white, stemGreen, rockGrey, cream, shadowMat]) m.dispose()
      ground.geometry.dispose(); (ground.material as Material).dispose(); starGeo.dispose(); starMat.dispose(); orb.geometry.dispose(); orbMat.dispose()
      renderer.dispose(); renderer.forceContextLoss()
    },
  }
}
