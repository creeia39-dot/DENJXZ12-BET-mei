import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { defineConfig, type Plugin } from 'vite';

function writeBuildMetaPlugin(): Plugin {
  return {
    name: 'denjxz-build-meta',
    apply: 'build',
    writeBundle(options, bundle) {
      const outDir = options.dir || path.resolve(__dirname, 'dist');
      let pkgVersion = '261.1.0';
      try {
        const pkg = JSON.parse(fs.readFileSync(path.resolve(__dirname, 'package.json'), 'utf-8'));
        if (pkg && typeof pkg.version === 'string' && pkg.version.trim()) {
          pkgVersion = pkg.version.trim();
        }
      } catch {
        // fallback version
      }

      const assets = Object.keys(bundle)
        .filter((fileName) => /^assets\/.+\.(js|css)$/i.test(fileName))
        .map((fileName) => `/${fileName}`)
        .sort();

      const builtAt = new Date().toISOString();
      const fingerprint = crypto
        .createHash('sha256')
        .update(`${pkgVersion}|${builtAt}|${assets.join(',')}`)
        .digest('hex')
        .slice(0, 12);

      const meta = {
        version: `v.${pkgVersion.replace(/^v\.?/i, '')}`,
        buildId: fingerprint,
        builtAt,
        assets,
      };

      fs.mkdirSync(outDir, { recursive: true });
      fs.writeFileSync(path.join(outDir, 'build-meta.json'), JSON.stringify(meta, null, 2), 'utf-8');
    },
  };
}

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss(), writeBuildMetaPlugin()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
      dedupe: ['react', 'react-dom'],
    },
    build: {
      target: ['es2020', 'chrome87', 'safari14'],
      chunkSizeWarningLimit: 900,
      rollupOptions: {
        output: {
          manualChunks: {
            'motion-vendor': ['framer-motion'],
            'charts-vendor': ['recharts'],
            'icons-vendor': ['lucide-react'],
          },
        },
      },
    },
    optimizeDeps: {
      include: [
        'react',
        'react-dom',
        'react-dom/client',
        'react/jsx-runtime',
        'react/jsx-dev-runtime',
        'framer-motion',
        'lucide-react',
        'recharts',
      ],
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
