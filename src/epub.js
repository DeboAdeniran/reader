import JSZip from 'jszip'

const DC = 'http://purl.org/dc/elements/1.1/'
const parse = (s) => new DOMParser().parseFromString(s, 'application/xml')
const resolve = (base, href) => decodeURIComponent(new URL(href, 'http://x/' + base).pathname.slice(1))

// Reads title, author and cover image out of an .epub file (an EPUB is a zip).
export async function readEpub(file) {
  const zip = await JSZip.loadAsync(file)
  const container = zip.file('META-INF/container.xml')
  if (!container) throw new Error('This doesn’t look like a valid EPUB file.')
  const opfPath = parse(await container.async('string')).querySelector('rootfile')?.getAttribute('full-path')
  const opfFile = opfPath && zip.file(opfPath)
  if (!opfFile) throw new Error('This EPUB is missing its package file.')
  const opf = parse(await opfFile.async('string'))
  const dir = opfPath.includes('/') ? opfPath.slice(0, opfPath.lastIndexOf('/') + 1) : ''

  const text = (tag) => opf.getElementsByTagNameNS(DC, tag)[0]?.textContent?.trim()
  const fallback = file.name.replace(/\.epub$/i, '')
  const title = text('title') || fallback
  const author = text('creator') || 'Unknown'

  const items = [...opf.getElementsByTagName('item')]
  const isImg = (i) => (i.getAttribute('media-type') || '').startsWith('image/')
  const coverId = [...opf.getElementsByTagName('meta')].find((m) => m.getAttribute('name') === 'cover')?.getAttribute('content')
  const item =
    items.find((i) => (i.getAttribute('properties') || '').split(' ').includes('cover-image')) ||
    items.find((i) => i.getAttribute('id') === coverId && isImg(i)) ||
    items.find((i) => isImg(i) && /cover/i.test(i.getAttribute('id') + i.getAttribute('href')))

  let cover = null
  if (item) {
    const entry = zip.file(resolve(dir, item.getAttribute('href')))
    if (entry) {
      const type = item.getAttribute('media-type')
      cover = { blob: new Blob([await entry.async('arraybuffer')], { type }), ext: type.split('/')[1].replace('jpeg', 'jpg').replace('svg+xml', 'svg') }
    }
  }
  return { title, author, cover }
}
