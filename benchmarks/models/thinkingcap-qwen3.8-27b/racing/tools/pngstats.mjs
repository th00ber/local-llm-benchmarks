import { readFileSync } from 'node:fs'
import { inflateSync } from 'node:zlib'

const file = process.argv[2]
const buf = readFileSync(file)

let offset = 8
let width = 0
let height = 0
let bitDepth = 0
let colorType = 0
const idat = []
while (offset < buf.length) {
  const len = buf.readUInt32BE(offset)
  const type = buf.toString('ascii', offset + 4, offset + 8)
  const data = buf.subarray(offset + 8, offset + 8 + len)
  if (type === 'IHDR') {
    width = data.readUInt32BE(0)
    height = data.readUInt32BE(4)
    bitDepth = data[8]
    colorType = data[9]
  } else if (type === 'IDAT') {
    idat.push(data)
  }
  offset += 12 + len
}

const channels = colorType === 6 ? 4 : colorType === 2 ? 3 : colorType === 0 ? 1 : 2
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

let sumR = 0
let sumG = 0
let sumB = 0
let sumSq = 0
let bright = 0
const region = (x0, y0, x1, y1) => {
  let r = 0
  let g = 0
  let b = 0
  let n = 0
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const i = (y * width + x) * channels
      r += px[i]
      g += px[i + 1]
      b += px[i + 2]
      n++
    }
  }
  return [Math.round(r / n), Math.round(g / n), Math.round(b / n)]
}

for (let i = 0; i < width * height; i++) {
  const r = px[i * channels]
  const g = px[i * channels + 1]
  const b = px[i * channels + 2]
  sumR += r
  sumG += g
  sumB += b
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b
  sumSq += lum * lum
  if (lum > 128) bright++
}

const n = width * height
const meanLum = (0.2126 * sumR + 0.7152 * sumG + 0.0722 * sumB) / n
const varLum = sumSq / n - meanLum * meanLum
console.log(`size: ${width}x${height}, channels: ${channels}`)
console.log(`avg RGB: [${Math.round(sumR / n)}, ${Math.round(sumG / n)}, ${Math.round(sumB / n)}]`)
console.log(`avg luminance: ${meanLum.toFixed(1)}, std dev: ${Math.sqrt(Math.max(0, varLum)).toFixed(1)}`)
console.log(`bright pixels (>128): ${(100 * bright / n).toFixed(1)}%`)
console.log(`top-left:    ${region(0, 0, 64, 64)}`)
console.log(`top-right:   ${region(width - 64, 0, width, 64)}`)
console.log(`center:      ${region(width / 2 - 64, height / 2 - 64, width / 2 + 64, height / 2 + 64)}`)
console.log(`bottom-left: ${region(0, height - 64, 64, height)}`)
console.log(`bottom-right:${region(width - 64, height - 64, width, height)}`)
