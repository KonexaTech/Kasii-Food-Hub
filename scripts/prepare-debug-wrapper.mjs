import {copyFileSync,existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {resolve,relative,isAbsolute} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';

const repository=fileURLToPath(new URL('..',import.meta.url));
export const debugPackage='za.co.kasiifoodhub.staging';
function versionCode(value){if(!Number.isSafeInteger(value)||value<1||value>2100000000)throw Error('Invalid Android version code');return value;}
export function prepareDebug(root,version,source){
 versionCode(version);
 if(!/^[a-f0-9]{40}$/.test(source)||/^0{40}$/.test(source))throw Error('Exact source SHA required');
 const target=resolve(root),inside=relative(repository,target);
 if(!inside||(!inside.startsWith('..')&&!isAbsolute(inside)))throw Error('Debug wrapper must be outside the source repository');
 if(existsSync(resolve(target,'capacitor.config.json')))throw Error('Refusing to overwrite an existing wrapper');
 mkdirSync(resolve(target,'www'),{recursive:true});
 for(const name of ['package.json','package-lock.json'])copyFileSync(resolve(repository,'android-staging',name),resolve(target,name));
 writeFileSync(resolve(target,'capacitor.config.json'),JSON.stringify({appId:debugPackage,appName:'Kasii Food Hub',webDir:'www',server:{androidScheme:'https',url:'https://kasii-food-hub-neon-staging.pages.dev/neon-customer.html',allowNavigation:['siboniisozulu.cloudflareaccess.com']}},null,2)+'\n');
 writeFileSync(resolve(target,'www/index.html'),'<!doctype html><html lang="en"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Kasii Food Hub</title><body><h1>Kasii Food Hub</h1><p>Private staging requires an internet connection. Offline orders are not submitted.</p></body></html>');
 const metadata={application:'kasii',packageId:debugPackage,sourceCommit:source,versionCode:version,versionName:'0.2.debug.'+version,minSdk:26,privateUrl:'https://kasii-food-hub-neon-staging.pages.dev/neon-customer.html',signing:'EPHEMERAL_DEBUG',distribution:'PRIVATE_DIAGNOSTIC_ONLY',permanentUpdateCompatibility:'NOT_CLAIMED',physicalInstallation:'NOT_TESTED',liveAcceptance:'NOT_TESTED'};
 writeFileSync(resolve(target,'debug-build.json'),JSON.stringify(metadata,null,2)+'\n');return metadata;
}
export function finalizeDebug(root,version){
 versionCode(version);
 const gradle=resolve(root,'app/build.gradle'),original=readFileSync(gradle,'utf8');
 if(!original.includes('applicationId "'+debugPackage+'"'))throw Error('Unexpected package identity');
 const variables=resolve(root,'variables.gradle'),before=readFileSync(variables,'utf8');
 if(!/minSdkVersion = \d+/.test(before))throw Error('Android minimum SDK declaration missing');
 writeFileSync(variables,before.replace(/minSdkVersion = \d+/,'minSdkVersion = 26'));
 writeFileSync(gradle,original.replace(/versionCode \d+/,'versionCode '+version).replace(/versionName "[^"]+"/,'versionName "0.2.debug.'+version+'"'));
 const manifest=resolve(root,'app/src/main/AndroidManifest.xml');let xml=readFileSync(manifest,'utf8');
 for(const name of ['ACCESS_COARSE_LOCATION','ACCESS_FINE_LOCATION'])if(!xml.includes('android.permission.'+name))xml=xml.replace('</manifest>','<uses-permission android:name="android.permission.'+name+'" />\n</manifest>');
 writeFileSync(manifest,xml);
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const [mode,root,raw,source]=process.argv.slice(2),version=Number(raw);
 if(mode==='prepare'){
  if(execFileSync('git',['status','--porcelain'],{cwd:repository,encoding:'utf8'}).trim())throw Error('Commit candidate before creating source-bound wrapper');
  if(execFileSync('git',['rev-parse','HEAD'],{cwd:repository,encoding:'utf8'}).trim()!==source)throw Error('Requested source differs from checkout');
  prepareDebug(root,version,source);
 }else if(mode==='finalize')finalizeDebug(root,version);else throw Error('Unknown debug preparation mode');
}
