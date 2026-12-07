import test from 'node:test';import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,readFileSync,writeFileSync,rmSync} from 'node:fs';import {tmpdir} from 'node:os';import {join} from 'node:path';
import {prepareDebug,finalizeDebug,debugPackage} from '../scripts/prepare-debug-wrapper.mjs';
test('private diagnostic wrapper pins isolated staging, Access navigation, current lockfile and truthful signing evidence',()=>{
 const root=mkdtempSync(join(tmpdir(),'kasii-debug-wrapper-'));
 try{
  const evidence=prepareDebug(root,1004,'a'.repeat(40)),config=JSON.parse(readFileSync(join(root,'capacitor.config.json')));
  assert.equal(config.appId,debugPackage);assert.equal(config.server.url,'https://kasii-food-hub-neon-staging.pages.dev/neon-customer.html');assert.deepEqual(config.server.allowNavigation,['siboniisozulu.cloudflareaccess.com']);
  const dependencies=JSON.parse(readFileSync(join(root,'package.json')));assert.equal(dependencies.dependencies['@capacitor/android'],'7.6.9');
  assert.equal(evidence.signing,'EPHEMERAL_DEBUG');assert.equal(evidence.permanentUpdateCompatibility,'NOT_CLAIMED');assert.equal(evidence.liveAcceptance,'NOT_TESTED');
  assert.throws(()=>prepareDebug(root,1005,'b'.repeat(40)),/overwrite/);
  const android=join(root,'android');mkdirSync(join(android,'app'),{recursive:true});writeFileSync(join(android,'variables.gradle'),'ext { minSdkVersion = 23 }');writeFileSync(join(android,'app/build.gradle'),'android { defaultConfig { applicationId "'+debugPackage+'"\nversionCode 1\nversionName "1.0" } }');
  mkdirSync(join(android,'app/src/main'),{recursive:true});writeFileSync(join(android,'app/src/main/AndroidManifest.xml'),'<manifest><application /></manifest>');
  finalizeDebug(android,1004);finalizeDebug(android,1004);assert.match(readFileSync(join(android,'variables.gradle'),'utf8'),/minSdkVersion = 26/);assert.match(readFileSync(join(android,'app/build.gradle'),'utf8'),/versionCode 1004/);
  const manifest=readFileSync(join(android,'app/src/main/AndroidManifest.xml'),'utf8');for(const name of ['ACCESS_COARSE_LOCATION','ACCESS_FINE_LOCATION'])assert.equal(manifest.split('android.permission.'+name).length-1,1);
  writeFileSync(join(android,'app/build.gradle'),'applicationId "za.co.kasiifoodhub.beta"');assert.throws(()=>finalizeDebug(android,1005),/identity/);
 }finally{rmSync(root,{recursive:true,force:true});}
});
test('debug preparation refuses unbound source and invalid Android version before writing',()=>{
 for(const [version,source] of [[0,'a'.repeat(40)],[1,'0'.repeat(40)],[1,'a'.repeat(39)]])assert.throws(()=>prepareDebug('/tmp/unwritten-kasii-wrapper',version,source));
});
