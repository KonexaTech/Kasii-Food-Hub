import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
export const config=JSON.parse(readFileSync(new URL('../beta-android.json',import.meta.url),'utf8'));
export function prepare(root,version,source){
  if(config.id!=='za.co.kasiifoodhub.beta'||config.url!=='https://kasii-food-hub-neon-staging.pages.dev/'||config.accessGateway!=='siboniisozulu.cloudflareaccess.com'||
      !/^[a-f0-9]{64}$/.test(config.certificateSha256)||!Number.isSafeInteger(version)||version<1||version>2100000000||!/^[a-f0-9]{40}$/.test(source))throw Error('Invalid private Kasii build');
  mkdirSync(resolve(root,'www'),{recursive:true});
  writeFileSync(resolve(root,'www/index.html'),'<!doctype html><html lang="en"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Kasii Food Hub Beta</title><body><h1>Kasii Food Hub</h1><p>Private staging needs an internet connection. Reconnect to continue; offline orders are not submitted.</p></body></html>');
  writeFileSync(resolve(root,'capacitor.config.json'),JSON.stringify({appId:config.id,appName:config.name,webDir:'www',server:{androidScheme:'https',url:config.url,allowNavigation:[config.accessGateway]}}));
  const metadata={application:'kasii',packageId:config.id,sourceCommit:source,versionCode:version,minSdk:26,privateUrl:config.url,certificateSha256:config.certificateSha256,icon:config.icon,signing:'UNSIGNED until verified with pinned certificate',physicalInstallation:'NOT_TESTED',physicalUpgrade:'NOT_TESTED'};
  writeFileSync(resolve(root,'beta-build.json'),JSON.stringify(metadata,null,2)+'\n');return metadata;
}
export function finalize(root,version){
  if(!Number.isSafeInteger(version)||version<1||version>2100000000)throw Error('Invalid version');
  const variables=resolve(root,'variables.gradle');writeFileSync(variables,readFileSync(variables,'utf8').replace(/minSdkVersion = \d+/,'minSdkVersion = 26'));
  const gradle=resolve(root,'app/build.gradle');const original=readFileSync(gradle,'utf8');if(!original.includes('applicationId "'+config.id+'"'))throw Error('Unexpected package identity');
  writeFileSync(gradle,original.replace(/versionCode \d+/,'versionCode '+version).replace(/versionName "[^"]+"/,'versionName "0.2.beta.'+version+'"'));
  const manifest=resolve(root,'app/src/main/AndroidManifest.xml');let xml=readFileSync(manifest,'utf8');
  for(const name of ['ACCESS_COARSE_LOCATION','ACCESS_FINE_LOCATION'])if(!xml.includes('android.permission.'+name))xml=xml.replace('</manifest>','<uses-permission android:name="android.permission.'+name+'" />\n</manifest>');
  writeFileSync(manifest,xml);
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const [mode,root,raw]=process.argv.slice(2),version=Number(raw);
  if(mode==='prepare'){
    if(execFileSync('git',['status','--porcelain'],{encoding:'utf8'}).trim())throw Error('Commit the candidate before building a source-bound APK');
    prepare(root,version,execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim());
  }else if(mode==='finalize')finalize(root,version);else throw Error('Unknown mode');
}
