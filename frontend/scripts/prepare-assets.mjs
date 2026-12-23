import { mkdir, stat } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(__dirname, '..')
const staging = path.join(root, '.asset-staging')
const srcImages = path.join(root, 'src', 'assets', 'images')
const publicDir = path.join(root, 'public')

const jobs = [
  {
    input: 'hero-retail.jpg',
    output: 'hero/retail-excellence.webp',
    width: 1400,
    height: 1050,
    fit: 'cover',
    position: 'centre',
  },
  {
    input: 'about-team.jpg',
    output: 'about/team-fitout.webp',
    width: 1200,
    height: 900,
    fit: 'cover',
    position: 'centre',
  },
  {
    input: 'about-progress.jpg',
    output: 'about/interior-progress.webp',
    width: 1200,
    height: 900,
    fit: 'cover',
    position: 'centre',
  },
  {
    input: 'bvlgari.jpg',
    output: 'projects/bvlgari-store.webp',
    width: 1200,
    height: 900,
    fit: 'cover',
    position: 'top',
  },
  {
    input: 'givenchy.jpg',
    output: 'projects/givenchy-glass.webp',
    width: 1200,
    height: 900,
    fit: 'cover',
    position: 'centre',
  },
  {
    input: 'airshaft.jpg',
    output: 'projects/high-park-airshaft.webp',
    width: 1200,
    height: 900,
    fit: 'cover',
    position: 'left',
  },
  {
    input: 'balcony.jpg',
    output: 'projects/orean-balcony.webp',
    width: 1200,
    height: 900,
    fit: 'cover',
    position: 'top',
  },
  {
    input: 'one-ayala-chute.jpg',
    output: 'projects/one-ayala-chute.webp',
    width: 1200,
    height: 900,
    fit: 'cover',
    position: 'centre',
  },
  {
    input: 'fence.jpg',
    output: 'projects/orean-perimeter-fence.webp',
    width: 1200,
    height: 900,
    fit: 'cover',
    position: 'centre',
  },
]

for (const job of jobs) {
  const inputPath = path.join(staging, job.input)
  const outputPath = path.join(srcImages, job.output)
  await mkdir(path.dirname(outputPath), { recursive: true })

  const info = await sharp(inputPath)
    .rotate()
    .resize({
      width: job.width,
      height: job.height,
      fit: job.fit,
      position: job.position,
      withoutEnlargement: true,
    })
    .webp({ quality: 82, effort: 5, smartSubsample: true })
    .toFile(outputPath)

  console.log(`${job.output}: ${info.width}x${info.height} (${Math.round(info.size / 1024)} KB)`)
}

const logoSrc = path.join(staging, 'pptx/ppt/media/image69.jpg')
const brandDir = path.join(srcImages, 'brand')
await mkdir(brandDir, { recursive: true })

await sharp(logoSrc)
  .rotate()
  .resize(420, 420, { fit: 'contain', background: '#ffffff' })
  .png({ compressionLevel: 9, palette: true })
  .toFile(path.join(brandDir, 'mmc-logo.png'))

await sharp(logoSrc)
  .rotate()
  .resize(64, 64, { fit: 'contain', background: '#ffffff' })
  .png({ compressionLevel: 9 })
  .toFile(path.join(publicDir, 'favicon.png'))

const heroPath = path.join(staging, 'hero-retail.jpg')
const ogOverlay = Buffer.from(`
  <svg width="1200" height="630" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="shade" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stop-color="#091A2A" stop-opacity="0.97"/>
        <stop offset="0.56" stop-color="#0D2942" stop-opacity="0.88"/>
        <stop offset="1" stop-color="#0D2942" stop-opacity="0.30"/>
      </linearGradient>
    </defs>
    <rect width="1200" height="630" fill="url(#shade)"/>
    <rect x="68" y="76" width="64" height="7" fill="#F4C542"/>
    <text x="68" y="128" fill="#F4C542" font-family="Arial, Helvetica, sans-serif" font-size="22" font-weight="700" letter-spacing="3">MMC CONSTRUCTION SERVICES</text>
    <text x="68" y="258" fill="#FFFFFF" font-family="Arial Narrow, Arial, sans-serif" font-size="88" font-weight="800" letter-spacing="-1">BUILT RIGHT.</text>
    <text x="68" y="348" fill="#F4C542" font-family="Arial Narrow, Arial, sans-serif" font-size="88" font-weight="800" letter-spacing="-1">BUILT TO LAST.</text>
    <rect x="68" y="402" width="420" height="2" fill="#FFFFFF" fill-opacity="0.22"/>
    <text x="68" y="454" fill="#D8E2EA" font-family="Arial, Helvetica, sans-serif" font-size="25">Design-build · Renovation · Fit-out · Engineering</text>
    <text x="68" y="566" fill="#FFFFFF" font-family="Arial, Helvetica, sans-serif" font-size="20" font-weight="700" letter-spacing="2">M.M. CARPIO CONSTRUCTION SERVICES · SINCE 2021</text>
  </svg>
`)

await sharp(heroPath)
  .rotate()
  .resize(1200, 630, { fit: 'cover', position: 'centre' })
  .composite([{ input: ogOverlay, blend: 'over' }])
  .jpeg({ quality: 86, mozjpeg: true })
  .toFile(path.join(publicDir, 'og-image.jpg'))

for (const file of [
  'hero/retail-excellence.webp',
  'about/team-fitout.webp',
  'about/interior-progress.webp',
  'projects/bvlgari-store.webp',
  'projects/givenchy-glass.webp',
  'projects/high-park-airshaft.webp',
  'projects/orean-balcony.webp',
  'projects/one-ayala-chute.webp',
  'projects/orean-perimeter-fence.webp',
  'brand/mmc-logo.png',
]) {
  const full = path.join(srcImages, file)
  const info = await stat(full)
  console.log(`asset ready: ${file} (${Math.round(info.size / 1024)} KB)`)
}

console.log('Public assets: favicon.png, og-image.jpg')
