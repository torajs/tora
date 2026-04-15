import { build, emptyDir } from 'jsr:@deno/dnt'

await emptyDir('./npm')

await build({
  entryPoints: [
    { name: '.', path: './src/mod.ts' },
    { name: './node', path: './src/node-adaptor.ts' },
  ],
  outDir: './npm',
  shims: {
    deno: false,
  },
  compilerOptions: {
    lib: ['ES2022', 'DOM', 'DOM.Iterable'],
    target: 'ES2022',
  },
  package: {
    name: '@torajs/tora',
    version: '0.1.3',
    description: 'A lightweight web framework with a declarative map() API for Deno and Node.js',
    license: 'MIT',
    keywords: ['web', 'framework', 'http', 'router', 'middleware', 'deno', 'node'],
    homepage: 'https://github.com/your-username/tora',
    repository: {
      type: 'git',
      url: 'https://github.com/your-username/tora.git',
    },
    engines: {
      node: '>=18.0.0',
    },
    devDependencies: {
      '@types/node': '~18.0.0',
    },
  },
  postBuild() {
    Deno.copyFileSync('README.md', 'npm/README.md')
    Deno.copyFileSync('LICENSE', 'npm/LICENSE')
  },
})
