import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

/**
 * 兼容国产手机浏览器 / 微信内置 WebView / 旧版 iOS Safari & Chromium (<111 / <99)：
 * 1. 按级联顺序展开 Tailwind v4 生成的 @layer 块，避免不支持 @layer 的旧内核整张样式表失效；
 * 2. 提取 @property 初始值写入全局兜底，避免不支持 @property 的内核丢失阴影/渐变/位移变量；
 * 3. 为 100dvh 补齐 100vh 回退，将 overflow-x:clip 降级为 overflow-x:hidden。
 */
function legacyCssCompatPlugin(): Plugin {
  type BucketKey = 'properties' | 'theme' | 'base' | 'components' | 'utilities' | 'other'
  const order: readonly BucketKey[] = ['properties', 'theme', 'base', 'components', 'utilities', 'other']

  function isBucketKey(s: string): s is BucketKey {
    return (order as readonly string[]).includes(s)
  }

  function unwrapLayers(css: string): string {
    const buckets: Record<BucketKey, string[]> = {
      properties: [],
      theme: [],
      base: [],
      components: [],
      utilities: [],
      other: [],
    }
    const unlayered: string[] = []
    const propDefaults: string[] = []

    let i = 0
    const n = css.length

    while (i < n) {
      if (css.startsWith('@property ', i)) {
        const braceStart = css.indexOf('{', i)
        if (braceStart !== -1) {
          const name = css.slice(i + 10, braceStart).trim()
          let depth = 1
          let j = braceStart + 1
          while (j < n && depth > 0) {
            if (css[j] === '{') depth++
            else if (css[j] === '}') depth--
            j++
          }
          const body = css.slice(braceStart + 1, j - 1)
          const m = body.match(/initial-value\s*:\s*([^;]+);?/)
          if (m?.[1] && name.startsWith('--')) {
            propDefaults.push(`${name}:${m[1].trim()}`)
          }
          unlayered.push(css.slice(i, j))
          i = j
          continue
        }
      }

      if (css.startsWith('@layer', i) && /[\s{]/.test(css[i + 6] ?? '')) {
        let k = i + 6
        while (k < n && css[k] !== '{' && css[k] !== ';') k++
        if (css[k] === ';') {
          i = k + 1
          continue
        }
        if (css[k] === '{') {
          const rawName = css.slice(i + 6, k).trim()
          const bucketKey: BucketKey = isBucketKey(rawName) ? rawName : 'other'
          let depth = 1
          let j = k + 1
          while (j < n && depth > 0) {
            if (css[j] === '{') depth++
            else if (css[j] === '}') depth--
            j++
          }
          const inner = css.slice(k + 1, j - 1)
          buckets[bucketKey].push(unwrapLayers(inner))
          i = j
          continue
        }
      }

      const nextLayer = css.indexOf('@layer', i + 1)
      const nextProp = css.indexOf('@property ', i + 1)
      let nextPos = n
      if (nextLayer !== -1) nextPos = Math.min(nextPos, nextLayer)
      if (nextProp !== -1) nextPos = Math.min(nextPos, nextProp)
      unlayered.push(css.slice(i, nextPos))
      i = nextPos
    }

    const fallbackRule =
      propDefaults.length > 0
        ? `*,::before,::after,::backdrop{${propDefaults.join(';')}}`
        : ''

    return [
      fallbackRule,
      ...order.flatMap((k) => buckets[k]),
      ...unlayered,
    ]
      .filter(Boolean)
      .join('\n')
  }

  return {
    name: 'legacy-css-compat',
    enforce: 'post',
    generateBundle(_options, bundle) {
      for (const file of Object.values(bundle)) {
        if (file.type === 'asset' && file.fileName.endsWith('.css') && typeof file.source === 'string') {
          let out = unwrapLayers(file.source)
          // Add vh fallback before 100dvh (without corrupting min-height/max-height into fixed height)
          out = out.replace(/(?<!min-height\s*:\s*100vh\s*;\s*)min-height\s*:\s*100dvh/g, 'min-height:100vh;min-height:100dvh')
          out = out.replace(/(?<![a-z-])height\s*:\s*100dvh/g, 'height:100vh;height:100dvh')
          // overflow-x:clip fails in Safari <16 / Chromium <90
          out = out.replace(/overflow-x\s*:\s*clip/g, 'overflow-x:hidden')
          file.source = out
        }
      }
    },
  }
}

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss(), legacyCssCompatPlugin()],
  server: {
    host: true,
    port: 5173,
  },
  build: {
    target: ['es2018', 'chrome79', 'safari13'],
    cssTarget: ['chrome79', 'safari13'],
    outDir: 'dist',
    sourcemap: false,
  },
})
