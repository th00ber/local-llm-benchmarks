import * as THREE from 'three'

export function makeRoadTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 256
  const g = c.getContext('2d')!
  g.fillStyle = '#14161f'
  g.fillRect(0, 0, 256, 256)
  for (let i = 0; i < 500; i++) {
    g.fillStyle = `rgba(255,255,255,${Math.random() * 0.03})`
    g.fillRect(Math.random() * 256, Math.random() * 256, 2, 2)
  }
  g.fillStyle = 'rgba(0, 229, 255, 0.85)'
  g.fillRect(6, 0, 5, 256)
  g.fillRect(245, 0, 5, 256)
  g.fillStyle = 'rgba(255, 255, 255, 0.5)'
  for (let y = 0; y < 256; y += 64) {
    g.fillRect(125, y, 6, 32)
  }
  const tex = new THREE.CanvasTexture(c)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  return tex
}

export function makeGridTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 256
  const g = c.getContext('2d')!
  g.fillStyle = '#0a0c16'
  g.fillRect(0, 0, 256, 256)
  g.strokeStyle = 'rgba(0, 229, 255, 0.16)'
  g.lineWidth = 2
  g.strokeRect(1, 1, 254, 254)
  g.strokeStyle = 'rgba(0, 229, 255, 0.07)'
  g.lineWidth = 1
  for (let i = 64; i < 256; i += 64) {
    g.beginPath()
    g.moveTo(i, 0)
    g.lineTo(i, 256)
    g.stroke()
    g.beginPath()
    g.moveTo(0, i)
    g.lineTo(256, i)
    g.stroke()
  }
  const tex = new THREE.CanvasTexture(c)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(80, 80)
  return tex
}

export function makeWindowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 64
  c.height = 128
  const g = c.getContext('2d')!
  g.fillStyle = '#05060c'
  g.fillRect(0, 0, 64, 128)
  let seed = 42
  const rand = () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  for (let y = 4; y < 124; y += 10) {
    for (let x = 4; x < 60; x += 10) {
      if (rand() < 0.45) {
        g.fillStyle = rand() < 0.7 ? 'rgba(140, 220, 255, 0.9)' : 'rgba(255, 200, 130, 0.9)'
        g.fillRect(x, y, 5, 6)
      }
    }
  }
  const tex = new THREE.CanvasTexture(c)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  return tex
}

export function makeCheckerTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 128
  c.height = 32
  const g = c.getContext('2d')!
  const cell = 16
  for (let y = 0; y < 2; y++) {
    for (let x = 0; x < 8; x++) {
      g.fillStyle = (x + y) % 2 === 0 ? '#e8e8f0' : '#101018'
      g.fillRect(x * cell, y * cell, cell, cell)
    }
  }
  const tex = new THREE.CanvasTexture(c)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  return tex
}

export function makeStartBannerTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 96
  const g = c.getContext('2d')!
  g.fillStyle = 'rgba(8, 12, 26, 0.92)'
  g.fillRect(0, 0, 512, 96)
  g.strokeStyle = 'rgba(0, 229, 255, 0.9)'
  g.lineWidth = 4
  g.strokeRect(4, 4, 504, 88)
  g.fillStyle = '#7df9ff'
  g.font = 'bold 54px "Segoe UI", sans-serif'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillText('START', 256, 50)
  return new THREE.CanvasTexture(c)
}
