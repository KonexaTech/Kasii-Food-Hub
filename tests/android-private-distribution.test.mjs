import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
test('Android staging workflow keeps APK uploads private and reuses locked repaired dependencies',()=>{
 const workflow=readFileSync(new URL('../.github/workflows/android-device-qa.yml',import.meta.url),'utf8');
 const uploads=workflow.split('      - uses: actions/upload-artifact@v4').slice(1);
 assert(uploads.length>0);
 for(const step of uploads)assert.match(step.split(/\n      - /)[0],/if: github\.event\.repository\.private == true/);
 assert.match(workflow,/android-staging\/package-lock\.json/);
 assert.match(workflow,/npm ci --ignore-scripts/);
 assert.doesNotMatch(workflow,/7\.4\.3|npm install --ignore-scripts/);
 assert.match(workflow,/allowNavigation.*siboniisozulu\.cloudflareaccess\.com/);
});
