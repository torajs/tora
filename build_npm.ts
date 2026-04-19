import { build, emptyDir } from 'jsr:@deno/dnt'

await emptyDir('./npm')

await build({
  entryPoints: [
    { name: '.', path: './src/mod.ts' },
    { name: './node', path: './src/adaptor/node/node-adaptor.ts' },
  ],
  outDir: './npm',
  shims: {
    deno: true,
  },
  compilerOptions: {
    lib: ['ESNext', 'DOM', 'DOM.Iterable', 'ESNext.Collection'],
    target: 'ES2022',
  },
  package: {
    name: '@torajs/tora',
    version: '0.1.6',
    description: 'A lightweight web framework with a declarative map() API for Deno, Bun and Node.js',
    license: 'MIT',
    keywords: ['web', 'framework', 'http', 'router', 'middleware', 'deno', 'node'],
    homepage: 'https://github.com/torajs/tora',
    repository: {
      type: 'git',
      url: 'git+https://github.com/torajs/tora.git',
    },
    engines: {
      node: '>=18.0.0',
    },
    devDependencies: {
      '@types/node': '~18.0.0',
    },
  },
  test: true,
  postBuild() {
    Deno.copyFileSync('README.md', 'npm/README.md')
    Deno.copyFileSync('LICENSE', 'npm/LICENSE')
  },
})
