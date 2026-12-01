import { defineConfig, loadEnv, transformWithOxc } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// Custom plugin to transform React JSX syntax inside pure .js files in both dev and production
const jsxInJsPlugin = () => ({
  name: 'jsx-in-js',
  enforce: 'pre',
  async transform(code, id) {
    if (id.endsWith('.js') && !id.includes('node_modules')) {
      const result = await transformWithOxc(code, id, {
        lang: 'jsx',
        jsx: { runtime: 'automatic' },
      })
      return {
        code: result.code,
        map: result.map,
      }
    }
  },
})

// Startup diagnostic plugin: prints helpful messages if required VITE_* vars are missing or invalid
const frontendEnvGuardPlugin = () => ({
  name: 'frontend-env-guard',
  configResolved(config) {
    const loaded = loadEnv(config.mode, config.root, 'VITE_')
    const requiredVars = ['VITE_API_BASE_URL', 'VITE_BACKEND_URL', 'VITE_APP_URL']
    const issues = []

    for (const key of requiredVars) {
      const raw = (loaded[key] || process.env[key] || '').trim()
      if (!raw) {
        issues.push(`Missing ${key} in frontend/.env. See frontend/README.md.`)
        continue
      }
      if (raw.endsWith('/')) {
        issues.push(`Invalid ${key} ("${raw}"): remove the trailing slash.`)
        continue
      }
      try {
        const parsed = new URL(raw)
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
          issues.push(`Invalid ${key} ("${raw}"): must start with http:// or https://.`)
        }
      } catch {
        issues.push(`Invalid ${key} ("${raw}"): must be a valid URL.`)
      }
    }

    if (issues.length > 0) {
      console.error('\n⚠️  Frontend Environment Configuration Issue:')
      for (const issue of issues) {
        console.error(`   - ${issue}`)
      }
      console.error('   Restart the Vite server after updating frontend/.env.\n')
    }
  },
})

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    jsxInJsPlugin(),
    frontendEnvGuardPlugin(),
    react(),
    tailwindcss(),
  ],
  server: {
    port: 3000,
    historyApiFallback: true,
  },
})
