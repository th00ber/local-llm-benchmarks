import { readFileSync } from 'node:fs'
import { inflateSync } from 'node:zlib'

const file = process.argv[2]
const buf = readFileSync(file)

let offset = 8
let width = 0
let height = 0
let colorType = 0
const idat = []
while (offset < buf.length) {
  const len = buf.readUInt32BE(offset)
  const type = buf.toString('ascii', offset + 4, offset + 8)
  const data = buf.subarray(offset + 8, offset + 8 + len)
  if (type === 'IHDR') {
    width = data.readUInt32BE(0)
    height = data.readUInt32BE(4)
    colorType = data[9]
  } else if (type === 'IDAT') {
    idat.push(data)
  }
  offset += 12 + len
}

const channels = colorType === 6 ? 4 : 3
const raw = inflateSync(Buffer.concat(idat))
const stride = width * channels
const px = Buffer.alloc(width * height * channels)

let pos = 0
for (let y = 0; y < height; y++) {
  const filter = raw[pos++]
  const row = raw.subarray(pos, pos + stride)
  pos += stride
  for (let x = 0; x < width; x++) {
    for (let c = 0; c < channels; c++) {
      const i = y * stride + x * channels + c
      let v = row[x * channels + c]
      const left = x > 0 ? px[i - channels] : 0
      const up = y > 0 ? px[i - stride] : 0
      const ul = x > 0 && y > 0 ? px[i - stride - channels] : 0
      if (filter === 1) v = (v + left) & 255
      else if (filter === 2) v = (v + up) & 255
      else if (filter === 3) v = (v + ((left + up) >> 1)) & 255
      else if (filter === 4) {
        const p = left + up - ul
        const pa = Math.abs(p - left)
        const pb = Math.abs(p - up)
        const pc = Math.abs(p - ul)
        v = (v + (pa <= pb && pa <= pc ? left : pb <= pc ? up : ul)) & 255
      }
      px[i] = v
    }
  }
}

let pink = 0
let cyan = 0
let pinkX = 0
let pinkY = 0
for (let y = 0; y < height; y++) {
  for (let x = 0; x < width; x++) {
    const i = (y * width + x) * channels
    const r = px[i]
    const g = px[i + 1]
    const b = px[i + 2]
    if (r > 120 && g < 90 && b > 60 && r > b && b > g) {
      pink++
      pinkX += x
      pinkY += y
    }
    if (g > 120 && b > 120 && r < 100) {
      cyan++
    }
  }
}
const n = width * height
console.log(`pink (car body) pixels: ${pink} (${(100 * pink / n).toFixed(2)}%)`)
if (pink > 0) {
  console.log(`pink centroid: (${Math.round(pinkX / pink)}, ${Math.round(pinkY / pink)}) of ${width}x${height}`)
}
console.log(`cyan (neon) pixels: ${cyan} (${(100 * cyan / n).toFixed(2)}%)`)
