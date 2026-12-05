import {build} from 'esbuild';
import {createRequire} from 'node:module';
import {readFile,mkdir} from 'node:fs/promises';
const require=createRequire(import.meta.url),pkg=JSON.parse(await readFile(new URL('../node_modules/@neon/auth/package.json',import.meta.url),'utf8'));
if(pkg.version!=='0.8.2')throw Error('Pinned Neon Auth SDK version mismatch');
await mkdir(new URL('../vendor/',import.meta.url),{recursive:true});
await build({entryPoints:[require.resolve('@neon/auth')],outfile:new URL('../vendor/neon-auth.js',import.meta.url).pathname,bundle:true,format:'esm',platform:'browser',target:['es2020'],minify:true,legalComments:'eof',banner:{js:'// Official @neon/auth 0.8.2; generated from package-lock.json by scripts/build-auth-vendor.mjs.'}});
