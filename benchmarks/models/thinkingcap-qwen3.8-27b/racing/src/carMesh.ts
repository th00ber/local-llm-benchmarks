import * as THREE from 'three'

export interface CarModel {
  group: THREE.Group
  bodyMat: THREE.MeshStandardMaterial
}

function makeSoftGlowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 256
  const g = c.getContext('2d')!
  const grad = g.createRadialGradient(128, 128, 0, 128, 128, 128)
  grad.addColorStop(0, 'rgba(0, 229, 255, 0.9)')
  grad.addColorStop(0.35, 'rgba(0, 170, 255, 0.4)')
  grad.addColorStop(0.7, 'rgba(80, 60, 255, 0.12)')
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)')
  g.fillStyle = grad
  g.fillRect(0, 0, 256, 256)
  return new THREE.CanvasTexture(c)
}

export function buildCarMesh(): CarModel {
  const g = new THREE.Group()

  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0xe8288f,
    roughness: 0.28,
    metalness: 0.65,
  })
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x1a1030,
    roughness: 0.4,
    metalness: 0.7,
  })
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x101826,
    roughness: 0.12,
    metalness: 0.9,
  })
  const wheelMat = new THREE.MeshStandardMaterial({
    color: 0x0a0c12,
    roughness: 0.8,
    metalness: 0.3,
  })
  const glowCyan = new THREE.MeshBasicMaterial({ color: new THREE.Color(0, 2.4, 2.8) })
  const glowMagenta = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.8, 0.4, 1.4) })
  const glowRed = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 0.2, 0.35) })
  const headMat = new THREE.MeshBasicMaterial({ color: 0xffffff })

  // Inner group uses: +X = forward, +Y = up, +Z = right side.
  // Rotated so that forward ends up at -Z (the game's convention).
  const body = new THREE.Group()
  body.rotation.y = Math.PI / 2
  g.add(body)

  // Main body: extruded side profile with beveled edges
  const profile = new THREE.Shape()
  profile.moveTo(2.7, 0.3)
  profile.lineTo(2.72, 0.55)
  profile.lineTo(2.45, 0.8)
  profile.lineTo(1.5, 0.98)
  profile.lineTo(0.55, 1.0)
  profile.lineTo(-0.15, 1.25)
  profile.lineTo(-0.95, 1.22)
  profile.lineTo(-1.55, 1.0)
  profile.lineTo(-2.3, 0.95)
  profile.lineTo(-2.45, 0.6)
  profile.lineTo(-2.35, 0.3)
  profile.lineTo(-1.6, 0.24)
  profile.lineTo(1.8, 0.24)
  profile.closePath()
  const bodyGeo = new THREE.ExtrudeGeometry(profile, {
    depth: 1.9,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.06,
    bevelSegments: 2,
    curveSegments: 6,
  })
  bodyGeo.translate(0, 0, -0.95)
  body.add(new THREE.Mesh(bodyGeo, bodyMat))

  // Canopy / glass bubble rising above the roofline
  const canopyShape = new THREE.Shape()
  canopyShape.moveTo(0.55, 0.98)
  canopyShape.lineTo(-0.1, 1.55)
  canopyShape.lineTo(-0.95, 1.5)
  canopyShape.lineTo(-1.4, 0.98)
  canopyShape.closePath()
  const canopyGeo = new THREE.ExtrudeGeometry(canopyShape, {
    depth: 1.3,
    bevelEnabled: true,
    bevelThickness: 0.05,
    bevelSize: 0.05,
    bevelSegments: 2,
  })
  canopyGeo.translate(0, 0, -0.65)
  body.add(new THREE.Mesh(canopyGeo, glassMat))

  // Front splitter
  const splitter = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.1, 1.9), darkMat)
  splitter.position.set(2.55, 0.2, 0)
  body.add(splitter)
  const splitterGlow = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.04, 1.7), glowCyan)
  splitterGlow.position.set(2.55, 0.27, 0)
  body.add(splitterGlow)

  // Side skirts
  for (const sz of [-0.97, 0.97]) {
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.14, 0.12), darkMat)
    skirt.position.set(0.1, 0.28, sz)
    body.add(skirt)
    const skirtGlow = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.04, 0.05), glowMagenta)
    skirtGlow.position.set(0.1, 0.36, sz)
    body.add(skirtGlow)
  }

  // Rear diffuser
  const diffuser = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.16, 1.8), darkMat)
  diffuser.position.set(-2.4, 0.26, 0)
  body.add(diffuser)

  // Rear wing with endplates and supports
  const wing = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.08, 2.2), darkMat)
  wing.position.set(-2.05, 1.35, 0)
  body.add(wing)
  const wingGlow = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.05, 2.2), glowMagenta)
  wingGlow.position.set(-1.72, 1.35, 0)
  body.add(wingGlow)
  for (const sz of [-1.1, 1.1]) {
    const endplate = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.38, 0.06), darkMat)
    endplate.position.set(-2.05, 1.35, sz)
    body.add(endplate)
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.42, 0.16), darkMat)
    post.position.set(-2.0, 1.12, sz * 0.55)
    body.add(post)
  }

  // Tail light bar
  const tailBar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.12, 1.7), glowRed)
  tailBar.position.set(-2.48, 0.62, 0)
  body.add(tailBar)

  // Headlights
  for (const sz of [-0.55, 0.55]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.1, 0.5), headMat)
    hl.position.set(2.58, 0.6, sz)
    hl.rotation.z = -0.25
    body.add(hl)
  }

  // Engine cover glow strip
  const engineGlow = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.04, 1.2), glowCyan)
  engineGlow.position.set(-1.7, 1.0, 0)
  body.add(engineGlow)

  // Hood accent line
  const hoodLine = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.03, 0.12), glowCyan)
  hoodLine.position.set(1.5, 0.99, 0)
  body.add(hoodLine)

  // Wheels with glowing rims (axis along the car's width, +Z)
  const wheelGeo = new THREE.CylinderGeometry(0.45, 0.45, 0.42, 20)
  wheelGeo.rotateX(Math.PI / 2)
  const rimGeo = new THREE.TorusGeometry(0.3, 0.05, 8, 24)
  for (const [wx, wz] of [
    [1.35, -1.02],
    [1.35, 1.02],
    [-1.35, -1.02],
    [-1.35, 1.02],
  ]) {
    const w = new THREE.Mesh(wheelGeo, wheelMat)
    w.position.set(wx, 0.45, wz)
    body.add(w)
    const rim = new THREE.Mesh(rimGeo, glowCyan)
    rim.position.set(wx, 0.45, wz)
    body.add(rim)
  }

  // Soft underglow (radial gradient, additive)
  const underglow = new THREE.Mesh(
    new THREE.PlaneGeometry(6.0, 3.8),
    new THREE.MeshBasicMaterial({
      map: makeSoftGlowTexture(),
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  )
  underglow.rotation.x = -Math.PI / 2
  underglow.position.y = 0.06
  body.add(underglow)

  // Blob shadow
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(1.7, 24),
    new THREE.MeshBasicMaterial({
      color: 0x000000,
      transparent: true,
      opacity: 0.4,
      depthWrite: false,
    }),
  )
  shadow.rotation.x = -Math.PI / 2
  shadow.position.y = 0.045
  body.add(shadow)

  return { group: g, bodyMat }
}
