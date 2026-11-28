// Maillage du circuit à partir des pièces : matières, tronçons statiques reconstruits à la demande, pièces mobiles, obstacles, lampes.
// La forme 3D de chaque pièce est dans trackGeometry.js.
import * as THREE from './vendor/three.module.min.js';
import { GeoBuilder, FxBuilder } from './geo.js';
import { CELL, ROAD_HALF } from './constants.js';
import { PIECES } from './pieces.js';
import { tileToRow } from './track.js';
import { buildDecoInto, createPlaque, decoColor, setDecoRotation } from './decos.js';
import { LIGHT_DECOS } from './decoData.js';
import { isObstacle } from './obstacles.js';
import { isSolid } from './solids.js';
import { createObstacleMesh } from './obstacleMesh.js';
import { foldDelays, foldPhase, foldAngle, foldScale, settleScale, FOLD_DURATION, SETTLE_TOTAL, SETTLE_MAX_CHUNKS } from './fold.js';
import { buildTileInto } from './trackGeometry.js';
import { renderOptions } from './renderOptions.js';

const MOVO = {};

const FX_VERT = `
attribute vec4 fx;
varying vec4 vFx;
varying vec3 vPos;
#include <fog_pars_vertex>
void main() {
  vFx = fx;
  vPos = position;
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
export const FX_FRAG = `
uniform float uTime;
varying vec4 vFx;
varying vec3 vPos;
#include <fog_pars_fragment>
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  float k = vFx.x, t = uTime;
  vec2 p = vPos.xz;
  float edge = smoothstep(${(ROAD_HALF - 2).toFixed(1)}, ${ROAD_HALF.toFixed(1)}, abs(vFx.w));
  vec3 c;
  if (k < 0.5) {
    // Eau : houle, reflets mouvants et écume le long des bords.
    float w = sin(p.x * 0.35 + t * 1.7) + sin(p.y * 0.29 - t * 1.3) + 0.6 * sin((p.x + p.y) * 0.6 + t * 2.3);
    float ca = abs(sin(p.x * 0.8 + sin(p.y * 0.7 + t) * 1.5 + t * 0.8) * sin(p.y * 0.8 + sin(p.x * 0.6 - t) * 1.5));
    c = mix(vec3(0.02, 0.20, 0.42), vec3(0.08, 0.48, 0.82), 0.5 + 0.2 * w) + pow(ca, 5.0) * vec3(0.55, 0.85, 1.0) * 0.7;
    float foam = edge * (0.6 + 0.4 * sin(vFx.y * 0.9 + t * 3.0 + p.x));
    c = mix(c, vec3(0.92, 0.98, 1.0), clamp(foam, 0.0, 1.0));
  } else if (k < 1.5) {
    // Tapis roulant : chevrons qui défilent à la vitesse de la bande, pointe dans le sens de la poussée (0.12.2 : avant, la pointe était toujours
    // tournée vers l'entrée, à contresens au réglage par défaut) ; à l'arrêt, plus de chevrons, seulement les lattes de la bande.
    float beltDir = vFx.z < 0.0 ? -1.0 : 1.0;
    float s = fract((vFx.y - t * vFx.z + beltDir * abs(vFx.w) * 0.45) / 4.0);
    float ch = step(0.72, s) * step(0.05, abs(vFx.z));
    float lines = step(0.92, fract(vFx.y * 0.0 + (vFx.w + 9.0) / 4.5));
    c = mix(vec3(0.10, 0.10, 0.12), vec3(0.18, 0.18, 0.21), lines);
    c = mix(c, vec3(1.0, 0.82, 0.24), ch * (1.0 - edge));
  } else if (k < 2.5) {
    // Verre : transparence froide et reflet qui balaie la surface.
    float sweep = pow(max(0.0, sin((p.x + p.y) * 0.12 - t * 1.4)), 24.0);
    float tile = step(0.96, fract(p.x / 6.0)) + step(0.96, fract(p.y / 6.0));
    c = vec3(0.45, 0.72, 0.88) + sweep * vec3(0.6) + tile * vec3(0.25, 0.3, 0.35) + edge * vec3(0.2);
  } else {
    // Poudreuse : blanc bleuté et cristaux qui scintillent.
    float g = hash(floor(p * 2.5));
    float tw = step(0.975, g) * (0.5 + 0.5 * sin(t * 6.0 + g * 60.0));
    float drift = 0.06 * sin(p.x * 0.4 + p.y * 0.3);
    c = vec3(0.86, 0.92, 1.0) + drift + tw * vec3(0.6, 0.7, 0.8);
  }
  gl_FragColor = vec4(c, 1.0);
  #include <fog_fragment>
}`;

function createFxMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTime: { value: 0 } }]),
    vertexShader: FX_VERT,
    fragmentShader: FX_FRAG,
    fog: true,
    side: THREE.DoubleSide,
    // 0.12.2 : la nappe est 3 cm au-dessus de la chaussée : sans décalage de profondeur, elle scintillait au loin (et de près sur les
    // appareils à tampon de profondeur 16 bits). Le décalage la fait toujours gagner contre la route qu'elle recouvre.
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2,
  });
}


export function createTrackMaterials() {
  return {
    solid: new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.85, metalness: 0.0, side: THREE.DoubleSide }),
    // (0.12.2 : marquages des revêtements à 5 cm de la route : même décalage de profondeur que la nappe animée, contre le scintillement au loin)
    glow: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }),
    fx: createFxMaterial(),
  };
}

// Tronçons : le maillage statique (route, piliers, décorations fixes) est découpé en carrés de CHUNK × CHUNK cases (128 m). Un tronçon n'est reconstruit
// que si l'un de ses éléments, ou un voisin qui influe sur ses piliers, a changé : dans l'éditeur, poser une pièce ne régénère plus tout le circuit
// (un grand circuit de 270 pièces et 300 décorations coûtait ~130 ms par modification). Chaque tronçon a sa boîte englobante : la caméra et les
// ombres n'envoient à la carte graphique que ceux qu'elles voient.
const CHUNK = 4;
const chunkKey = (cx, cz) => cx * 8192 + cz;
const tileSig = (t, flags) => flags + JSON.stringify(tileToRow(t));
const decoSig = (d) => `${d.k}|${d.x}|${d.y}|${d.z}|${d.ry || 0}|${d.rx || 0}|${d.rz || 0}|${d.s || 1}|${d.c || 0}|${d.cc || ''}|${d.u || ''}`;

const _m = new THREE.Matrix4(), _r = new THREE.Matrix4(), _s = new THREE.Matrix4();      // (pliage : matrices de travail, jamais allouées en cours d'animation)

export class TrackView {
  constructor(track, materials, { showAllDecos = false } = {}) {
    this.track = track;
    this.materials = materials;
    this.showAllDecos = showAllDecos;
    this.group = new THREE.Group();
    this.chunks = new Map();            // clé de tronçon -> { sig, meshes } (maillage statique, conservé d'une reconstruction à l'autre)
    this.chunkMeshes = new Set();
    this.chunkBuilds = 0;               // nombre de tronçons construits depuis la création (mesuré par les tests)
    this.plaques = [];
    this.obstacles = [];
    this.movers = [];
    this.glassGroups = [];
    this.lamps = [];
    this.pool = null;
    this.settle = false;                // éditeur : une pose fait « s'asseoir » les tronçons reconstruits (COMPLETE-021, js/fold.js) ; réglé par l'éditeur selon les animations réduites
    this._fold = null;
    this.rebuild();
    this._built = true;                 // (la première construction ne s'anime jamais)
  }

  // Remet le maillage à jour. Les objets dynamiques (pièces mobiles, dalles de verre, obstacles, plaques, lampes) sont recréés ; le maillage
  // statique ne l'est que pour les tronçons dont la signature a changé.
  rebuild() {
    this._foldEnd();                    // (une animation en cours porte sur des maillages qu'on va peut-être remplacer)
    this._disposeDynamic();
    const track = this.track, focus = this.focus;
    // Vue par niveau (éditeur) : les pièces des autres niveaux sont dessinées estompées.
    const dimG = new GeoBuilder(), dimGlow = new GeoBuilder();
    // (TECH-062 : une pièce estompée d'un groupe a son propre maillage estompé, étiqueté par groupe : masquer le calque la cache aussi, même estompée)
    const dimGrouped = new Map();
    const dimBuild = (g) => { let b = dimGrouped.get(g); if (!b) dimGrouped.set(g, b = { gb: new GeoBuilder(), glow: new GeoBuilder() }); return b; };
    const buckets = new Map();
    const bucket = (cx, cz) => {
      const k = chunkKey(cx, cz);
      let b = buckets.get(k);
      if (!b) buckets.set(k, b = { cx, cz, tiles: [], decos: [], sig: '' });
      return b;
    };
    const sigs = new Map();
    // Pièces et décorations d'un groupe (éditeur : calques ; course : logique du circuit) : un maillage à part par groupe, qu'on montre ou cache
    // sans tout reconstruire (setGroupVisible).
    const grouped = new Map();
    const groupBuild = (g) => { let b = grouped.get(g); if (!b) grouped.set(g, b = { gb: new GeoBuilder(), glow: new GeoBuilder(), fx: new FxBuilder() }); return b; };
    for (const tile of track.tiles) {
      const P = PIECES[tile.t];
      const hi = tile.l + Math.max(P.rise || 0, 0) + (P.clearance || tile.cp ? 1 : 0) + (tile.o ? 2 : 0);
      const lo = tile.l + Math.min(P.rise || 0, 0) - Math.max(P.below || 0, tile.o ? 2 : 0);          // (`below` : route sur le côté, qui descend sous son niveau ; pente descendante : sous son niveau d'entrée)
      const dim = focus != null && !(focus >= lo - 0.01 && focus <= hi + 0.01);
      const glassy = tile.s === 'glass' || tile.s2 === 'glass';
      sigs.set(tile, tileSig(tile, dim ? 'd' : 's'));
      if ((tile.mv || glassy) && !dim) {
        // Pièce mobile (déplacée à chaque image selon le chrono) ou dalle de verre (masquée quand elle se brise) : son propre groupe.
        const g1 = new GeoBuilder(), g2 = new GeoBuilder(), g3 = new FxBuilder();
        buildTileInto(g1, g2, tile, track, g3);
        const grp = new THREE.Group();
        const m1 = new THREE.Mesh(g1.build(), this.materials.solid);
        m1.castShadow = true; m1.receiveShadow = true;
        grp.add(m1);
        if (!g2.empty) grp.add(new THREE.Mesh(g2.build(), this.materials.glow));
        if (!g3.empty && this.materials.fx) grp.add(this._fxMesh(g3));
        if (tile.g) grp.userData.g = tile.g;
        this.group.add(grp);
        if (tile.mv) this.movers.push({ tile, grp });
        if (glassy) this.glassGroups.push({ tile, grp });
      } else if (dim) {
        if (tile.g) { const b = dimBuild(tile.g); buildTileInto(b.gb, b.glow, tile, track); } else buildTileInto(dimG, dimGlow, tile, track);
      }
      else if (tile.g) { const b = groupBuild(tile.g); buildTileInto(b.gb, b.glow, tile, track, b.fx); }
      else bucket(Math.floor(tile.x / CHUNK), Math.floor(tile.z / CHUNK)).tiles.push(tile);
    }
    if (!dimG.empty) {
      if (!this.dimMat) this.dimMat = new THREE.MeshBasicMaterial({ color: '#8c90b8', transparent: true, opacity: 0.16, depthWrite: false });
      this.group.add(new THREE.Mesh(dimG.build(), this.dimMat));
      if (!dimGlow.empty) this.group.add(new THREE.Mesh(dimGlow.build(), this.dimMat));
    }
    for (const [g, b] of dimGrouped) {
      if (!this.dimMat) this.dimMat = new THREE.MeshBasicMaterial({ color: '#8c90b8', transparent: true, opacity: 0.16, depthWrite: false });
      for (const geo of [b.gb, b.glow]) {
        if (geo.empty) continue;
        const m = new THREE.Mesh(geo.build(), this.dimMat);
        m.userData.g = g;
        this.group.add(m);
      }
    }
    const span = CELL * CHUNK;
    for (const d of track.decos) {
      if (renderOptions.hideDecos && !this.showAllDecos && !isObstacle(d.k) && !isSolid(d.k)) continue;      // (un obstacle ou un solide compte pour la course : toujours affiché)
      if (d.k === 'plaque') {
        const mesh = createPlaque(d);
        if (d.g) mesh.userData.g = d.g;
        this.group.add(mesh);
        this.plaques.push(mesh);
      } else if (isObstacle(d.k)) {
        const o = createObstacleMesh(d, this.materials);
        if (d.g) o.userData.g = d.g;
        this.group.add(o);
        this.obstacles.push(o);
      } else if (d.g) {
        const b = groupBuild(d.g);
        buildDecoInto(b.gb, b.glow, d);
      } else {
        bucket(Math.floor(d.x / span), Math.floor(d.z / span)).decos.push(d);
        if (LIGHT_DECOS[d.k]) this._addLamp(d);
      }
    }
    for (const [g, b] of grouped) {
      const grp = new THREE.Group();
      grp.userData.g = g;
      if (!b.gb.empty) { const m = new THREE.Mesh(b.gb.build(), this.materials.solid); m.castShadow = true; m.receiveShadow = true; grp.add(m); }
      if (!b.glow.empty) grp.add(new THREE.Mesh(b.glow.build(), this.materials.glow));
      if (!b.fx.empty && this.materials.fx) grp.add(this._fxMesh(b.fx));
      this.group.add(grp);
    }
    this._applyGroupVis();
    this._initLightPool();
    // (TECH-019) Les dalles de verre sont recréées visibles : celles qui sont brisées à cet instant (la course a déjà un ensemble, qu'elle ne redonne qu'en cas de changement)
    // redisparaissent, sinon une baisse de qualité en course (quality.js) ferait réapparaître une dalle que la voiture traverse.
    if (this._broken) this.setBroken(this._broken);

    // Signature d'un tronçon : ses pièces, ses décorations, et les pièces voisines (la case d'à côté, comprise) dont dépend l'emplacement de
    // ses piliers (un pilier est omis sous une autre pièce) ; plus les réglages de qualité qui changent le contenu.
    const flags = (renderOptions.hideDecos ? 'h' : 'v') + (this.showAllDecos ? 'a' : 'n') + (renderOptions.colorblind ? 'c' : 'n');
    for (const b of buckets.values()) {
      const seen = new Set(b.tiles);
      let sig = flags;
      for (const t of b.tiles) sig += '|' + sigs.get(t);
      for (let cz = b.cz * CHUNK - 1; cz <= b.cz * CHUNK + CHUNK; cz++) {
        for (let cx = b.cx * CHUNK - 1; cx <= b.cx * CHUNK + CHUNK; cx++) {
          for (const o of track.tilesAt(cx, cz)) if (!seen.has(o)) { seen.add(o); sig += '#' + sigs.get(o); }
        }
      }
      for (const d of b.decos) sig += '~' + decoSig(d);
      b.sig = sig;
    }
    for (const [key, ch] of [...this.chunks]) {
      const b = buckets.get(key);
      if (!b || b.sig !== ch.sig) { this._disposeChunk(ch); this.chunks.delete(key); }
    }
    const fresh = [];
    for (const [key, b] of buckets) if (!this.chunks.has(key)) { this.chunks.set(key, this._buildChunk(b)); fresh.push(key); }
    this.builtVersion = track.version;
    if (this.settle && this._built && fresh.length && fresh.length <= SETTLE_MAX_CHUNKS) this._foldStart(fresh, null);
  }

  // ---- Pliage (COMPLETE-021, js/fold.js) : VISUEL SEULEMENT. Les tronçons statiques ont une matrice identité (matrixAutoUpdate coupé) : l'animation pose une matrice le temps de
  // l'animation, puis la remet à l'identité ; les géométries ne sont jamais touchées. ----
  // Fait « se déplier » le circuit depuis `origin` ({ x, z } : le départ) : chaque tronçon se couche en grandissant depuis son bord le plus proche, l'un après l'autre. Les objets
  // dynamiques (obstacles, pièces mobiles, plaques) apparaissent à la fin. Sans effet sur la course (la voiture et la physique ne le voient pas).
  foldIn(origin) { this._foldStart(null, origin); }

  _foldStart(keys, origin) {
    this._foldEnd();
    const span = CELL * CHUNK, list = [];
    for (const [key, ch] of this.chunks) if (!keys || keys.includes(key)) list.push([key, ch]);
    const items = [];
    const centers = list.map(([, ch]) => ({ x: (ch.cx + 0.5) * span, z: (ch.cz + 0.5) * span }));
    const delays = origin ? foldDelays(centers, origin) : list.map(() => 0);
    list.forEach(([, ch], i) => {
      for (const mesh of ch.meshes) {
        if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
        const bb = mesh.geometry.boundingBox;
        const c = centers[i];
        // Pivot : le bord du tronçon le plus proche du départ (le tronçon s'étend à l'opposé) ; pose dans l'éditeur : le centre de sa base.
        const dir = origin ? (c.z >= origin.z ? 1 : -1) : 0;
        items.push({ mesh, delay: delays[i], px: c.x, py: bb.min.y, pz: origin ? c.z - dir * span / 2 : c.z, dir });
      }
    });
    if (!items.length) return;
    this._fold = { t: 0, kind: origin ? 'fold' : 'settle', items, hidden: [] };
    if (origin) {
      for (const o of [...this.obstacles, ...this.plaques, ...this.movers.map((m) => m.grp)]) { if (o.visible) { o.visible = false; this._fold.hidden.push(o); } }
    }
    this.updateFold(0);
  }

  // Avance l'animation de dt secondes ; vrai tant qu'elle dure. À appeler à chaque image par le propriétaire de la vue.
  updateFold(dt) {
    const F = this._fold;
    if (!F) return false;
    F.t += dt;
    const dur = F.kind === 'fold' ? FOLD_DURATION : SETTLE_TOTAL;
    let allDone = true;
    for (const it of F.items) {
      const ph = foldPhase(F.t, it.delay, dur), m = it.mesh;
      if (ph.done) { m.visible = true; m.matrix.identity(); m.matrixWorldNeedsUpdate = true; continue; }
      allDone = false;
      m.visible = ph.started || F.kind === 'settle';
      if (!m.visible) continue;
      const x = Math.min(1, Math.max(0, (F.t - it.delay) / dur));
      _m.makeTranslation(it.px, it.py, it.pz);
      if (F.kind === 'fold') { _r.makeRotationX(-it.dir * foldAngle(ph.e)); _m.multiply(_r); const s = foldScale(ph.e); _s.makeScale(s, s, s); }
      else _s.makeScale(1, settleScale(x), 1);
      _m.multiply(_s); _r.makeTranslation(-it.px, -it.py, -it.pz); _m.multiply(_r);
      m.matrix.copy(_m); m.matrixWorldNeedsUpdate = true;
    }
    if (allDone) this._foldEnd();
    return !allDone;
  }

  get folding() { return !!this._fold; }

  // Fin (ou abandon) : tout est remis tel quel (matrices identité, tout visible).
  _foldEnd() {
    const F = this._fold;
    if (!F) return;
    this._fold = null;
    for (const it of F.items) { it.mesh.visible = true; it.mesh.matrix.identity(); it.mesh.matrixWorldNeedsUpdate = true; }
    if (F.hidden.length) {
      for (const o of F.hidden) o.visible = true;
      this._applyGroupVis();                  // (un groupe que la logique cache le reste ; une dalle brisée aussi)
      if (this._broken) this.setBroken(this._broken);
    }
  }

  // Groupe visible ou non (éditeur : calque masqué ; course : logique du circuit). Gardé d'une reconstruction à l'autre.
  setGroupVisible(g, visible) {
    if (!this.groupVis) this.groupVis = new Map();
    this.groupVis.set(g | 0, !!visible);
    for (const c of this.group.children) if (c.userData.g === (g | 0)) c.visible = !!visible && !this._isBrokenGlass(c);      // (TECH-019 : une dalle brisée ne redevient pas visible par la logique)
  }
  _isBrokenGlass(grp) {
    if (!this._broken || !this._broken.size) return false;
    for (const g of this.glassGroups) if (g.grp === grp) return this._broken.has(g.tile);
    return false;
  }
  _applyGroupVis() {
    if (!this.groupVis || !this.groupVis.size) return;
    for (const c of this.group.children) if (c.userData.g && this.groupVis.get(c.userData.g) === false) c.visible = false;
  }

  _buildChunk(b) {
    this.chunkBuilds++;
    const gb = new GeoBuilder(), glow = new GeoBuilder(), fx = new FxBuilder();
    for (const tile of b.tiles) buildTileInto(gb, glow, tile, this.track, fx);
    for (const d of b.decos) buildDecoInto(gb, glow, d);
    const meshes = [];
    if (!gb.empty) {
      const mesh = new THREE.Mesh(gb.build(), this.materials.solid);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      meshes.push(mesh);
    }
    if (!glow.empty) meshes.push(new THREE.Mesh(glow.build(), this.materials.glow));
    if (!fx.empty && this.materials.fx) meshes.push(this._fxMesh(fx));
    for (const m of meshes) {
      m.matrixAutoUpdate = false;          // statique : la matrice (identité) ne se recalcule pas à chaque image
      this.group.add(m);
      this.chunkMeshes.add(m);
    }
    return { sig: b.sig, meshes, cx: b.cx, cz: b.cz };
  }

  _disposeChunk(ch) {
    for (const m of ch.meshes) {
      m.geometry.dispose();
      this.group.remove(m);
      this.chunkMeshes.delete(m);
    }
  }

  // Couche d'effets animés (le temps passe par une variable de la matière, mise à jour juste avant le dessin).
  _fxMesh(builder) {
    const mesh = new THREE.Mesh(builder.build(), this.materials.fx), mat = this.materials.fx;
    mesh.onBeforeRender = () => { mat.uniforms.uTime.value = performance.now() / 1000; };
    mesh.receiveShadow = false;
    return mesh;
  }

  // ---- Décorations lumineuses (projecteurs, lanternes, lampadaires) -------------------------------------------------------------
  // Chaque lampe a un groupe dynamique (faisceau tournant, halo) ; la lumière réelle vient d'un petit nombre de lumières partagées
  // (voir renderOptions.lightBudget) attribuées à chaque image aux lampes les plus proches de la caméra. La couleur de la lumière suit celle de l'objet.
  _addLamp(d) {
    const L = LIGHT_DECOS[d.k];
    const grp = new THREE.Group();
    grp.position.set(d.x, d.y, d.z); setDecoRotation(grp, d); grp.scale.setScalar(d.s || 1);
    grp.userData.lamp = true;
    const hex = decoColor(d) || L.color;
    const col = new THREE.Color(hex);
    const lamp = { d, L, grp, col, hex, head: null, mats: [], phase: ((d.x * 12.9898 + d.z * 78.233) % 6.283 + 6.283) % 6.283 };
    const mat = (o) => { const m = new THREE.MeshBasicMaterial({ color: col.clone(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, ...o }); lamp.mats.push(m); return m; };
    if (L.type === 'spot') {
      const head = new THREE.Group(); head.position.y = L.y; grp.add(head);
      const phi = Math.PI / 2 + L.tilt;
      const cone = (r, len, op) => { const g = new THREE.ConeGeometry(r, len, 20, 1, true); g.translate(0, -len / 2, 0); g.rotateX(phi); return new THREE.Mesh(g, mat({ opacity: op })); };
      const r = L.beam * Math.tan(L.angle);
      head.add(cone(r, L.beam, 0.06), cone(r * 0.4, L.beam, 0.11));
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.75, 2.0, 12).rotateX(phi), new THREE.MeshStandardMaterial({ color: '#2f3247', roughness: 0.6 }));
      barrel.position.set(0, Math.sin(L.tilt) * 0.7, -Math.cos(L.tilt) * 0.7);
      barrel.userData.own = true;
      head.add(barrel);
      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.5, 12).rotateX(phi - Math.PI / 2 + Math.PI), mat({ opacity: 0.95 }));
      lens.position.set(0, Math.sin(L.tilt) * 1.55, -Math.cos(L.tilt) * 1.55);
      head.add(lens);
      lamp.head = head;
    } else {
      const halo = new THREE.Mesh(new THREE.SphereGeometry(L.type === 'point' && L.y > 6 ? 1.5 : 1.1, 10, 8), mat({ opacity: 0.12 }));
      halo.position.set(d.k === 'streetLamp' ? 1.8 : 0, L.y - (d.k === 'streetLamp' ? 0.2 : d.k === 'lanternHang' ? 0.1 : 0), 0);
      grp.add(halo);
    }
    this.group.add(grp);
    this.lamps.push(lamp);
  }

  _initLightPool() {
    this.pool = null;
    if (!this.lamps || !this.lamps.length) return;
    const b = renderOptions.lightBudget, pool = { points: [], spots: [] };
    for (let i = 0; i < b.point; i++) { const l = new THREE.PointLight('#ffffff', 0, 40, 2); l.userData.pool = true; this.group.add(l); pool.points.push(l); }
    for (let i = 0; i < b.spot; i++) {
      const l = new THREE.SpotLight('#ffffff', 0, 120, 0.3, 0.55, 1.6);
      l.userData.pool = true; this.group.add(l); this.group.add(l.target); pool.spots.push(l);
    }
    this.pool = pool;
  }

  // À appeler à chaque image : fait tourner les projecteurs et attribue les vraies lumières aux lampes les plus proches de pos.
  updateLights(pos, t) {
    if (!this.lamps || !this.lamps.length) return;
    const near = { point: [], spot: [] };
    for (const lamp of this.lamps) {
      const { L, d, col } = lamp;
      // La couleur ne se recalcule que si l'inspecteur vient de la changer (analyser « #rrggbb » à chaque image et pour chaque lampe coûte).
      const hex = decoColor(d) || L.color;
      if (hex !== lamp.hex) { lamp.hex = hex; col.set(hex); for (const m of lamp.mats) m.color.copy(col); }
      const ang = L.spin ? L.spin * t + lamp.phase : 0;
      if (lamp.head) lamp.head.rotation.y = ang;
      lamp.ang = ang;
      const s = d.s || 1, wy = d.y + L.y * s;
      const dx = d.x - pos.x, dy = wy - pos.y, dz = d.z - pos.z, d2 = dx * dx + dy * dy + dz * dz;
      const reach = L.range * s * 1.4;
      if (d2 < reach * reach) near[L.type].push({ lamp, d2, wy, s });
    }
    if (!this.pool) return;
    const assign = (lights, list, spot) => {
      list.sort((a, b) => a.d2 - b.d2);
      lights.forEach((light, i) => {
        const e = list[i];
        if (!e) { light.intensity = 0; return; }
        const { lamp, wy, s } = e, { L, d } = lamp;
        light.position.set(d.x, wy, d.z);
        light.color.copy(lamp.col);
        light.intensity = L.power * s;
        light.distance = L.range * s;
        if (spot) {
          const yaw = (d.ry || 0) + lamp.ang, ct = Math.cos(L.tilt);
          light.angle = L.angle;
          light.target.position.set(d.x - ct * Math.sin(yaw) * 40, wy + Math.sin(L.tilt) * 40, d.z - ct * Math.cos(yaw) * 40);
          light.target.updateMatrixWorld();
        }
      });
    };
    assign(this.pool.points, near.point, false);
    assign(this.pool.spots, near.spot, true);
  }

  // Anime les obstacles et les pièces mobiles au temps t (s, chrono de la course).
  updateMoving(t) {
    for (const o of this.obstacles) o.userData.update(t);
    for (const m of this.movers) {
      const o = this.track.moverOffset(m.tile, t, MOVO);
      if (o.a) {
        // Rotation autour du centre de la pièce : tourne le groupe, puis le replace pour que le pivot reste fixe.
        const c = Math.cos(o.a), sn = Math.sin(o.a);
        m.grp.rotation.y = o.a;
        m.grp.position.set(o.cx - (c * o.cx + sn * o.cz), o.y, o.cz - (-sn * o.cx + c * o.cz));
      } else {
        m.grp.rotation.y = 0;
        m.grp.position.set(o.x, o.y, o.z);
      }
    }
  }

  // Libère les objets dynamiques (tout sauf le maillage statique des tronçons).
  _disposeDynamic() {
    for (const c of [...this.group.children]) {
      if (this.chunkMeshes.has(c)) continue;
      if (c.isGroup) c.traverse((m) => { if (m.geometry) m.geometry.dispose(); if (c.userData.lamp && m.material) m.material.dispose(); });
      if (c.geometry) c.geometry.dispose();
      if (c.userData.own && c.material) {
        if (c.material.map) c.material.map.dispose();
        c.material.dispose();
      }
      this.group.remove(c);
    }
    this.plaques = [];
    this.obstacles = [];
    this.movers = [];
    this.glassGroups = [];
    this.lamps = [];
    this.pool = null;
  }

  // Dalles de verre brisées (voir CarPhysics.broken) : elles disparaissent ; vide = tout est restauré.
  setBroken(set) {
    this._broken = set || null;      // (gardé : rebuild() et setGroupVisible() le réappliquent, TECH-019)
    for (const g of this.glassGroups) g.grp.visible = !(set && set.has(g.tile)) && !(g.tile.g && this.groupVis && this.groupVis.get(g.tile.g) === false);      // (une dalle d'un groupe caché reste cachée)
  }

  dispose() {
    this._disposeDynamic();
    for (const ch of this.chunks.values()) this._disposeChunk(ch);
    this.chunks.clear();
    if (this.dimMat) this.dimMat.dispose();
    this.group.removeFromParent();
  }
}

// Maillage isolé d'une pièce (aperçu de l'éditeur).
export function buildTileMesh(tile, material, glowMaterial) {
  const gb = new GeoBuilder();
  const glow = new GeoBuilder();
  buildTileInto(gb, glow, tile, null);
  const g = new THREE.Group();
  g.add(new THREE.Mesh(gb.build(), material));
  if (!glow.empty) g.add(new THREE.Mesh(glow.build(), glowMaterial || material));
  return g;
}
